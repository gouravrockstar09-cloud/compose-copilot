# Compose Copilot v3 — setup

Release **3.2.1**. For the short laptop path, use
[`START-HERE.md`](START-HERE.md); this file has the full details.

v3 is a drop-in upgrade for v2: it uses the same pinned extension ID and the same
`chrome.storage.local` settings key. Replace the files in your existing v2 folder
and click **Reload** to keep your key and settings. v1 in the repo root is still a
separate extension; do not enable v1 and v3 together on Gmail unless you expect
two sparkle buttons.

## 1. Load it

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select the `v3` folder (the folder containing `manifest.json`), not the repo
   root. If you are upgrading from v2, replace the contents of your existing v2
   folder with the v3 release and click **Reload** instead.
5. Setup should open automatically. If not, click the Compose Copilot toolbar
   icon and choose **Open Setup** in the popup, or open **Extension options**
   from `chrome://extensions`.

The manifest pins the extension ID, so local settings survive reloads and
in-place rebuilds. Keep the extension folder at a stable path; removing the
extension from Chrome clears its local storage, including the provider key.

## 2. Pick a provider

### OpenCode Go (subscription)

1. Paste your OpenCode Go key (`oc_sk_...`) into the **OpenCode Go** card.
2. **Hy4 flash** (`hy4-flash`) is preselected. Click **Test**, then
   **Save & use**. To use DeepSeek V4.1 Flash 1017 instead, click **Load models**
   and choose `deepseek-v4.1-flash`; both are 1M-context chat models and draw
   from your Go allowance.The Go base URL is `https://opencode.ai/inference/go/openai/v1`. Go requires a
stable `x-opencode-session` header; the extension sends one per compose panel.
Use the separate **OpenCode** card for Zen/Console pay-as-you-go billing.

The extension automatically sends `reasoning_effort: "none"` for Hy4 and
`"low"` for DeepSeek, and allows up to 2,000 output tokens. In the lab both
passed all 15 fixtures; Hy4 was roughly twice as fast (2.6 s vs 4.3 s median)
and produced the more detailed long-thread draft.

If DeepSeek V4.1 Flash returns 403 or `EntitlementError`, open the OpenCode
Console, go to **Settings → Privacy → Regions**, and select **Global**; DeepSeek
is blocked in the default Europe/US-only region setting.

Go is marketed for coding-agent traffic. The extension sends the required
session header, but if your workspace policy blocks non-coding use, use the
pay-as-you-go **OpenCode** card instead.

### OpenCode (Zen / pay-as-you-go)

1. Paste an OpenCode key (`oc_sk_...`) into the OpenCode card.
2. Click **Load models**.
3. Pick a chat model with enough context for your mail. The list shows context
   and price. Models that recommend `messages`/`responses` are marked; v3 uses
   chat completions, so prefer a model marked `chat-completions`.
4. Click **Test**, then **Save & use**.

The default base URL is
`https://opencode.ai/inference/openai/v1`. The older
`https://opencode.ai/zen/v1` alias also responds and can be set under
**Advanced: base URL** if needed.

Free-tier models may require the official OpenCode client; paid models work
from this extension. If a model returns 404 or 403, try another model or the
other base URL.

### OpenRouter

1. Paste a key (`sk-or-v1-...`).
2. **Load models**, search, and pick a chat model.
3. **Test**, then **Save & use**.

OpenRouter's list is large; the search box filters it. Long threads need a model
with at least ~8k context; the extension caps cloud context at 8k tokens.

### Local GPU (recommended with NVIDIA GPU)

**Windows 11 one-click setup:**

1. In the `v3` extension folder, double-click `setup-gpu.cmd`.
2. The script detects your NVIDIA GPU and VRAM, then:
   - sets `OLLAMA_ORIGINS=chrome-extension://lecbibepcmemppkkndglbcbifnfmlglj`,
   - sets `OLLAMA_KV_CACHE_TYPE=q8_0`, `OLLAMA_FLASH_ATTENTION=1`,
     `OLLAMA_NUM_PARALLEL=1` and `OLLAMA_MAX_LOADED_MODELS=1`,
   - restarts Ollama,
   - downloads the tier model if missing,
   - tests GPU split and tok/s.
