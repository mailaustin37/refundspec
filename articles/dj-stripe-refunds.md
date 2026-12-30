# Why I tested dj-stripe with two $5.35 refunds

I replaced a sum with a maximum in a local copy of dj-stripe. The monthly refund test passed. I tried a different calculation that counted each refund amount only once. The test passed again.

I was reviewing [dj-stripe PR #2271](https://github.com/dj-stripe/dj-stripe/pull/2271), where dylanpulver had spotted a problem with units. In the April test, the report returned 30.50 for paid charges and 535 for refunds. One figure was in dollars and the other in cents. The [proposed fix](https://github.com/dj-stripe/dj-stripe/blob/46119125f0906bc56315dfee2605053995cde8ef/djstripe/managers.py#L210-L224) converted the refund total to dollars. The [updated test](https://github.com/dj-stripe/dj-stripe/blob/46119125f0906bc56315dfee2605053995cde8ef/tests/test_managers.py#L389-L401) correctly expected $5.35.

That test caught the original mistake. I wanted to know what else could produce exactly $5.35.

## The dollar that almost worked

The [April example](https://github.com/dj-stripe/dj-stripe/blob/46119125f0906bc56315dfee2605053995cde8ef/tests/test_managers.py#L260-L299) has two paid charges. One has no refund and the other has a $5.35 refund. A pending charge has an $80 refund, which the report correctly excludes.

What if I refunded $1 on the first charge? The sum would be bigger than either refund. I tried that on SQLite, then tried matching the second refund exactly.

| Refund on the first charge | Add both refunds | Take the largest | Add each amount once |
| --- | ---: | ---: | ---: |
| $0.00 | $5.35 | $5.35 | $5.35 |
| $1.00 | $6.35 | $5.35 | $6.35 |
| $5.35 | $10.70 | $5.35 | $5.35 |

With the extra dollar, the largest refund was $5.35 and the total was $6.35. But a sum of distinct amounts still gave the right answer. Only when the two refunds matched did that calculation lose $5.35. Equal amounts don’t make two charges the same charge.

That’s why I kept the original April test and suggested a separate one expecting **$10.70**.

## When is a refund total of zero wrong?

In the test data, March has a pending charge and no paid charges. There’s nothing to sum, so the method returns `None` for the refund total. For a separate April test, I kept both paid charges and set both refunds to zero. Now the report has two values to add. The answer should be $0.00.

I tried two more changes in separate copies. One returned zero whenever there were no paid charges. The other turned a genuine zero into `None`. Both passed the original April test. A test for either month alone would still let one of those mistakes through.

## How the RefundSpec Action found four gaps

I built [RefundSpec](https://github.com/mailaustin37/refundspec) to check which mistakes a test can detect. I ran its [GitHub Action](https://github.com/mailaustin37/refundspec/blob/2ea4766570fb248f214184f8cd5c0a1495dfc35a/action/README.md) locally with six sets of results from dj-stripe. I marked the proposed calculation as the one the test should accept. The other five were the old cents calculation and the four deliberately wrong versions I’d tried.

I gave the Action the same six recordings on both sides of the comparison. I changed only which results it checked. For the original April test, I picked the charge total and the refund total. If a wrong calculation matched the proposed one on both figures, that mistake would go undetected.

| Checks in the comparison | Mistakes caught | Still missed |
| --- | ---: | ---: |
| April charge and refund totals | 1 of 5 | 4 |
| Add the two equal refunds | 3 of 5 | 2 |
| Check all three extra cases | 5 of 5 | 0 |

I then removed just the equal-refund check from the comparison. The Action failed the run in `regressions` mode. The report identified exactly what I’d lost. The test would once again accept both the largest refund and the sum of distinct amounts.

I [shared the three extra tests on the PR](https://github.com/dj-stripe/dj-stripe/pull/2271#pullrequestreview-6546691735). All 19 manager tests passed locally on SQLite and PostgreSQL. The exercise covered USD reporting. No money moved.

## Try it with the six recordings

[Try the dj-stripe example in RefundSpec](https://mailaustin37.github.io/refundspec/#dj-stripe). Start with the April totals and tick **Equal refunds**. Which mistakes can still slip through? Tick **No paid charges** and **Paid with no refunds** one at a time to see what each adds.

Copy the [six recorded cases](../examples/dj-stripe/cases.json) into [RefundSpec’s JSON editor](https://mailaustin37.github.io/refundspec/#custom). It shows **1 conflict**. Why only one when the Action found four?

The editor groups matching results. The proposed calculation and four wrong versions all reported $30.50 charged and $5.35 refunded. That’s one group. The Action compares the proposed calculation with each wrong version separately.

Move `equal_pair` from `candidates` to `observe`. The editor still shows one conflict, but the two arithmetic mistakes have dropped out. Move `no_paid` and `paid_zero` as well, leaving `candidates` as an empty list. You should see **No conflicts**.

Try the same experiment on a total you maintain. Give two different records the same amount. Would your test notice if one of them disappeared?
