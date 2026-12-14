# Build Spec — Gmail Compose Copilot (v1)

Implementation spec for OpenCode. Read `PLAN.md` first. Vanilla JS, ES modules, **no build
step, no npm dependencies, no external fetch targets**. Chrome Manifest V3, unpacked extension.

---

## 1. File tree

```
gmail-compose-extension/
  manifest.json
  src/
    content.js      # UI, Gmail DOM, insertion, streaming client
    background.js   # service worker: Ollama streaming fetch, port server
    prompt.js       # pure prompt builder (unit-testable)
    panel.css       # panel/button styles (loaded into shadow roots)
  test/
    prompt.test.mjs # node --test, no deps
    ollama-smoke.mjs# manual smoke test against local Ollama
    fixture/
      compose.html  # static replica of a Gmail compose window (dev)
  README.md
  PLAN.md
  BUILD_SPEC.md
```

## 2. manifest.json

```json
{
  "manifest_version": 3,
  "name": "Gmail Compose Copilot (local)",
  "version": "0.1.0",
  "description": "Local-LLM 'Help me write' inside Gmail compose. No cloud.",
  "permissions": ["storage"],
  "host_permissions": ["https://mail.google.com/*", "http://localhost:11434/*"],
  "background": { "service_worker": "src/background.js", "type": "module" },
  "content_scripts": [{
    "matches": ["https://mail.google.com/*"],
    "js": ["src/content.js"],
    "css": ["src/panel.css"],
    "run_at": "document_idle"
  }]
}
```
No icons required. Do not add `activeTab`, `scripting`, or `<all_urls>`.

## 3. Gmail DOM contract

All selectors live in `content.js` top section, exported as one `SELECTORS` object.

| Thing | Selector / heuristic | Fallback |
|---|---|---|
| Compose body | `div[contenteditable="true"][aria-label*="Message Body" i]` | any `div[contenteditable="true"][role="textbox"]` inside `div[role="dialog"]` |
| Compose root | `body.closest('div[role="dialog"]')` | 10th ancestor of body |
| Quoted thread | `div.gmail_quote, blockquote.gmail_quote` inside body | none |
| Trimmed-content toggle | `[role="button"][aria-label*="trimmed" i], [aria-label*="trimmed" i]` | skip expansion |
| Subject (new mail) | `input[name="subjectbox"]` | none |
| Open conversation (fallback context) | `div[role="main"]` | none |

Gmail re-renders aggressively: use `MutationObserver(document.body, {childList:true, subtree:true})`,
debounced 100 ms, scan for compose bodies not already in a `WeakSet`, attach UI once each.
Ignore bodies inside the panel's own shadow host.

## 4. Context assembly — `gatherContext(body)`

1. If a quote exists:
   - If a trimmed-content toggle exists **inside the compose root**, click it once per compose
     (guard with a flag), wait 150 ms.
   - `text = quote.innerText`, normalize whitespace, collapse >2 blank lines.
2. Else if `div[role="main"]` exists and its `innerText` length > 300, use that
   (the conversation visible behind the compose overlay).
3. Else: context = `""` and the checkbox is disabled.
4. Truncate to `MAX_CONTEXT_CHARS = 48000`, keeping the **head** (Gmail quotes newest first),
   append `\n[... older messages truncated ...]` when cut. Return `{text, chars, source}`.

Never read `document.title`, inbox lists, or anything outside the compose root / open thread.

## 5. Prompt builder — `src/prompt.js`

Pure function, no DOM, no imports:

```js
export function buildMessages({ instruction, tone = "normal", context = "" })
```

System prompt (verbatim intent, may be polished):

> You draft email bodies for a busy professional. Write only the email body — no subject,
> no markdown, no commentary. Use a greeting and a sign-off ("Best," unless the thread uses
> another). Do not invent facts, names, dates, numbers, or commitments that are not present
> in the thread context or the user's instruction. If the instruction is vague, keep the draft
> short and non-committal. Match the thread's register and formality.

Tone addenda:
- `normal`: "Clear, professional, natural. Contractions are fine."
- `formal`: "Formal business register. No contractions. Complete sentences."
- `casual`: "Friendly and plain-spoken. Short sentences."
- `short`: "At most three sentences. No filler, no restating the thread."

User message:

```
WHAT I WANT TO SAY:
<instruction>

THREAD CONTEXT (most recent first, may be truncated):
<context>
```

When `context === ""`, omit that block entirely. Output target: 60–160 words unless tone is
`short` or the instruction implies otherwise.

## 6. Ollama client — `src/background.js`

Long-lived port so chunks can stream to the tab.

- Content script: `chrome.runtime.connect({name:"copilot"})`, sends
  `{type:"generate", id, messages, options}`.
- Background: `fetch("http://localhost:11434/api/chat", {method:"POST", body, signal})` with

```json
{
  "model": "gpt-oss-64k:latest",
  "stream": true,
  "think": "low",
  "keep_alive": "30m",
  "options": { "num_ctx": 65536, "temperature": 0.4, "top_p": 0.95 }
}
```

