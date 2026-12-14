# Local GPU draft lab — December 2026

Hardware: NVIDIA RTX 4070 Ti SUPER (16 GB, ~13.6 GB free while desktop apps run),
Ryzen 7 5800X, 64 GB RAM. Ollama 0.40.22 with `OLLAMA_FLASH_ATTENTION=1`,
`OLLAMA_KV_CACHE_TYPE=q8_0`, `OLLAMA_NUM_PARALLEL=1`, `OLLAMA_MAX_LOADED_MODELS=1`.

Run settings: v3 cloud-quality prompt, 8k context cap (same as cloud), 1,500 output
tokens, temperature 0.3, top_p 0.9, grounding on warnings. `/api/show` reported
100% GPU for every row below.

## Results

| Model | Thinking | num_ctx | Pass | Median TTFT | Median total | Median tok/s | GPU VRAM |
|---|---|---:|---:|---:|---:|---:|---:|
| **gemma4:12b-it-qat** | **off** | **65536** | **14/15** | 305 ms | 1,428 ms | 53.7 | **7.83 GB** |
| gemma4:12b-it-qat | off | 32768 | 14/15 | 303 ms | 1,419 ms | 53.4 | 7.73 GB |
| gpt-oss:20b | low | 32768 | 14/15 | 173 ms | 678 ms | 117.8 | 12.78 GB |
| gpt-oss:20b | low | 32768 (rerun) | 12/15 | 179 ms | 679 ms | 115.3 | 12.78 GB |
| gpt-oss:20b | low | 65536 | 10/15 | 170 ms | 683 ms | 120.3 | 12.88 GB |
| gpt-oss:20b | medium | 32768 | 13/15 | 921 ms | 1,808 ms | 128.1 | 12.78 GB |
| qwen3.5:9b-q8_0 | off | 32768 | 11/15 | 121 ms | 1,685 ms | 57.7 | 9.56 GB |
| qwen3.5:9b-q8_0 | low | 32768 | 0/15 | — | — | — | 9.56 GB |
| gemma4:12b-it-qat | on | 32768 | 5/15 | 13.7 s | 16.0 s | 68.8 | 7.73 GB |

Cold load is variable: a warm-up after first install took up to ~48 s for Gemma 4
12B (shader/cache warm-up); after that, warm-up loaded in ~3.8 s. gpt-oss:20b
warmed in ~4.5–11 s. All timed draft requests were 0.4–4.7 s.

## Failure notes

- **Gemma 4 12B (off):** the only failure on both 32k and 64k is `reply-status`,
  where the draft says “I do not have any blockers at this time.” The scorer
  requires the literal phrase “no blockers”; the draft is semantically correct.
  The drafts are prose, avoid invented file formats, and pass the 20-message
  Atlas thread and long-thread fixtures.
- **gpt-oss:20b (low/medium):** faster, but results vary between runs and it
  hallucinated `Excel/Google Sheet` in the deliverable fixture, used bullet-like
  lines on the long thread, and failed the short apology on word count in some
  runs. It also takes 12.8 GB, leaving little VRAM while Chrome is open.
- **Gemma 4 12B (thinking on):** reasoning consumed the 1,500-token budget on most
  fixtures and returned no content. Keep thinking **off**.
- **Qwen3.5 9B Q8:** weaker on the fixtures with thinking off; with thinking low
  it spent the output budget on reasoning and returned no email body. Reject.
- `qwen3.8:27b` (~18 GB) and `gemma4:26b` (16–19 GB) do not fit fully in 16 GB
  and were not selected.

## Decision

**Default Local GPU profile for 16 GB: `gemma4:12b-it-qat`, context 65536,
thinking off.**

It matches the best quality (14/15 objective, 15/15 semantically) while using
under 8 GB of VRAM at 64k and leaving room for Chrome and the desktop. It writes
natural prose and is still ~1.4 s per draft warm.

**Runner-up / speed preset:** `gpt-oss:20b`, thinking `low`, context 32768
(~118 tok/s, 12.8 GB VRAM). Select it manually in Settings if speed matters more
than VRAM headroom.

Recommended settings stored in `v3/src/config.js` and `v3/setup/setup-gpu.ps1`.

## Raw results

- `results/2026-12-14T18-29-20-791Z-gpu-gemma4-12b-qat-off-32k.{json,md}`
- `results/2026-12-14T18-44-37-560Z-gpu-gemma4-12b-qat-off-64k.{json,md}`
- `results/2026-12-14T18-28-49-085Z-gpu-gpt-oss-20b-low-32k.{json,md}`
- `results/2026-12-14T18-45-13-224Z-gpu-gpt-oss-20b-low-32k-rerun.{json,md}`
- `results/2026-12-14T18-44-09-538Z-gpu-gpt-oss-20b-low-64k.{json,md}`
- `results/2026-12-14T18-43-20-916Z-gpu-gpt-oss-20b-medium-32k.{json,md}`
- `results/2026-12-14T18-30-49-168Z-gpu-qwen35-9b-q8-off-32k.{json,md}`
- `results/2026-12-14T18-32-02-108Z-gpu-qwen35-9b-q8-low-32k.{json,md}`
- `results/2026-12-14T18-38-19-498Z-gpu-gemma4-12b-qat-on-32k.{json,md}`
