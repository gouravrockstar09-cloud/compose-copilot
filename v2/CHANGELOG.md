# Changelog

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
- A separate Local GPU profile for `gpt-oss-64k` is not in this release.
- Roundcube support is tuned to the current 1.6 Elastic DOM.
