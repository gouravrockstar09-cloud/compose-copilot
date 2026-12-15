# Security and privacy

## Supported versions

Security fixes apply to **v3** (`v3/`, version 3.2.0 and later). v2 and v1 are
legacy builds kept in the repository for reference and rollback.

## What the extension stores

- Settings, API keys, custom writing instructions and preferred sign-off are
  stored in `chrome.storage.local` for the current Chrome profile only. The
  extension does not use `chrome.storage.sync` and has no server, analytics,
  telemetry, or remote logging.
- Any-host Roundcube sites you enable are stored in `chrome.storage.local` under
  `cc3_roundcube_sites` as `https://host` origins. Removing a site deletes the
  entry and revokes the origin permission.
- Compose text, thread text, drafts, subject suggestions and prompts are **not**
  persisted by the extension. They live in memory while the panel is open and
  are discarded when the tab closes. `Undo` stores the original compose content
  in memory only (textarea value/selection or contenteditable HTML snapshot).
- The options page masks key fields and never logs them. API keys are not sent
  to content scripts; only the background service worker attaches keys to
  provider requests.

## When data leaves the machine

- **Cloud providers** (OpenCode Go, OpenCode, OpenRouter, Custom): clicking
  **Generate**, **More options**, **Subject**, a refinement chip, or a retry
  sends the prepared thread context, intent, draft, and any active custom
  instructions / preferred sign-off to the selected cloud provider. The prompt
  rules keep custom instructions lower priority than facts/no-invention rules;
  custom instructions are not included in grounding or subject prompts.
- **Local GPU / Local CPU** via Ollama on `127.0.0.1:11434`: thread text, custom
  instructions, sign-off and drafts stay on the machine. Local providers must
  use a localhost URL; the background rejects non-local base URLs for Local GPU
  and Local CPU. No cloud warning or note is shown as a warning in local mode.
- Cloud fallback only goes **to local** on network errors/timeouts. Local models
  never fall back to cloud.
- The **Test** button sends a fixed short prompt, not mail. Model list and
  `/api/show` requests send only model/endpoint metadata.
- The model list and `/api/ps` calls go to the configured Ollama or cloud
  endpoint only.
- **Export settings** downloads a JSON file containing active provider,
  fallback/grounding flags, custom instructions, sign-off and provider profiles
  (base URL/model/context/thinking) with **all `apiKey` fields removed** and no
  site permissions. **Import settings** validates schema, provider IDs, base
  URLs and lengths atomically, and ignores any `apiKey` fields in the file; keys
  already in `chrome.storage.local` are left untouched.
- **Copy diagnostics** writes JSON to the clipboard with version, provider/model,
  fallback/grounding flags, booleans for whether custom instructions/sign-off are
  set, Roundcube site count, and optional local Ollama reachability/model info.
  It contains no API keys, email addresses, mail/thread/draft text, custom
  instruction text, sign-off text, or site hostnames.
- **Report issue** is user-triggered only. It collects adapter/profile, browser,
  version, public provider flags, site host/route flags, frame accessibility,
  candidate element metadata (tag/role/aria-label/placeholder/class/id/rect),
  thread counts, a structural DOM outline and a short metadata event trace. It
  never collects API keys, input values, text nodes, mail/thread/draft/subject
  content, sender/recipient details, prompts, custom instructions or sign-off.
  The background applies another redaction pass for key/email/long-token/URL
  patterns before building a GitHub issue draft. Nothing is uploaded by the
  extension; opening a prefilled GitHub issue requires the user to review and
  click **Submit new issue** on GitHub. The full report may be held in
  `chrome.storage.session` (memory only) for the local report page and is
  cleared when the browser session ends.

## Key handling

- Keys are never committed to the repository, written to logs, copied to
  releases, included in exports/diagnostics, or sent to content scripts. Release
  packaging scans for private keys and token patterns.
- Provider error text is redacted for common key patterns before display.
- Keys are stored in Chrome's local extension storage, which is readable by
  code running in the same Chrome profile. Use a dedicated key for this
  extension and rotate it if a machine/profile is shared or compromised.
- The options page uses `type="password"`, `autocomplete="off"`, and does not
  render saved keys as HTML.

## Extension hardening

- Manifest permissions are `storage`, `activeTab` and `scripting`. There is no
  `tabs`, `cookies`, `history`, `webRequest`, `clipboardRead`, or `management`
  permission. The toolbar popup uses `activeTab` for the current tab only.
- Host permissions are limited to Gmail, OpenCode, OpenRouter, and local Ollama.
  Other HTTPS origins (Custom endpoints, any-host Roundcube) are requested only
  through `optional_host_permissions` when you enable them.
- Roundcube built-in content scripts still run only on
  `https://*.ac.in/*_task=mail*`. Any-host Roundcube registration requires an
  exact `https://<host>` origin, verifies `chrome.permissions.contains` before
  registering, matches only `https://<host>/*_task=mail*`, and unregisters
  scripts and removes permission on Disable/Remove. Stored registrations are
  reconciled on startup/install and stale entries are pruned.
- Generic webmail and the Outlook Web profile (`src/generic.js`) are never static
  content scripts. They are injected by `chrome.scripting.executeScript` only
  when you click **Draft on this page** in the toolbar popup, using the
  `activeTab` grant. The adapter skips Gmail/built-in Roundcube and existing
  adapter hosts, reads only visible compose editors and bounded message/thread
  regions (never the whole document), excludes recipient fields, and shows a
  notice instead of UI when no compose box is found. It does not read selected
  text or run in cross-origin iframes.
- All shell panels and the popup use closed shadow roots / DOM APIs and render
  page/model/subject text with `textContent`, not HTML injection. Subject
  suggestions are sanitized to a single plain line and inserted via the input
  value; nothing is auto-inserted.
- The Roundcube MAIN-world bridge accepts messages only from the same window and
  same origin; both Roundcube scripts guard against duplicate injection.
- The background rejects runtime messages and ports whose sender ID does not
  match this extension, including `subject`, `sites*` and `diagnostics` messages.
- Cloud provider endpoints must use HTTPS (localhost is allowed for local
  endpoints). Content Security Policy forbids remote scripts and inline script
  execution in extension pages.
- Setup scripts restrict `OLLAMA_ORIGINS` to this extension's pinned origin
  instead of a wildcard for new installs, and download the official Ollama
  installer to a unique temporary path.

## Known limitations

- Cloud mode is not private from the selected cloud provider. Use Local GPU or
  Local CPU if the thread must remain on the machine.
- If a cloud provider is selected, the mail thread, intent, draft and active
  writing preferences are sent to that provider by design; review its retention
  and privacy terms.
- Generic webmail detection is best effort. It can miss or misidentify unusual
  editors; shadow-DOM editors, exotic rich editors and cross-origin iframe
  editors are unsupported. It never broadens page access beyond the one active
  tab you explicitly inject it into.
- Webmail page scripts have the same DOM access as any script on that page; the
  Roundcube bridge and generic adapter do not grant privileges beyond the page
  itself.
- A compromised Chrome profile, malicious extension, or local administrator can
  read local extension storage. The extension cannot protect against a
  compromised operating system or browser.
- Unpacked Chrome extensions do not auto-update. Download new releases from the
  GitHub Releases page and reload the folder.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting for this repository
(**Security -> Report a vulnerability**) rather than opening a public issue with
exploit details. Include the version, browser, steps to reproduce, and impact,
and do not include real API keys or personal mail content.