- Parse NDJSON line by line (`TextDecoderStream` or manual buffering), accumulate
  `message.content`, post `{type:"chunk", id, text}` per delta.
- Final object `{done:true}` → post `{type:"done", id, eval_count, eval_duration}`;
  compute tok/s = `eval_count / (eval_duration / 1e9)`.
- `{type:"abort", id}` → `AbortController.abort()`, then `{type:"done", id, aborted:true}`.
- Errors → `{type:"error", id, message}` with human sentences:
  - fetch TypeError: "Cannot reach Ollama on localhost:11434 — is it running?"
  - HTTP 404: "Model gpt-oss-64k:latest is not installed (`ollama pull gpt-oss:20b` and rebuild the 64k tag)."
  - other HTTP: status + body text (truncate 200 chars).
- One active generation per tab; the content script disables Generate while streaming.
- Warm-up: on panel open, send the same request with `messages:[{role:"user",content:"hi"}]`,
  `options.num_predict: 1`, `stream:false`; ignore output. Show "warming model…" until resolved.

## 7. UI — content script + shadow DOM

Host element `<div id="gcc-host">` appended to `document.body`, `position: fixed`, `z-index: 2147483000`.
Two shadow roots (button, panel) importing the same CSS text (`fetch(chrome.runtime.getURL("src/panel.css"))`).

- Button: 28×28, bottom-left of the compose root's `getBoundingClientRect()`
  (`left+8`, `bottom-44`), repositioned on scroll/resize via rAF throttle.
- Panel: 360 px wide, opens above the button; closes on Esc / outside click / second button click.
  Contents: header ("Draft with local model" + model badge), instruction textarea (3 rows,
  placeholder "e.g. Yes to Thursday, deck by Wed EOD, ask who owns pricing"),
  tone `<select>`, "Use thread context" checkbox (+ char count, disabled when no context),
  Generate / Stop buttons, preview area (streams text, `white-space: pre-wrap`),
  status line (model, tok/s, prompt chars, errors in red).
- Generate: disable inputs, stream into preview, on `done` **insert into compose body and keep
  panel open** with `Undo insert` (calls `document.execCommand('undo')`) and `Regenerate`.
- Keyboard: Ctrl+Enter generate; Esc close.
- Persist `{tone, useContext}` in `chrome.storage.local`; read once at start.

## 8. Insertion

- Focus body. If a quote exists: place caret at the **start** of the body
  (`range.selectNodeContents(body); range.collapse(true)`), insert `text + "\n\n"` so the draft
  sits above the quote. Else: caret at end, insert `text`.
- Primary: `document.execCommand('insertText', false, text)` (this is the only reliable path in
  Gmail's contenteditable and it populates the native undo stack).
- Fallback (if execCommand returns false): insert a text node at the range and dispatch
  `new InputEvent('input', {bubbles:true, inputType:'insertText', data:text})`.
- After insert, dispatch `input` once more so Gmail enables Send.

## 9. Tests

1. `test/prompt.test.mjs` — `node --test`:
   - tone addenda appear only for their tone;
   - empty context omits the THREAD CONTEXT block;
   - context truncation keeps the head and appends the marker at 48k chars;
   - instruction is always present verbatim.
2. `test/ollama-smoke.mjs` — `node test/ollama-smoke.mjs`: calls `/api/chat` with a fixed
   sample thread, prints draft + tok/s + prompt chars. Must run before Gmail testing.
3. `test/fixture/compose.html` — static Gmail-like compose (contenteditable with
   `aria-label="Message Body"`, a `div.gmail_quote` with 3 quoted messages). Dev instructions in
   README: add `"file:///*"` to `matches`, enable "Allow access to file URLs", open the fixture.
4. Manual checklist (README): button appears on reply + new mail; long-thread draft references
   facts; insert lands above quote; undo works; Stop aborts; Ollama stopped → clear error;
   DevTools Network shows only localhost:11434.

## 10. Pitfalls to handle

- Gmail clones nodes on reply/forward — never store references, re-detect each compose.
- Panel CSS must not leak into Gmail: shadow DOM only.
- Don't log mail content; log lengths and timings only.
- `num_ctx: 65536` forces a model reload if the running instance uses another ctx — first call after
  switching contexts is slow; warm-up request hides most of it.
- Trimmed-content labels are localised; always allow the "no expansion" path.
- If CORS still blocks the service worker, document (README) setting `OLLAMA_ORIGINS` to include
  `chrome-extension://<extension-id>` and restarting Ollama — do **not** work around it with a proxy.

## 11. Definition of done

- All files above exist; extension loads clean in `chrome://extensions` (no errors).
- `node --test` passes; smoke script produces a coherent draft in < 12 s.
- Manual checklist executed on real Gmail, results written into README.
- One git commit per logical step; final commit message: `v0.1.0: compose drafting with local model`.
