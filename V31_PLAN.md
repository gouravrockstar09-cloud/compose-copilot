# Compose Copilot v3.1 — Upgrade Plan

Date: 2026-12-15
Status: **Implemented and released as v3.1.0** (drop-in upgrade from v3.0.1;
same pinned extension ID and `cc2_settings` storage key)
Scope: generic webmail + any-host Roundcube, custom instructions + draft variants
+ subject suggestion, and a limited UX polish pass.

---

## 1. Locked decisions

| # | Decision |
|---|---|
| 1 | Toolbar icon opens a small popup: **Draft on this page**, **Enable Roundcube on this site** (or Disable), **Open Setup**. |
| 2 | Generic webmail is **automatic compose/thread detection**, same as Gmail/Roundcube. **No text-selection workflow.** Browser security still requires one toolbar click on non-built-in sites; after that the sparkle/bar behaves like the built-in adapters. |
| 3 | Draft variants are **on demand** via a **More options** button (adds 2 alternatives, total 3). Disabled on Local CPU. |
| 4 | Subject suggestion is shown only for **blank subject fields** (new compose), never on replies with `Re:`/`Fwd:`. |
| 5 | Custom instructions include a separate optional **Preferred sign-off** field. The cloud-sent note appears **only when the active provider is cloud**; when Local GPU or Local CPU is active, no cloud warning is shown. |
| 6 | UX polish is limited to: export/import settings (no keys), Sites card, Diagnostics, Retry button, and panel keyboard/focus shortcuts. Nothing else. |

Non-goals: selection-based generic mode, auto-send, Gmail API/OAuth, mobile,
store listing, changes to v1 or v2, additional providers, generic mode inside
cross-origin iframes, offline translation/summaries.

---

## 2. Workstream A — Toolbar popup and permissions

### 2.1 Manifest changes

- `permissions`: add `"activeTab"` and `"scripting"` (keep `"storage"`).
- `action`: add `"default_popup": "popup/popup.html"`; keep title and icons.
- `host_permissions`: unchanged (Gmail, OpenCode, OpenRouter, localhost Ollama).
- `optional_host_permissions`: unchanged (`https://*/*`, localhost/127.0.0.1).
- Remove the `chrome.action.onClicked` → open options listener; popup replaces it.
- `onInstalled` still opens Setup on first install.

### 2.2 Popup (`popup/popup.html`, `popup/popup.js`, `popup/popup.css`)

- Header: Compose Copilot v3 + active provider/model summary (from background
  `status`; no keys).
- Current site line: hostname only, obtained via activeTab + `chrome.tabs.query`.
- Contextual actions:
  - **Draft on this page** for generic mode. Disabled on `chrome://`,
    `chrome-extension://`, Web Store and non-injectable pages with a clear message.
  - **Enable Roundcube on this site** when the current origin is HTTPS and not
    already a built-in Roundcube host. If already enabled: **Disable on this site**.
    Optional auto-detection hint: URL contains `_task=mail` or visible heuristic
    markers (`#composebody`, `#composebodycontainer`, `#tinymce`); manual button
    remains available regardless.
  - **Open Setup** button.
- Site state read via background message (`sites.list`), status via `status`.
- All DOM text set with `textContent`; no untrusted HTML injection.
- Popup files included in release packaging (`popup/` allowed directory).

### 2.3 Generic injection flow

1. User clicks **Draft on this page**.
2. Popup checks tab is injectable and calls
   `chrome.scripting.executeScript({ target: { tabId }, files: ["src/generic.js"] })`
   using the activeTab grant.
3. If `generic.js` is already present, it focuses/opens the panel instead of
   injecting duplicates (global guard + message/event).
4. On success popup closes; generic adapter attaches the sparkle/bar to the
   detected compose editor and opens the panel.
5. If no compose is found: popup closes and an unobtrusive inline notice appears
   on the page or in the injected layer: “Compose box not found. Open a reply or
   new message, then click Compose Copilot again.” No page-wide scraping.

---

## 3. Workstream B — Generic webmail adapter (`src/generic.js`)

### 3.1 Goals

