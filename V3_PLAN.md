# Compose Copilot v3 — Local GPU

Date: 2026-12-15
Status: **3.2.1 implemented** — Local GPU provider, GPU setup, three-tier
fallback, bake-off, tests and security hardening. The follow-up generic webmail,
any-host Roundcube and writing-tooling release is tracked in
[`V31_PLAN.md`](V31_PLAN.md); v3.2 adds a dedicated Outlook Web profile and
one-click issue reports, and v3.2.1 adds rough-context regeneration and
self-sent follow-up handling (see [`v3/CHANGELOG.md`](v3/CHANGELOG.md)).
Scope: add local GPU drafting to v2's cloud and Local CPU paths without breaking
the v2 release.

## 1. Goals

- Add a **Local GPU** provider using Ollama with GPU offload.
- Keep the full cloud-quality prompt for GPU drafts (12k context cap, 1,500
  output tokens, grounding on warnings, warmup).
- Three-tier fallback: cloud network/timeout → Local GPU → Local CPU; Local GPU
  failure → Local CPU; local models never fall back to cloud.
- Model controls: installed model picker, `/api/show` metadata, context selector
  (8k/16k/32k/64k), thinking selector filtered by model capability.
- **Test** reports GPU split from `/api/ps`, context, tok/s and latency; warn on
  CPU spill.
- Windows `setup-gpu.cmd` detects GPU/VRAM, configures Ollama for 16 GB GPUs,
  pulls the tier model and verifies GPU offload.
- Keep v2 frozen. v3 is a drop-in upgrade: same pinned extension ID and
  `cc2_settings` storage key.

## 2. Hardware (bake-off machine)

- NVIDIA RTX 4070 Ti SUPER, 16 GB VRAM (~13.6 GB free while desktop apps run)
- Ryzen 7 5800X, 64 GB RAM
- Ollama 0.40.22
- `OLLAMA_FLASH_ATTENTION=1`, `OLLAMA_KV_CACHE_TYPE=q8_0`,
  `OLLAMA_NUM_PARALLEL=1`, `OLLAMA_MAX_LOADED_MODELS=1`

## 3. Model bake-off

Full results and drafts: [`eval/gpu-results.md`](eval/gpu-results.md).
Harness: `eval/gpu.mjs` (15 fixtures, grounding on warnings, `/api/ps` checks,
model unloaded between runs).

| Model | Thinking | Context | Pass | tok/s | VRAM |
|---|---|---:|---:|---:|---:|
| **gemma4:12b-it-qat** | **off** | **65536** | **14/15** | 53.7 | **7.83 GB** |
| gemma4:12b-it-qat | off | 32768 | 14/15 | 53.4 | 7.73 GB |
| gpt-oss:20b | low | 32768 | 14/15 (12/15 rerun) | 117.8 | 12.78 GB |
| gpt-oss:20b | low | 65536 | 10/15 | 120.3 | 12.88 GB |
| gpt-oss:20b | medium | 32768 | 13/15 | 128.1 | 12.78 GB |
| qwen3.5:9b-q8_0 | off | 32768 | 11/15 | 57.7 | 9.56 GB |
| qwen3.5:9b-q8_0 | low | 32768 | 0/15 (empty bodies) | — | 9.56 GB |
| gemma4:12b-it-qat | on | 32768 | 5/15 (mostly empty) | 68.8 | 7.73 GB |

Rejected: `qwen3.8:27b` (~18 GB) and `gemma4:26b` (16–19 GB) exceed 16 GB.
Qwen3.5 9B is weaker and fails with thinking on. Gemma 4 with thinking on spends
the output budget on reasoning. gpt-oss is fast but uses almost all VRAM,
occasionally invents file formats, and varies between runs.

