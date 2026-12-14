# Compose Copilot v3

Release **3.0.1**. v3 is a drop-in upgrade for v2: it keeps the same pinned
extension ID and settings storage, so existing keys and preferences survive.

**Laptop install:** start with [`START-HERE.md`](START-HERE.md).

## What works

- Gmail reply and new-mail drafting with the same bar, chips, insertion, undo
  and signature handling as v1/v2.
- Roundcube webmail (1.6 Elastic) reply and new-mail drafting. The reply quote
  is read as the full thread: earlier messages plus the latest target.
- Drafts are previewed in the panel and **not inserted automatically**. Review,
  refine, then click **Insert**. Undo restores the original compose.
- Built-in providers:
  - **OpenCode Go** — `https://opencode.ai/inference/go/openai/v1`; default
    `hy4-flash`, alternative `deepseek-v4.1-flash`, sends the Go session header
    and model-specific reasoning effort.
  - **OpenCode Zen** — `https://opencode.ai/inference/openai/v1`
  - **OpenRouter** — `https://openrouter.ai/api/v1`
  - **Custom** — any OpenAI-compatible endpoint
  - **Local GPU** — full-quality local drafting via Ollama with GPU offload,
    context and thinking controls, and GPU split / tok/s test results.
  - **Local CPU** — Ollama fallback tested with Gemma 3 4B.
- **Three-tier fallback:** cloud network/timeout failure → Local GPU → Local
  CPU; a Local GPU failure also falls back to Local CPU. Local models never fall
  back to cloud.
- Live model lists, search, context/price display and manual model IDs. Local
  model inspection shows parameter size, quantization, context and thinking
  levels from `/api/show`.
- Active provider/model badge; Setup opens from the bar, the toolbar icon, or
  automatically on first install.
- Conditional fact-check pass for cloud and Local GPU drafts that raise a
  warning; the CPU profile skips it.
- Local keys in `chrome.storage.local`; no sync, no logs, no auto-send.
- Pinned extension ID; settings survive reloads and in-place rebuilds.

## Not in 3.0 yet

- Generic webmail mode for other Roundcube installations.
- Native mail clients.
- Automatic provider switching in any direction.

## Layout

```
v3/
  manifest.json          pinned key, MV3, Gmail + Roundcube + provider hosts
  setup-gpu.cmd          double-click Windows GPU setup
  setup-local.cmd        double-click Windows Local CPU setup
  setup/
    setup-gpu.ps1        detect GPU, configure Ollama, pull model, test GPU
    setup-local.ps1      install Ollama, allow origin, pull gemma3:4b, test
  src/
    background.js        provider dispatch, streaming, fallback chain, grounding
    config.js            provider defaults, limits, thinking defaults
    settings.js          local settings schema and status
    prompt.js            detailed draft / expand / ground / refine prompts
    context.js           thread formatting and truncation
    sanitize.js          cleanup, markdown stripping, sign-off
    content.js           Gmail shell UI, insertion, chips, undo
    roundcube-main.js    MAIN-world bridge for rcmail.editor insertion/undo
    roundcube.js         Roundcube shell UI and quote extraction
    providers/
      errors.js
      openai-compatible.js
      ollama.js          GPU/CPU params, /api/show, /api/ps, test stats
  options/               setup page
  test/                  Node smoke tests and a UI preview harness
  scripts/package.ps1    clean release folder, zip and checksum
  START-HERE.md          laptop install in one page
  SETUP.md               full setup and troubleshooting
  CHANGELOG.md
  README.md
```

## Local GPU profile

The default profile for a 16 GB NVIDIA GPU is:

| Setting | Value |
|---|---|
| Model | `gemma4:12b-it-qat` (Q4_0, 7.2 GB download) |
| Context | 65,536 |
| Thinking | off |
| Output cap | 1,500 tokens |
| Context budget | 12,000 tokens (same full prompt as cloud) |
| Grounding | on warnings |
| GPU VRAM | ~7.8 GB at 64k, 100% GPU |

Lab result: **14/15** fixtures on both 32k and 64k (the one objective miss is
literal wording: the draft says “I do not have any blockers” where the scorer
looks for “no blockers”), median 1.4 s per warm draft, ~54 tok/s. See
`../eval/gpu-results.md` for the full bake-off.

Speed alternative: **`gpt-oss:20b`**, context 32,768, thinking low — ~118 tok/s,
12.8 GB VRAM, 12–14/15 pass depending on run. Not the default because it leaves
little VRAM while Chrome is open and occasionally adds file formats not present
in the thread. `qwen3.5:9b-q8_0` scored 11/15 and failed with thinking on; it is
not recommended. `qwen3.8:27b` and `gemma4:26b` do not fit in 16 GB.

The GPU path sends `num_ctx`, `num_predict`, `think`, `temperature 0.3`, and
`top_p 0.9`; it does **not** send `num_gpu`, letting Ollama offload all layers.
`Test` reports the GPU percentage from `/api/ps` and warns if the model spills to
CPU. Models with boolean thinking (Gemma) or tiered thinking (gpt-oss) get their
options from `/api/show`.