- Work on any webmail page without text selection.
- Same UX as current adapters: sparkle on compose → panel with intent, Generate,
  preview, Insert, Undo, Copy, tone/length chips, variants and subject (when a
  blank subject field exists).
- Read the current thread automatically from the page, and draft a new email
  when no thread is present.

### 3.2 Compose editor detection

Run a scoring scan over visible editable elements:

- Candidate selectors (priority order):
  - `[contenteditable="true"][role="textbox"]`
  - `[contenteditable="true"][aria-label*="Message" i]`,
    `[contenteditable="true"][aria-label*="Body" i]`
  - `.ProseMirror[contenteditable="true"]`, `[data-lexical-editor="true"]`
  - `.cke_editable`, `.tox-tinymce [contenteditable="true"]`, `[contenteditable="true"]`
  - `textarea[aria-label*="Message" i]`, `textarea[name*="body" i]`,
    `textarea[placeholder*="Message" i]`, `textarea`
- Score bonuses: inside `[role="dialog"]` or compose region; near Send button;
  near Subject input; large visible area; aria-label containing Message/Body;
  not a search box; not hidden/disabled/readOnly.
- Site profiles: optional selector overrides for Outlook Web, Proton Mail,
  Fastmail, Zoho Mail, Yahoo Mail; unknown sites use generic scoring.
- Exclude Gmail and built-in Roundcube pages (built-in adapters handle those).
- Re-scan via `MutationObserver` (debounced) for SPA navigation/new compose; remove
  the attached UI when the editor disappears. Multiple compose windows: attach
  one sparkle per editor, like Gmail.

### 3.3 Thread context extraction

- Find message nodes with heuristics:
  - Common patterns: `[role="article"]`, `[role="listitem"]`,
    `[data-message-id]`, `article`, `[data-testid*="message" i]`,
    `[class*="message" i]`/`[class*="email" i]` blocks that contain message-like
    content, plus site-profile selectors.
  - Extract per-message sender/date from header-like elements (`time`,
    `[class*="sender" i]`, `[class*="from" i]`, `[aria-label*="from" i]`) and body
    from body/content containers; fall back to visible text of the message node.
  - Exclude the compose editor, toolbars, buttons, attachments metadata, and
    signature blocks.
  - Order messages oldest → newest so the latest target is last (same contract
    as Gmail/Roundcube).
  - Cap context to the existing cloud/GPU/CPU context budgets in background; the
    adapter sends message objects with `from`, `date`, `text`.
- If no message nodes are found:
  - Look inside a bounded thread/main container around the compose for visible
    conversation text, excluding compose/toolbar/signature. Use only if it looks
    like mail (reasonable length); never read the whole document.
  - Otherwise treat as **new email** (empty messages) and draft from intent.
- Detect existing draft in compose:
  - Read editable text before quote/signature; pass as `draftSoFar` so the model
    continues an existing draft. Ignore placeholder text and empty paragraphs.
- Quote/signature detection inside contenteditable:
  - Signatures: `[class*="signature" i]`, `[data-signature]`, `#signature`,
    `[aria-label*="signature" i]`.
  - Quotes: `blockquote`, `[class*="quote" i]`, `[class*="gmail_quote" i]`,
    `[class*="proton" i]`/site-specific selectors.
  - Used to choose insertion point and exclude from draft-so-far.

### 3.4 Insertion and Undo

- **Textarea**:
  - Insert at caret/selection if present; otherwise at start of empty value; if
    existing draft, insert at end of draft text. For reply quote text, insert
    before a detected `-- ` signature or `On … wrote:` line.
  - Splice value, dispatch `input` and `change`, preserve focus.
  - Store original value + selection for exact Undo.
- **Contenteditable**:
  - Prefer `document.execCommand("insertText", false, text)` at the insertion
    range so editors receive native `beforeinput`/`input` and autosave.
  - If execCommand fails or produces no change: fallback to Range +
    `document.createTextNode(text)` (plain text only, never HTML), dispatch
    `InputEvent("input", { inputType: "insertText" })`.
  - In editors with a dedicated paragraph model (ProseMirror/Lexical), handle
    line breaks as separate insertText/insertParagraph operations like Gmail.
  - Store original HTML + selection; Undo restores original content, dispatches
    input, and handles editors that re-render.
