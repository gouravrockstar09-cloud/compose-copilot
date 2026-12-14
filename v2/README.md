# Compose Copilot v2

Release **1.0.0**. A separate, cloud-capable evolution of the local Gmail compose
extension. v1 in the repo root stays frozen; v2 lives in `v2/` with its own
manifest, pinned extension ID, storage keys and package.

**Laptop install:** start with [`START-HERE.md`](START-HERE.md).

## What works

- Gmail reply and new-mail drafting with the same bar, chips, insertion, undo
  and signature handling as v1.
- Roundcube webmail (1.6 Elastic) reply and new-mail drafting with the same bar.
  The reply quote is read as the full thread: earlier messages plus the latest
  target.
- Drafts are previewed in the panel and **not inserted automatically**. Review,
  refine, then click **Insert**. Undo restores the original compose.
- Built-in providers:
  - **OpenCode Go** — `https://opencode.ai/inference/go/openai/v1`; default
    `hy4-flash`, alternative `deepseek-v4.1-flash`, sends the Go session header
    and model-specific reasoning effort.
  - **OpenCode Zen** — `https://opencode.ai/inference/openai/v1`
  - **OpenRouter** — `https://openrouter.ai/api/v1`
  - **Custom** — any OpenAI-compatible endpoint
  - **Local CPU** — Ollama, tested with Gemma 3 4B
- Live model lists, search, context/price display and manual model IDs.
- Active provider/model badge; Setup opens from the bar, the toolbar icon, or
  automatically on first install.
- Automatic Local CPU fallback on network errors and timeouts only.
- Conditional fact-check pass for cloud drafts that raise a warning.
- Local keys in `chrome.storage.local`; no sync, no logs, no auto-send.
- Pinned extension ID; settings survive reloads and in-place rebuilds.

## Not in 1.0 yet

- Generic webmail mode for other Roundcube installations.
- A separate Local GPU profile for `gpt-oss-64k`.
- Native mail clients.
- Automatic provider switching in any direction.

## Layout

```
v2/
  manifest.json          pinned key, MV3, Gmail + provider hosts
  setup-local.cmd        double-click Windows local-model setup
  setup/
    setup-local.ps1      install Ollama, allow origin, pull gemma3:4b, test
  src/
    background.js        provider dispatch, streaming, fallback, grounding
    config.js            provider defaults, limits, CPU reply-shape rule
    settings.js          local settings schema and status
    prompt.js            detailed draft / expand / ground / refine prompts
    context.js           thread formatting and truncation
    sanitize.js          cleanup, markdown stripping, sign-off
    content.js           Gmail shell UI, insertion, chips, undo
    roundcube-main.js    MAIN-world bridge for rcmail.editor insertion/undo
    roundcube.js         Roundcube shell UI and quote extraction
    providers/
      errors.js
      openai-compatible.js
      ollama.js
  options/               setup page
  test/                  Node smoke tests and a UI preview harness
  scripts/package.ps1    clean release folder, zip and checksum
  START-HERE.md          laptop install in one page
  SETUP.md               full setup and troubleshooting
  CHANGELOG.md
  README.md
```

## CPU profile

The offline profile is Gemma 3 4B with:

- full detailed prompt at `num_ctx 4096`
- `num_predict 350`, thinking off, `num_gpu 0`
- a reply-shape rule: answer the latest ask first, state confirmed dates
  explicitly, cover the intent, prose only, under 160 words
- no fact-check pass
- an appended sign-off if the model omits one

Lab results: 11/15 fixtures, and the 20-message Atlas thread passed at 116 words
with all required facts in ~24.7 s on a Ryzen 7 5800X. See
`../eval/cpu-long-results.md` and `../V2_PLAN.md`.

## Cloud profile

OpenCode Go with **Hy4 flash** (`hy4-flash`) is the default: 15/15 fixtures,
~2.6 s median total, 149-word long-thread draft, reasoning off. **DeepSeek V4.1
Flash 1017** also passed 15/15 but was about 2× slower and more concise. See
`../eval/cloud-results.md`.

## Roundcube webmail

The Roundcube adapter runs on Roundcube compose pages on academic `.ac.in`
hosts (`https://*.ac.in/*`). The portal login is untouched; the sparkle only
appears on a compose page.

On a reply, it reads the nested quoted thread and splits it into:

- **Earlier thread** — all previous quoted messages
- **Latest message** — the outer message being replied to

The latest message is sent last, so the model answers the right message. Insert
uses `rcmail.editor.replace()` at the signature; Undo restores the exact
original HTML or textarea value. HTML/TinyMCE and plain-text compose are both
supported. No cross-folder search is used, so the adapter cannot pull in
unrelated same-subject mail.

Limitations: this is tuned to the Roundcube 1.6 Elastic DOM. If Roundcube changes
the quote structure, the adapter falls back to the latest quoted message and
shows a warning. The compose must be a full page or popup; the default full-page
mode is tested.

Fixtures: `v2/test/roundcube-compose.html` (HTML) and
`v2/test/roundcube-plain.html` (plain text).

## Windows local-model setup

Double-click `v2/setup-local.cmd`. It installs Ollama if needed, sets
`OLLAMA_ORIGINS`, restarts Ollama, downloads `gemma3:4b` (about 3.3 GB) if
missing, and runs a CPU-only test. Then open the extension, go to **Local CPU**,
click **Check Ollama** and **Test**. Keep cloud active for automatic fallback,
or click **Use this provider** to draft offline on purpose.

The script logs to `%LOCALAPPDATA%\ComposeCopilot\setup.log`. It supports
`-NoInstall`, `-NoPull`, `-NoRestart`, `-SkipTest`, and `-Yes` for testing.

## Development

Run the Node smoke tests:

```powershell
node v2/test/unit-smoke.mjs
node v2/test/background-smoke.mjs
```

The background test mocks `chrome.storage`, provider SSE/NDJSON responses and
the port protocol, including a cloud → Local CPU fallback. A live background
smoke with the real key (after `.env` is filled) is:

```powershell
node v2/test/background-live.mjs --model hy4-flash
```

Preview the setup UI without loading the extension:

```powershell
node v2/test/serve.mjs
# open http://127.0.0.1:4173/test/options-preview.html
```

Then load `v2/` from `chrome://extensions` with Developer mode.

Cloud lab, after putting a test key in the gitignored root `.env`:

```powershell
node eval/cloud.mjs --model=hy4-flash
node eval/cloud.mjs --model=deepseek-v4.1-flash
# optional fact-check pass:
node eval/cloud.mjs --model=hy4-flash --ground=true
```

The runner reads `OPENCODE_API_KEY` from `.env` or the environment, sends
`x-opencode-session` to the Go endpoint, and never prints the key.

## Packaging

```powershell
powershell -ExecutionPolicy Bypass -File v2/scripts/package.ps1
```

The script runs the smoke tests, copies only runtime files, validates every
manifest reference, rejects test/build/secret files, checks JavaScript syntax,
and writes:

- `v2/dist/compose-copilot-v2/` — the clean folder to copy to the laptop.
- `v2/dist/compose-copilot-v2-1.0.0.zip` — versioned release zip.
- `v2/dist/compose-copilot-v2.zip` — stable-name copy of the same zip.
- `v2/dist/SHA256SUMS.txt` — checksum for the versioned zip.

The zip contains the manifest, `START-HERE.md`, `SETUP.md`, `README.md`,
`CHANGELOG.md`, `setup-local.cmd`, `setup/`, `src/`, `options/` and `icons/`.
Dev tests, fixtures, eval data and packaging scripts are excluded.
