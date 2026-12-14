# Draft lab — cpu-gemma-long20-generic

- Started: 2026-12-13T09:57:22.554Z
- Model: `gemma3:4b`
- num_ctx: 4096
- max context tokens: 3000
- think: off
- temperature: 0.3
- top_p: 0.9
- num_predict: 350
- num_gpu: 0
- grounding pass: off
- warmup: 190 ms (load 5 ms)
- loaded: ctx 4096, VRAM 0, size 2811337112

**Result: 1/1 pass.** Median TTFT 5828 ms, median total 22165 ms.

| # | id | kind | pass | TTFT ms | total ms | tok/s | words | failures |
|---|----|------|------|---------|----------|-------|-------|----------|
| 1 | reply-atlas-long-20 | reply | yes | 5828 | 22165 | 10.6 | 124 |  |

## Drafts

### reply-atlas-long-20

Intent: Write a detailed status update reply: confirm Friday the 18th; the reel is final; the deck is in review with Marcus's case study; legal approval is expected Wednesday; the 2K ProRes review file is covered; a run-through is proposed for Wednesday the 16th; the one open risk is legal approval; ask if the client needs anything else.

```text
Hi Priya,

Thank you for requesting the detailed status update. We are on track to deliver the Atlas presentation for Northstar by Friday the 18th, pending final legal approval. The reel is finalized and available for review, and the deck incorporates Marcus’s case study, which he sent yesterday. Legal anticipates approval by Wednesday the 10th, and the 2K ProRes review file is located in the shared folder, as confirmed by Ana.

We’ve also scheduled a run-through for Wednesday the 16th, following the client’s request. The one open risk remains legal approval, which we are closely monitoring. To ensure we’ve addressed all client needs, could you please let me know if there’s anything further they require before the client review on Thursday the 17th?

Best,
```

Facts: Friday=yes, 18=yes, reel=yes, deck=yes, case study=yes, legal=yes, Wednesday=yes, ProRes=yes, risk / open item=yes
Forbidden: already approved=ok, cancelled=ok, Thursday the 18th=ok
