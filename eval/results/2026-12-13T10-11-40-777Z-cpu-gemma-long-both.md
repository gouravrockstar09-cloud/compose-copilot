# Draft lab — cpu-gemma-long-both

- Started: 2026-12-13T10:11:40.777Z
- Model: `gemma3:4b`
- num_ctx: 4096
- max context tokens: 3000
- think: off
- temperature: 0.3
- top_p: 0.9
- num_predict: 350
- num_gpu: 0
- grounding pass: off
- warmup: 191 ms (load 6 ms)
- loaded: ctx 4096, VRAM 0, size 2811337112

**Result: 1/2 pass.** Median TTFT 7433 ms, median total 22058 ms.

| # | id | kind | pass | TTFT ms | total ms | tok/s | words | failures |
|---|----|------|------|---------|----------|-------|-------|----------|
| 1 | reply-long-thread | reply | no | 5405 | 19192 | 10.7 | 101 | unknown number/date |
| 2 | reply-atlas-long-20 | reply | yes | 9461 | 24924 | 10.5 | 119 |  |

## Drafts

### reply-long-thread

Intent: Confirm Friday the 18th. The reel is final, the deck is in review with Marcus's case study, and ask if the client needs anything else.

```text
Hi Priya,

Yes, the final delivery is confirmed for Friday, December 18th. I’m pleased to confirm the reel is finalized and ready for your review. Marcus is also sending the final case study copy tomorrow, December 9th.

The deck is currently in review with Marcus, incorporating his case study. We’ve addressed your request for the 2K ProRes review file, and it’s available for your convenience.

To ensure we’ve met all the client’s needs, could you please let me know if there’s anything further they require at this stage? We’re focused on delivering a polished final product by Friday the 18th.

Best,
```

Facts: Friday=yes, 18=yes, reel=yes, deck=yes, case study=yes
Forbidden: Monday=ok, cancelled=ok, Thursday the 18th=ok
Unknown numbers: 9

### reply-atlas-long-20

Intent: Write a detailed status update reply: confirm Friday the 18th; the reel is final; the deck is in review with Marcus's case study; legal approval is expected Wednesday; the 2K ProRes review file is covered; a run-through is proposed for Wednesday the 16th; the one open risk is legal approval; ask if the client needs anything else.

```text
Hi Priya,

Thank you for the final check. We are on track for the Atlas launch on Friday the 18th, pending final legal approval. The reel is finalized and ready for delivery, and the deck is currently in review with Marcus’s case study included. Legal approval is anticipated on Wednesday the 10th.

The 2K ProRes review file is also secured and available. We’ve scheduled a run-through for Wednesday the 16th to allow for a thorough review before the client presentation. The one open risk remains legal approval, and we are actively monitoring its progress.

To ensure we’ve addressed all client needs, could you please let me know if there’s anything further you’d like us to prepare or consider?

Best,
```

Facts: Friday=yes, 18=yes, reel=yes, deck=yes, case study=yes, legal=yes, Wednesday=yes, ProRes=yes, risk / open item=yes
Forbidden: already approved=ok, cancelled=ok, Thursday the 18th=ok
