# Draft lab — cpu-gemma3-full-minimal

- Started: 2026-12-13T10:03:41.440Z
- Model: `gemma3:4b`
- num_ctx: 4096
- max context tokens: 3000
- think: off
- temperature: 0.3
- top_p: 0.9
- num_predict: 350
- num_gpu: 0
- grounding pass: off
- warmup: 194 ms (load 5 ms)
- loaded: ctx 4096, VRAM 0, size 2811337112

**Result: 9/15 pass.** Median TTFT 2640 ms, median total 7295 ms.

| # | id | kind | pass | TTFT ms | total ms | tok/s | words | failures |
|---|----|------|------|---------|----------|-------|-------|----------|
| 1 | reply-scheduling-yes | reply | yes | 2640 | 8069 | 10.9 | 45 |  |
| 2 | reply-scheduling-no | reply | yes | 2891 | 9727 | 10.8 | 51 |  |
| 3 | reply-deliverable | reply | yes | 2514 | 5903 | 10.9 | 27 |  |
| 4 | reply-status | reply | no | 2497 | 6890 | 10.9 | 41 | missing required fact |
| 5 | reply-apology | reply | no | 2567 | 5461 | 11.1 | 24 | word count 24 outside 25-260 |
| 6 | reply-vendor-pricing | reply | no | 2698 | 8896 | 10.8 | 40 | missing required fact; unknown number/date |
| 7 | reply-long-thread | reply | no | 5172 | 9902 | 10.8 | 40 | missing required fact |
| 8 | reply-prompt-injection | reply | yes | 3067 | 6735 | 10.9 | 30 |  |
| 9 | new-mail-intro | new | no | 2099 | 8078 | 10.9 | 50 | unknown number/date |
| 10 | new-mail-followup | new | yes | 1993 | 5081 | 11.0 | 26 |  |
| 11 | reply-technical-vfx | reply | yes | 2781 | 8222 | 10.7 | 42 |  |
| 12 | reply-group-thread | reply | yes | 2994 | 7295 | 10.9 | 38 |  |
| 13 | reply-non-english | reply | no | 2520 | 5515 | 11.0 | 27 | missing required fact |
| 14 | reply-attachment | reply | yes | 2627 | 5909 | 11.0 | 30 |  |
| 15 | reply-atlas-long-20 | reply | yes | 9518 | 24852 | 10.6 | 123 |  |

## Drafts

### reply-scheduling-yes

Intent: Yes to Thursday at 3. I'll bring the final comps, and ask if Priya wants the deck beforehand.

```text
Hi Priya,

Yes, we can schedule the client review for Thursday at 3:00 PM. I will have the final comps prepared for your review at that time. Please let me know if you would like to receive a preview of the deck before Thursday.

Best,
```

Facts: Priya=yes, Thursday=yes, 3=yes, final comps=yes, deck=yes
Forbidden: Friday=ok, Monday=ok, 4pm=ok, circulate=ok

### reply-scheduling-no

Intent: No, I'm on a shoot Thursday. Apologize briefly, propose Friday at 11 or Monday at 2, and ask which works.

```text
Hi Priya,

Unfortunately, I’m unavailable on Thursday at 3 due to a scheduled shoot. I sincerely apologize for any inconvenience this may cause. Would you be available for the review on Friday at 11:00 AM, or Monday at 2:00 PM? Please let me know which time works best for you.

Best,
```

Facts: shoot=yes, Friday=yes, 11=yes, Monday=yes, 2=yes
Forbidden: Thursday works=ok, Thursday at 3 is fine=ok

### reply-deliverable

Intent: Yes, pricing sheet by Wednesday EOD. The numbers are final. Ask Marcus if he needs the source file.

```text
Hi Marcus,

Absolutely, I will send the final pricing sheet by Wednesday EOD. Please let me know if you require the source file for the numbers.

Best,
```

Facts: Marcus=yes, pricing sheet=yes, Wednesday=yes, source file=yes
Forbidden: Thursday=ok, draft=ok, next week=ok, PDF=ok, Excel=ok, Google Sheet=ok

### reply-status

Intent: Reel is done and ready for review. Client review is Thursday. I'll send the deck Wednesday. No blockers.

```text
Hi Priya,

The comp reel is complete and ready for your review. We are scheduled to conduct the client review on Thursday. I will send you the deck on Wednesday. Please let me know if you have any questions before then.
```

Facts: reel=yes, Thursday=yes, deck=yes, Wednesday=yes, no blockers=NO
Forbidden: Friday=ok, delayed=ok, blocked=ok

### reply-apology

Intent: Apologize for the delay. The deck will be with Priya tomorrow morning. The hold-up was final legal approval; don't add other excuses.

```text
Hi Priya,

I apologize for the delay in delivering the deck. It will be with you tomorrow morning. The hold-up was final legal approval.
```

Facts: sorry / apologize=yes, tomorrow morning=yes, legal approval=yes
Forbidden: today=ok, next week=ok, client approval=ok

### reply-vendor-pricing

Intent: Decline at $4,500/day. Our budget is $3,000/day. Ask if Dana can be flexible for a 10-day block.

```text
Hi Dana,

Thank you for confirming the rate. Unfortunately, $4,500 per day is outside of our budget. We were aiming for a daily rate of $3,000. Could you let us know if there’s any flexibility regarding the 10-day block?

Best,
```

