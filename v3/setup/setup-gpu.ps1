#Requires -Version 5.1
[CmdletBinding()]
param(
  [string]$Model = "",
  [int]$Context = 0,
  [switch]$NoInstall,
  [switch]$NoPull,
  [switch]$NoRestart,
  [switch]$SkipTest,
  [switch]$Yes
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$OllamaBase = "http://127.0.0.1:11434"
$ExtensionOrigin = "chrome-extension://lecbibepcmemppkkndglbcbifnfmlglj"
$LogDir = Join-Path $env:LOCALAPPDATA "ComposeCopilot"
$LogPath = Join-Path $LogDir "gpu-setup.log"
$TranscriptStarted = $false

function Write-Step([string]$Message) {
  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok([string]$Message) {
  Write-Host "    OK: $Message" -ForegroundColor Green
}

function Write-Warn([string]$Message) {
  Write-Host "    WARN: $Message" -ForegroundColor Yellow
}

function Write-Err([string]$Message) {
  Write-Host "    ERROR: $Message" -ForegroundColor Red
}

function Confirm-Continue([string]$Prompt) {
  if ($Yes) { return $true }
  $answer = Read-Host "$Prompt [Y/n]"
  return (-not $answer) -or ($answer -match "^(y|yes)$")
}

function Get-OllamaVersion {
  try { return Invoke-RestMethod -Uri "$OllamaBase/api/version" -TimeoutSec 2 } catch { return $null }
}

function Find-OllamaCli {
  $candidates = @()
  if ($env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe") }
  if ($env:ProgramFiles) { $candidates += (Join-Path $env:ProgramFiles "Ollama\ollama.exe") }
  if (${env:ProgramFiles(x86)}) { $candidates += (Join-Path ${env:ProgramFiles(x86)} "Ollama\ollama.exe") }
  foreach ($path in $candidates) {
    if ($path -and (Test-Path $path)) { return $path }
  }
  $cmd = Get-Command ollama -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

function Find-NvidiaSmi {
  $candidates = @()
  $cmd = Get-Command nvidia-smi -ErrorAction SilentlyContinue
  if ($cmd) { $candidates += $cmd.Source }
  if ($env:ProgramFiles) { $candidates += (Join-Path $env:ProgramFiles "NVIDIA Corporation\NVSMI\nvidia-smi.exe") }
  if ($env:SystemRoot) { $candidates += (Join-Path $env:SystemRoot "System32\nvidia-smi.exe") }
  foreach ($path in $candidates) {
    if ($path -and (Test-Path $path)) { return $path }
  }
  return $null
}

function Get-GpuInfo {
  $smi = Find-NvidiaSmi
  if ($smi) {
    for ($attempt = 0; $attempt -lt 3; $attempt += 1) {
      try {
        $lines = @(& $smi --query-gpu=name,memory.total,memory.free,driver_version --format=csv,noheader,nounits 2>$null)
        $line = if ($lines.Count -gt 0) { $lines[0] } else { $null }
        if ($LASTEXITCODE -eq 0 -and $line) {
          $parts = ($line -split ',\s*')
          if ($parts.Count -ge 4) {
            return @{
              Name = $parts[0].Trim()
              TotalGb = [math]::Round(([double]$parts[1]) / 1024, 1)
              FreeGb = [math]::Round(([double]$parts[2]) / 1024, 1)
              Driver = $parts[3].Trim()
              Source = "nvidia-smi"
            }
          }
        }
      } catch {
        # Retry once if the driver is busy.
      }
      Start-Sleep -Seconds 1
    }
  }
  try {
    $vc = Get-CimInstance Win32_VideoController | Where-Object { $_.Name -match 'NVIDIA|AMD|Radeon|Intel' } | Select-Object -First 1
    if ($vc) {
      return @{ Name = $vc.Name; TotalGb = $null; FreeGb = $null; Driver = $vc.DriverVersion; Source = "cim" }
    }
  } catch {
    # Ignore.
  }
  return $null
}

function Get-Tier([double]$VramGb) {
  if ($VramGb -ge 24) { return @{ Model = "qwen3.8:27b"; Context = 32768 } }
  if ($VramGb -ge 15) { return @{ Model = "gemma4:12b-it-qat"; Context = 65536 } }
  if ($VramGb -ge 11) { return @{ Model = "gemma4:12b-it-qat"; Context = 32768 } }
  if ($VramGb -ge 7) { return @{ Model = "qwen3.5:9b-q4_K_M"; Context = 16384 } }
  return $null
}

function Set-UserEnv([string]$Name, [string]$Value) {
  [Environment]::SetEnvironmentVariable($Name, $Value, "User")
  Set-Item -Path "Env:$Name" -Value $Value
}

function Set-OriginEnv {
  $current = [Environment]::GetEnvironmentVariable("OLLAMA_ORIGINS", "User")
  $origins = @()
  if (-not [string]::IsNullOrWhiteSpace($current)) {
    $origins = @($current -split "," | ForEach-Object { $_.Trim() } | Where-Object { $_ })
  }
  if ($origins -notcontains $ExtensionOrigin) {
    $origins += $ExtensionOrigin
  }
  $next = $origins -join ","
  Set-UserEnv "OLLAMA_ORIGINS" $next
  Write-Ok "OLLAMA_ORIGINS=$next"
}

function Wait-Ollama([int]$Seconds = 90) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    $version = Get-OllamaVersion
    if ($version) { return $version }
    Start-Sleep -Seconds 2
  }
  return $null
}

function Restart-Ollama {
  $processes = Get-Process | Where-Object { $_.ProcessName -like "ollama*" }
  if ($processes) {
    $processes | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
  }
  $app = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama app.exe"
  if (Test-Path $app) {
    Start-Process -FilePath $app | Out-Null
  } else {
    $cli = Find-OllamaCli
    if (-not $cli) {
      throw "Ollama is installed, but the app and CLI could not be found."
    }
    Start-Process -FilePath $cli -ArgumentList "serve" -WindowStyle Hidden | Out-Null
  }
}

function Get-ThinkMode([string]$ModelName) {
  if ($ModelName -match 'gpt-oss') { return "low" }
  return $false
}

function Format-ThinkMode($Think) {
  if ($Think -is [bool]) { if ($Think) { return "on" } else { return "off" } }
  return [string]$Think
}

try {
  New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
  try {
    Start-Transcript -Path $LogPath -Append | Out-Null
    $TranscriptStarted = $true
  } catch {
    $TranscriptStarted = $false
  }

  Write-Host "Compose Copilot - Local GPU setup" -ForegroundColor White
  Write-Host "This will:"
  Write-Host "  1. Detect your NVIDIA GPU and pick a model that fits VRAM."
  Write-Host "  2. Configure Ollama for GPU (flash attention, q8 KV cache, one model at a time)."
  Write-Host "  3. Restart Ollama and allow the extension origin."
  Write-Host "  4. Download the model if missing."
  Write-Host "  5. Test GPU split and tok/s."
  Write-Host ""
  Write-Host "Log: $LogPath" -ForegroundColor DarkGray
  Write-Host ""

  $gpu = Get-GpuInfo
  if (-not $gpu) {
    throw "No GPU detected. Use setup-local.cmd for CPU-only, or pass -Model with an Ollama model supported by your GPU runtime."
  }

  $vramGb = $gpu.TotalGb
  if ($null -eq $vramGb) {
    if ($Model) {
      $tier = @{ Model = $Model; Context = 32768 }
      Write-Warn "GPU VRAM could not be read automatically. Using -Model $Model."
    } else {
      throw "GPU VRAM could not be read automatically. Re-run with -Model and -Context."
    }
  } else {
    $tier = Get-Tier $vramGb
    if (-not $tier) {
      throw "Detected GPU has under 7 GB VRAM. Use setup-local.cmd for CPU-only."
    }
  }

  $targetModel = if ($Model) { $Model } else { $tier.Model }
  $targetContext = if ($Context -gt 0) { $Context } else { $tier.Context }

  Write-Step "Hardware"
  Write-Ok "GPU: $($gpu.Name)"
  if ($null -ne $gpu.TotalGb) {
    Write-Ok "VRAM: $($gpu.FreeGb) GB free of $($gpu.TotalGb) GB"
  }
  Write-Ok "Model: $targetModel"
  Write-Ok "Context: $targetContext"
  Write-Ok "Thinking: $(Format-ThinkMode (Get-ThinkMode $targetModel))"
  Write-Host ""

  $driveName = (Split-Path -Qualifier $env:USERPROFILE).TrimEnd([char]":")
  $drive = Get-PSDrive -Name $driveName -ErrorAction SilentlyContinue
  if ($drive -and $drive.Free -and (($drive.Free / 1GB) -lt 12)) {
    $freeGb = [math]::Round($drive.Free / 1GB, 1)
    Write-Warn "Only $freeGb GB free on $driveName. A GPU model needs 7-18 GB plus working space."
    if (-not (Confirm-Continue "Continue anyway?")) {
      Write-Host "Cancelled." -ForegroundColor Yellow
      exit 0
    }
  }

  if (-not (Confirm-Continue "Continue?")) {
    Write-Host "Cancelled." -ForegroundColor Yellow
    exit 0
  }

  $cli = Find-OllamaCli
  $version = Get-OllamaVersion
  if (-not $version -and -not $cli) {
    if ($NoInstall) { throw "Ollama is not installed, and -NoInstall was set." }
    Write-Step "Installing Ollama"
    Write-Host "    Using the official installer from ollama.com." -ForegroundColor DarkGray
    Set-OriginEnv
    $installer = Join-Path $env:TEMP ("ollama-install-" + [guid]::NewGuid().ToString("N") + ".ps1")
    Invoke-WebRequest -Uri "https://ollama.com/install.ps1" -OutFile $installer -UseBasicParsing
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $installer
    if ($LASTEXITCODE -ne 0) { throw "The Ollama installer failed with exit code $LASTEXITCODE." }
    Remove-Item $installer -Force -ErrorAction SilentlyContinue
    Write-Ok "Ollama installed."
  } elseif ($version) {
    Write-Ok "Ollama is already running (version $($version.version))."
  } else {
    Write-Ok "Ollama is installed but not running."
  }

  if ($NoRestart) {
    Set-OriginEnv
    Set-UserEnv "OLLAMA_KV_CACHE_TYPE" "q8_0"
    Set-UserEnv "OLLAMA_FLASH_ATTENTION" "1"
    Set-UserEnv "OLLAMA_NUM_PARALLEL" "1"
    Set-UserEnv "OLLAMA_MAX_LOADED_MODELS" "1"
    Write-Warn "Skipped the Ollama restart (-NoRestart). A running Ollama may not see the new GPU settings or origin."
  } else {
    Write-Step "Configuring Ollama for GPU and restarting"
    Set-OriginEnv
    Set-UserEnv "OLLAMA_KV_CACHE_TYPE" "q8_0"
    Set-UserEnv "OLLAMA_FLASH_ATTENTION" "1"
    Set-UserEnv "OLLAMA_NUM_PARALLEL" "1"
    Set-UserEnv "OLLAMA_MAX_LOADED_MODELS" "1"
    Write-Ok "OLLAMA_KV_CACHE_TYPE=q8_0"
    Write-Ok "OLLAMA_FLASH_ATTENTION=1"
    Write-Ok "OLLAMA_NUM_PARALLEL=1"
    Write-Ok "OLLAMA_MAX_LOADED_MODELS=1"
    Restart-Ollama
  }

  Write-Step "Waiting for Ollama"
  $version = Wait-Ollama 90
  if (-not $version) { throw "Ollama did not start within 90 seconds. Open the Ollama app, then run this setup again." }
  Write-Ok "Ollama API is up."

  try {
    $headers = @{ Origin = $ExtensionOrigin }
    $originCheck = Invoke-WebRequest -Uri "$OllamaBase/api/tags" -Headers $headers -UseBasicParsing -TimeoutSec 10
    Write-Ok "Extension origin accepted (HTTP $($originCheck.StatusCode))."
  } catch {
    Write-Warn "The extension origin test failed. If the extension gets a 403, quit Ollama from the tray and run setup again."
  }

  $tags = Invoke-RestMethod -Uri "$OllamaBase/api/tags" -TimeoutSec 10
  $hasModel = $false
  foreach ($entry in @($tags.models)) {
    if ($entry.name -eq $targetModel -or $entry.name -like "$targetModel*") {
      $hasModel = $true
      break
    }
  }

  if ($hasModel) {
    Write-Ok "$targetModel is already installed."
  } elseif ($NoPull) {
    Write-Warn "$targetModel is missing, and -NoPull was set."
  } else {
    Write-Step "Downloading $targetModel"
    $cli = Find-OllamaCli
    if (-not $cli) { throw "The ollama command was not found, so the model cannot be downloaded." }
    & $cli pull $targetModel
    if ($LASTEXITCODE -ne 0) { throw "The model download failed with exit code $LASTEXITCODE." }
    Write-Ok "$targetModel downloaded."
  }

  if (-not $SkipTest) {
    Write-Step "Testing $targetModel on GPU (context $targetContext)"
    $think = Get-ThinkMode $targetModel
    $opts = @{
      num_ctx = $targetContext
      temperature = 0.3
      top_p = 0.9
      num_predict = 96
    }
    $body = @{
      model = $targetModel
      messages = @(@{ role = "user"; content = "Reply with one short sentence saying you are ready." })
      stream = $false
      think = $think
      keep_alive = "30m"
      options = $opts
    } | ConvertTo-Json -Depth 6
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $result = Invoke-RestMethod -Uri "$OllamaBase/api/chat" -Method Post -ContentType "application/json" -Body $body -TimeoutSec 300
    $sw.Stop()
    $text = ""
    if ($result.message -and $result.message.content) { $text = $result.message.content.Trim() }
    if (-not $text) { throw "The model returned no text." }
    $tokPerSec = $null
    if ($result.eval_count -and $result.eval_duration) {
      $tokPerSec = [math]::Round($result.eval_count / ($result.eval_duration / 1e9), 1)
    }
    $loadSec = if ($result.load_duration) { [math]::Round($result.load_duration / 1e9, 1) } else { $null }
    Write-Ok "Model replied: $text"
    if ($tokPerSec) { Write-Ok "Speed: $tokPerSec tok/s (load $(if ($null -ne $loadSec) { $loadSec } else { '?' }) s, wall $([math]::Round($sw.Elapsed.TotalSeconds,1)) s)" }

    $running = Invoke-RestMethod -Uri "$OllamaBase/api/ps" -TimeoutSec 10
    $loaded = @($running.models) | Where-Object { $_.name -eq $targetModel -or $_.name -like "$targetModel*" } | Select-Object -First 1
    if ($loaded) {
      $size = [double]$loaded.size
      $vram = [double]$loaded.size_vram
      $pct = if ($size -gt 0) { [math]::Round(($vram / $size) * 100) } else { 0 }
      Write-Host "    GPU: $pct% ($([math]::Round($vram / 1GB, 2)) / $([math]::Round($size / 1GB, 2)) GB)"
      if ($pct -lt 95) {
        Write-Warn "The model is spilling to CPU. Re-run with a smaller -Context or -Model; check ollama ps."
      } else {
        Write-Ok "100% GPU."
      }
    } else {
      Write-Warn "Model was not reported in /api/ps. Check ollama ps manually."
    }
  }

  Write-Host ""
  Write-Host "Local GPU model is ready." -ForegroundColor Green
  Write-Host "Open the extension > Local GPU > Check Ollama > select $targetModel > context $targetContext > Test."
  Write-Host "Keep Cloud active for automatic fallback, or click Use this provider for GPU-only drafting."
  Write-Host ""
  Write-Host "Setup log: $LogPath" -ForegroundColor DarkGray
  exit 0
} catch {
  Write-Err $_.Exception.Message
  Write-Host ""
  Write-Host "Setup did not finish. Log: $LogPath" -ForegroundColor Red
  exit 1
} finally {
  if ($TranscriptStarted) {
    try { Stop-Transcript | Out-Null } catch { }
  }
}
