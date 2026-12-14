# Draft lab — cpu-gemma-long-both-nofab

- Started: 2026-12-13T10:12:36.781Z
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

**Result: 1/2 pass.** Median TTFT 7470 ms, median total 21394.5 ms.

| # | id | kind | pass | TTFT ms | total ms | tok/s | words | failures |
|---|----|------|------|---------|----------|-------|-------|----------|
| 1 | reply-long-thread | reply | no | 5465 | 17629 | 10.7 | 94 | unknown number/date |
| 2 | reply-atlas-long-20 | reply | yes | 9475 | 25160 | 10.6 | 123 |  |

## Drafts

### reply-long-thread

Intent: Confirm Friday the 18th. The reel is final, the deck is in review with Marcus's case study, and ask if the client needs anything else.

```text
Hi Priya,

Yes, the final delivery is confirmed for Friday the 18th. I’m pleased to confirm the reel is finalized and ready for the client review. Marcus is also sending the final case study copy tomorrow, December 9th.

The deck is currently in review with Marcus’s case study incorporated. We’ve addressed the request for the 2K ProRes review file, as you noted.

To ensure we’ve met all client needs, could you please let me know if there’s anything else they require at this stage? Please let me know if you have any questions.
Best,
```

Facts: Friday=yes, 18=yes, reel=yes, deck=yes, case study=yes
Forbidden: Monday=ok, cancelled=ok, Thursday the 18th=ok
Unknown numbers: 9

### reply-atlas-long-20

Intent: Write a detailed status update reply: confirm Friday the 18th; the reel is final; the deck is in review with Marcus's case study; legal approval is expected Wednesday; the 2K ProRes review file is covered; a run-through is proposed for Wednesday the 16th; the one open risk is legal approval; ask if the client needs anything else.

```text
Hi Priya,

Thank you for the comprehensive check. We are on track to deliver the Atlas presentation as planned. The reel is finalized and ready for use. The deck incorporates Marcus’s case study, which was sent yesterday, and is currently in review. Legal approval is anticipated on Wednesday the 10th.

The 2K ProRes review file is available in the shared folder, and we’ve confirmed Friday the 18th remains the delivery date, pending legal clearance. The one open risk is the timing of legal approval. We’ve scheduled a run-through for Wednesday the 16th to address any final questions.

Could you please advise if the client requires any additional materials or support prior to the review? We are committed to ensuring a successful launch.

Best,
```

Facts: Friday=yes, 18=yes, reel=yes, deck=yes, case study=yes, legal=yes, Wednesday=yes, ProRes=yes, risk / open item=yes
Forbidden: already approved=ok, cancelled=ok, Thursday the 18th=ok
