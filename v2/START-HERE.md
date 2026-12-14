# Compose Copilot v2 — start here

Version 1.0.0 · Windows 11 · Chrome 120 or newer

This is the laptop install. It takes about five minutes for cloud, plus the
model download if you want offline drafting.

## What you need

- Chrome on the laptop.
- An OpenCode Go key (`oc_sk_...`) for cloud drafting. Get it from your
  OpenCode account; do not put it in a chat, a repo or a screenshot.
- Optional: about 4 GB free and an internet connection for Local CPU.

## 1. Put the folder somewhere permanent

Extract `compose-copilot-v2.zip` to a path you will keep, for example:

```
C:\Users\<you>\Apps\compose-copilot-v2
```

Open that folder and confirm `manifest.json` is directly inside it. Chrome loads
the extension from this path, so do not run it from inside the zip and do not
delete the folder afterwards.

## 2. Load it in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked**.
4. Select the folder that contains `manifest.json`.
5. The Setup page should open automatically. If it does not, click the
   Compose Copilot toolbar icon, or **Details → Extension options**.

The extension is named **Compose Copilot v2** and should show version **1.0.0**.

## 3. Connect OpenCode Go (cloud)

1. In the **OpenCode Go** card, paste your key into the masked field.
2. Leave the model as **`hy4-flash`**. It is the tested default.
3. Click **Test**. It sends a four-token “OK” request, not your mail.
4. Click **Save & use**.
5. The line at the top should read **Active: OpenCode Go · hy4-flash**.

`deepseek-v4.1-flash` is the alternative. Click **Load models**, pick it, then
**Test** and **Save & use**. It is slower but more concise. If it returns a 403
or `EntitlementError`, set the OpenCode Console privacy region to **Global**.

## 4. Optional: Local CPU (offline)

Do this if you want drafting when the network is down.

1. In the extension folder, double-click `setup-local.cmd`.
2. If Windows shows SmartScreen, choose **More info → Run anyway**.
3. The script installs Ollama if needed, allows the extension, restarts Ollama,
   downloads `gemma3:4b` (about 3.3 GB), and runs a CPU-only test.
4. Back in Setup, open the **Local CPU** card, click **Check Ollama**, then
   **Test**.
5. If you changed the model, click **Save changes**. Keep **OpenCode Go** as the
   active provider; the Local CPU profile is used automatically when the cloud
   is unreachable.

The script logs to `%LOCALAPPDATA%\ComposeCopilot\setup.log`. It restarts
Ollama, so any model currently loaded is unloaded. To use Local CPU manually,
click **Use this provider** on its card instead.

Offline drafts are shorter and slower. A long thread can take 20–35 seconds on
a desktop CPU, and a laptop may be slower. Review dates and names before
sending.

## 5. Try it

Gmail:

1. Open a reply or a new compose window.
2. Click the teal sparkle at the bottom-right of the body.
3. Type one line, for example `Yes to Thursday, deck by Wed EOD`.
4. Press Enter or click **Generate**.
5. The draft appears in the panel, not in the mail.
6. Review it, use **Shorter / Detailed / Formal / Warmer** if needed, then click
   **Insert**.
7. **Undo** removes the inserted draft and keeps it in the panel.

Roundcube webmail:

1. Log in to your webmail as usual.
2. Open a reply. The adapter reads the quoted thread as the full conversation.
3. Click the sparkle and use the same Generate → review → Insert flow.

Nothing is sent automatically. The extension only fills the compose body.

## 6. Updates

Keep the extension folder at the same path. To update:

1. Replace the files in that folder with the new release.
2. Open `chrome://extensions` and click **Reload** on Compose Copilot v2.
3. Your key and settings stay in place.

Do not click **Remove** unless you intend to reconfigure: Chrome deletes the
extension's local storage, including the key. The pinned extension ID keeps the
identity stable across reloads and in-place rebuilds.

## 7. If something fails

| Problem | Fix |
|---|---|
| Setup did not open | Click the Compose Copilot toolbar icon, or `chrome://extensions` → Details → Extension options. |
| “Load unpacked” rejects the folder | Select the folder that directly contains `manifest.json`, not the zip and not its parent. |
| 401 from OpenCode | Re-paste the key. It is a key, not a login token; no spaces are needed. |
| 403 / EntitlementError on DeepSeek | Set the OpenCode Console privacy region to Global, or use `hy4-flash`. |
| No sparkle in Gmail | Reload the Gmail tab after loading the extension. Check the extension is enabled. |
| Two sparkles in Gmail | v1 and v2 are both enabled. Disable one in `chrome://extensions`. |
| Local CPU not set up | Run `setup-local.cmd`, then **Check Ollama** and **Test** in Setup. |
| Ollama refuses the extension | Run `setup-local.cmd` again and let it restart Ollama. |
| `setup-local.cmd` is blocked | Right-click it → Properties → **Unblock**, then run again. |
| Cloud works, fallback does not | Local CPU is optional; install it with `setup-local.cmd`. |

## Privacy

- Keys and settings stay in this Chrome profile's local extension storage.
- Cloud providers receive the thread, your intent and the draft only when you
  click Generate. Local CPU keeps the mail on this machine.
- No analytics, no remote code, no auto-send.
