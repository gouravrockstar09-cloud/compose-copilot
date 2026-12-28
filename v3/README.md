# Compose Copilot v3

Release **3.2.1**. v3 is a drop-in upgrade for v2: it keeps the same pinned
extension ID and the same `cc2_settings` storage key, so existing keys and
preferences survive an in-place upgrade.

**Laptop install:** start with [`START-HERE.md`](START-HERE.md). Full details are
in [`SETUP.md`](SETUP.md).

## What works

- **Gmail** reply and new-mail drafting with the inline sparkle, panel, chips,
  insertion, undo and signature handling.
- **Outlook Web** (`outlook.cloud.microsoft`, `outlook.office.com`,
  `outlook.office365.com`, `outlook.live.com`, `outlook.com`) via **Draft on this
  page**: dedicated compose detection for docked/inline/popout composers,
  `To`/`Cc`/`Bcc` exclusion, reading-pane thread extraction with chronological
  ordering, and `#appendonsend` / `#divRplyFwdMsg` quote boundaries.
- **Roundcube webmail** (1.6 Elastic) reply and new-mail drafting on built-in
  `.ac.in` hosts, plus **any HTTPS Roundcube host** you enable from the toolbar
  popup (per-site permission).
- **Generic webmail** via **Draft on this page** in the toolbar popup: automatic
  compose-box and thread detection on webmail pages, with no text-selection
  workflow. After one toolbar click on a site, the sparkle and panel behave like
  the built-in adapters.
- **Preview first:** drafts stay in the panel until you click **Insert**; nothing
  is auto-inserted or auto-sent. Undo restores the original compose. Editing the
  rough-context box after a draft flags the change; press Enter or **Regenerate**
  to rebuild from the edited context (also replaces an inserted draft).
- **Writing style:** custom instructions (up to 1,500 characters), a separate
  preferred sign-off (up to 60 characters), and optional **Your name / email in
  threads** so your own sent follow-ups are not treated as incoming mail. Sent to
  the active provider only when you draft; the cloud note appears in Setup only
  when a cloud provider is active.
- **Draft variants on demand:** **More options** adds two alternatives (total 3)
  with Option tabs. Available on cloud and Local GPU; disabled on Local CPU.
- **Subject suggestion:** the **Subject** chip appears only for blank subject
  fields on a new compose. It never auto-inserts; click **Insert subject**.
- **Retry** for failed drafts, subject requests, variants and rewrites; Enter
  generates, Esc stops/closes, Alt+Enter inserts when a draft is ready.
- **Backup and diagnostics:** export/import settings without API keys; copy a
  diagnostics report with no keys, mail text or custom-instruction content.
- **One-click problem reports:** **Report** in a panel, **Report issue** in the
  no-compose notice, or **Report a problem on this page** in the popup opens a
  prefilled GitHub issue draft with adapter/detection/DOM/trace evidence. The
  report contains no keys, mail text, drafts, subjects, sender/recipient
  details or settings content. Review it on GitHub before clicking Submit.
- **Sites card** in Setup showing built-in adapters and enabled Roundcube sites.
- Built-in providers:
  - **OpenCode Go**: `https://opencode.ai/inference/go/openai/v1`; default
    `hy4-flash`, alternative `deepseek-v4.1-flash`; sends the Go session header
    and model-specific reasoning effort.
  - **OpenCode Zen**: `https://opencode.ai/inference/openai/v1`
  - **OpenRouter**: `https://openrouter.ai/api/v1`
  - **Custom**: any OpenAI-compatible endpoint (HTTPS for cloud, localhost for
    local servers)
  - **Local GPU**: full-quality local drafting via Ollama with GPU offload,
    context and thinking controls, and GPU split / tok/s test results.
  - **Local CPU**: offline fallback tested with Gemma 3 4B.
- **Three-tier fallback:** cloud network/timeout failure tries Local GPU, then
  Local CPU; a Local GPU failure also falls back to Local CPU. Local models never
  fall back to cloud. Local GPU/CPU base URLs must be localhost.
- Live model lists, search, context/price display, manual model IDs, `/api/show`
  metadata, cached fact-check pass on warnings, local keys in
  `chrome.storage.local`, no sync, no telemetry, no auto-send.

## Toolbar popup

Clicking the Compose Copilot toolbar icon opens a small popup with:

- **Draft on this page**: injects the generic adapter into the current tab
  (requires `activeTab`; browser-internal pages and the Web Store are rejected).
- **Enable Roundcube on this site** / **Disable Roundcube on this site**: asks
  for permission for the exact HTTPS origin and registers the Roundcube adapter
  for `https://<host>/*_task=mail*`, or removes the adapter and permission.
- **Open Setup**.

The popup shows the current hostname and active provider/model. It never shows
keys.

## Outlook Web

