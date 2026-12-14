# Compose Copilot v2 — Build Plan and Risk Review

Date: 2026-12-13
Status: v2 release line — **1.0.0 ship-ready** for laptop install. Gmail and
Roundcube are live tested with OpenCode Go cloud and Local CPU fallback;
manual Insert, Undo and packaging are verified. Generic webmail and the Local GPU
profile are deferred.
Scope: separate v2 extension with cloud providers, local CPU fallback, and
multi-webmail support

This document is the build plan for v2. It also records a deliberate review of
the plan for issues and likely bugs. v1 at the project root remains the running
product and is not modified.

Implementation status (2026-12-13):

- `v2/` has the manifest with a pinned key, the provider layer (OpenCode Zen,
  OpenCode Go, OpenRouter, custom, Ollama), the setup page, the Gmail shell, the
  Roundcube adapter, the CPU profile, a Windows local-setup script, tests
  and a release packager.
- Drafts are now preview-only: no auto-insert. **Insert** is the primary action;
  Generate hides while a draft is ready; Shorter/Detailed/Formal/Warmer work on
  the preview before insertion. Gmail and Roundcube webmail both use manual Insert.
- OpenCode Zen, OpenCode Go and OpenRouter model lists were verified live. The
  OpenCode Go chat path was tested with the real key: Hy4 flash and DeepSeek
  V4.1 Flash both passed 15/15 fixtures. Zen and OpenRouter chat remain to be
  tested from the extension.
- The Windows `setup-local.cmd` / `setup-local.ps1` was dry-run tested: it
  detects Ollama, accepts the extension origin, finds `gemma3:4b`, and prints the
  next step. The full install branch still needs a fresh Windows profile/VM.
- The Node background smoke covers streaming, model lists, the Go session
  header, reasoning effort and cloud → Local CPU fallback. The cloud lab runner
  `eval/cloud.mjs` reads a gitignored root `.env`; `eval/cloud-results.md`
  records the Go results. The Gmail and Roundcube fixtures cover Generate,
  Detailed and Undo.
- The Roundcube adapter reads the nested quote as **Earlier thread + latest target**,
  inserts via `rcmail.editor` in a MAIN-world bridge, and restores the exact
  original on Undo. HTML and plain-text fixtures pass. The live long thread has
  10 quoted message headers and ~6,100 characters; the quote is the thread
  source, not a subject search.
- Gmail and Roundcube webmail were live tested end to end with OpenCode Go cloud and Local
  CPU: Generate, preview-only draft, Insert, Detailed, Undo, and Send.
- Release 1.0.0 adds a toolbar setup shortcut, a one-page laptop guide, a clean
  release folder, versioned zip and SHA-256 checksum. Packaging validates
  manifest references, rejects test/secret files and runs the smoke tests.
- Next: install from the release zip on the laptop; then generic webmail mode
  and the separate Local GPU profile for `gpt-oss-64k`.

---

## 1. Goals

- A **separate v2 extension** that can be installed on the laptop while v1 keeps
  running on the desktop.
- **Cloud by default on the laptop**, with **OpenCode** and **OpenRouter** as
  built-in providers, a live model picker, and a custom OpenAI-compatible option.
- **Offline fallback** to a small local CPU model.
- **Roundcube webmail** support, plus Gmail and a generic webmail mode.
- Keep the v1 compose experience: inline sparkle, one-line intent, detailed
  drafts, Shorter/Detailed/Formal/Warmer, preview then manual Insert, undo,
  signature handling, no auto-send.
- Easy laptop setup: load the extension, open Setup, paste a key or run one
  copyable command, pick a model, test, save.

## 2. Non-goals for v2

- No native mail clients yet (Thunderbird, Outlook desktop, Apple Mail).
- No automatic sending.
- No silent provider switching.
- No migration or modification of v1 settings/files.
- No Chrome Web Store dependency; unpacked + zip for now.
- No mobile support.

## 3. Locked decisions

| Area | Decision |
|---|---|
| v1 | Frozen; root `manifest.json`/`src/` unchanged |
| v2 location | Separate `v2/` extension folder |
| Extension identity | Pinned manifest key; stable v2 ID |
| Packaging | `dist/compose-copilot-v2-<version>.zip` |
| Laptop default | Cloud |
| Cloud providers | OpenCode and OpenRouter built in; custom OpenAI-compatible |
| Model selection | Live model list + searchable picker + custom ID |
| OpenCode key | `oc_sk_...` |
| OpenRouter key | `sk-or-v1-...` |
| Offline | Local CPU model, manual or auto fallback on network/timeout |
| Roundcube webmail | Roundcube adapter; cloud allowed |
| Other webmail | Generic selection mode; Outlook/Proton/Fastmail later |
| Cloud fallback | Never from local to cloud; no silent provider switch |
| UI | Same bar, chips, prompts, insertion and undo behavior |

## 4. Version isolation and distribution

### 4.1 v1 stays untouched

- Root `manifest.json`, `src/`, `icons/`, `README.md`, `BUILD_PLAN.md` remain v1.
- No v2 code is added to the v1 content script or background.
- The desktop continues loading v1 from the project root.
- v2 is loaded from `v2/` or an extracted copy on the laptop.

### 4.2 Coexistence

- v1 matches Gmail only. v2 matches Gmail, Roundcube, and generic injection.
- If both v1 and v2 are enabled in the same Chrome on Gmail, two sparkle buttons
  appear. Resolve by disabling one, using a separate Chrome profile, or turning
  off v2’s Gmail adapter in Settings.
