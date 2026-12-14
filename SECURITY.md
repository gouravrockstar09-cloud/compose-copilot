# Security and privacy

## Supported versions

Security fixes apply to **v3** (`v3/`, version 3.0.1 and later). v2 and v1 are
legacy builds kept in the repository for reference and rollback.

## What the extension stores

- Settings and API keys are stored in `chrome.storage.local` for the current
  Chrome profile only. The extension does not use `chrome.storage.sync` and has
  no server, analytics, telemetry, or remote logging.
- Compose text, thread text, drafts and prompts are **not** persisted by the
  extension. They live in memory while the panel is open and are discarded when
  the tab closes. `Undo` stores the original compose content in memory only.
- The options page masks key fields and never logs them. API keys are not sent
  to content scripts; only the background service worker attaches keys to
  provider requests.

## When data leaves the machine

- **Cloud providers** (OpenCode Go, OpenCode, OpenRouter, Custom): clicking
  **Generate** (or a refinement chip / warning fact-check) sends the prepared
  thread context, intent, and draft to the selected provider. This is required
  for cloud drafting and is disclosed in Setup.
- **Local GPU / Local CPU** via Ollama on `127.0.0.1:11434`: thread text stays on
  the machine. Local providers must use a localhost URL; the background rejects
  non-local base URLs for Local GPU and Local CPU.
- Cloud fallback only goes **to local** on network errors/timeouts. Local models
  never fall back to cloud.
- The **Test** button sends a fixed short prompt, not mail. Model list and
  `/api/show` requests send only model/endpoint metadata.
- The model list and `/api/ps` calls go to the configured Ollama or cloud
  endpoint only.

## Key handling

- Keys are never committed to the repository, written to logs, copied to
  releases, or included in diagnostics. Release packaging scans for private keys
  and token patterns.
- Provider error text is redacted for common key patterns before display.
- Keys are stored in Chrome's local extension storage, which is readable by
  code running in the same Chrome profile. Use a dedicated key for this
  extension and rotate it if a machine/profile is shared or compromised.
- The options page uses `type="password"`, `autocomplete="off"`, and does not
  render saved keys as HTML.

## Extension hardening

- Manifest permissions are limited to `storage`; there is no `tabs`, `cookies`,
  `history`, `webRequest`, `clipboardRead`, or `management` permission.
- Host permissions are limited to Gmail, OpenCode, OpenRouter, and local Ollama.
  Other HTTPS origins are requested only when you configure a Custom endpoint.
- Roundcube content scripts run only on matching compose URLs on academic
  `.ac.in` hosts, not on arbitrary pages.
- The options page and compose panels are built with closed shadow roots and
  render model/thread text with `textContent`, not HTML injection.
- The Roundcube MAIN-world bridge accepts messages only from the same window and
  same origin.
- The background rejects messages and ports whose sender ID does not match this
  extension.
- Cloud provider endpoints must use HTTPS (localhost is allowed for local
  endpoints). Content Security Policy forbids remote scripts and inline script
  execution in extension pages.
- Setup scripts restrict `OLLAMA_ORIGINS` to this extension's pinned origin
  instead of a wildcard for new installs, and download the official Ollama
  installer to a unique temporary path.

## Known limitations

- Cloud mode is not private from the selected cloud provider. Use Local GPU or
  Local CPU if the thread must remain on the machine.
- If a cloud provider is selected, the mail thread and intent are sent to that
  provider by design; review its retention and privacy terms.
- Webmail page scripts have the same DOM access as any script on that page; the
  Roundcube bridge does not grant privileges beyond the page itself.
- A compromised Chrome profile, malicious extension, or local administrator can
  read local extension storage. The extension cannot protect against a
  compromised operating system or browser.
- Unpacked Chrome extensions do not auto-update. Download new releases from the
  GitHub Releases page and reload the folder.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting for this repository
(**Security → Report a vulnerability**) rather than opening a public issue with
exploit details. Include the version, browser, steps to reproduce, and impact,
and do not include real API keys or personal mail content.
