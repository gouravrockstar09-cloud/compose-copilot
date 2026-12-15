# Compose Copilot v3 — start here

Version 3.2.0 · Windows 11 · Chrome 120 or newer

v3.2 adds dedicated Outlook Web support and a one-click problem report flow on
top of v3.1's generic webmail, any-host Roundcube, writing style, variants,
subject suggestions, toolbar popup and backup/diagnostics. It is a drop-in
upgrade from v2/v3.0.x/v3.1: the extension ID and `cc2_settings` storage key are
unchanged, so your key and settings stay.

## What you need

- Chrome on the laptop.
- An OpenCode Go key (`oc_sk_...`) for cloud drafting. Get it from your OpenCode
  account; do not put it in a chat, a repo or a screenshot.
- Optional Local GPU: an NVIDIA GPU (16 GB recommended) with current drivers and
  about 8 GB free disk for the model.
- Optional Local CPU: about 4 GB free disk for `gemma3:4b`.

## 1. Install or upgrade

**Upgrading from v2, v3.0.x or v3.1 (keeps your key and settings):**

1. Replace the contents of your existing Compose Copilot extension folder with
   the v3.2.0 release files.
2. Open `chrome://extensions` and click **Reload** on Compose Copilot.
3. The extension ID is the same, so your stored key and settings stay.

**New install:**

1. Extract `compose-copilot-v3-3.2.0.zip` (or `compose-copilot-v3.zip`) to a
   path you will keep, for example `C:\Users\<you>\Apps\compose-copilot-v3`.
2. Open that folder and confirm `manifest.json` is directly inside it.
3. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**,
   and select the folder.
4. Setup opens automatically. If it does not, click the Compose Copilot toolbar
   icon and choose **Open Setup**, or **Details -> Extension options**.

The extension is named **Compose Copilot v3** and should show version **3.2.0**.

## 2. Connect OpenCode Go (cloud)

1. In the **OpenCode Go** card, paste your key into the masked field.
2. Leave the model as **`hy4-flash`**.
3. Click **Test**, then **Save & use**.
4. The line at the top should read **Active: OpenCode Go · hy4-flash**.

`deepseek-v4.1-flash` is the alternative. Click **Load models**, pick it, then
**Test** and **Save & use**. If it returns 403 or `EntitlementError`, set the
OpenCode Console privacy region to **Global**.

## 3. Local GPU (recommended if you have an NVIDIA GPU)

1. In the extension folder, double-click `setup-gpu.cmd`.
2. If Windows shows SmartScreen, choose **More info -> Run anyway**.
3. The script detects your GPU and VRAM, configures Ollama for GPU (flash
   attention, q8 KV cache, one model at a time), restarts Ollama, downloads the
   model if needed, and runs a GPU test. On a 16 GB card it selects
   `gemma4:12b-it-qat` at 65,536 context.
4. Back in Setup, open the **Local GPU** card and click **Check Ollama**.
5. Select **`gemma4:12b-it-qat`**, Context **64k**, Thinking **Off**.
6. Click **Test**. You should see something like
   `OK · 100% GPU · 64k ctx · 53.7 tok/s`.
7. Keep **OpenCode Go** active to use GPU automatically when the cloud is
   unreachable, or click **Use this provider** to draft on the GPU only.

If the test says less than 100% GPU, lower the context to 32k or choose a smaller
model. **Speed alternative:** `gpt-oss:20b`, Context **32k**, Thinking **Low**
(~118 tok/s, ~12.8 GB VRAM).

The script logs to `%LOCALAPPDATA%\ComposeCopilot\gpu-setup.log`. It restarts
Ollama, so any model currently loaded is unloaded. Advanced options:
`setup-gpu.ps1 -Model <tag> -Context <n>`.

## 4. Optional Local CPU (offline last resort)

1. In the extension folder, double-click `setup-local.cmd`.
2. The script installs Ollama if needed, allows the extension, downloads
   `gemma3:4b` (about 3.3 GB), and runs a CPU-only test.
3. Back in Setup, open **Local CPU**, click **Check Ollama**, then **Test**.
4. Keep cloud active for automatic fallback. Local CPU is used after Local GPU
   when local fallback is needed.

Offline CPU drafts are shorter and slower (20–35 s on a long thread on a desktop
CPU). Review dates and names before sending.

## 5. Writing style (optional)

Open Setup -> **Writing style**:

- **Custom instructions** (up to 1,500 characters), for example:
  `I'm a video editor. Keep replies under 120 words. Never promise discounts.`
- **Preferred sign-off** (up to 60 characters), for example `Cheers,`.
- Click **Save changes**.

The cloud note in that card appears only when a cloud provider is active. On
Local GPU or Local CPU the card shows a neutral local line and nothing leaves
the machine.

## 6. Try it

**Gmail:**

1. Open a reply or a new compose window.
2. Click the teal sparkle at the bottom-right of the body.
3. Type one line, for example `Yes to Thursday, deck by Wed EOD`.
4. Press Enter or click **Generate**.
5. Review the draft. Use **Shorter / Detailed / Formal / Warmer**, **More
   options** (2 extra alternatives, cloud/Local GPU only), or **Subject** (new
   compose with a blank subject).
6. Click **Insert**, or press **Alt+Enter** when Insert is available. **Undo**
   restores the original compose. **Esc** stops a request or closes the panel.

**Outlook Web:**