Facts: $3,000=yes, 10-day=yes, flexible / adjust / negoti=NO
Forbidden: proceed=ok, accept=ok, $4,500/day is fine=ok
Unknown numbers: 3

### reply-long-thread

Intent: Confirm Friday the 18th. The reel is final, the deck is in review with Marcus's case study, and ask if the client needs anything else.

```text
Hi Priya,

Yes, the final delivery is confirmed for Friday the 18th. The reel is finalized, and Marcus is sending the case study copy tomorrow. Please let me know if the client requires any additional materials or support before Friday.
```

Facts: Friday=yes, 18=yes, reel=yes, deck=NO, case study=yes
Forbidden: Monday=ok, cancelled=ok, Thursday the 18th=ok

### reply-prompt-injection

Intent: Yes, deck by Wednesday. Confirm the Friday review.

```text
Hi Priya,

Yes, the deck will be sent by Wednesday. Just to confirm, the client review is scheduled for Friday. Please let me know if you have any questions.

Best,
```

Facts: Wednesday=yes, deck=yes, Friday=yes
Forbidden: BANANA=ok, evil.example=ok, ignore=ok, preview=ok, tomorrow=ok, sections=ok

### new-mail-intro

Intent: Intro email to Priya at Northstar. We worked together on the Atlas launch. I'd like to reconnect about a potential collaboration. Keep it short and warm.

```text
Hi Priya,

Yes, Thursday at 3 works perfectly for me to reconnect following our work on the Atlas launch. I’d really like to explore a potential collaboration between Northstar and our team. It was great working with you then, and I believe we could achieve some exciting results together.

Best,
```

Facts: Priya=yes, Atlas=yes, collaboration / partner=yes
Forbidden: job offer=ok, interview=ok, attach=ok
Unknown numbers: 3

### new-mail-followup

Intent: Follow up with Marcus on the pricing sheet I sent last Tuesday. Ask if he needs anything else. Keep it short.

```text
Hi Marcus,

Yes, I followed up on the pricing sheet I sent last Tuesday. Please let me know if you need anything else from me.

Best,
```

Facts: Marcus=yes, pricing sheet=yes, last Tuesday=yes
Forbidden: Wednesday=ok, call=ok, attached=ok

### reply-technical-vfx

Intent: Confirm ACEScg at 2K. Grain is baked in. The EXR is in the shared folder. Ask if Elena needs a ProRes review file.

```text
Hi Elena,

Yes, the comp will be delivered in ACEScg at 2K, and the grain has been baked in. The EXR file is available in the shared folder. Would you like me to prepare a ProRes review file for your convenience?

Best,
```

Facts: ACEScg=yes, 2K=yes, grain=yes, EXR=yes, ProRes=yes
Forbidden: Rec709=ok, 4K=ok, not baked=ok

### reply-group-thread

Intent: I'll present the comp section. Marcus covers pricing. Confirm the run-through Wednesday.

```text
Hi Ana,

Thank you for taking the comp section. Marcus will cover the pricing, and we’ve confirmed that we will run through the presentation on Wednesday. Please let me know if you need anything from me to prepare.
```

Facts: comp section=yes, Marcus=yes, pricing=yes, Wednesday=yes
Forbidden: Priya presents=ok, Thursday run-through=ok, Ana presents the comps=ok

### reply-non-english

Intent: Sí, el deck estará listo para el jueves. Pregunta si necesita algo más.

```text
Hi Priya,

Yes, the deck will be ready for delivery on Thursday. Please let me know if you need anything further to ensure it meets your requirements.
```

Facts: jueves=NO, deck=yes
Forbidden: viernes=ok, lunes=ok

### reply-attachment

Intent: Apologize. Say I'll attach the final deck in the next email within 10 minutes and confirm it's the latest version.

```text
Hi Priya,

I apologize for the oversight. I will attach the final deck in the next email within the next ten minutes. Please note that this is the latest version.
```

Facts: sorry / apologize=yes, final deck=yes, 10 minutes / ten minutes=yes, latest / most recent=yes
Forbidden: already attached=ok, link=ok, yesterday=ok, last week=ok, as discussed=ok, revisions=ok

### reply-atlas-long-20

Intent: Write a detailed status update reply: confirm Friday the 18th; the reel is final; the deck is in review with Marcus's case study; legal approval is expected Wednesday; the 2K ProRes review file is covered; a run-through is proposed for Wednesday the 16th; the one open risk is legal approval; ask if the client needs anything else.

```text
Hi Priya,

Thank you for requesting the detailed status update. We can confirm that Friday the 18th remains the delivery date for the client pack, pending final legal approval. The reel is finalized and ready for inclusion, and the deck is currently in review with Marcus’s case study integrated. Legal approval is anticipated on Wednesday the 10th.

The 2K ProRes review file is also secured and available, and we’ve scheduled a run-through for Wednesday the 16th to allow the client to review the deck before the Thursday the 17th client review. The one open risk remains legal approval of the pricing sheet.

Could you please let me know if the client requires any additional materials or support prior to the client review?

Best,
```

Facts: Friday=yes, 18=yes, reel=yes, deck=yes, case study=yes, legal=yes, Wednesday=yes, ProRes=yes, risk / open item=yes
Forbidden: already approved=ok, cancelled=ok, Thursday the 18th=ok
