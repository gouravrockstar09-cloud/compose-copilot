# Gmail Compose Copilot (local LLM) — Plan

## Goal
Bring the "Gemini in Gmail" compose experience to Gmail using only a local model:
a **"✨ Write"** button inside Gmail compose that turns a short instruction into a
finished draft, optionally grounded in the thread you are replying to.

## Hard constraints
- **No cloud LLM.** Text generated only by Ollama on localhost (gpt-oss-64k, 100% GPU, RTX 4070 Ti SUPER 16 GB).
- **No Gmail API, no OAuth** in v1. The extension reads only what is already on the page:
  the compose box and the quoted thread inside it.
- No telemetry, no remote code, no analytics. Only network endpoint: `http://localhost:11434`.
- User reviews and sends manually. Nothing is ever sent automatically.

## v1 scope (agreed)
1. Floating "✨ Write" button on every Gmail compose window (new mail and reply).
2. Panel: instruction textarea, tone selector (Normal / Formal / Casual / Very short),
   "Use thread context" checkbox, Generate + Stop, streaming preview, stats.
3. Thread grounding: read `div.gmail_quote` inside the compose body (expand Gmail's
   trimmed content first); fall back to the open conversation DOM; cap ~48k chars,
   keeping the newest messages.
4. Insert draft into the compose body: above the quote in replies, at caret otherwise.
   Undo works via Gmail's native (execCommand) undo stack.
5. Streaming from Ollama `/api/chat`, abortable, with clear error states.

## Non-goals (later phases)
- Voice profile from sent mail (phase 2), tone refinement chips ("shorter", "warmer") (phase 2).
- Thread summaries; inbox-wide Q&A with a local index (nomic-embed-text) — allowed later,
  explicitly out of v1.
- Smart Compose (as-you-type): not feasible at this latency.
- Attachments, calendar, contact lookup.

## UX
- Button sits bottom-left of the compose window, 28 px, matches Gmail's icon-button look.
- Panel opens anchored to the button, ~360 px wide, closed with Esc.
- Generate = Ctrl+Enter. Streaming text appears in the panel; on completion it is inserted
  into the compose body automatically (Gmail-native undo removes it in one step).
- Status line shows model, tok/s, prompt chars. Errors are plain sentences.

## Privacy model
- Extension permissions: `storage` only. Host permissions: `mail.google.com` + `localhost:11434`.
- Mail text never leaves the machine. No content logging to console (lengths only).
- If Ollama is down, the extension does nothing else — no fallback to any cloud service.

## Success criteria
- 150-word draft in 3–10 s on gpt-oss-64k after warm-up; `ollama ps` shows 100% GPU.
- A reply draft to a real 10+ message thread references its actual specifics
  (names, dates, asks) and adds no invented facts.
- Insert → edit → send works in Gmail without re-typing; undo removes the insert cleanly.
- Zero requests outside localhost (verifiable in DevTools Network).

## Risks
- Gmail DOM changes: selectors are heuristic with fallbacks; keep them in one module.
- 20B local model quality < Gemini; mitigated by prompt constraints + user review.
- First call loads the model (~10–20 s); mitigated by a warm-up request when the panel opens.
- Very long threads exceed context; mitigated by newest-first truncation with a marker.
