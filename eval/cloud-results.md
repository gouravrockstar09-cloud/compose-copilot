# OpenCode Go cloud draft results

Date: 2026-12-13
Provider: OpenCode Go (`https://opencode.ai/inference/go/openai/v1`)
Prompt: v2 detailed prompt, cloud profile, 8k context cap, 2000 output cap.
Session header: `x-opencode-session` sent on every request.
Key: supplied locally in `.env`; never printed or written into results.

## Results

| Model | Reasoning | Pass | Median TTFT | Median total | Long thread | Long-thread cost |
|---|---|---:|---:|---:|---|---:|
| **Hy4 flash** (`hy4-flash`) | `none` | **15/15** | 1.8 s | 2.6 s | 149 words, all facts | ~$0.00017 |
| DeepSeek V4.1 Flash 1017 (`deepseek-v4.1-flash`) | `low` | **15/15** | 3.8 s | 4.3 s | 114 words, all facts | ~$0.00059 |

Hy4 also passed 15/15 with the conditional fact-check pass enabled; latency was
effectively unchanged because no draft raised a warning.

## Live extension background test

The actual background port was run with the real key, not a mock:

| Model | Draft | TTFT | Total |
|---|---|---:|---:|
| Hy4 flash | 69-word intro, warm and factual | 1.5 s | 2.3 s |
| DeepSeek V4.1 Flash | 68-word intro, warm and factual | 2.5 s | 3.6 s |

Both requests used the Go endpoint, `x-opencode-session`, and the automatic
reasoning setting. The browser extension's Test button uses 128 output tokens so
DeepSeek has room to finish reasoning and still reply.

## What mattered

- Both Go models are reasoning models. With the original 1,000-token cap,
  DeepSeek spent the entire budget on reasoning for three fixtures and returned
  no email body. Raising the cloud cap to **2,000** fixed that.
- Hy4 supports `reasoning_effort: "none"`, which is ideal for drafting. It is
  fast, cheap and produced the most detailed long-thread draft.
- DeepSeek supports `low`/`high`/`max`; `low` works for email but is still
  slower and more concise than Hy4.
- The long-thread fixture (~1,600 prompt tokens) fits the current 8k cloud
  context cap comfortably. The 1M-context models are not limited by the model;
  the cap is our cost/latency choice.

## Scorer corrections

The first run exposed strict eval checks, not model failures:

- Accepted “apologies” alongside “sorry/apologize”.
- Accepted “flexibility” alongside “flexible”.
- Stopped treating “not able to proceed at $4,500” as accepting the rate.
- Allowed 20-word minimums for the intentionally short prompt-injection and
  Spanish replies.

After these corrections, both models passed all 15 fixtures.

## Recommendation

- **Default for email: Hy4 flash.** Faster, cheaper, more detailed on the long
  thread, and no reasoning overhead.
- **Alternative: DeepSeek V4.1 Flash 1017.** Good quality, but roughly 2× slower
  on this set and more concise. Keep it for users who prefer its style.
- Keep the cloud output cap at 2,000 tokens; the CPU profile stays at 350.
- Keep the 8k context cap for now; raise it only if real Gmail threads truncate.

## Raw results

- `eval/results/2026-12-13T12-48-54-772Z-go-hy4-flash.*`
- `eval/results/2026-12-13T12-49-44-820Z-go-deepseek-v4.1-flash.*`
- `eval/results/2026-12-13T12-51-30-917Z-go-hy4-flash.*` (grounding on)