**Decision:** `gemma4:12b-it-qat`, context 65536, thinking off is the 16 GB
default. `gpt-oss:20b` low at 32768 is the speed alternative. The only Gemma
objective miss on both runs is literal wording (“I do not have any blockers”
vs the scorer's “no blockers”); it passes semantically.

## 4. Architecture

### Config (`v3/src/config.js`)

- `PROVIDER_DEFS.ollamaGpu` — Local GPU, kind `ollama`, local.
- `LIMITS.gpuMaxContextTokens = 12000`, `gpuNumPredict = 1500`,
  `gpuNumCtx = 65536`, options 8k/16k/32k/64k, GPU test timeout 120 s.
- `DEFAULT_SETTINGS.profiles.ollamaGpu = { baseUrl, model: "", context: 65536,
  think: "auto" }`.
- `DEFAULT_GPU_THINK`: gpt-oss → low; Gemma 4 / Qwen 3.5 / Qwen 3.8 / others →
  off. `auto` resolves against `/api/show` values.

### Ollama provider (`v3/src/providers/ollama.js`)

- GPU requests omit `num_gpu` so Ollama offloads all layers; CPU requests keep
  `num_gpu: 0`.
- `think` maps `off` → false, `on` → true, or passes a level string; omitted when
  the model has no thinking capability.
- `show()` reads capabilities, parameter size, quantization, architecture,
  context and thinking values/default from `/api/show`.
- `ps()` reports size, VRAM, percent and loaded context from `/api/ps`.
- `testChat()` supports GPU context/thinking/prompt and returns stats; `warmup()`
  accepts GPU params.

### Background (`v3/src/background.js`)

- `resolveGpuThink()` caches `/api/show` per model and maps profile choice to a
  supported thinking value.
- `maxContextFor()`: 12k GPU, 3k CPU, 8k cloud.
- GPU drafts use the cloud prompt (`replyShape: "cloud"`), cloud grounding path,
  and GPU warmup.
- `runWithFallback()` runs a draft or refine through candidate providers:
  - cloud network/timeout → configured Local GPU → configured Local CPU;
  - Local GPU failure → configured Local CPU;
  - no fallback for auth/model/provider errors or user stop;
  - posts `{t:"fallback", from, to, provider}` for the shell status.
- Runtime messages: `modelInfo` (fresh `/api/show`), GPU `test` (chat + `/api/ps`
  + context), `listModels` with parameter/quantization metadata.
- Errors mention `setup-gpu.cmd` / `setup-local.cmd` and Ollama GPU hints.

### Options UI

- Local GPU card lists installed models with size, parameter size, quantization
  and “Suggested for GPU” ordering.
- Context and Thinking selectors; Thinking options update from `/api/show` and
  disable when the model is non-thinking.
- Test status: `OK · 100% GPU · 64k ctx · 53.7 tok/s · 1200 ms`; warns below 90%.
- GPU auto-check on Setup load; cloud/local fallback card copy updated.

### Shells

- Gmail and Roundcube shells show dynamic fallback text from `from`/`to`
  (`OpenCode Go unavailable — using Local GPU…`, then Local CPU if needed).

### Setup

- `v3/setup-gpu.cmd` → `v3/setup/setup-gpu.ps1`.
- Detects NVIDIA GPU/VRAM with `nvidia-smi` (CIM fallback); tiers:
  - 24 GB+ → `qwen3.8:27b` 32k
  - 15 GB+ → `gemma4:12b-it-qat` 64k
  - 11 GB+ → `gemma4:12b-it-qat` 32k
  - 7 GB+ → `qwen3.5:9b-q4_K_M` 16k
- Sets Ollama GPU env, restarts Ollama, verifies origin, pulls model, tests and
  prints GPU split/tok/s. `-Model` and `-Context` override the tier.
- `setup-local.cmd` remains for CPU.

## 5. GitHub landscape (December 2026)

| Project | Stars | License | Overlap / gap |
|---|---:|---|---|
| [ph3m/gmail-ai-reply-assistant](https://github.com/ph3m/gmail-ai-reply-assistant) | 2 | MIT | Closest Gmail MV3 thread→insert architecture; single Gemini provider, no preview/undo, no local, no Roundcube |
| [t33devv/mailpilot](https://github.com/t33devv/mailpilot) | 43 | MIT | Gmail/Outlook rewrite/translate side panel via hosted backend; no thread-reply intent, no local models |
| [GorvGoyl/ChatGPT-Writer](https://github.com/GorvGoyl/ChatGPT-Writer) | 131 | none | Old keyword→ChatGPT Gmail email tool |
| [eric248550/comcom](https://github.com/eric248550/comcom) | 29 | MIT | Gmail/Slack rewrite toolbar, self-hostable backend |
| [Lakshay1509/NeatMail](https://github.com/Lakshay1509/NeatMail) | 147 | ELv2 | Gmail/Outlook assistant and follow-ups; source-available |
| [emailops/emailops](https://github.com/emailops/emailops) | 68 | Apache-2.0 | Local-first desktop email client with embedded llama.cpp/Ollama/OpenRouter; not an extension |
| [pwnsbd/LocalMail](https://github.com/pwnsbd/LocalMail) | 0 | MIT | Gmail capture + local llama.cpp tasks/summaries; not compose |
| [HercegDoo/AIComposePlugin](https://github.com/HercegDoo/AIComposePlugin) | 10 | MIT | Roundcube server plugin; OpenAI/Gemini compose, Ollama only summaries/translation; needs server admin |
| [eduardostern/roundcube-genia](https://github.com/eduardostern/roundcube-genia) | 4 | MIT | Roundcube server plugin with Ollama/OpenAI/Claude/Grok; needs server admin |

No existing repo combines client-side Roundcube support, Gmail, cloud + Local
GPU + Local CPU fallback, full-thread quote parsing, and preview-first Insert
with Undo. Ideas borrowed conceptually: EmailOps's model/hardware fit checks and
AIComposePlugin's subject suggestion. No code was copied from these projects.

## 6. Tests

- `v3/test/unit-smoke.mjs`: CPU prompt shape, sanitizer, thinking defaults.
- `v3/test/background-smoke.mjs`: cloud streaming, Go header/reasoning, cloud →
  Local CPU, cloud → Local GPU, GPU direct request params, `/api/show`
  `modelInfo`, GPU test stats, GPU → Local CPU fallback, Ollama model list.
- Options preview (`v3/test/serve.mjs`): GPU card, model list, context/thinking
  selectors, Test result.
- Setup dry-run: `setup-gpu.cmd -NoInstall -NoPull -NoRestart -SkipTest -Yes`.
- Real GPU lab: `eval/gpu.mjs` results above.
- Packaging: `v3/scripts/package.ps1` (manifest refs, secret scan, syntax, zip,
  checksum).

## 7. Upgrade and release notes

- Manifest name `Compose Copilot v3`, version `3.0.1`, same pinned key as v2.
- Storage key remains `cc2_settings`; `mergeSettings` adds defaults for
  `profiles.ollamaGpu`, so v2 settings load unchanged.
- Replace the contents of an installed v2 folder with the v3 release and click
  Reload to upgrade without re-entering keys.
- v2 source and release remain in `v2/`.

### Security hardening (3.0.1)

- Local providers require localhost/127.0.0.1/::1 base URLs.
- Roundcube bridge/listener validate same-window and same-origin messages.
- Background validates sender identity for runtime messages and ports.
- Options builds model-derived thinking options with DOM APIs, not innerHTML.
- Error rendering redacts common key/token patterns.
- Roundcube content scripts match compose URLs only (`_task=mail`).
- Setup scripts pin `OLLAMA_ORIGINS` to the extension origin and use unique
  temporary installer paths.
- `SECURITY.md` documents storage, data flows, key handling and limitations.

## 8. Deferred

- Generic webmail mode and any-host Roundcube were deferred to v3.1; see
  [`V31_PLAN.md`](V31_PLAN.md).
- Non-Ollama local runtimes beyond the existing Custom OpenAI-compatible
  endpoint.
- Native clients.