- v2 Settings include per-site toggles: Gmail, Roundcube, generic.
- v2 has its own storage and API keys; v1 settings are untouched.
- v2 local Ollama use needs its own ID in `OLLAMA_ORIGINS` if the user uses an
  exact origin; the current wildcard permits it. Cloud does not need Ollama.

### 4.3 Pinned extension ID

- Generate one Chrome extension key pair for v2.
- Put the public key in `v2/manifest.json`; keep the private key out of the repo.
- The v2 ID is stable across reloads, in-place rebuilds and machines. Settings
  persist across reloads; removing the extension clears its local storage, so
  the folder should stay at a stable path.
- Recommended update flow: overwrite the existing v2 folder, then click Reload.
  Loading a second copy from a new path while the old one exists can be confusing;
  remove/disable the old one first.

### 4.4 Packaging

- `v2/` is directly loadable unpacked.
- `v2/scripts/package.ps1` creates a clean release folder and zip with only
  runtime files: `manifest.json`, `src/`, `icons/`, `options/`, `setup/`,
  `setup-local.cmd`, `START-HERE.md`, `SETUP.md`, `README.md`, `CHANGELOG.md`.
- Exclude tests, fixtures, eval data, keys, `.git`, notes and `dist/`.
- The script runs the smoke tests, validates every manifest reference, rejects
  forbidden files, scans for secrets and writes a SHA-256 checksum.
- Copy the zip to the laptop, extract to a stable folder, load unpacked.
- Updates: replace the folder contents in place, Reload in `chrome://extensions`.
  Settings survive; removing the extension clears its local storage.
- Include `START-HERE.md` with the laptop install and `SETUP.md` for details.

## 5. Product profiles

| Profile | Where inference runs | Prompt | Default |
|---|---|---|---|
| **Cloud · OpenCode** | OpenCode Zen API | Full detailed prompt | Laptop default |
| **Cloud · OpenRouter** | OpenRouter API | Full detailed prompt | Optional |
| **Cloud · Custom** | Any OpenAI-compatible endpoint | Full detailed prompt | Advanced |
| **Local GPU** | Ollama on desktop via SSH/Tailscale | Full detailed prompt | Optional |
| **Local CPU** | Ollama Gemma 3 4B on laptop | Full prompt + reply-shape rule at 4k | Offline fallback |

Only one profile is active at a time. Switching is explicit; the badge shows the
active provider/model.

## 6. Architecture

```
v2/
  manifest.json
  icons/
  src/
    content/
      adapters/
        gmail.js            # classic adapter
        roundcube.js        # classic adapter
        generic.js          # injected on demand
      shell.js              # classic UI/state/insertion orchestration
      styles.js             # CSS strings or injected shadow styles
    background.js           # module service worker
    providers/
      ollama.js
      openai-compatible.js  # shared by OpenCode, OpenRouter, custom
      errors.js
    settings.js
    prompt.js
    context.js
    sanitize.js
    config.js
    options/
      options.html
      options.js
      options.css
  fixtures/
    gmail-compose.html
    roundcube-textarea.html
    roundcube-iframe.html
    generic.html
  SETUP.md
  README.md
```

### 6.1 Content script loading

- MV3 content scripts cannot statically import ES modules.
- v2 uses **classic adapter files** loaded in order by the manifest, registering
  into a single namespaced global (for example `__ccAdapters`), followed by the
  classic `shell.js`.
- The shell selects the adapter matching the current URL and page.
- The background and options page are ES modules.
- Adapters are self-contained per site; shared UI stays in the shell.
- The generic mode is injected with `chrome.scripting.executeScript` on user
  action; it must not duplicate an existing v2 shell.

### 6.2 Background

- Module service worker.
- Loads settings, selects provider, builds prompts, streams, sanitizes, handles
  abort/timeout/errors, reports stats.
- Only network client; content script never calls a model provider.
- Provider interface:
  `stream({ messages, settings, signal, onChunk, onFirstToken })` plus
  `listModels(settings)`.
- Keeps one active request per tab/port; abort on disconnect.

## 7. Provider layer

### 7.1 OpenCode (built in)

- Base URL: `https://opencode.ai/inference/openai/v1` (the
  `https://opencode.ai/zen/v1` alias also responds; keep it as an advanced
  override if the documented path changes)
- Model list: `GET /models`
- Chat: `POST /chat/completions`
- Auth: `Authorization: Bearer oc_sk_...`
- Host permission: `https://opencode.ai/*`
- Model list returns `data[]` with id, name, type, limit.context, capabilities,
  cost and recommended API. Prices under `cost.text.input.price` and
  `cost.text.output.price` are per 1M tokens; convert to per-token for display.
- Filter to text/chat models; preserve the exact model ID; do not prepend
  `opencode/`.
- OpenCode translates text models across APIs, but v2 uses
  `/chat/completions`. Show a warning if a selected model recommends
  `/responses` or `/messages`; if it fails, show a clear error and let the user
  pick another or change the base URL.
- Model list can be public; use the key when present.

### 7.1.1 OpenCode Go

- Base URL: `https://opencode.ai/inference/go/openai/v1`
- Model list: `GET /v1/models` at `https://opencode.ai/inference/go/v1/models`
  (31 models at the time of writing).
- Chat: `POST /chat/completions`; same OpenAI-compatible SSE parser.
- Auth: same `oc_sk_...` key; the key must be covered by a Go subscription.
- Required header: `x-opencode-session: <stable id>`. The content shell creates
  one per compose panel and the background forwards it to draft, ground and
  refine requests.