Click the toolbar icon and choose **Draft on this page** on an Outlook Web tab.
The Outlook profile recognizes the current Microsoft 365 URL
(`outlook.cloud.microsoft`) and older Outlook hosts, and attaches the sparkle to
the visible message body. It excludes the recipient editors (`To`, `Cc`, `Bcc`)
and hidden/minimized drafts, reads the reading-pane messages in chronological
order, and stops insertion before `#appendonsend` / `#divRplyFwdMsg` and any
detected signature. Localized UI is handled by structural fallbacks when the
English aria-labels are not present.

Fixtures: `v3/test/outlook-web.html` (reply, new, localized, quote-only).

## Generic webmail (best effort)

- Works in the top frame only; cross-origin iframe editors are not supported.
- Site profiles for Outlook Web, Proton Mail, Fastmail, Zoho Mail and Yahoo Mail
  supplement generic scoring for common editors (contenteditable, ProseMirror,
  Lexical, CKEditor, TinyMCE, textareas).
- Reads the compose editor and bounded thread/message regions; if no thread is
  found, drafts a new email from your instruction. No page-wide scraping and no
  selection dependency.
- Shadow-DOM editors and exotic rich editors may not be detected or inserted
  into; a clear message is shown. **Insert** is disabled if no safe target is
  found.
- If no compose box exists, the page shows an unobtrusive notice:
  "Compose box not found. Open a reply or new message, then click Compose Copilot
  again." Nothing is injected into the page besides that notice.

Fixtures: `v3/test/generic-textarea.html`, `v3/test/generic-contenteditable.html`,
`v3/test/generic-no-compose.html` and `v3/test/generic-live.html`.

## Any-host Roundcube

Built-in content scripts still cover `https://*.ac.in/*_task=mail*`. For any other
HTTPS host:

1. Open the webmail site and click the Compose Copilot toolbar icon.
2. Click **Enable Roundcube on this site** and allow the site permission prompt.
3. The adapter is registered and injected into the current tab immediately.
4. **Disable Roundcube on this site** (popup) or **Remove** (Setup, Sites card)
   unregisters the adapter and revokes the origin permission. Already-injected UI
   disappears on the next reload.

The stored site list lives in `chrome.storage.local` under `cc3_roundcube_sites`
and is pruned automatically if permission is revoked externally.

## Roundcube behavior

On a reply, the built-in adapter reads the nested quoted thread and splits it
into **Earlier thread** and **Latest message**. Insert uses
`rcmail.editor.replace()` at the signature; Undo restores the exact original HTML
or textarea value. HTML/TinyMCE and plain-text compose are supported. No
cross-folder search is used.

Fixtures: `v3/test/roundcube-compose.html` and
`v3/test/roundcube-plain.html` (both support `?new=1`).

## Layout

```
v3/
  manifest.json          pinned key, MV3, Gmail + Roundcube + provider hosts
  setup-gpu.cmd          double-click Windows GPU setup
  setup-local.cmd        double-click Windows Local CPU setup
  setup/
    setup-gpu.ps1        detect GPU, configure Ollama, pull model, test GPU
    setup-local.ps1      install Ollama, allow origin, pull gemma3:4b, test
  popup/
    popup.html           toolbar popup
    popup.js             activeTab injection, Roundcube site toggle, report
    popup.css
  report/
    report.html          local report review/download fallback
    report.js            copy/download/open GitHub issue
    report.css
  src/
    background.js        provider dispatch, streaming, fallback, sites, subject
    config.js            provider defaults, limits, thinking defaults
    settings.js          settings schema, status, export/import
    prompt.js            draft / expand / ground / refine / subject prompts
    context.js           thread formatting and truncation
    sanitize.js          cleanup, markdown stripping, sign-off, subject
    content.js           Gmail shell UI (variants, subject, retry, shortcuts)
    roundcube-main.js    MAIN-world bridge for rcmail.editor
    roundcube.js         Roundcube shell UI and quote extraction
    generic.js           generic webmail + dedicated Outlook profile adapter
    diag.js              in-page diagnostics, DOM blueprint and event trace
    collect-report.js    popup activeTab report collector
    report.js            report sanitization and GitHub ticket/URL builder
    providers/
      errors.js
      openai-compatible.js
      ollama.js          GPU/CPU params, /api/show, /api/ps, test stats
  options/               setup page (Writing style, Sites, Backup, Diagnostics)
  test/                  Node smoke tests, fixtures and preview harnesses
  scripts/package.ps1    clean release folder, zip and checksum
  START-HERE.md          laptop install in one page
  SETUP.md               full setup and troubleshooting
  CHANGELOG.md
  README.md
```

## Local GPU profile

Default for a 16 GB NVIDIA GPU:

| Setting | Value |
|---|---|
| Model | `gemma4:12b-it-qat` (Q4_0, 7.2 GB download) |
| Context | 65,536 |
| Thinking | off |
| Output cap | 1,500 tokens |
| Context budget | 12,000 tokens (same full prompt as cloud) |
| Grounding | on warnings |
| GPU VRAM | ~7.8 GB at 64k, 100% GPU |