## CPU profile

The offline CPU profile is Gemma 3 4B with:

- full detailed prompt at `num_ctx 4096`
- `num_predict 350`, thinking off, `num_gpu 0`
- a reply-shape rule: answer the latest ask first, state confirmed dates
  explicitly, cover the intent, prose only, under 160 words
- no fact-check pass
- an appended sign-off if the model omits one

Lab results: 11/15 fixtures, and the 20-message Atlas thread passed at 116 words
with all required facts in ~24.7 s on a Ryzen 7 5800X. See
`../eval/cpu-long-results.md`.

## Cloud profile

OpenCode Go with **Hy4 flash** (`hy4-flash`) is the default: 15/15 fixtures,
~2.6 s median total, 149-word long-thread draft, reasoning off. **DeepSeek V4.1
Flash 1017** also passed 15/15 but was about 2× slower and more concise. See
`../eval/cloud-results.md`.

## Roundcube webmail

The Roundcube adapter runs on Roundcube 1.6 Elastic compose pages on academic
`.ac.in` hosts (`https://*.ac.in/*`). It activates only when the compose DOM is
present.

On a reply, it reads the nested quoted thread and splits it into:

- **Earlier thread** — all previous quoted messages
- **Latest message** — the outer message being replied to

The latest message is sent last, so the model answers the right message. Insert
uses `rcmail.editor.replace()` at the signature; Undo restores the exact
original HTML or textarea value. HTML/TinyMCE and plain-text compose are both
supported. No cross-folder search is used, so the adapter cannot pull in
unrelated same-subject mail.

Limitations: this is tuned to the Roundcube 1.6 Elastic DOM. If Roundcube changes
the quote structure, the adapter falls back to the latest quoted message and
shows a warning. The compose must be a full page or popup.

Fixtures: `v3/test/roundcube-compose.html` (HTML) and
`v3/test/roundcube-plain.html` (plain text).

## Windows setup

**Local GPU:** double-click `setup-gpu.cmd`. It detects NVIDIA GPU/VRAM, sets
`OLLAMA_ORIGINS` to this extension's pinned origin,
`OLLAMA_KV_CACHE_TYPE=q8_0`, `OLLAMA_FLASH_ATTENTION=1`,
`OLLAMA_NUM_PARALLEL=1` and `OLLAMA_MAX_LOADED_MODELS=1`, restarts Ollama, pulls
the tier model (`gemma4:12b-it-qat` at 65k for 16 GB), and prints tok/s and GPU
split. Then open Setup → **Local GPU** → **Check Ollama** → pick the model →
**Test** → **Use this provider** (or keep cloud active for automatic fallback).

**Local CPU:** double-click `setup-local.cmd`. It installs Ollama if needed, sets
`OLLAMA_ORIGINS` to the extension's pinned origin, restarts Ollama, downloads
`gemma3:4b` if missing, and runs a CPU-only test. Then open Setup → **Local CPU**
→ **Check Ollama** → **Test**.

Both scripts log under `%LOCALAPPDATA%\ComposeCopilot\`. They support
`-NoInstall`, `-NoPull`, `-NoRestart`, `-SkipTest`, and `-Yes`; the GPU script
also supports `-Model` and `-Context`.

## Development

Run the v3 Node smoke tests:

```powershell
node v3/test/unit-smoke.mjs
node v3/test/background-smoke.mjs
```

The background smoke mocks cloud SSE, Ollama GPU/CPU NDJSON, `/api/show`,
`/api/ps`, GPU test stats and the fallback chain.

Preview the setup UI without loading the extension:

```powershell
node v3/test/serve.mjs
# open http://127.0.0.1:4173/test/options-preview.html
```

Run a GPU model bake-off:

```powershell
node eval/gpu.mjs --model=gemma4:12b-it-qat --ctx=65536 --think=off --label=gemma-64k
```

Then load `v3/` from `chrome://extensions` with Developer mode.

## Security

See [`../SECURITY.md`](../SECURITY.md) for the storage, data-flow, key-handling
and reporting model. In short: keys stay in `chrome.storage.local`; content
scripts never receive them; cloud providers receive mail text only when you
click Generate; Local GPU and Local CPU keep it on the machine; there is no
telemetry or auto-send.

## Packaging

```powershell
powershell -ExecutionPolicy Bypass -File v3/scripts/package.ps1
```

The script runs the v3 smoke tests, copies only runtime files, validates every
manifest reference, rejects test/build/secret files, checks JavaScript syntax,
and writes:

- `v3/dist/compose-copilot-v3/` — clean folder.
- `v3/dist/compose-copilot-v3-3.0.1.zip` — versioned zip.
- `v3/dist/compose-copilot-v3.zip` — stable-name copy.
- `v3/dist/SHA256SUMS.txt` — checksum.

Dev tests, fixtures, eval data and packaging scripts are excluded.