- Suggested models: **`hy4-flash`** (Hy4 flash, 1M context; default) and
  `deepseek-v4.1-flash` (DeepSeek V4.1 Flash 1017, 1M context; alternative).
  Both advertise native `chat-completions`.
- Reasoning effort: send `reasoning_effort: "none"` for Hy4 and `"low"` for
  DeepSeek. Both are reasoning models; without this, DeepSeek can spend the
  whole output budget on reasoning and return no body.
- Cloud output cap: 2,000 tokens. With a 1,000 cap, DeepSeek returned empty
  bodies on three fixtures; 2,000 fixed it. Hy4 stops early, so the higher cap
  does not slow it down.
- Lab result (2026-12-13): Hy4 15/15, ~2.6 s median total, 149-word long-thread
  draft; DeepSeek 15/15, ~4.3 s median total, 114-word long-thread draft.
  Hy4 is the recommended default. See `eval/cloud-results.md`.
- Go usage is metered against the subscription allowance, not per-request
  pay-as-you-go. DeepSeek requires the workspace's **Global** region setting in
  the OpenCode Console privacy page.
- The lab accepted the Go endpoint with the session header. The extension's
  Test button still needs a live check from the browser; if Go rejects the
  browser UA, add a DNR header rule or document the limitation.

### 7.2 OpenRouter (built in)

- Base URL: `https://openrouter.ai/api/v1`
- Model list: `GET /models`
- Chat: `POST /chat/completions`
- Auth: `Authorization: Bearer sk-or-v1-...`
- Optional headers: `HTTP-Referer`, `X-Title` (harmless; helps attribution)
- Host permission: `https://openrouter.ai/*`
- Model list is large; cache it, search/filter, show context and price.
- Preserve exact model slugs.

### 7.3 Custom OpenAI-compatible

- Base URL, model ID, key (optional for local endpoints).
- Request optional host permission from the options page.
- Support local OpenAI-compatible servers (LM Studio, vLLM) only over
  localhost/private addresses; cloud endpoints must be HTTPS.
- This is the escape hatch for providers not built in.

### 7.4 Local Ollama

- GPU profile: `gpt-oss-64k:latest`, `num_ctx 65536`, q8 KV cache, think medium,
  `keep_alive 30m`.
- CPU profile: **Gemma 3 4B**, Q4, `num_ctx 4096`, think off, full detailed
  prompt plus the reply-shape rule, `num_predict 350`, no fact-check pass.
  Target 80–160 words for a detailed update; short replies can stay shorter.
- Reply-shape rule (CPU profile, and a good default for cloud):
  > Start by directly answering the latest message's main request; if it asks
  > to confirm a date or deadline, state that day and date explicitly. Then
  > cover each remaining point in the intent. Write in prose, no markdown or
  > bullet lists. Keep it under 160 words.
- Do **not** use Qwen3 4B for the CPU fallback: it leaked chain-of-thought into
  the body with thinking off, and with thinking on its content was delayed.
- Llama 3.2 3B is a faster, smaller CPU alternative (2.3 GB, ~13 tok/s) and
  passes the 20-message thread with the rule. Do **not** make it the default:
  it inverted the attachment instruction (“already attached” instead of “next
  email”) and is more prone to invented actions.
- Qwen2.5 3B was tested and rejected: it missed the explicit Friday-18
  confirmation and used markdown bullets.
- Model list: `GET /api/tags`; GPU state: `GET /api/ps`.
- Warm-up only for Ollama; cloud warm-up is a no-op. The CPU profile should warm
  on profile switch/panel open so the first draft does not pay the full prefill.
- Append a sign-off if the CPU model omits one (`ensureSignoff` in v2 sanitizer).
- If the laptop is much slower than the benchmark machine, reduce context or
  accept shorter CPU drafts; do not switch to a reasoning model.

### 7.4.1 CPU benchmark results (2026-12-13, Ryzen 7 5800X, 8C/16T, CPU-only)

All runs `num_gpu: 0`, `num_ctx 4096`, `num_predict 350`, `temperature 0.3`,
thinking off. `size_vram: 0` confirmed CPU-only.

Short replies / full suite:

| Model / prompt | Cold total | Warm total | tok/s | Words | Verdict |
|---|---:|---:|---:|---:|---|
| Qwen3 4B, full prompt | ~50 s | ~37 s | 9.5–9.8 | 243–247 | Reject: reasoning leaked into the body; 350-token budget consumed before an email |
| Qwen3 4B, compact prompt | ~38 s | ~33 s | 10.5–10.7 | 235–266 | Reject: same reasoning leak |
| Llama 3.2 3B, compact prompt | 11.5 s | 7.7 s | 13.8–13.9 | 76–83 | Not default: invented “attached”, “reviewed with client”, sent-status facts |
| Gemma 3 4B, compact prompt | 13.7 s | 8.3 s | 11.6 | 74–78 | Reject: missed the explicit Friday-18 confirmation |
| **Gemma 3 4B, full prompt + reply-shape rule** | **~17 s** | **~13–19 s** | **10.6–10.7** | **83–129** | **Use:** 11/15 full suite; passes long threads, attachment, apology |

20-message Atlas thread (~1,578 prompt tokens):