- Insert is always manual; no auto-insert; Undo only active before user edits.
- Insert button disabled when no compose target is currently editable/found.

### 3.5 Subject detection

- Find a blank subject input near the selected compose:
  `input[name*="subject" i]`, `input[aria-label*="Subject" i]`,
  `input[placeholder*="Subject" i]`, or site-profile selector.
- Only expose subject suggestion when the field exists, is visible, and is empty.
- Insert sets the value via property and dispatches `input`/`change`.

### 3.6 UI and state

- Standalone classic content script (not a module) with the same closed shadow
  DOM panel/CSS/markup patterns as `content.js`/`roundcube.js`.
- Uses `chrome.runtime.connect` and messages to background; never reads settings
  or keys directly; relies on `status` for provider/config badge.
- Capabilities: Generate (reply/new), preview, Insert, Undo, Copy, Shorter,
  Detailed, Formal, Warmer, Regenerate, custom instructions from background,
  variants on demand, blank-subject suggestion, Retry, keyboard shortcuts.
- Limitations documented in README/SECURITY:
  - Top frame only; cross-origin iframe editors unsupported.
  - Shadow-DOM editors and exotic rich editors may not be detected or inserted
    into; clear message shown.
  - Generic mode is best-effort; no selection fallback.

---

## 4. Workstream C — Any-host Roundcube

### 4.1 Storage and registration

- Keep built-in manifest content scripts for existing `.ac.in` Roundcube pages.
- New storage key `cc3_roundcube_sites`: array of HTTPS origins, e.g.
  `["https://webmail.example.org"]`. Managed by background only.
- Background functions:
  - `listRoundcubeSites()` — returns sites from storage that still have
    permission; prunes stale entries.
  - `addRoundcubeSite(origin, tabId)` — validates `https://` origin (no path,
    no wildcard), checks `chrome.permissions.contains({ origins: ["origin/*"] })`,
    stores origin, registers scripts, injects into the active tab.
  - `removeRoundcubeSite(origin)` — unregisters scripts, removes from storage,
    calls `chrome.permissions.remove({ origins: ["origin/*"] })`.
  - `ensureRoundcubeSites()` — called on startup/installed and before listing;
    re-registers any stored site whose permission is still granted.
- Registration details:
  - Script IDs deterministic and Chrome-safe, e.g.
    `cc3-rc-main-<sanitized-host>` and `cc3-rc-shell-<sanitized-host>`.
  - `matches`: `https://<host>/*_task=mail*`.
  - MAIN world entry: `src/roundcube-main.js`, `world: "MAIN"`, `allFrames: true`,
    `runAt: "document_idle"`.
  - Isolated shell: `src/roundcube.js`, `allFrames: true`, `runAt: "document_idle"`.
  - On add, also inject both files immediately into the current tab
    (`chrome.scripting.executeScript`, allFrames) so no reload is needed;
    idempotent guards in both scripts prevent duplicate UI/bridge.
  - Check Chrome registration API availability (Chrome 120+ supports it); if
    unavailable, show an error and keep permission only if registration succeeds;
    rollback on failure.

### 4.2 Popup flows

