# Compose Copilot v2 — setup

Release **1.0.0**. For the short laptop path, use
[`START-HERE.md`](START-HERE.md); this file has the full details.

v2 is a separate extension. It does not modify or replace v1. You can keep v1
loaded while you try v2, but run them in different Chrome profiles or expect two
sparkle buttons on Gmail until you disable one.

## 1. Load it

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select the `v2` folder (the folder containing `manifest.json`), not the repo
   root.
5. Setup should open automatically. If not, click the Compose Copilot toolbar
   icon, or open **Extension options** from `chrome://extensions`.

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
   and price. Models that recommend `messages`/`responses` are marked; v2 uses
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

### Local CPU (offline)

**Windows 11 one-click setup:**

1. In the `v2` extension folder, double-click `setup-local.cmd`.
2. The script asks for confirmation, then:
   - installs Ollama from the official installer if needed,
   - sets `OLLAMA_ORIGINS=chrome-extension://*`,
   - restarts Ollama,
   - downloads `gemma3:4b` (about 3.3 GB) if missing,
   - tests the model with `num_ctx 4096`, `num_predict 4`, `num_gpu 0`.
3. If Windows shows a SmartScreen prompt, choose **More info → Run anyway**. The
   script only downloads from `ollama.com`.
4. Back in the extension, open **Local CPU**, click **Check Ollama**, then
   **Test**.
5. If you changed the model, click **Save changes**. To keep cloud as the active
   provider, stop here; Local CPU is still used automatically when the cloud is
   unreachable. To draft offline on purpose, click **Use this provider**.

The script restarts Ollama, so any model currently loaded is unloaded. A log is
written to `%LOCALAPPDATA%\ComposeCopilot\setup.log`.

Manual setup, if you prefer:

```powershell
# install Ollama from https://ollama.com/download if needed
setx OLLAMA_ORIGINS "chrome-extension://*"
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
- If a cloud request fails with a network error or timeout and Local CPU is
  configured, the extension retries once with the local model. The bar shows
  “Cloud unavailable — using Local CPU…”.
- It never falls back on a rejected key, missing model, rate limit or provider
  error.
- It never switches from Local CPU to cloud automatically.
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

## 5. Privacy

- Keys and settings are stored in `chrome.storage.local` for this Chrome profile.
- They are not synced and never written to logs.
- Cloud providers receive the thread, your intent and the draft when you click
  Generate. Local CPU keeps the thread on the machine.
- No analytics, no remote code, no auto-send.

## 6. Troubleshooting

| Symptom | Fix |
|---|---|
| “Set up Compose Copilot first” | Open Setup, finish a provider card, click **Save & use**. |
| 401 from OpenCode/OpenRouter | Re-paste the key; check it is the API key, not a login token. |
| 403 from a provider | Check key permissions and the base URL. |
| OpenCode Go 403 / EntitlementError | Use the **OpenCode Go** card, confirm the Go subscription, and set Regions to Global for DeepSeek. |
| 404 model | Pick another model; the provider may have retired it. |
| 429 | Wait and retry; the provider is rate limiting. |
| Local model not set up | Double-click `setup-local.cmd` in the v2 folder, then click **Check Ollama**. |
| Setup script blocked by Windows | Choose **More info → Run anyway**; the script downloads only from `ollama.com`. |
| Ollama “Can't reach” | Start Ollama and check `http://127.0.0.1:11434`. |
| Ollama refuses the extension | Set `OLLAMA_ORIGINS=chrome-extension://*` and restart Ollama. |
| CPU draft is slow | It is a fallback. Use cloud for important or long threads. |
| Gmail shows two sparkles | v1 and v2 are both loaded; disable one in `chrome://extensions`. |

## 7. Roundcube webmail

The Roundcube adapter is built in for Roundcube 1.6 Elastic compose pages on
academic `.ac.in` hosts (`https://*.ac.in/*`). It activates only when the
compose DOM is present.

Log in normally, open a reply or new compose, and click the sparkle. On a reply,
the adapter reads the nested quoted thread and sends the earlier thread plus the
latest target message. The draft appears in the panel; click **Insert** to place
it before your Roundcube signature. Nothing is inserted automatically. Undo
restores the exact original compose content. HTML/TinyMCE and plain-text compose
are both supported.

Cloud processing is used when the active provider is cloud; use Local CPU if the
thread must stay on the machine. Nothing is sent until you click Generate.

If the compose quote does not contain the previous mail, the adapter falls back
to the quoted message and shows a warning. It does not search other folders by
subject, so it won't pull in unrelated mail.

## 8. Package for the laptop

From the repo root:

```powershell
powershell -ExecutionPolicy Bypass -File v2/scripts/package.ps1
```

The script runs the smoke tests and writes a clean release folder plus:

- `v2/dist/compose-copilot-v2-1.0.0.zip`
- `v2/dist/compose-copilot-v2.zip` (stable name)
- `v2/dist/SHA256SUMS.txt`

Copy the zip to the laptop, extract it to a permanent folder, and load that
folder as an unpacked extension. The zip contains no tests, fixtures, eval data
or keys.

To update, replace the contents of the same folder and click **Reload** in
`chrome://extensions`. Settings and the key persist. Removing the extension
clears its local storage, so avoid removing it unless you intend to reconfigure.