| Model / rule | TTFT | Total | tok/s | Words | Verdict |
|---|---:|---:|---:|---:|---|
| **Gemma 3 4B, final rule** | **9.4 s** | **24.7 s** | **10.6** | **116** | **Pass:** all facts, Friday-18 first, prose |
| Gemma 3 4B, minimal rule | 5.2 s | 20.1 s | 10.6 | 120 | Pass |
| Gemma 3 4B, no rule | 10–15 s | 23–27 s | 10.2–10.9 | 89–106 | Fail: missed Friday-18 |
| Llama 3.2 3B, rule | 0.7–15.7 s | 14–30 s | 11.6–11.9 | 123–140 | Pass; faster alternative |
| Qwen2.5 3B, no rule | 14.1 s | 22.6 s | 13.9 | 93 | Fail: missed Friday-18, markdown |
| gpt-oss-64k GPU, prose rule | 2.7 s | 4.1 s | 119.5 | 136 | Quality baseline |

Warm TTFT was ~2.5 s on short fixtures and ~9.4 s on the 20-message thread after
the model was loaded; cold prefill was ~15 s. The laptop CPU may be slower;
treat 20–35 s total for a 20-message thread as the fallback range. The full
prompt + rule is better grounded than the compact prompt, so v2 uses it at 4k
for CPU. See `eval/cpu-long-results.md` for the full comparison.



### 7.5 Model picker

- Options page fetches models on setup and on Refresh.
- Cache model lists per provider/base URL for ~1 hour.
- Search by name/ID; show context/output/price where present.
- Require a selection; allow a manual model ID if fetch fails.
- Store the selected model per provider profile.
- The bar badge shows the selected provider and model.
- A model that disappears is validated on the next request; show a clear error
  and link to the picker.

### 7.6 Streaming and errors

- OpenAI-compatible SSE: parse `data:` lines, `[DONE]`, content deltas, usage.
- Handle provider error JSON, 401, 402, 403, 404, 429, 5xx, timeouts, aborts.
- No automatic retry that resends mail. A manual Retry is allowed.
- No automatic provider switch.
- Show prompt/completion tokens when returned.
- Cap output at 2000 tokens (cloud), 350 (CPU).
- The content script batches UI updates; background chunks can be batched.

## 8. Settings and setup wizard

### 8.1 First run

- `chrome.runtime.onInstalled` opens the options page once.
- If no profile/key/model is configured, the compose shell shows “Set up Compose
  Copilot” instead of failing with provider errors.
- The setup wizard has cards:
  1. **OpenCode Go** (default)
  2. **OpenCode** (Zen / pay-as-you-go)
  3. **OpenRouter**
  4. **Custom OpenAI-compatible** (advanced)
  5. **Local CPU**
- Each card has a Test button and a Save/Use button.
- A setup-check card shows endpoint, key, model and a tiny completion.
- A separate **Desktop GPU** card is deferred to 1.1.

### 8.2 OpenCode card

- Key field (`oc_sk_...`), masked, stored locally.
- Base URL prefilled, advanced override.
- “Load models” → searchable list → select.
- “Test” sends a 1-token request; no mail.
- Save as active profile.

### 8.3 OpenRouter card

- Key field (`sk-or-v1-...`), masked.
- Base URL prefilled.
- Load models → searchable list (context/price).
- Test, save.

### 8.4 Local CPU card

- Link to install Ollama.
- Copy button for `ollama pull gemma3:4b`.
- Endpoint/model preset; “Check” verifies Ollama and model.
- Full prompt + reply-shape rule at 4k is selected automatically; no fact-check
  pass; ensure sign-off.
- Auto-fallback options: on network/timeout only; never on auth/model errors.
- If the model is missing, the fallback prompt links back to setup.
- Show “Loading local CPU model…” on the first cold draft; warm it on profile
  switch or panel open when the profile is active.

### 8.5 Desktop GPU card

Deferred to 1.1. It is not in the 1.0.0 setup page. When added, it will provide:

- Copyable SSH tunnel command:
  `ssh -N -L 11434:127.0.0.1:11434 user@desktop`
- Test checks the tunnel, model and `/api/ps` GPU state.
- If the laptop also runs Ollama, use a different port for the CPU profile
  (e.g. 11435) to avoid conflict with the tunnel.

### 8.6 Settings and keys

- `chrome.storage.local` for keys and active profile; no `storage.sync` for keys.
- Settings export/import excludes keys by default; an opt-in “include key” export
  is allowed with a warning, but not recommended.
- No keys in logs, errors, repo or test fixtures.
- Provide a “Local only” master switch.
- Provide a per-site adapter toggle: Gmail, Roundcube, generic.
- Show the active profile/model in the bar and options.
- Gear in the bar opens options.

### 8.7 Permissions and CSP

- `storage`, `activeTab`, `scripting` (generic mode).
- Host permissions for Gmail, Roundcube hosts, `opencode.ai`, `openrouter.ai`; optional
  host permissions for custom endpoints.
- CSP must allow `connect-src` for local Ollama and HTTPS cloud endpoints.
- No `http://` cloud endpoints; only localhost/LAN for local inference.
- Request optional custom origins from the options page on a user gesture.

## 9. Webmail adapters

### 9.1 Adapter interface

Each adapter exposes:

- `id` and URL match
- `findCompose()` and `getAnchor()`
- `getContext()` → messages or blob, source, latest, quote
- `getSubject()`, `getSignature()`, `isForward()`
- `insert(text)` → handle/range for Undo
- `remove(handle)`
- `getSendState()` (best effort)
- `kind`: contenteditable, textarea, iframe, mixed

The shell owns the bar, prompts, provider calls, chips and insertion orchestration.

### 9.2 Gmail

- Port the stable v1 adapter: body selector, quote, conversation fallback,
  signature-aware insertion, native undo, Ctrl+Enter/Esc guards, forward hiding.