1. Open Outlook Web (`outlook.cloud.microsoft`, `outlook.office.com`,
   `outlook.office365.com`, `outlook.live.com` or `outlook.com`).
2. Open a reply or new message, then click the Compose Copilot toolbar icon and
   choose **Draft on this page**.
3. The Outlook adapter attaches to the message body, reads the reading-pane
   thread, and uses the same Generate -> review -> Insert flow. Recipient fields
   and hidden drafts are ignored; insertion stops before the quoted message and
   signature.

**Built-in Roundcube (.ac.in):**

1. Log in to your webmail as usual.
2. Open a reply. The adapter reads the quoted thread as the full conversation.
3. Click the sparkle and use the same Generate -> review -> Insert flow.

**Any other HTTPS Roundcube host:**

1. Open the webmail site and click the Compose Copilot toolbar icon.
2. Click **Enable Roundcube on this site** and allow the site permission prompt.
3. Open a reply or new compose and click the sparkle. To remove it later, use
   **Disable Roundcube on this site** in the popup or **Remove** in Setup's
   **Sites** card.

**Other webmail sites (generic):**

1. Open a reply or new compose on the webmail page.
2. Click the toolbar icon and choose **Draft on this page**.
3. The adapter finds the compose box and thread automatically (no text selection
   needed) and opens the panel. If no compose box is found, a brief notice asks
   you to open one and try again.

Generic mode is best effort: top frame only; cross-origin iframe editors and
shadow-DOM/exotic editors may not work.

Nothing is sent automatically.

## 7. Backup, sites, diagnostics and reports

- Setup -> **Sites** lists built-in Gmail/Roundcube and your enabled Roundcube
  sites, with **Remove** buttons.
- Setup -> **Backup & diagnostics**: **Export settings** downloads JSON without
  API keys; **Import settings** restores settings without changing existing
  keys; **Copy diagnostics** copies version, provider/model, local status and
  site count with no keys, mail text or custom-instruction text.
- **If an adapter fails:** use **Report issue** on the "Compose box not found"
  notice, the small **Report** link in a panel, or **Report a problem on this
  page** in the toolbar popup. It opens a prefilled GitHub issue draft with
  adapter/detection/DOM evidence and no mail text or keys. Review the draft and
  click **Submit new issue** on GitHub. You can remove the site hostname from
  the draft first if you prefer.

## 8. Fallback order

When cloud drafting fails with a network error or timeout:

1. **Local GPU** is tried first, if a GPU model is configured.
2. **Local CPU** is tried next, if configured and fallback is enabled.

A Local GPU failure (out of memory, model missing, connection error) also falls
back to Local CPU. Local models never fall back to the cloud. Rejected keys, rate
limits and provider errors do not trigger fallback.

## 9. Updates

Keep the extension folder at the same path. To update:

1. Replace the files in that folder with the new release.
2. Open `chrome://extensions` and click **Reload** on Compose Copilot.
3. Your key and settings stay in place.

Do not click **Remove** unless you intend to reconfigure: Chrome deletes the
extension's local storage, including the key.

## 10. If something fails

| Problem | Fix |
|---|---|
| Setup did not open | Click the Compose Copilot toolbar icon -> **Open Setup**, or `chrome://extensions` -> Details -> Extension options. |
| "Load unpacked" rejects the folder | Select the folder that directly contains `manifest.json`, not the zip and not its parent. |
| 401 from OpenCode | Re-paste the key. It is a key, not a login token; no spaces are needed. |
| 403 / EntitlementError on DeepSeek | Set the OpenCode Console privacy region to Global, or use `hy4-flash`. |
| No sparkle in Gmail | Reload the Gmail tab after loading the extension. Check the extension is enabled. |
| Two sparkles in Gmail | v1 and v3 are both enabled. Disable one in `chrome://extensions`. |
| Setup or toolbar icon does nothing | Reload the extension in `chrome://extensions`; older tabs may need a refresh after an extension update. |
| "Compose box not found" in generic mode | Open a reply or new message, then click the toolbar icon -> **Draft on this page** again. |
| Enable Roundcube button missing | The button appears only on HTTPS pages that are not already built-in Roundcube hosts. Reload the tab after enabling. |
| Local GPU not set up | Run `setup-gpu.cmd`, then **Check Ollama** and **Test** in Setup. |
| GPU test shows spilling to CPU | Lower Context to 32k (or 16k), close GPU-heavy apps, or choose `gpt-oss:20b`/a smaller model. |
| Gemma returns empty drafts with thinking on | Set Thinking to **Off**. |
| Ollama refuses the extension | Run `setup-gpu.cmd` or `setup-local.cmd` again and let it restart Ollama. |
| `setup-gpu.cmd` is blocked | Right-click it -> Properties -> **Unblock**, then run again. |
| Cloud works, fallback does not | Configure Local GPU or Local CPU in Setup. |

## Privacy

- Keys and settings stay in this Chrome profile's local extension storage.
- Cloud providers receive the thread, your intent, the draft, and active custom
  instructions/sign-off only when you click Generate, Suggest subject, More
  options or a rewrite chip. Local GPU and Local CPU keep the mail and settings
  on this machine.
- Generic mode is injected only by clicking **Draft on this page** in the popup
  and reads only the compose box and bounded thread regions.
- Export excludes API keys; diagnostics contains no keys, mail text or custom
  instructions.
- No analytics, no remote code, no auto-send.
