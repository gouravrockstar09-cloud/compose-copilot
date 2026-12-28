# Changelog

## 3.2.1 — 2026-12-28

- **Edited rough context now updates drafts:** editing the intent box after a
  draft exists marks the draft as context-changed, invalidates stale variants and
  subject suggestions, highlights **Regenerate**, and Enter/Regenerate rebuilds
  from the current text (replacing an inserted draft). More options and Subject
  now read the current intent instead of the last generated intent. Applied to
  Gmail, generic/Outlook Web and Roundcube shells.
- **Self-sent follow-up awareness:** thread extraction detects messages sent by
  the account owner using the mail page identity (Gmail account label,
  Outlook/Roundcube account/signature) plus optional Setup identity fields, and
  preserves `self` flags through truncation/formatting. When the latest message
  is your own sent mail, the prompt switches to follow-up mode (do not reply to
  or greet yourself; write the next outgoing follow-up) for cloud and Local CPU.
  Generic thread extraction also orders by timestamp when available.
- **Identity settings:** Writing style adds optional **Your name in threads** and
  **Your email in threads** (local only, max 80/120 chars), included in
  export/import; diagnostics reports only an `ownerIdentitySet` boolean.

## 3.2.0 — 2026-12-15

Outlook Web support and one-click problem reports.

- **Dedicated Outlook Web adapter:** `outlook.cloud.microsoft` (the new primary
  Microsoft 365 Outlook URL) plus `outlook.office.com`, `outlook.office365.com`,
  `outlook.live.com`, `outlook.com` and `outlook.office365.us`. Popup injection
  auto-selects the Outlook profile, with structural fallbacks for localized UI.
- **Outlook compose detection:** `[contenteditable][role="textbox"]` message body,
  subject `aria-label`/placeholder variants, recipient-field exclusion for
  `To`/`Cc`/`Bcc`, docked compose roots, inline replies and pop-out compose
  windows. Hidden/minimized editors are rejected and listed in diagnostics.
- **Outlook thread reading:** reads reading-pane `[role="document"]` messages,
  skips the message list, orders messages oldest -> newest using timestamps, and
  falls back to the `#appendonsend` / `#divRplyFwdMsg` quoted block inside the
  editor. Draft-insertion stops before the quote/signature boundary.
- **One-click report issue:** every panel has a small **Report** link; the
  no-compose notice has **Report issue** / **Dismiss**; the toolbar popup has
  **Report a problem on this page**. Clicking report collects adapter
  diagnostics in memory and opens a prefilled GitHub issue draft, with a local
  report page fallback if the URL is too large.
- **Report diagnostics:** adapter/profile, browser/OS, extension version,
  provider/model flags, site host and route flags, frame info, candidate
  elements with scores/rejection reasons, thread/session metadata, a sanitized
  structural DOM outline, and a short event trace. No API keys, email text,
  drafts, subjects, sender/recipient details, input values, prompts, custom
  instructions or settings content are collected. The final report is redacted
  again in the background; hostname can be removed from the GitHub draft before
  submission.
- Added `src/report.js` (pure sanitization and issue/ticket builder),
  `src/diag.js` (in-page diagnostics/blueprint collector),
  `src/collect-report.js` (popup activeTab collector), and the `report/` page.
- Added Outlook Web, report-flow, popup-report and report-page fixture/browser
  tests. Versioned package: `compose-copilot-v3-3.2.0.zip`.

## 3.1.0 — 2026-12-15

Generic webmail, any-host Roundcube, writing style, variants, subject
suggestions and limited UX polish. Drop-in upgrade: same pinned extension ID and
`cc2_settings` storage key.

- **Toolbar popup:** **Draft on this page**, **Enable/Disable Roundcube on this
  site**, **Open Setup**, current hostname and active provider/model. Adds
  `activeTab` and `scripting` permissions; the `action` popup replaces the old
  open-options click handler. `onInstalled` still opens Setup on first install.
- **Generic webmail adapter (`src/generic.js`):** injected only by an explicit
  popup click on the active tab. Automatically detects compose editors and
  thread messages (external message nodes, editor quote, or bounded thread
  container), supports textarea and contenteditable insertion/undo, and drafts a
  new email when no thread is present. Site profiles for Outlook Web, Proton
  Mail, Fastmail, Zoho Mail and Yahoo Mail supplement generic scoring. No
  selection workflow; no full-page scraping; top frame only. If no compose box
  is found, a short notice appears and no sparkle/panel is shown.
- **Any-host Roundcube:** enable per exact HTTPS origin from the popup
  (optional host permission). Background stores `cc3_roundcube_sites`,
  registers `src/roundcube-main.js` (MAIN) and `src/roundcube.js` for
  `https://<host>/*_task=mail*`, injects into the current tab immediately, and
  re-registers stored sites on startup/install. Disable/Remove unregisters
  scripts and removes the origin permission; stale entries are pruned. Built-in
  `.ac.in` matching remains. Added idempotency guards to both Roundcube scripts.
- **Writing style:** custom instructions (max 1,500 chars) and preferred
  sign-off (max 60 chars, single line) stored in `cc2_settings`. Appended to
  draft/expand prompts as lower-priority style preferences; never included in
  grounding or subject prompts. Sign-off appends only when missing. Options card
  shows the cloud-sent note only for cloud providers; local providers show a
  neutral local line.
- **Draft variants:** **More options** adds two alternatives (total 3) on
  demand via `payload.variant`; Option tabs switch preview, replace an inserted
  draft, and keep Undo restoring the original compose. Disabled with tooltip on
  Local CPU (`status.supportsVariants`).
- **Subject suggestion:** new `subject` runtime message with provider fallback
  and small output cap; sanitized to a single line (strips `Subject:`/`Re:`,
  quotes/markdown, caps at 12 words/100 chars). **Subject** chip appears only on
  blank subject fields for new compose; manual **Insert subject** only.
- **Backup and diagnostics:** export settings JSON without any API keys; import
  validates schema/URLs/lengths atomically and ignores key fields so existing
  keys stay; diagnostics reports version, provider/model, flags, local Ollama
  status and site count with no keys, mail or instruction text.
- **Sites card** in Setup lists built-ins and enabled Roundcube sites with
  Remove.
- **Retry and keyboard/focus:** Retry button for draft, rewrite, variant and
  subject errors; Enter generates, Esc stops or closes, Alt+Enter inserts,
  focus moves to the intent box and returns safely on close.
- Fixtures/tests: Gmail, Roundcube HTML/plain, generic textarea/contenteditable,
  no-compose, popup preview and options preview exercised in browser tests;
  unit and background smoke tests cover prompts, sign-off, subject, variants,
  sites, export/import and diagnostics.

Known limits in 3.1.0:

- Generic webmail detection is best effort; cross-origin iframes,
  shadow-DOM editors and exotic rich editors may not be detected or inserted
  into.
- Any-host Roundcube registration requires Chrome 120+ and an explicit site
  permission grant.
- Local CPU still does not support draft variants.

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