- Do not regress the v1 fixes: signature strip, trimmed quote, conversation
  fallback, typed-body insertion before signature, panel placement.
- v2 Gmail is a copy; v1 stays frozen.

### 9.3 Roundcube

Hosts: Roundcube 1.6 (Elastic) compose pages on academic `.ac.in` hosts
(`https://*.ac.in/*`); the adapter mounts only when the compose DOM is present.

Verified selectors (live Roundcube 1.6, 2026-12-13):

- compose form/container: `#composebodycontainer`, `.tox-tinymce`
- plain textarea: `#composebody`
- HTML editor iframe: `#composebody_ifr`; body `#tinymce`
- subject: `#compose-subject`
- signature: `#_rc_sig`
- send: `.btn.send`
- reply quote: `#replybody1`, nested `blockquote`; intro `#reply-intro`

Verified editor API: `rcmail.editor` exposes `is_html()`,
`get_content({format})`, `replace({text})`, `set_content()`, and `save()`.
A MAIN-world bridge handles insertion/undo because the isolated content script
cannot access `rcmail`/TinyMCE directly.

Behavior:

- Login/2FA is manual; no UI or actions on the login page.
- Detect compose; attach the sparkle near the body; bar in the same frame.
- Context: read the nested quote tree; split into **Earlier thread** and the
  **latest target message**. The latest target is sent last so the model answers
  the message the user clicked Reply on. A live long thread has 10 quoted
  `On … wrote:` headers and ~6,100 characters.
- Do not use subject search for thread context: a live search found 19
  same-subject messages including unrelated/draft mail. The quote tree is the
  accurate thread source.
- Plain textarea insertion: set the caret before the `-- \n` signature marker,
  use `rcmail.editor.replace`, dispatch `input`; Undo restores the saved value.
- HTML insertion: set the TinyMCE range before `#_rc_sig`, call
  `rcmail.editor.replace`, then `save()`; Undo restores the saved HTML exactly.
- Compose may open in a popup; the content script runs there and the bar works
  in that window.
- Signature: strip the current signature and quoted `.v1signature` blocks from
  context; keep Roundcube's signature in the compose.
- Forward composes are hidden, like Gmail v1.
- Cloud is allowed on Roundcube webmail; show the provider badge and consent note.

### 9.4 Generic webmail mode

- A toolbar action plus `activeTab` + `scripting`.
- The user selects the thread text (preferred); if no selection, the extension
  asks for a selection rather than reading unrelated page content.
- The bar opens; the draft inserts into the focused contenteditable or textarea.
- Supports textareas, contenteditable, and same-origin editor iframes.
- Works on Outlook Web, Proton, Fastmail, Yahoo, Zoho, corporate webmail.
- No automatic activation; no broad host permissions.
- Not a substitute for a dedicated adapter; it is the “any webmail” fallback.

### 9.5 Later adapters

- Outlook Web (automatic context).
- Proton Mail.
- Fastmail.
- Thunderbird via its WebExtension compose API (separate add-on).
- Outlook desktop via an Office Add-in (separate project).
- Apple Mail: no practical plugin path.

## 10. Offline fallback policy

- Cloud is the default on the laptop.
- Local CPU is configured during setup as an optional offline profile.
- Automatic fallback to Local CPU only for **network/DNS/timeout** failures.
- No fallback for 401/402/403/404/429/5xx; show the provider error and a manual
  “Use Local CPU” button.
- No fallback from Local CPU to Cloud.
- No fallback from OpenCode to OpenRouter without explicit user action.
- The bar always shows the active profile/model and a notice when fallback was
  used.
- If Local CPU is not installed/configured, show setup instructions, not an error
  loop.

## 11. Privacy and security

- v1/local profiles: mail content stays on the machine.
- Cloud profiles: thread, intent, draft, expansions and fact-check text go to the
  selected provider. Consent is required; the README and UI must say so.
- Cloud processing is allowed for Roundcube webmail; still show consent and provider identity.
- API keys: local storage only; never in content script, logs, exports by default.
- Use a dedicated key for the extension where possible; rotate if exposed.
- No silent cloud fallback; local fallback is privacy-preserving and visible.
- Do not log mail content. Debug logs: lengths, counts, timings, selector names.
- No remote code; providers are data endpoints only.
- No auto-send.
- Host permissions are narrow; custom origins use optional permissions.
- Tailscale/SSH guidance: Ollama stays on localhost; do not expose 11434 to the
  internet.

## 12. Build phases

### Phase 0 — v2 skeleton and isolation (1 day)

- Create `v2/`; copy the stable v1 UI/prompt/context/sanitize code.
- v2 manifest with pinned key, icons, known hosts, storage/scripting/activeTab.
- Packaging script and `SETUP.md` skeleton.
- Verify v1 still loads unchanged; v2 loads alongside.
- Verify pinned ID and storage persist across reload and in-place rebuild; keep
  the extension folder at a stable path.

### Phase 1 — Settings and provider framework (2 days)

- Settings storage, active profile, options page shell.
- Provider interface; Ollama provider extracted.
- Setup wizard cards; first-run open; “not configured” bar state.
- Host permissions/CSP; key storage; export/import.
- Unit tests for settings and permissions.

### Phase 2 — OpenCode built-in provider (2–3 days)

- Model list fetch/filter/cache/search.
- Chat completions SSE; auth; errors; usage.
- Setup card; Test; model picker; selected model stored.
- Test with the real key (entered in setup, not in repo/chat).
- If CORS blocks, document/test the local proxy contingency before proceeding.

