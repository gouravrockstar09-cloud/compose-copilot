# Compose Copilot

Cloud and local AI drafting for Gmail and Roundcube webmail. Compose Copilot is a
Chrome Manifest V3 extension that reads the thread you are replying to, turns one
line of intent into a draft, and inserts it only when you click **Insert**. No
Gmail API, no OAuth, no auto-send.

**Current release: [v2 1.0.0](https://github.com/gouravrockstar09-cloud/compose-copilot/releases)** — the v2 extension lives in [`v2/`](v2/).

## What it does

- **Gmail** reply and new-mail drafting with an inline sparkle, one-line intent,
  preview panel, Insert, Undo, signatures, and tone/length chips.
- **Roundcube webmail** reply and new-mail drafting on academic `.ac.in` hosts.
  The nested quote is read as the full thread: earlier messages plus the latest
  target.
- **Preview first**: nothing is written into the compose body until you click
  **Insert**. Shorter, Detailed, Formal, Warmer, Regenerate, Undo and Copy all
  work on the preview or inserted draft.
- **Cloud or local**: bring your own key for a cloud provider, use a local CPU
  model offline, or switch between them.
- **No auto-send** and no mail-content logging.

## Providers

| Provider | Endpoint | Notes |
|---|---|---|
| OpenCode Go | `https://opencode.ai/inference/go/openai/v1` | Default: `hy4-flash`, alternative `deepseek-v4.1-flash`. Uses the Go session header and per-model reasoning effort. |
| OpenCode | `https://opencode.ai/inference/openai/v1` | Zen / pay-as-you-go key. Live model list with context and price. |
| OpenRouter | `https://openrouter.ai/api/v1` | One key for many models; searchable model list. |
| Custom endpoint | your URL | Any OpenAI-compatible endpoint; HTTPS for cloud, localhost for local servers. |
| Local CPU | Ollama `127.0.0.1:11434` | Offline fallback tested with `gemma3:4b` (4k context, CPU-only). |

Cloud is the default. Local CPU fallback runs only on network errors and timeouts,
never on a rejected key, rate limit, or provider error. Local CPU never falls
back to cloud.

## Install (Windows)

1. Download the latest release zip from [Releases](../../releases).
2. Extract it to a permanent folder, for example `C:\Users\<you>\Apps\compose-copilot-v2`.
3. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**,
   and select the folder containing `manifest.json`.
4. Setup opens automatically. Paste an OpenCode Go key, click **Test**, then
   **Save & use**.
5. Optional offline setup: double-click `setup-local.cmd` in the extracted folder,
   then in Setup open **Local CPU**, click **Check Ollama** and **Test**.

Full instructions: [`v2/START-HERE.md`](v2/START-HERE.md) and [`v2/SETUP.md`](v2/SETUP.md).

The release zip contains only runtime files, docs and the setup script. Keys stay
in Chrome's local extension storage and are never included in the repo or release.

## Privacy

- API keys and settings are stored in `chrome.storage.local` for this Chrome
  profile; they are not synced and never logged.
- Cloud providers receive the thread, your intent and the draft only when you
  click **Generate** (or a refinement chip).
- Local CPU keeps the mail on the machine.
- No analytics, no remote code, no auto-send.

## Repository layout

```
manifest.json, src/, icons/, test/   v1: local-only Gmail extension (frozen)
v2/                                  v2 1.0.0: cloud + Local CPU + Roundcube
  src/                               background, providers, Gmail + Roundcube shells
  options/                           setup page
  setup-local.cmd, setup/            Windows offline setup
  START-HERE.md, SETUP.md            install and troubleshooting
  scripts/package.ps1                release folder, zip and checksum
Demo/                                early local rewrite prototype
eval/                                fixture set, scoring, cloud/CPU lab results
V2_PLAN.md                           v2 design, review and release notes
V1_README.md                         original v1 README
```

## Development

Requires Node.js 22+ for the tests and Chrome 120+ for the extension.

```powershell
node v2/test/unit-smoke.mjs
node v2/test/background-smoke.mjs
powershell -ExecutionPolicy Bypass -File v2/scripts/package.ps1
```

The v2 package script runs the smoke tests, validates manifest references,
rejects test/secret files and writes a clean release folder, versioned zip and
SHA-256 checksum under `v2/dist/`.

The v1 test suite and the Gmail fixture live at the repository root and in `test/`.
Lab results and methodology are in [`eval/`](eval/).

## Roadmap

- **v3:** Local GPU provider for Ollama with GPU/VRAM checks, model presets,
  context and thinking controls, and a three-tier fallback (cloud → Local GPU →
  Local CPU).
- Generic webmail support for more Roundcube installations.
- Outlook and other webmail clients.

## License

MIT. See [`LICENSE`](LICENSE).
