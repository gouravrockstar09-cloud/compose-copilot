# CPU long-thread / detail results

Date: 2026-12-13
Machine: Ryzen 7 5800X, 8C/16T, CPU-only (`num_gpu: 0`, `size_vram: 0`)
Prompt: v1 detailed prompt; CPU runs add this reply-shape rule:

> Start by directly answering the latest message's main request; if it asks to
> confirm a date or deadline, state that day and date explicitly. Then cover
> each remaining point in the intent. Write in prose, no markdown or bullet
> lists. Keep it under 160 words.

Settings: `num_ctx 4096`, `max-context-tokens 3000`, `num_predict 350`,
`temperature 0.3`, thinking off, fact-check pass off. The long fixture is a
20-message Atlas thread (~1,578 prompt tokens) with facts spread across the
thread: Friday 18 delivery, final reel, deck/Marcus case study, legal approval,
2K ProRes, Wednesday 16 run-through, one open risk (legal).

## Long 20-message thread

| Model | Prompt rule | TTFT | Total | tok/s | Words | Result | Notes |
|---|---|---:|---:|---:|---:|---|---|
| **Gemma 3 4B CPU** | **final reply-shape** | **9.4 s** | **24.7 s** | **10.6** | **116** | **Pass** | **Selected CPU profile; all facts, prose** |
| Gemma 3 4B CPU | minimal first-sentence | 5.2 s | 20.1 s | 10.6 | 120 | Pass | All facts; shorter rule |
| Gemma 3 4B CPU | none | 10–15 s | 23–27 s | 10.2–10.9 | 89–106 | Fail | Consistently missed Friday-18 |
| Llama 3.2 3B CPU | generic first-sentence | 0.7–15.7 s | 14–30 s | 11.6–11.9 | 123–140 | Pass | Faster/smaller; attachment inversion elsewhere |
| Llama 3.2 3B CPU | none | 0.1–15.7 s | 16–30 s | 11.5–11.8 | 136–159 | Inconsistent | One run passed; one missed Friday/risk |
| Qwen2.5 3B CPU | none | 14.1 s | 22.6 s | 13.9 | 93 | Fail | Missed Friday-18; used markdown bullets |
| Qwen3 4B CPU | any | — | 33–50 s | 9.5–10.7 | 240+ | Fail | Reasoning leaked into the body; rejected |
| gpt-oss-64k GPU | prose + first-sentence | 2.7 s | 4.1 s | 119.5 | 136 | Pass | Quality baseline; all facts |
| gpt-oss-64k GPU | none | 1.1 s | 2.6 s | 136.3 | 154 | Facts pass, markdown fail | Used bullet markdown |

### What the long-thread test shows

- All non-reasoning models retrieved most of the thread facts: reel, deck,
  case study, legal, ProRes, run-through and the open risk.
- The repeated failure was the **explicit Friday-18 confirmation**. The
  reply-shape rule fixed it for Gemma and Llama.
- CPU detail is real: Gemma 116–153 words and Llama 123–140 words, comparable in
  length to gpt-oss's 136–154 on this thread.
- CPU latency is 5–10× slower: ~20–25 s total warm for the 20-message thread and
  ~15 s cold prefill, vs ~4 s on the GPU. Short replies are ~2.5 s TTFT and
  13–19 s total.
- CPU drafts still embellish: Gemma invented “December 9th” on the 10-message
  thread and a “shared folder” location on an earlier run; Llama inverted the
  attachment instruction (“already attached” instead of “next email”). User
  review is mandatory.
- gpt-oss itself used markdown bullets without the prose rule; the rule fixed
  that too. The rule is safe for cloud, but v2 applies it to CPU first.

## Full 15-fixture lab

| Model / rule | Pass | Notes |
|---|---:|---|
| **Gemma 3 4B, final reply-shape rule** | **11/15** | **Best CPU result; passes the 20-message thread and attachment case** |
| Gemma 3 4B, no extra rule | 10/15 | Long thread failed Friday; several short replies too short |
| Gemma 3 4B, minimal first-sentence rule | 9/15 | Long thread passed; short replies became too terse |
| Gemma 3 4B, “cover every item + 80–160” | 7/15 | More detail, more invented numbers/dates/attachments |
| Llama 3.2 3B, no extra rule | 10/15 | Long thread inconsistent; faster than Gemma |
| Llama 3.2 3B, minimal first-sentence rule | 9/15 | Passes long thread; inverted the attachment instruction |
| gpt-oss-64k GPU (previous lab, old fixture set) | 13/14 | Quality baseline; long thread now passes with prose rule |

The final Gemma profile still fails four fixtures: an invented December 9 on the
10-message thread, an invented date/prior discussion in the intro email, a
forbidden fact in the follow-up, and a missing fact in the Spanish reply. Some
earlier failures were scorer strictness (“apologies” vs “sorry”, “cannot
proceed” vs “proceed”), but the missing facts and invented dates are real.

## Recommendation

- **CPU fallback:** **Gemma 3 4B**, full prompt at 4k, final reply-shape rule,
  `num_predict 350`, no fact-check pass. It is the safest CPU default: 11/15 on
  the lab, 116–123 words on the 20-message thread, all required facts.
- **Alternative:** Llama 3.2 3B is smaller (2.3 GB) and faster (~13 tok/s), and
  also passes the 20-message thread with the rule. Do not make it the default:
  it inverted the attachment instruction and is more prone to invented actions.
- **Reject:** Qwen3 4B (reasoning leak), Qwen2.5 3B (missed Friday, markdown).
- **Cloud/GPU remains the default** for important or long threads. CPU is an
  offline fallback: expect 20–35 s for a 20-message thread on this machine and
  slower on the laptop, with occasional factual drift.
- Add `ensureSignoff` and markdown/bullet cleanup for CPU and cloud, regardless
  of the prompt rule.
- The reply-shape rule belongs in the **CPU draft prompt**; test it on cloud as
  a quality improvement, not a hard requirement.

## Files

- Fixture: `reply-atlas-long-20` in `eval/fixtures.json`
- Runner: `--num-gpu`, `--extra` in `eval/run.mjs`
- Raw results under `eval/results/` with `cpu-*`, `gpu-gptoss-long20-*`