### Phase 3 — OpenRouter built-in provider (1–2 days)

- Models endpoint; large-list UI; search; context/price.
- Chat completions; optional headers; errors.
- Setup card; Test; model picker.
- Test with a key if available; otherwise mocked + a live check later.

### Phase 4 - Local CPU profile and fallback (1-2 days)

- CPU profile, Gemma 3 4B, full prompt + reply-shape rule at 4k, model
  check/benchmark.
- Network/timeout fallback; manual fallback button; profile badge; ensure sign-off.
- Port conflict handling (11434 tunnel vs 11435 CPU).
- Windows 11 `setup-local.cmd` / `setup-local.ps1`: official Ollama install,
  origin setup, model pull and CPU test.

### Phase 5 — Roundcube / Roundcube adapter (live tested)

- Built a separate Roundcube content script plus a MAIN-world `rcmail.editor`
  bridge.
- Live DOM inspection: `#composebody_ifr`/`#tinymce`, `#_rc_sig`,
  `#replybody1`, nested quotes, plain textarea.
- Context reads the nested quote as Earlier thread + latest target; no
  cross-folder subject search.
- Insertion before `#_rc_sig`; exact Undo via `set_content`/textarea restore.
- HTML and plain-text fixtures pass Generate, Detailed and Undo.
- Live Roundcube test passed with cloud and Local CPU, including Insert, Detailed,
  Undo and Send.

### Phase 6 — Generic webmail mode (2–3 days)

- Toolbar action, activeTab/scripting, injection.
- Selection-based context; textarea/contenteditable/iframe insertion.
- No automatic page reading; no duplicate UI.
- Test on a non-Gmail webmail page.

### Phase 7 — Release (1.0.0 ready)

- Provider/model tests; adapter fixtures; setup flow.
- Package folder, versioned zip and checksum; update SETUP/README/START-HERE;
  version 1.0.0.
- Manual laptop run: install, OpenCode setup, model pick, Gmail draft, Roundcube webmail
  draft, network-failure fallback.
- Confirm v1 desktop build untouched.
- Remaining before calling the laptop install done: run the release zip on the
  laptop itself.

Estimated v2.0: **10–14 days**; generic mode and extra adapters extend it.

## 13. Test plan

### Unit

- Settings validation, active profile, key masking, export excludes keys.
- Model list filtering, exact IDs, cache.
- SSE parser: deltas, `[DONE]`, usage, error JSON, CRLF, partial lines.
- Provider error mapping: 401/402/403/404/429/5xx/network/timeout.
- Prompt profiles: full vs compact; Detailed expansion; fact-check.
- Context extraction/truncation; signature strip.
- Adapter fixtures: Gmail, Roundcube textarea, Roundcube iframe, generic.
- Insertion/undo per adapter; textarea range behavior.

### Integration / smoke

- OpenCode: `/models`, one chat completion, streaming, abort, 401/404.
- OpenRouter: `/models`, one chat completion, optional headers.
- Local CPU: Gemma 3 4B present, timing, sign-off repair; missing model error.
- Local GPU: SSH tunnel, model, `/api/ps` 100% GPU.
- Setup wizard: empty storage → configure → test → save → draft.
- Auto fallback: simulate network failure; verify local CPU used and badge shown;
  simulate 401; verify no fallback.
- v1/v2 coexistence on Gmail: disable one; verify no duplicate UI.
- Pinned ID: move folder/reload; settings persist.

### Manual laptop

- Copy zip, extract, load unpacked.
- Setup OpenCode with key; pick model; test.
- Open Gmail reply; generate; insert; Undo; Detailed; Formal.
- Open Roundcube webmail; login/2FA manually; reply; generate; insert; send a test
  message; verify quote/facts.
- Stop the cloud network; verify Local CPU fallback with Gemma 3 4B (if
  installed), including cold vs warm timing and sign-off.
- Confirm v1 on the desktop still works and has no changed settings.

### Manual webmail

- Verify the Roundcube compose mode (textarea or iframe) and popup.
- Verify insertion, Send enabled, Undo.
- Verify thread context uses the quoted message and not unrelated mail.
- Verify no UI on the login page.

## 14. Plan review — possible issues and bugs

### Severity: high

| # | Issue | Why it matters | Mitigation / verification |
|---|---|---|---|
| H1 | OpenCode/OpenRouter may reject browser-origin requests (CORS) | Cloud would fail from the extension background | Spike before UI: fetch `/models` and one chat from a minimal extension page; if rejected, use a local key proxy or the other provider. Do not put keys in content scripts. |
| H2 | OpenCode models have different recommended APIs (`/responses`, `/messages`) | A selected model may fail on `/chat/completions` | Use the live model metadata; label/filter recommended Chat Completions models; test 2–3 models; add native adapters only if needed. |
| H3 | OpenCode base URL ambiguity (`/zen/v1` vs `/inference/openai/v1`) | Wrong base URL causes 404s | Preset the documented `/inference/openai/v1`; keep `/zen/v1` as an advanced override; verify with the user’s key. |
| H4 | Roundcube compose may be textarea, iframe or popup, and selectors are unverified | Roundcube support is a hard requirement | Build fixtures for both modes; live probe after login; iframe/all_frames bridge; test send and undo. |
| H5 | Roundcube programmatic textarea insertion may not update its app state | Draft appears but Send stays disabled or is ignored | Dispatch input/change; use editor API; verify Send; fallback to Copy. |
| H6 | v1 and v2 both attach to Gmail if loaded together | Duplicate sparkles/panels | Site toggle in v2; separate Chrome profiles; document disabling one. |
| H7 | Pinned extension ID / storage | Removing or moving the extension can lose local settings and OLLAMA_ORIGINS | Generate a manifest key; keep the folder at a stable path; update in place and Reload; keep the private key out of the repo. |
| H8 | Auto-fallback to cloud or silent provider switch | Privacy boundary and user trust | Never fall back to cloud; only local CPU on network/timeout; visible badge/notice; no fallback on auth/model errors. |
| H9 | Cloud keys stored in extension storage | Keys are readable by extension code/profile access | Use `storage.local`, never sync/export by default; dedicated key; no logs; local proxy option later. |
| H10 | Cloud cost from full thread + Detailed + fact-check | A single draft can trigger multiple paid requests | Context/token caps; fact-check only on warnings; show tokens; make cloud passes optional; document cost. |
| H11 | CPU model choice: reasoning models leak thought into the body | Qwen3 4B produced 240+ words of reasoning instead of an email; compact prompt was also poor | Use non-thinking Gemma 3 4B with the full prompt; reject Qwen3 4B for CPU; test the laptop. |