3. On a 16 GB card it selects **`gemma4:12b-it-qat`** at **65,536 context**,
   thinking **off**. This is the lab winner: 14/15 fixtures (the miss is literal
   “no blockers” wording), ~54 tok/s, and only ~7.8 GB VRAM at 64k.
4. Back in the extension, open **Local GPU** and click **Check Ollama**. Pick
   `gemma4:12b-it-qat`, Context **64k**, Thinking **Off**, then click **Test**.
   The status should read `OK · 100% GPU · 64k ctx · ~54 tok/s`.
5. Keep cloud active for automatic fallback, or click **Use this provider** to
   draft on the GPU only.

**Speed alternative:** select `gpt-oss:20b`, Context **32k**, Thinking **Low**.
It runs at ~118 tok/s (12–14/15 fixtures depending on run) but uses ~12.8 GB
VRAM. `qwen3.5:9b-q8_0` scored 11/15 and failed with thinking on; it is not
recommended. `qwen3.8:27b` (~18 GB) and `gemma4:26b` (16–19 GB) do not fit in
16 GB.

The script restarts Ollama, so any model currently loaded is unloaded. A log is
written to `%LOCALAPPDATA%\ComposeCopilot\gpu-setup.log`. Useful flags:
`-Model`, `-Context`, `-NoInstall`, `-NoPull`, `-NoRestart`, `-SkipTest`, `-Yes`.

If the Test status shows less than 100% GPU, lower Context to 32k, close
GPU-heavy apps, or pick a smaller model. `Test` reads `/api/ps` and warns when a
model spills to CPU.

### Local CPU (offline fallback)

**Windows 11 one-click setup:**

1. In the `v3` extension folder, double-click `setup-local.cmd`.
2. The script asks for confirmation, then:
   - installs Ollama from the official installer if needed,
   - sets `OLLAMA_ORIGINS=chrome-extension://lecbibepcmemppkkndglbcbifnfmlglj`,
   - restarts Ollama,
   - downloads `gemma3:4b` (about 3.3 GB) if missing,
   - tests the model with `num_ctx 4096`, `num_predict 4`, `num_gpu 0`.
3. If Windows shows a SmartScreen prompt, choose **More info → Run anyway**. The
   script only downloads from `ollama.com`.
4. Back in the extension, open **Local CPU**, click **Check Ollama**, then
   **Test**.
5. If you changed the model, click **Save changes**. To keep cloud as the active
   provider, stop here; Local CPU is still used automatically as the last local
   fallback. To draft offline on purpose, click **Use this provider**.

The script restarts Ollama, so any model currently loaded is unloaded. A log is
written to `%LOCALAPPDATA%\ComposeCopilot\setup.log`.

Manual setup, if you prefer:

```powershell
# install Ollama from https://ollama.com/download if needed
setx OLLAMA_ORIGINS "chrome-extension://lecbibepcmemppkkndglbcbifnfmlglj"
# quit Ollama from the tray and reopen it
ollama pull gemma3:4b
```

The CPU profile runs with `num_ctx 4096`, `num_predict 350`, thinking off and
`num_gpu 0`. In the lab it produced 116–123 words with all required facts on a
20-message thread, in about 20–25 s on a Ryzen 7 5800X. A laptop may be slower.
CPU drafts occasionally invent a supporting date or location — review before
sending.

### Custom OpenAI-compatible endpoint

1. Enter the base URL, model ID and optional key.
2. Click **Load models** or type the exact model ID.
3. Grant the endpoint permission when Chrome asks.
4. **Test**, then **Save & use**.

Cloud endpoints must use HTTPS. `localhost` and `127.0.0.1` are allowed for
local servers such as LM Studio.

## 3. Fallback behavior

- Cloud is the default.
- If a cloud request fails with a network error or timeout, the extension tries
  **Local GPU** first (if configured), then **Local CPU** (if configured).
- If Local GPU fails (out of memory, model missing, connection error), it falls
  back to Local CPU. Local models never fall back to cloud.
- The bar shows the actual step: “OpenCode Go unavailable — using Local GPU…” or
  “Local GPU unavailable — using Local CPU…”.
- It never falls back on a rejected key, missing cloud model, rate limit or
  provider error.
- To switch manually, open Setup and choose another provider.

## 4. Use it in Gmail

