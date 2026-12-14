#Requires -Version 5.1
[CmdletBinding()]
param(
  [switch]$NoInstall,
  [switch]$NoPull,
  [switch]$NoRestart,
  [switch]$SkipTest,
  [switch]$Yes
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Model = "gemma3:4b"
$OllamaBase = "http://127.0.0.1:11434"
$ExtensionOrigin = "chrome-extension://lecbibepcmemppkkndglbcbifnfmlglj"
$LogDir = Join-Path $env:LOCALAPPDATA "ComposeCopilot"
$LogPath = Join-Path $LogDir "setup.log"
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

function Get-OllamaVersion {
  try {
    return Invoke-RestMethod -Uri "$OllamaBase/api/version" -TimeoutSec 2
  } catch {
    return $null
  }
}

function Find-OllamaCli {
  $candidates = @()
  if ($env:LOCALAPPDATA) {
    $candidates += (Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe")
  }
  if ($env:ProgramFiles) {
    $candidates += (Join-Path $env:ProgramFiles "Ollama\ollama.exe")
  }
  if (${env:ProgramFiles(x86)}) {
    $candidates += (Join-Path ${env:ProgramFiles(x86)} "Ollama\ollama.exe")
  }
  foreach ($path in $candidates) {
    if ($path -and (Test-Path $path)) {
      return $path
    }
  }
  $cmd = Get-Command ollama -ErrorAction SilentlyContinue
  if ($cmd) {
    return $cmd.Source
  }
  return $null
}

function Wait-Ollama([int]$Seconds = 90) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    $version = Get-OllamaVersion
    if ($version) {
      return $version
    }
    Start-Sleep -Seconds 2
  }
  return $null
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
  [Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", $next, "User")
  $env:OLLAMA_ORIGINS = $next
  Write-Ok "OLLAMA_ORIGINS=$next"
}

function Confirm-Continue([string]$Prompt) {
  if ($Yes) {
    return $true
  }
  $answer = Read-Host "$Prompt [Y/n]"
  return (-not $answer) -or ($answer -match "^(y|yes)$")
}

try {
  New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
  try {
    Start-Transcript -Path $LogPath -Append | Out-Null
    $TranscriptStarted = $true
  } catch {
    $TranscriptStarted = $false
  }

  Write-Host "Compose Copilot - Local CPU setup" -ForegroundColor White
  Write-Host "This will:"
  Write-Host "  1. Install Ollama if it is missing."
  Write-Host "  2. Allow the Compose Copilot extension and restart Ollama (this unloads any loaded model)."
  Write-Host "  3. Download $Model if it is missing (about 3.3 GB)."
  Write-Host "  4. Test the model in CPU-only mode."
  Write-Host ""
  Write-Host "Log: $LogPath" -ForegroundColor DarkGray
  Write-Host ""

  $driveName = (Split-Path -Qualifier $env:USERPROFILE).TrimEnd([char]":")
  $drive = Get-PSDrive -Name $driveName -ErrorAction SilentlyContinue
  if ($drive -and $drive.Free -and (($drive.Free / 1GB) -lt 5)) {
    $freeGb = [math]::Round($drive.Free / 1GB, 1)
    Write-Warn "Only $freeGb GB free on $driveName. The model needs about 3.3 GB plus working space."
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
    if ($NoInstall) {
      throw "Ollama is not installed, and -NoInstall was set."
    }
    Write-Step "Installing Ollama"
    Write-Host "    Using the official installer from ollama.com." -ForegroundColor DarkGray
    Set-OriginEnv
    $installer = Join-Path $env:TEMP ("ollama-install-" + [guid]::NewGuid().ToString("N") + ".ps1")
    Invoke-WebRequest -Uri "https://ollama.com/install.ps1" -OutFile $installer -UseBasicParsing
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $installer
    if ($LASTEXITCODE -ne 0) {
      throw "The Ollama installer failed with exit code $LASTEXITCODE."
    }
    Remove-Item $installer -Force -ErrorAction SilentlyContinue
    Write-Ok "Ollama installed."
  } elseif ($version) {
    Write-Ok "Ollama is already running (version $($version.version))."
  } else {
    Write-Ok "Ollama is installed but not running."
  }

  if ($NoRestart) {
    Set-OriginEnv
    Write-Warn "Skipped the Ollama restart (-NoRestart). A running Ollama may not see the new origin."
  } else {
    Write-Step "Allowing the extension and restarting Ollama"
    Set-OriginEnv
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

  Write-Step "Waiting for Ollama"
  $version = Wait-Ollama 90
  if (-not $version) {
    throw "Ollama did not start within 90 seconds. Open the Ollama app, then run this setup again."
  }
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
    if ($entry.name -eq $Model -or $entry.name -like "$Model*") {
      $hasModel = $true
      break
    }
  }

  if ($hasModel) {
    Write-Ok "$Model is already installed."
  } elseif ($NoPull) {
    Write-Warn "$Model is missing, and -NoPull was set."
  } else {
    Write-Step "Downloading $Model (about 3.3 GB)"
    $cli = Find-OllamaCli
    if (-not $cli) {
      throw "The ollama command was not found, so the model cannot be downloaded."
    }
    & $cli pull $Model
    if ($LASTEXITCODE -ne 0) {
      throw "The model download failed with exit code $LASTEXITCODE."
    }
    Write-Ok "$Model downloaded."
  }

  if (-not $SkipTest) {
    Write-Step "Testing $Model on CPU"
    $body = @{
      model = $Model
      messages = @(@{ role = "user"; content = "Reply with exactly: OK" })
      stream = $false
      think = $false
      keep_alive = "5m"
      options = @{
        num_ctx = 4096
        num_predict = 4
        num_gpu = 0
      }
    } | ConvertTo-Json -Depth 6
    $result = Invoke-RestMethod -Uri "$OllamaBase/api/chat" -Method Post -ContentType "application/json" -Body $body -TimeoutSec 180
    $text = ""
    if ($result.message -and $result.message.content) {
      $text = $result.message.content.Trim()
    }
    if (-not $text) {
      throw "The model returned no text."
    }
    Write-Ok "Model replied: $text"

    $running = Invoke-RestMethod -Uri "$OllamaBase/api/ps" -TimeoutSec 10
    $loaded = @($running.models) | Where-Object { $_.name -eq $Model -or $_.name -like "$Model*" } | Select-Object -First 1
    if ($loaded -and $loaded.size_vram -gt 0) {
      Write-Warn "The test used VRAM ($([math]::Round($loaded.size_vram / 1GB, 2)) GB). The extension still sends num_gpu=0."
    } else {
      Write-Ok "CPU-only confirmed (size_vram=0)."
    }
  }

  Write-Host ""
  Write-Host "Local model is ready." -ForegroundColor Green
  Write-Host "Open the extension > Local CPU > Check Ollama > Test."
  Write-Host "Keep Cloud active for automatic fallback, or click Use this provider for offline-only drafting."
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
    try {
      Stop-Transcript | Out-Null
    } catch {
      # Ignore transcript shutdown errors.
    }
  }
}