### Severity: medium

| # | Issue | Why it matters | Mitigation |
|---|---|---|---|
| M1 | OpenRouter model list is large and changes | Slow setup, stale options | Cache ~1h, search, Refresh, custom ID, validate on save. |
| M2 | SSE/error formats differ | Partial drafts or hangs | Robust line parser; test `[DONE]`, error objects, CRLF; timeout/abort. |
| M3 | Cloud prompt was tuned for gpt-oss | Cloud drafts may be too long, markdown-heavy, or over-embellished | Test cloud models; sanitizer; cap output; keep detailed prompt but verify. |
| M4 | Grounding/Detailed passes use the same cloud model | Extra latency/cost | Setting to disable; warnings-only grounding; show token usage. |
| M5 | Local CPU fallback not installed | Fallback errors when offline | Setup checklist; model check; clear link; no auto-error loop. |
| M6 | Local CPU quality/latency | User may expect cloud quality | Gemma 3 4B + reply-shape rule; 80–160 words, 116–123 on the long thread; label “Local CPU”; benchmark the actual laptop; cold prefill is slow. |
| M7 | Port conflict 11434 | GPU tunnel and CPU Ollama collide | CPU profile default 11435 if tunnel uses 11434; settings; setup check. |
| M8 | Roundcube iframe cross-origin | Top frame cannot access editor | Same-origin first; `all_frames` bridge; test. |
| M9 | Generic mode in cross-origin iframes | Insertion fails | Limit to top-frame contenteditable/textarea/same-origin iframe; explain. |
| M10 | Roundcube/CKEditor/TinyMCE re-render | Tracked range becomes invalid | Re-detect compose; verify text; fallback Copy; no blind insertion. |
| M11 | Model list fetch requires key or fails | Setup blocked | Allow custom model ID; model list optional; Test with chat. |
| M12 | Optional host permissions/CSP | Custom endpoints fail despite valid key | Request origin on user gesture; CSP `connect-src`; test. |
| M13 | Multiple Chrome profiles/machines | Keys/settings per profile; user confusion | Setup check; export/import non-secret; explain per-machine keys. |
| M14 | Portal vs app | No compose on portal; wrong host | Match all hosts; no UI on login; use nwm/actual app; live test. |
| M15 | Adapter code sharing/classic scripts | Name collisions, load order | Single namespace; ordered manifest; shell selects one adapter; no imports. |
| M16 | Generic injection duplicate | Two bars if already loaded | Global guard; scripting only on action; check existing host. |
| M17 | Cloud provider 402/429 | Confusing failures | Specific error copy; manual retry; no silent fallback; link to billing/settings. |
| M18 | API keys in backup/export | Leak | Exclude by default; warn; never sync. |
| M19 | Package includes test/secret files | Accidental key/code exposure | Packaging allowlist only; verify zip contents. |
| M20 | Update from a different folder | Duplicate ID/extension confusion | Overwrite existing folder + Reload; document; pinned key helps. |
| M21 | CPU draft may omit “Best,” | Signature follows without a closing | v2 `ensureSignoff` appends a standard sign-off only when missing; test. |
| M22 | CPU cold prefill is slow (~10.6 s here; slower on laptop) | First offline fallback can take 20–35 s | Warm on profile switch/panel open; show “Loading local CPU model”; keep_alive; free fallback only on network failures. |
| M23 | Fact-check pass on CPU is another slow request | Offline draft doubles latency | Disable the fact-check pass for the CPU profile; show warnings for review. |
| M24 | CPU output is shorter than cloud (49–52 words) | User may expect 110–200 words offline | Label “Local CPU”; target 50–100 words; cloud/GPU remains the detailed default. |

### Severity: low

| # | Issue | Mitigation |
|---|---|---|
| L1 | Provider/model badge clutter | Small badge; settings to hide. |
| L2 | Model deprecation | Validate on request; clear error; picker. |
| L3 | Generic selection includes UI noise | Ask user to select only the thread; label context; preview. |
| L4 | Roundcube version changes | Adapter heuristics; fixtures; generic fallback. |
| L5 | Native clients expectation | Document webmail-only; separate future builds. |
| L6 | Chrome Web Store install | Unpacked/zip first; unlisted listing later. |

### Specific bugs to test

1. OpenCode model list with and without key; exact model ID; a model that uses
   `/responses`; error message.
