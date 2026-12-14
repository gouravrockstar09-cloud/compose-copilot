# Compose Copilot

Cloud and local AI drafting for Gmail and Roundcube webmail. Compose Copilot is a
Chrome Manifest V3 extension that reads the thread you are replying to, turns one
line of intent into a draft, and inserts it only when you click **Insert**. No
Gmail API, no OAuth, no auto-send.

**Current release: v3 3.0.1** (in [`v3/`](v3/)) — Local GPU drafting with security hardening. v2 1.0.0 remains in [`v2/`](v2/), and v1 stays frozen at the repository root.

## What it does

- **Gmail** reply and new-mail drafting with an inline sparkle, one-line intent,
  preview panel, Insert, Undo, signatures, and tone/length chips.
- **Roundcube webmail** reply and new-mail drafting on academic `.ac.in` hosts.
  The nested quote is read as the full thread: earlier messages plus the latest
  target.
- **Preview first**: nothing is written into the compose body until you click
  **Insert**. Shorter, Detailed, Formal, Warmer, Regenerate, Undo and Copy all
  work on the preview or inserted draft.
- **Cloud, Local GPU or Local CPU**: bring your own key for a cloud provider, run
  a GPU model through Ollama, use a small CPU model offline, or fall back
  automatically. Cloud failures with a network error or timeout try Local GPU
  first, then Local CPU; a Local GPU failure also falls back to Local CPU.
- **No auto-send** and no mail-content logging.

## Providers

| Provider | Endpoint | Notes |
|---|---|---|
| OpenCode Go | `https://opencode.ai/inference/go/openai/v1` | Default: `hy4-flash`, alternative `deepseek-v4.1-flash`. Uses the Go session header and per-model reasoning effort. |
| OpenCode | `https://opencode.ai/inference/openai/v1` | Zen / pay-as-you-go key. Live model list with context and price. |
| OpenRouter | `https://openrouter.ai/api/v1` | One key for many models; searchable model list. |
| Custom endpoint | your URL | Any OpenAI-compatible endpoint; HTTPS for cloud, localhost for local servers. |
| Local GPU | Ollama `127.0.0.1:11434` | Full-quality local drafting. 16 GB default: `gemma4:12b-it-qat`, 64k context, thinking off — 14/15 fixtures, ~54 tok/s, ~7.8 GB VRAM. Speed alternative: `gpt-oss:20b` at 32k/low (~118 tok/s, ~12.8 GB). |
| Local CPU | Ollama `127.0.0.1:11434` | Last-resort offline fallback tested with `gemma3:4b` (4k context, CPU-only). |

Cloud is the default. Local fallback runs only on network errors and timeouts,
never on a rejected key, rate limit, or provider error. Local models never fall
back to cloud.

## Install (Windows)

1. Download the latest release zip from [Releases](../../releases).
2. Extract it to a permanent folder, for example `C:\Users\<you>\Apps\compose-copilot-v3`.
3. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**,
   and select the folder containing `manifest.json`.
4. Setup opens automatically. Paste an OpenCode Go key, click **Test**, then
   **Save & use**.
5. Optional GPU setup: double-click `setup-gpu.cmd` in the extracted folder, then
   in Setup open **Local GPU**, click **Check Ollama**, select the model, and
   click **Test**.
6. Optional CPU fallback: double-click `setup-local.cmd`, then in Setup open
   **Local CPU**, click **Check Ollama** and **Test**.

Full instructions: [`v3/START-HERE.md`](v3/START-HERE.md) and [`v3/SETUP.md`](v3/SETUP.md).
v3 reuses v2's extension ID and settings storage, so replacing an installed v2
folder with v3 and reloading keeps the key and preferences.

The release zip contains only runtime files, docs and the setup scripts. Keys
stay in Chrome's local extension storage and are never included in the repo or
release.

## Privacy

- API keys and settings are stored in `chrome.storage.local` for this Chrome
  profile; they are not synced and never logged.
- Cloud providers receive the thread, your intent and the draft only when you
  click **Generate** (or a refinement chip).
- Local GPU and Local CPU keep the mail on the machine.
- No analytics, no remote code, no auto-send.
- Security and data-flow details: [`SECURITY.md`](SECURITY.md).

## Repository layout

```
manifest.json, src/, icons/, test/   v1: local-only Gmail extension (frozen)
v2/                                  v2 1.0.0: cloud + Local CPU + Roundcube
v3/                                  v3 3.0.0: adds Local GPU + three-tier fallback
  src/                               background, providers, Gmail + Roundcube shells
  options/                           setup page with Local GPU controls
  setup-gpu.cmd, setup/              Windows GPU setup
  setup-local.cmd, setup/            Windows Local CPU setup
  START-HERE.md, SETUP.md            install and troubleshooting
  scripts/package.ps1                release folder, zip and checksum
Demo/                                early local rewrite prototype
eval/                                fixtures, scoring, cloud/CPU/GPU lab results
V2_PLAN.md                           v2 design, review and release notes
V3_PLAN.md                           v3 design, bake-off and GitHub landscape
SECURITY.md                          security, privacy and data-flow model
V1_README.md                         original v1 README
```

## Development

Requires Node.js 22+ for the tests and Chrome 120+ for the extension.

```powershell
node v3/test/unit-smoke.mjs
node v3/test/background-smoke.mjs
node eval/gpu.mjs --model=gemma4:12b-it-qat --ctx=65536 --think=off --label=gemma-64k
powershell -ExecutionPolicy Bypass -File v3/scripts/package.ps1
```

The v3 package script runs the smoke tests, validates manifest references,
rejects test/secret files and writes a clean release folder, versioned zip and
SHA-256 checksum under `v3/dist/`.

The v1 test suite and the Gmail fixture live at the repository root and in `test/`.
Lab results and methodology are in [`eval/`](eval/); the GPU bake-off is
[`eval/gpu-results.md`](eval/gpu-results.md).

## Roadmap

- **v3 shipped:** Local GPU provider, model presets, context/thinking controls,
  GPU split and tok/s test, three-tier fallback, Windows GPU setup.
- Generic webmail support for more Roundcube installations.
- Outlook and other webmail clients.

## License

MIT. See [`LICENSE`](LICENSE).