1. Open a reply or a new compose window.
2. Click the teal sparkle at the bottom-right of the compose body.
3. Type one line of intent, for example:
   `Yes to Thursday, deck by Wed EOD, ask who owns pricing`.
4. Press Enter or click **Generate**.
5. The draft appears in the panel, not in the compose body. Review it, use
   **Shorter**, **Detailed**, **Formal** or **Warmer** if needed, then click
   **Insert**. Nothing is inserted automatically. After insertion, **Undo**,
   **Regenerate** or **Copy** are available.

The draft is never sent automatically.

## 5. Writing style, variants and subject

- Open Setup -> **Writing style** to add **Custom instructions** (up to 1,500
  characters), a separate **Preferred sign-off** (up to 60 characters), and
  optional **Your name in threads** / **Your email in threads** (80/120 chars).
  The identity fields are used locally to recognize messages you already sent,
  so follow-ups on your own sent mail are written as follow-ups rather than as a
  reply to yourself. Gmail account identity is detected automatically when
  available. Click **Save & use** / **Save changes**. The cloud note in that
  card appears only when the active provider is cloud; Local GPU and Local CPU
  show a neutral local line and never send instructions off the machine.
- **More options** in the panel generates two alternatives (Option 1/2/3) on
  demand when a draft is ready. It works on cloud and Local GPU and is disabled
  with a tooltip on Local CPU.
- The **Subject** chip appears only when the compose has a blank subject field
  on a new message. Click **Suggest subject**, then **Insert subject**; nothing
  is auto-inserted or filled into a reply subject.
- Editing the rough-context/intent box after a draft shows a **Context changed**
  status and highlights **Regenerate**; press Enter or click **Regenerate** to
  rebuild from the current text. Stale variants/subject suggestions are cleared,
  and an inserted draft is replaced. **More options** and **Subject** always use
  the current intent.
- Keyboard: Enter in the intent box generates (or regenerates when a draft is
  ready); Esc stops an in-flight request or closes the panel; Alt+Enter inserts
  the active draft when Insert is available. **Retry** appears after a failed
  draft, subject, variant or rewrite.

## 6. Privacy

- Keys and settings are stored in `chrome.storage.local` for this Chrome profile.
- They are not synced and never written to logs.
- Cloud providers receive the thread, your intent, the draft, and any active
  custom instructions / preferred sign-off when you click Generate, Suggest
  subject, More options or a refinement chip. Local GPU and Local CPU keep them
  on the machine.
- **Export settings** in Setup downloads a JSON backup without any API keys.
  **Import settings** accepts settings only and never changes existing keys.
  **Copy diagnostics** contains no keys, mail text or custom-instruction text.
- Generic webmail mode is injected only when you click **Draft on this page** in
  the toolbar popup, and reads only the compose box and bounded thread regions.
- No analytics, no remote code, no auto-send.

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| “Set up Compose Copilot first” | Open Setup, finish a provider card, click **Save & use**. |
| 401 from OpenCode/OpenRouter | Re-paste the key; check it is the API key, not a login token. |
| 403 from a provider | Check key permissions and the base URL. |
| OpenCode Go 403 / EntitlementError | Use the **OpenCode Go** card, confirm the Go subscription, and set Regions to Global for DeepSeek. |
| 404 model | Pick another model; the provider may have retired it. |
| 429 | Wait and retry; the provider is rate limiting. |
| Local model not set up | Double-click `setup-gpu.cmd` (GPU) or `setup-local.cmd` (CPU), then click **Check Ollama**. |
| GPU test shows spilling to CPU | Lower Context to 32k/16k, close GPU-heavy apps, or choose a smaller model. |
| Gemma draft is empty | Set Thinking to **Off**; reasoning can consume the output cap. |
| Setup script blocked by Windows | Choose **More info → Run anyway**; the scripts download only from `ollama.com` and your Ollama host. |
| Ollama “Can't reach” | Start Ollama and check `http://127.0.0.1:11434`. |
| Ollama refuses the extension | Set `OLLAMA_ORIGINS=chrome-extension://lecbibepcmemppkkndglbcbifnfmlglj` and restart Ollama. |
| CPU draft is slow | It is the last-resort fallback. Use cloud or Local GPU for important or long threads. |
| Gmail shows two sparkles | v1 and v3 are both loaded; disable one in `chrome://extensions`. |
| "Compose box not found" in generic/Outlook mode | Open a reply or new message, then click the toolbar icon -> **Draft on this page** again. Use **Report issue** if it still fails. |
| Enable Roundcube button missing | It appears only on HTTPS pages that are not built-in Roundcube hosts. Reload the tab after enabling. |
| Panel buttons look unresponsive | Reload the extension in `chrome://extensions`; after an extension update, refresh already-open webmail tabs. |