2. OpenCode chat with a 1-token request; streaming; abort; 401.
3. OpenRouter `/models` size/search; one completion; optional headers.
4. SSE parser with split lines, CRLF, `[DONE]`, usage-only final chunk.
5. Auto-fallback: pull the network; verify Local CPU; restore; verify cloud.
6. Auto-fallback must not fire on 401/404; verify error + settings link.
7. Roundcube textarea: insert, edit, Send, Undo.
8. Roundcube iframe: same-origin access; insert, Send, Undo.
9. Roundcube popup compose: bar appears in the popup window.
10. Webmail login page: no button, no visible bar, no model request.
11. v1/v2 both loaded on Gmail: verify duplicate detection/toggle documentation.
12. Pinned ID: move folder, reload, settings/keys persist.
13. Setup with empty storage: no draft errors; Setup opens.
14. Key masking: key never appears in content script logs or exported JSON.
15. Package zip: no eval/test/fixtures/keys.
16. Cloud context cap: long thread doesn’t exceed model context or budget.
17. Detailed expansion on cloud: one result, no duplicate insert; Undo works.
18. Local CPU profile missing model: clear setup prompt, no infinite retry.
19. Gemma 3 4B CPU full prompt: facts, Friday confirmation, sign-off repair,
    cold vs warm timing.
20. Qwen3 4B must not be selectable as the default CPU model (reasoning leak).

## 15. Pre-build spikes and status

| Spike | Status | Notes |
|---|---|---|
| OpenCode Go `/models` + chat | **Live pass** | Separate provider with `https://opencode.ai/inference/go/openai/v1`; `/v1/models` returned 31 models. Hy4 flash (default) and DeepSeek V4.1 Flash both passed all 15 fixtures. The background port also drafted live with both, and the browser Test button/draft path works. `x-opencode-session`, reasoning effort and the 2,000-token cap are sent. |
| Windows local setup | **Dry-run passes; full install untested** | `setup-local.cmd` / `setup-local.ps1` detect Ollama, set the origin, find `gemma3:4b`, and print next steps. The full install branch still needs a fresh Windows profile/VM; offline fallback was live tested on the existing install. |
| OpenRouter | **List verified; test deferred** | Provider and model picker built; `/models` returned ~378 text models. Live chat test when a key exists. |
| Roundcube webmail | **Live pass** | Separate Roundcube adapter + MAIN-world `rcmail.editor` bridge. Live DOM inspected: nested quote tree, `#composebody_ifr`/`#tinymce`, `#_rc_sig`, plain textarea. HTML and plain fixtures pass Generate, Detailed and Undo. Full thread uses Earlier thread + latest target; no subject search. Live webmail test passed with cloud and Local CPU, including Insert, Detailed, Undo and Send. |
| Pinned extension ID | **Key set; pack and reload pass** | The manifest key is generated and the extension packs. The release keeps a stable ID across reloads and in-place rebuilds. Removing the extension clears local storage, so the folder stays at a stable path. |
| Local CPU benchmark | **Completed** | Ryzen 7 5800X CPU-only. Gemma 3 4B full prompt + reply-shape rule selected; 11/15 full suite and the 20-message thread passes with 116 words. Qwen3 4B rejected (reasoning leak); Qwen2.5 3B rejected (missed Friday, markdown); Llama 3.2 3B is a faster alternative but inverted the attachment instruction. Re-benchmark Gemma on the laptop. |

The OpenCode Go and Roundcube spikes are complete. OpenRouter and the full Windows
install branch remain non-blocking follow-ups for the 1.0.0 laptop install.

## 16. Open decisions / assumptions

- OpenCode Go is the user's plan; the key is entered in Setup, not shared in
  chat or committed. Hy4 flash is the default; DeepSeek V4.1 Flash 1017 is the
  alternative. Zen remains available for pay-as-you-go.
- OpenRouter support is built in but live testing is deferred until a key is
  available.
- Roundcube webmail allows cloud processing (user confirmed); still consent and document.
- Local CPU model is Gemma 3 4B with the reply-shape rule; laptop specs are
  unknown, so re-benchmark on the laptop. If Gemma is too slow, reduce context
  or accept shorter drafts; do not switch to a reasoning model.
- Roundcube compose may be textarea or iframe; adapter supports both and is live
  tested.
- No native mail clients in v2.
- v1 remains the desktop product; v2 is the laptop build.
- Generic webmail mode and the Local GPU profile are deferred past 1.0.0.

## 17. Definition of done — v2 1.0.0

- v1 root extension unchanged and still works on the desktop.
- v2 loads separately; pinned ID; clean release folder/zip/checksum; setup page.
- OpenCode Go (default), OpenCode Zen, OpenRouter, custom and Local CPU are
  built in; model lists are searchable/selectable; keys and models are stored.
- OpenCode Go live test passes; OpenRouter live chat remains deferred until a
  key is available.
- Cloud is default on laptop; Local CPU fallback works on network failure with
  Gemma 3 4B and the full prompt + reply-shape rule; no silent cloud fallback;
  sign-off enforced.
- Gmail adapter preserves v1 behavior and quality; live tested.
- Roundcube adapter works for HTML/TinyMCE and plain-text compose;
  login/2FA manual; nested quote read as Earlier thread + latest target;
  live Insert, Detailed, Undo and Send verified.
- No mail content logs, no key in repo, no auto-send.
- v1 and v2 coexistence documented; duplicate Gmail handled.
- START-HERE and SETUP let a fresh laptop install and configure in a few steps.
- Generic webmail mode is explicitly out of scope for 1.0.0.
