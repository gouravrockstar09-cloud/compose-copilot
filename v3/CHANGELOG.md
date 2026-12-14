# Changelog

## 3.0.1 — 2026-12-15

Security and privacy hardening.

- Local GPU and Local CPU base URLs are restricted to localhost / 127.0.0.1 /
  ::1; non-local URLs are rejected in the background.
- Roundcube MAIN-world bridge and isolated listener accept same-window,
  same-origin messages only.
- Background rejects runtime messages and ports from other extension IDs.
- Options builds thinking `<option>` elements with DOM APIs instead of
  `innerHTML` when reading `/api/show` metadata.
- Provider error output redacts common key/token patterns before display.
- Roundcube content scripts match only `https://*.ac.in/*_task=mail*` pages
  instead of every `.ac.in` page.
- `setup-gpu.ps1` and `setup-local.ps1` set `OLLAMA_ORIGINS` to the pinned
  extension origin instead of `chrome-extension://*` for new installs, and use a
  unique temporary path for the Ollama installer.
- Added `SECURITY.md` with the storage, data-flow, key-handling and limitation
  model.

## 3.0.0 — 2026-12-15

Local GPU support.

- **Local GPU provider** via Ollama: full cloud-quality prompt, 12k context cap,
  1,500 output tokens, grounding on warnings, warmup on panel open.
- Model inspection from `/api/show`: parameter size, quantization, context and
  thinking levels; the Thinking selector adapts to each model.
- Context selector: 8k / 16k / 32k / 64k; **64k default** for the recommended
  model.
- **Test** reports GPU split from `/api/ps`, context, tok/s and latency; warns
  when a model spills to CPU.
- **Three-tier fallback:** cloud network/timeout failure → Local GPU → Local CPU;
  Local GPU failure → Local CPU; local models never fall back to cloud.
- Dynamic fallback status in Gmail and Roundcube shells.
- **Windows GPU setup:** `setup-gpu.cmd` detects NVIDIA GPU/VRAM, configures
  Ollama (`OLLAMA_FLASH_ATTENTION=1`, `OLLAMA_KV_CACHE_TYPE=q8_0`,
  `OLLAMA_NUM_PARALLEL=1`, `OLLAMA_MAX_LOADED_MODELS=1`), restarts Ollama, pulls
  the tier model and reports tok/s and GPU split.
- **16 GB bake-off winner:** `gemma4:12b-it-qat`, 64k context, thinking off —
  14/15 fixtures (one literal-wording miss), ~54 tok/s, 7.8 GB VRAM.
- Speed alternative: `gpt-oss:20b`, low thinking, 32k context (~118 tok/s,
  12.8 GB VRAM).
- Added GPU evaluation harness `eval/gpu.mjs` and results in
  `eval/gpu-results.md`.
- v3 reuses v2's pinned extension ID and `cc2_settings` storage key, so existing
  keys and settings survive an in-place upgrade.
- v3 package: `compose-copilot-v3-3.0.0.zip`.

Known limits:

- Generic webmail mode is not in this release.
- Local GPU setup targets NVIDIA GPUs; other GPUs can be selected manually with
  `-Model`.
- Gemma 4 12B must run with thinking off for email drafting.
- `qwen3.5:9b-q8_0` scored 11/15; `qwen3.8:27b` and `gemma4:26b` do not fit in
  16 GB.
- Roundcube support is tuned to the current 1.6 Elastic DOM.

## 1.0.0 — 2026-12-13

First ship-ready v2 release.

- Gmail reply and new-mail drafting.
- Roundcube webmail (1.6 Elastic) reply and new-mail drafting, including
  the full nested quote as **Earlier thread + latest target**.
- Providers: OpenCode Go (default `hy4-flash`), OpenCode Zen, OpenRouter, custom
  OpenAI-compatible endpoints, and Local CPU via Ollama with `gemma3:4b`.
- Manual Insert: drafts stay in the panel until you click **Insert**. Nothing is
  auto-inserted or auto-sent.
- Shorter, Detailed, Formal, Warmer, Regenerate, Undo and Copy.
- Local CPU fallback on cloud network errors and timeouts only.
- Windows one-click local setup: `setup-local.cmd`.
- Toolbar setup shortcut; first install opens Setup automatically.
- Release package with a clean runtime folder, versioned zip and SHA-256 file.

Known limits:

- Generic webmail mode is not in this release.
- Local CPU is tuned for a 4k context and a 350-token output; it is a fallback,
  not a replacement for cloud quality.
- Local GPU was not in this release.
- Roundcube support is tuned to the current 1.6 Elastic DOM.