Lab result: **14/15** fixtures on both 32k and 64k (the one miss is literal
wording), median 1.4 s per warm draft, ~54 tok/s. See
[`../eval/gpu-results.md`](../eval/gpu-results.md).

Speed alternative: **`gpt-oss:20b`**, context 32,768, thinking low (~118 tok/s,
12.8 GB VRAM). `qwen3.5:9b-q8_0` scored 11/15 and is not recommended.
`qwen3.8:27b` and `gemma4:26b` do not fit in 16 GB.

The GPU path sends `num_ctx`, `num_predict`, `think`, `temperature 0.3` and
`top_p 0.9`; it does not send `num_gpu`, letting Ollama offload all layers.
`Test` reports the GPU percentage from `/api/ps` and warns if the model spills
to CPU.

## CPU and cloud profiles

- **Local CPU:** Gemma 3 4B, `num_ctx 4096`, `num_predict 350`, thinking off,
  `num_gpu 0`, reply-shape rule, no fact-check pass, appended sign-off if
  missing. Lab result: 11/15 fixtures; a 20-message thread passed at 116 words
  in ~24.7 s on a Ryzen 7 5800X. Variants are disabled on Local CPU.
- **Cloud:** OpenCode Go with `hy4-flash` is the default (15/15 fixtures, ~2.6 s
  median). DeepSeek V4.1 Flash 1017 also passed 15/15. See
  [`../eval/cloud-results.md`](../eval/cloud-results.md).

## Windows setup

**Local GPU:** double-click `setup-gpu.cmd`. It detects NVIDIA GPU/VRAM, sets
`OLLAMA_ORIGINS` to this extension's pinned origin, `OLLAMA_KV_CACHE_TYPE=q8_0`,
`OLLAMA_FLASH_ATTENTION=1`, `OLLAMA_NUM_PARALLEL=1`,
`OLLAMA_MAX_LOADED_MODELS=1`, restarts Ollama, pulls the tier model
(`gemma4:12b-it-qat` at 65k for 16 GB), and prints tok/s and GPU split. Then open
Setup -> **Local GPU** -> **Check Ollama** -> pick the model -> **Test** -> **Use
this provider** (or keep cloud active for automatic fallback).

**Local CPU:** double-click `setup-local.cmd`. It installs Ollama if needed, sets
`OLLAMA_ORIGINS` to the extension's pinned origin, restarts Ollama, downloads
`gemma3:4b` if missing, and runs a CPU-only test. Then open Setup -> **Local CPU**
-> **Check Ollama** -> **Test**.

Both scripts log under `%LOCALAPPDATA%\ComposeCopilot\`. They support
`-NoInstall`, `-NoPull`, `-NoRestart`, `-SkipTest`, and `-Yes`; the GPU script
also supports `-Model` and `-Context`.

## Development

Run the Node smoke tests:

```powershell
node v3/test/unit-smoke.mjs
node v3/test/background-smoke.mjs
```

The background smoke tests mock cloud SSE, Ollama GPU/CPU NDJSON, `/api/show`,
`/api/ps`, permissions/scripting registration, subject fallback, sanitization,
sites add/remove/prune, export/import and diagnostics.

Preview UIs and fixtures without loading the extension:

```powershell
node v3/test/serve.mjs
# open http://127.0.0.1:4173/test/options-preview.html
#      http://127.0.0.1:4173/test/popup-preview.html
#      http://127.0.0.1:4173/test/generic-textarea.html
#      http://127.0.0.1:4173/test/generic-contenteditable.html
```

Run a GPU model bake-off:

```powershell
node eval/gpu.mjs --model=gemma4:12b-it-qat --ctx=65536 --think=off --label=gemma-64k
```

Then load `v3/` from `chrome://extensions` with Developer mode.

## Security

See [`../SECURITY.md`](../SECURITY.md) for the storage, data-flow, key-handling
and reporting model. In short: keys stay in `chrome.storage.local`; content
scripts never receive them; cloud providers receive mail text only when you
click Generate; Local GPU and Local CPU keep it on the machine; generic mode is
injected only by an explicit toolbar click; no telemetry and no auto-send.

## Packaging

```powershell
powershell -ExecutionPolicy Bypass -File v3/scripts/package.ps1
```

The script runs the smoke tests, copies only runtime files (including `popup/`),
validates each manifest reference, rejects test/build/secret files, checks
JavaScript syntax, and writes:

- `v3/dist/compose-copilot-v3/` - clean folder.
- `v3/dist/compose-copilot-v3-3.2.1.zip` - versioned zip.
- `v3/dist/compose-copilot-v3.zip` - stable-name copy.
- `v3/dist/SHA256SUMS.txt` - checksum.

Dev tests, fixtures, eval data and packaging scripts are excluded.