## 8. Outlook Web

**Outlook Web:** open `outlook.cloud.microsoft` (or an older Outlook Web host),
open a reply or new message, click the toolbar icon, and choose **Draft on this
page**. The Outlook adapter attaches to the visible message body, excludes the
`To`/`Cc`/`Bcc` editors and hidden drafts, reads reading-pane messages in
chronological order, and inserts before the quote/signature boundary. Localized
Outlook UI is handled with structural fallbacks. This is injected only for the
current tab via `activeTab`; there is no automatic content script on Outlook.

## 9. Roundcube and generic webmail

The Roundcube adapter is built in for Roundcube 1.6 Elastic compose pages on
academic `.ac.in` hosts (`https://*.ac.in/*`). It activates only when the
compose DOM is present.

**Any other HTTPS Roundcube host:** open the webmail page, click the Compose
Copilot toolbar icon, click **Enable Roundcube on this site**, and approve the
site permission prompt. The adapter is registered for that exact HTTPS origin
(`https://<host>/*_task=mail*`) and injected into the current tab immediately.
Click **Disable Roundcube on this site** in the popup, or **Remove** in Setup's
Sites card, to unregister it and revoke permission. The existing panel remains
until the tab reloads.

Log in normally, open a reply or new compose, and click the sparkle. On a reply,
the adapter reads the nested quoted thread and sends the earlier thread plus the
latest target message. The draft appears in the panel; click **Insert** to place
it before your Roundcube signature. Nothing is inserted automatically. Undo
restores the exact original compose content. HTML/TinyMCE and plain-text compose
are both supported.

Cloud processing is used when the active provider is cloud; use Local GPU or
Local CPU if the thread must stay on the machine. Nothing is sent until you
click Generate. If the compose quote does not contain the previous mail, the
adapter falls back to the quoted message and shows a warning.

**Generic webmail:** on other webmail sites, click the toolbar icon and choose
**Draft on this page**. The adapter detects the compose box (textarea or
contenteditable, including common Outlook Web, Proton, Fastmail, Zoho and Yahoo
shapes), reads the thread automatically, and opens the panel. There is no
text-selection workflow. If no compose box is found, a brief notice tells you to
open a reply or new message and click Compose Copilot again.

Generic mode limitations: top frame only; cross-origin iframe editors and
shadow-DOM/exotic rich editors may not be detected or inserted into; detection is
best effort. No page-wide scraping is performed.

## 10. Reporting a site that does not work

Use **Report issue** in the “Compose box not found” notice, the small **Report**
link in a panel, or **Report a problem on this page** in the toolbar popup. The
extension collects adapter/detection evidence locally, opens a prefilled GitHub
issue draft, and leaves submission to you. The report excludes API keys, mail
text, drafts, subjects, sender/recipient details, input values, prompts and
settings content. On GitHub you can review/edit the draft (including removing
the site hostname) before clicking **Submit new issue**.

If the prefilled URL is too large, Compose Copilot opens a local report page
where you can copy/download the report and open the GitHub issue manually.

## 11. Package for the laptop

From the repo root:

```powershell
powershell -ExecutionPolicy Bypass -File v3/scripts/package.ps1
```

The script runs the smoke tests and writes a clean release folder plus:

- `v3/dist/compose-copilot-v3-3.2.1.zip`
- `v3/dist/compose-copilot-v3.zip` (stable name)
- `v3/dist/SHA256SUMS.txt`

Copy the zip to the laptop, extract it to a permanent folder, and load that
folder as an unpacked extension. The zip contains no tests, fixtures, eval data
or keys.

To update, replace the contents of the same folder and click **Reload** in
`chrome://extensions`. Settings and the key persist. Removing the extension
clears its local storage, so avoid removing it unless you intend to reconfigure.