- **Enable Roundcube on this site**:
  - Called directly from click handler (user gesture required):
    `chrome.permissions.request({ origins: [`${origin}/*`] })`.
  - On grant → background `sites.addRoundcube` with origin + tabId.
  - On deny → status message in popup; nothing stored.
  - If origin already enabled → button becomes **Disable on this site**.
- **Disable** → background `sites.removeRoundcube`; existing already-injected
  UI remains until the tab reloads (documented in popup/status).
- Non-HTTPS or browser-internal pages: button hidden/disabled.

### 4.3 Options Sites card

- Shows built-in **Gmail** (enabled), built-in **Roundcube** (`.ac.in` hosts),
  and user-enabled Roundcube origins with **Remove** buttons.
- Remove calls background remove; refreshes list.
- No manual hostname entry required (popup is the entry point).

---

## 5. Workstream D — Custom instructions and preferred sign-off

### 5.1 Settings

Add to `DEFAULT_SETTINGS` (same `cc2_settings` key, merged with defaults for
existing users):

```
customInstructions: ""     // trimmed, max 1500 chars
signoff: ""                // trimmed single line, max 60 chars; empty = default "Best,"
```

- `mergeSettings` normalizes: trim, strip CR/LF for signoff, cap lengths.
- Stored in `chrome.storage.local`; included in export (not keys); included in
  import (validated).

### 5.2 Prompt integration

- `buildDraftMessages` and `buildExpandMessages` accept `customInstructions` and
  `signoff`.
- Append a `USER STYLE PREFERENCES` block to the system prompt:
  - Explicitly lower priority than facts/no-invention rules and than the
    one-line intent and chip instruction.
  - Custom instructions are style/length/role preferences, not permission to
    invent facts or ignore safety.
  - Sign-off rule: if `signoff` set, “End the email with exactly: <signoff>”;
    otherwise keep existing default `Best,` behavior.
- Grounding/fact-check prompt and refine chips do not receive custom instructions
  (ground stays factual; chips operate on the existing draft; drafts already
  reflect preferences from generation/expansion).
- Subject prompt does not receive full custom instructions; subject stays
  concise and factual.
- `cleanText`/`ensureSignoff` updated:
  - `ensureSignoff(text, signoff)` recognizes common sign-offs and the configured
    sign-off (case-insensitive, optional trailing comma/period).
  - If missing, appends `\n\n${signoff || "Best,"}`.
  - `cleanText` in background passes `settings.signoff` for draft, expand, refine;
    groundDraft also respects configured signoff.
- Prompt tests verify:
  - Instructions appear only as preferences, not as thread data.
  - Empty instructions produce unchanged prompts/output.
  - Custom signoff accepted and appended only when missing.
  - Length caps enforced.

### 5.3 Options UI — Writing style card

- Textarea **Custom instructions** with character counter (`0 / 1500`), placeholder
  examples (“I’m a video editor… keep replies under 120 words… never promise
  discounts”).
- Input **Preferred sign-off** (max 60), placeholder `Best,`.
- Helper note:
  - Active provider cloud: “Custom instructions are included in the prompt sent
    to your cloud provider when you draft.”
  - Active provider Local GPU or Local CPU: **no cloud warning**; show only a
    neutral local line such as “Stored locally and used on this machine.”
  - The note is dynamic and updates in `renderActive()` when the active provider
    changes; it does not appear as a warning in local mode.
- Saves with existing Save/Use flow; no separate save button needed.
- Include in import/export validation.

---

## 6. Workstream E — Draft variants (on demand)

### 6.1 Behavior

- Initial **Generate** behavior unchanged: one draft.
- **More options** button appears in the panel once a draft exists:
  - Enabled for cloud and Local GPU.
  - Disabled with tooltip for Local CPU (`publicStatus` exposes provider id /
    `supportsVariants` flag; content scripts must not guess).
  - Clicking generates two more alternatives sequentially: option 2 then option 3
    (total 3), using the same context, intent, custom instructions, and signoff.
  - During generation: status “Writing option 2 of 3…” / “Writing option 3 of 3…”;
    existing options stay available; Stop cancels remaining generation.
  - If one variant fails: keep successful options, show error, allow **Retry** to
    retry the failed option; do not discard existing options.
  - After 3 options, **More options** hides or becomes disabled (“3 options ready”).

### 6.2 Background protocol

- Reuse existing `draft` port message with an added payload field:
  `variant: 1 | 2 | 3` (default 1; omitted for normal generate/refine).
- `buildDraftMessages` accepts `variant`; for variant > 1 append a variation
  instruction to the system/user prompt:
  “Write an alternative version of the email with different wording and
  structure. Keep every fact, date, name and commitment the same. Similar length
  and tone. Add nothing new.”
- Existing grounding behavior applies per variant when warnings are raised.
- No new provider or model configuration needed; fallback chain unchanged.
- No automatic variant requests on Generate.

### 6.3 Shell state and UI (Gmail, Roundcube, generic)

- Add panel state:
  - `variants: [{ text, warnings, stats, provider, model }]`
  - `activeVariant` index
  - `variantsBusy` flag / active port
- Variant UI:
  - Row of tabs **Option 1 / Option 2 / Option 3** shown once >1 variant exists.
  - Clicking a tab switches preview; active chips/actions target that option.
  - Insert inserts active option; if a draft is already inserted, switching
    options replaces the inserted draft using existing `replaceInserted` flow
    and status “Showing option N”.
  - Undo restores original compose regardless of option; clears inserted state,
    keeps variants previewable and Insert available.
  - Chips (Shorter/Detailed/Formal/Warmer), Regenerate operate on active option.
  - Copy copies active option.
  - Close panel without Insert leaves compose unchanged.
- Subject suggestion and variants can coexist; subject is thread-level.
- Panels remain preview-only until Insert; no auto-insert.

---

## 7. Workstream F — Subject suggestion (blank subject only)

### 7.1 Detection

- Gmail: `input[name="subjectbox"]` inside the compose root.
- Roundcube: `#compose-subject`.
- Generic: subject input near detected compose (from section 3.5).
- Show **Subject** button only when:
  - The subject input exists and is visible.
  - Its current value is blank (trimmed length 0). Never show on replies with
    `Re:`/`Fwd:` or already-filled subject.

### 7.2 Background request

- New runtime message `{ type: "subject", payload: { kind, subject, messages, intent, draft } }`.
- Trusted-sender check already applies.
- Background:
  - Load settings; active provider profile validation.
  - Build messages with new `buildSubjectMessages`:
    - System: concise subject line, 2–8 words, same language as draft/thread,
      specific and factual, no quotes, no `Subject:` prefix, no newlines, add
      nothing not in thread/intent.
    - User context: subject/thread/intent/draft (same context budget caps as
      draft).
    - Output cap small (cloud 128 tokens, GPU/CPU within existing caps or 256
      where needed for thinking models); non-streaming or ignored stream.
  - Use active provider with fallback chain for network/timeout/GPU failures
    (same fallback policy; no cloud fallback from local).
  - Return `{ ok: true, subject, provider, model }` or `{ ok: false, error }`.
- Sanitize subject:
  - Strip leading “Subject:” / “Re:” if model adds it? Preserve user-requested
    text; strip leading `Subject:` prefix, surrounding quotes/backticks, markdown,
    newlines collapsed to spaces, trailing period removed.
  - Collapse whitespace; cap 100 chars / ~12 words; reject empty -> error.

### 7.3 Panel UI and insertion

- **Subject** button in panel (shown only for blank subject). Clicking:
  - Sets status “Suggesting subject…”, disables button.
  - On response: show a small suggestion row with the subject text and
    **Insert subject** / **Retry** / dismiss.
  - **Insert subject** sets subject input `.value`, dispatches `input` and
    `change` events, shows status “Subject inserted.” Never auto-inserts.
- No subject suggestion on replies/forwards; button hidden.
- If subject input disappears/changes, hide suggestion row.

---

## 8. Workstream G — UX polish (agreed set only)

### 8.1 Export / Import settings

- Options **Backup** card or section under Sites:
  - **Export settings** downloads `compose-copilot-v3.1-settings.json`.
  - Always excludes all API keys (`apiKey` fields stripped) and extension
    permissions/site grants. Includes: activeProvider, fallbackEnabled,
    groundDrafts, customInstructions, signoff, provider profiles with baseUrl and
    model (no apiKey).
  - **Import settings** file input: parse JSON, validate object schema, accept
    only known fields; reject/ignore `apiKey` fields; validate provider base URLs
    (HTTPS or localhost) and model IDs; lengths capped; merge into stored settings
    without touching existing keys. On success, re-render cards; on failure, show
    a clear error and change nothing (atomic).
  - UI note: “API keys are never exported or imported. Re-enter them on each
    device.”
- No settings sync.

### 8.2 Sites card

- Listed in section 4.3; also shows built-in Gmail and built-in Roundcube status.

### 8.3 Diagnostics

- **Copy diagnostics** button in options:
  - Version, browser/extension ID? (extension ID is public; okay), active provider
    and model, fallback/grounding flags, cloud/local mode, Ollama reachability
    (from `listModels` result if checked; button can run a lightweight check),
    Local GPU loaded/VRAM percent (if model loaded; from `/api/ps`), enabled
    Roundcube site count.
  - Explicitly **no API keys, no email addresses, no mail/thread/draft text, no
    custom instructions content** (only boolean “custom instructions set”).
  - Writes JSON/text to clipboard; shows toast.
- No automatic telemetry/upload.

### 8.4 Panel Retry and keyboard/focus

- **Retry** button shown on error states when there is a retryable action:
  - Draft generation error: reruns Generate with current intent/context.
  - Refine error: reruns last refine action.
  - Variant error: retries failed option only.
  - Subject error: retries subject request.
- Keyboard:
  - Enter in intent generates (existing).
  - Esc closes panel, or stops an in-flight generation if busy.
  - Alt+Enter inserts active draft when Insert is available (avoid Ctrl+Enter,
    which sends in Gmail).
  - Focus intent textarea when panel opens; on close, restore focus to compose
    editor when safe.
- Keep existing click behavior and tooltips; no drag/resize/reposition changes.

---

## 9. Data model and background protocol summary

### Storage

- `cc2_settings` (existing, merged):
  - existing fields unchanged
  - `customInstructions: string` (default `""`, max 1500)
  - `signoff: string` (default `""`, max 60, single line)
- `cc3_roundcube_sites`: `string[]` of `https://host` origins (managed by background).

### Runtime messages (new/changed)

| Type | Caller | Payload | Response |
|---|---|---|---|
| `status` | content scripts, popup, options | — | existing + `supportsVariants`, `local` fields |
| `sitesList` | popup/options | — | `{ ok, roundcubeSites: string[], builtIn: {...} }` |
| `sitesAddRoundcube` | popup | `{ origin, tabId }` | `{ ok }` / `{ ok:false, error }` |
| `sitesRemoveRoundcube` | popup/options | `{ origin }` | `{ ok }` |
| `subject` | content scripts | `{ payload: { kind, subject, messages, intent, draft } }` | `{ ok, subject, provider, model }` / `{ ok:false, error }` |
| `diagnostics` | options | `{ checkOllama?: boolean }` | `{ ok, report }` no secrets/mail |
| `draft` port | content scripts | adds optional `payload.variant: 1..3` | existing stream protocol |
| `listModels`, `test`, `modelInfo` | options | existing | existing |

- Generic injection via popup `chrome.scripting.executeScript` directly (not a
  background message).
- Popup queries active tab with `chrome.tabs.query` under activeTab grant.
- Background `trustedSender` applies to all new handlers.
- Background re-registers stored Roundcube sites on startup/install.

### Manifest permissions

- Add `activeTab`, `scripting`; add `action.default_popup`.
- Keep optional host permission approach; no new static broad host permissions.
- CSP unchanged; no remote code.

---

## 10. Files touched

### New

- `v3/popup/popup.html`, `v3/popup/popup.js`, `v3/popup/popup.css`
- `v3/src/generic.js`
- `v3/test/generic-textarea.html`, `v3/test/generic-contenteditable.html`
- `v3/test/popup-preview.html` (preview harness)
- `v3/test/roundcube-anyhost.html` (or fixture reuse)
- Update docs: `V31_PLAN.md` (this file)

### Modified

- `v3/manifest.json`
- `v3/src/background.js` — sites, subject, variant payload, settings/prompt
  plumbing, diagnostics, export/import validation, startup registration
- `v3/src/config.js` — defaults, limits, capability flags
- `v3/src/settings.js` — new fields, normalization, export/import helpers,
  publicStatus flags
- `v3/src/prompt.js` — custom instructions/signoff, variant instruction, subject
  messages
- `v3/src/sanitize.js` — signoff-aware `ensureSignoff`; subject sanitizer if
  shared
- `v3/src/content.js` — Gmail shell: variants, subject, retry, shortcuts, custom
  settings via payload
- `v3/src/roundcube.js` — shell parity with Gmail features; any-host idempotency
- `v3/src/roundcube-main.js` — idempotency guard verification
- `v3/options/options.html`, `options.js`, `options.css` — Writing style card,
  Sites card, Backup export/import, Diagnostics, dynamic note
- `v3/test/unit-smoke.mjs`, `background-smoke.mjs`, `options-preview.html`,
  fixtures, `serve.mjs`
- `v3/scripts/package.ps1` — include `popup/` and new runtime files; validate
- `v3/README.md`, `v3/SETUP.md`, `v3/START-HERE.md`, `v3/CHANGELOG.md`,
  `SECURITY.md`, root `README.md`, `V3_PLAN.md`

---

## 11. Security and privacy review items

- [ ] Generic adapter injected only by toolbar click via activeTab; no automatic
      content scripts on arbitrary sites.
- [ ] Generic adapter reads only compose editor and bounded thread/message
      regions; no full-page scraping; no selection dependency.
- [ ] All new UI uses closed shadow roots and `textContent`; no HTML injection
      from page/model/subject/page metadata.
- [ ] Any-host Roundcube: HTTPS origin only, exact origin permission, match pattern
      `https://host/*_task=mail*`, permission removed on Disable, stale
      registrations cleaned up, idempotent injection.
- [ ] Popup uses activeTab only; no `tabs`/broad permissions added.
- [ ] Background trustedSender on all new handlers; site add validates origin and
      checks permission granted before registering.
- [ ] Custom instructions are lower priority than facts/no-invention rules; not
      allowed to instruct leaking keys or bypass safety? (User-authored, but
      prompt rules keep facts strict; document that instructions are sent to
      provider when cloud active.)
- [ ] Signoff normalized to single line/max 60 chars; inserted as plain text.
- [ ] Subject sanitized to plain single line; inserted via input value.
- [ ] Export/import strips/rejects `apiKey`, validates URLs (HTTPS/localhost),
      caps lengths, no partial writes on invalid import.
- [ ] Diagnostics contains no keys, mail text, custom instructions content, or
      site hostnames? (site count only; hosts not included unless needed).
- [ ] SECURITY.md updated for activeTab/scripting, generic mode, site list,
      custom instructions, variant/subject data flow (same providers), export/
      import.

---

## 12. Test plan

### Unit/background smoke

- Custom instructions appear in draft/expand prompts, not in thread data; empty
  instructions leave prompts unchanged; max lengths enforced.
- Preferred signoff appended only when missing; custom signoff recognized;
  common signoffs preserved.
- Variant payload produces variation instruction; default generate unchanged.
- Subject builder/sanitizer: strips `Subject:`/quotes/newlines, caps length,
  rejects empty; uses fallback chain on cloud network error; no fallback on 401.
- Sites: add validates HTTPS origin, checks permission, stores, registers;
  remove unregisters/removes permission; startup re-registers; stale entries
  pruned; invalid origins rejected.
- Export excludes keys; import rejects/ignores keys, validates schema and URLs,
  atomic on error.
- Public status includes `supportsVariants`/local flags; Local CPU disables
  variants.
- Trusted sender check covers new messages.

### Options preview / fixtures

- Writing style card: counters, save, dynamic cloud note visible only for cloud
  active, hidden/changed for Local GPU and Local CPU.
- Sites card: enabled site list + remove; built-ins shown.
- Export/import UI: file download content lacks keys; invalid file shows error.
- Diagnostics copy output has no keys/mail/instructions.
- Gmail fixture:
  - custom instructions + signoff reflected in request payload.
  - More options creates 3 tabs; switching, insert, replace-on-switch, undo.
  - Subject button only when blank; insert subject dispatches input/change.
  - Retry on simulated error; Alt+Enter insert; Esc close/stop.
- Roundcube HTML + plain fixtures: parity with Gmail features; existing Generate,
  Detailed, Undo still pass.
- Generic fixtures (textarea and contenteditable):
  - Auto-detects compose and thread without selection.
  - New-email fallback when no thread.
  - Insert at caret/start before quote/signature; Undo exact restore.
  - Variants/subject only when expected.
  - No-compose page shows notice and no UI injection.

### Chrome for Testing (real extension)

- Popup opens on action click; shows site and buttons.
- Generic injection on local fixture via activeTab; duplicate click focuses
  existing panel; no injection on chrome:// page.
- Any-host Roundcube flow on a non-built-in HTTPS local origin:
  - Enable → permission prompt/registration; adapter injects immediately.
  - Re-visit `/?_task=mail` gets adapter; `?_task=login` does not.
  - Disable removes registration/permission; reload has no UI.
  - Existing `.ac.in` built-in still works.
- Full real GPU draft with custom instructions/signoff on Gemma 4 12B; subject
  generation on Local GPU; variants on Local GPU; CPU variants disabled.
- Export/import round-trip; key remains untouched in storage.
- Security re-scan: no keys in repo/release; no institution references;
  manifest permission diff reviewed.

---

## 13. Release plan

- Manifest version `3.1.0`; tag `v3.1.0`; package
  `v3/dist/compose-copilot-v3-3.1.0.zip` + checksum.
- Same pinned extension ID and settings key; update docs START-HERE/SETUP/README/
  CHANGELOG/SECURITY/V3_PLAN; replace old V3_PLAN status or link V31_PLAN.
- Bump package validator allowlist for `popup/`.
- Release notes: generic webmail, any-host Roundcube, custom instructions +
  signoff, variants, subject suggestion, export/import, diagnostics, shortcuts;
  include privacy/cloud note and limitations.
- Verify hosted release asset digest and clean remote tree (no keys/institution
  refs).

---

## 14. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Arbitrary webmail DOM varies widely; compose/thread detection can miss | Generic mode fails on some sites | Scoring heuristics + site profiles for Outlook/Proton/Fastmail/Zoho/Yahoo + fixtures; explicit “Compose box not found” message; no wrong-element insertion; allow retry after opening compose |
| Rich editors ignore execCommand or re-render | Insert/Undo unreliable | Try execCommand insertText, fallback Range + InputEvent; snapshot original HTML/value; verify with contenteditable fixtures (ProseMirror/Lexical-style) |
| Popup permission prompt blocked | Any-host Roundcube cannot enable | Call permissions.request directly in click handler; test in CFT; clear error if denied/unavailable |
| Content script registered persistence mismatch | Duplicate/missing adapter after update/restart | Storage list is source of truth; ensure on startup/install; idempotent guards; unregister IDs |
| Variants add cost/latency on cloud | User surprise | On-demand only; sequential; caps; status shows progress; disabled Local CPU; no auto requests |
| Subject suggestion on wrong field | Fills reply subject unintentionally | Show only blank visible subject input; detection scoped near compose; hide otherwise |
| Custom instructions cause prompt conflicts | Worse drafts | Lower-priority style block; explicit caps; no inclusion in ground/subject; tests |
| Export/import leaks keys or corrupts settings | Security/regression | Keys stripped on export; import ignores keys, validates schema/URLs, atomic; tests |
| Generic reads too much page text | Privacy concern | Bounded thread/main container only; exclude compose/toolbar; new-email fallback; no selection/read without toolbar click; document limits |
| Existing v3 behavior regresses | Broken daily use | Keep background/tests; fixture coverage; versioned release; v2 untouched; same ID/storage |

---

## 15. Acceptance criteria (Definition of Done)

- Toolbar popup works on Gmail, built-in Roundcube, enabled any-host Roundcube,
  generic pages, and unsupported pages with clear messaging.
- Generic mode requires no text selection: clicking **Draft on this page** on a
  supported webmail compose attaches the sparkle, reads thread automatically,
  generates, previews, inserts and undoes.
- Any-host Roundcube enables/disables per origin with permission cleanup and
  works without reload.
- Writing style card saves custom instructions + preferred signoff; cloud note
  only appears for cloud; prompts honor them.
- **More options** generates two alternatives on cloud/Local GPU; tabs switch,
  insert/replace/undo correctly; disabled on Local CPU.
- Subject button appears only on blank subject fields and inserts only when
  clicked.
- Export/import excludes and preserves API keys correctly; diagnostics contains
  no secrets/mail; Retry and shortcuts work in all shells.
- All unit/smoke/fixture/CFT tests pass; v3.1.0 zip built and verified; remote
  release clean of keys and institution references.
