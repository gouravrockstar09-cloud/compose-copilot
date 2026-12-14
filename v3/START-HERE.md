# Compose Copilot v3 — start here

Version 3.0.0 · Windows 11 · Chrome 120 or newer

v3 adds a **Local GPU** provider to v2's cloud and Local CPU options. The
recommended model for a 16 GB NVIDIA GPU is **Gemma 4 12B QAT** (`gemma4:12b-it-qat`)
at **64k context**, thinking **off**. It passed 14/15 lab fixtures, writes natural
prose, and uses under 8 GB of VRAM, leaving room for Chrome.

## What you need

- Chrome on the laptop.
- An OpenCode Go key (`oc_sk_...`) for cloud drafting. Get it from your OpenCode
  account; do not put it in a chat, a repo or a screenshot.
- Optional Local GPU: an NVIDIA GPU (16 GB recommended) with current drivers and
  about 8 GB free disk for the model.
- Optional Local CPU: about 4 GB free disk for `gemma3:4b`.

## 1. Install or upgrade

**Upgrading from v2 (keeps your key and settings):**

1. Replace the contents of your existing Compose Copilot extension folder with
   the v3 release files.
2. Open `chrome://extensions` and click **Reload** on Compose Copilot.
3. The extension ID is the same as v2, so your stored key and settings stay.

**New install:**

1. Extract `compose-copilot-v3.zip` to a path you will keep, for example
   `C:\Users\<you>\Apps\compose-copilot-v3`.
2. Open that folder and confirm `manifest.json` is directly inside it.
3. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**,
   and select the folder.
4. Setup opens automatically. If it does not, click the Compose Copilot toolbar
   icon, or **Details → Extension options**.

The extension is named **Compose Copilot v3** and should show version **3.0.0**.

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
2. If Windows shows SmartScreen, choose **More info → Run anyway**.
3. The script detects your GPU and VRAM, configures Ollama for GPU (flash
   attention, q8 KV cache, one model at a time), restarts Ollama, downloads the
   model if needed, and runs a GPU test. On a 16 GB card it selects
   `gemma4:12b-it-qat` at 65,536 context.
4. Back in Setup, open the **Local GPU** card and click **Check Ollama**. Installed
   models appear in the list.
5. Select **`gemma4:12b-it-qat`**. Set **Context** to **64k** and **Thinking** to
   **Off** (the card fills these from the model's info).
6. Click **Test**. You should see something like
   `OK · 100% GPU · 64k ctx · 53.7 tok/s`.
7. Keep **OpenCode Go** as the active provider to use GPU automatically when the
   cloud is unreachable, or click **Use this provider** to draft on the GPU only.

If the test says less than 100% GPU, lower the context to 32k or choose a smaller
model.

**Speed alternative:** `gpt-oss:20b`, Context **32k**, Thinking **Low**. It runs at
about 118 tok/s but uses ~12.8 GB of VRAM, which is tight while Chrome is open.
This is optional; the script installs Gemma 4 12B by default.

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

Nothing is sent automatically.

## 6. Fallback order

When cloud drafting fails with a network error or timeout:

1. **Local GPU** is tried first, if a GPU model is configured.
2. **Local CPU** is tried next, if configured and fallback is enabled.

A Local GPU failure (out of memory, model missing, connection error) also falls
back to Local CPU. Local models never fall back to the cloud. Rejected keys, rate
limits and provider errors do not trigger fallback.

## 7. Updates

Keep the extension folder at the same path. To update:

1. Replace the files in that folder with the new release.
2. Open `chrome://extensions` and click **Reload** on Compose Copilot.
3. Your key and settings stay in place.

Do not click **Remove** unless you intend to reconfigure: Chrome deletes the
extension's local storage, including the key.

## 8. If something fails

| Problem | Fix |
|---|---|
| Setup did not open | Click the Compose Copilot toolbar icon, or `chrome://extensions` → Details → Extension options. |
| “Load unpacked” rejects the folder | Select the folder that directly contains `manifest.json`, not the zip and not its parent. |
| 401 from OpenCode | Re-paste the key. It is a key, not a login token; no spaces are needed. |
| 403 / EntitlementError on DeepSeek | Set the OpenCode Console privacy region to Global, or use `hy4-flash`. |
| No sparkle in Gmail | Reload the Gmail tab after loading the extension. Check the extension is enabled. |
| Two sparkles in Gmail | v1 and v3 are both enabled. Disable one in `chrome://extensions`. |
| Local GPU not set up | Run `setup-gpu.cmd`, then **Check Ollama** and **Test** in Setup. |
| GPU test shows spilling to CPU | Lower Context to 32k (or 16k), close GPU-heavy apps, or choose `gpt-oss:20b`/a smaller model. |
| Gemma returns empty drafts with thinking on | Set Thinking to **Off**. Thinking can consume the whole output budget. |
| Ollama refuses the extension | Run `setup-gpu.cmd` or `setup-local.cmd` again and let it restart Ollama. |
| `setup-gpu.cmd` is blocked | Right-click it → Properties → **Unblock**, then run again. |
| Cloud works, fallback does not | Configure Local GPU or Local CPU in Setup. |
| Two sparkles / old bar | Reload the extension; v3 uses the same ID as v2, so only one copy should be loaded. |

## Privacy

- Keys and settings stay in this Chrome profile's local extension storage.
- Cloud providers receive the thread, your intent and the draft only when you
  click Generate. Local GPU and Local CPU keep the mail on this machine.
- No analytics, no remote code, no auto-send.
