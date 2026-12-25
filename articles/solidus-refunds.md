# Two $5 refunds and a missing retry in Solidus

By Augustine Nwabuwe

I retried a $10 reimbursement in a local Solidus test. The status changed from `pending` to `reimbursed`. I could see two $5 refund records. The balance on the reimbursement was zero.

The test gateway had accepted just $5. On the retry, it hadn’t received a single request.

## What happened to the second $5?

In [Solidus PR #6812](https://github.com/solidusio/solidus/pull/6812), terminalstate had already found why a declined refund could look paid. Solidus saved the refund before the gateway accepted it. The [two regression tests](https://github.com/solidusio/solidus/blob/660f751d5a109f15f3aa635268ca3dbcd15b2a3b/core/spec/models/spree/reimbursement_spec.rb#L163-L190) covered a single payment. I wanted to know what would happen if half the refund had already succeeded.

I split the order across two payments, A and B, at $5 each. I set up Solidus’s test gateway to accept the credit to A, decline B once and accept the next request. With the old code, my test stopped at the extra refund record. I logged the calls in a separate run so I could follow the retry.

| What I checked | Previous code | With the PR |
| --- | --- | --- |
| Refund records after the decline | A and B | A only |
| Balance after the decline | $0 | $5 |
| Request sent on retry | None | $5 to B |
| Final order payment total | $5 | $0 |
| Final reimbursement status | Reimbursed | Reimbursed |

The order still showed $5. Why did the reimbursement say $0? B’s refund had no gateway transaction ID, but [Solidus counted its $5](https://github.com/solidusio/solidus/blob/660f751d5a109f15f3aa635268ca3dbcd15b2a3b/core/app/models/spree/refund.rb#L31-L34) as money already returned. That left nothing to retry.

The [proposed change](https://github.com/solidusio/solidus/blob/660f751d5a109f15f3aa635268ca3dbcd15b2a3b/core/app/models/spree/reimbursement_type/reimbursement_helpers.rb#L33-L48) validates the refund first and [saves it](https://github.com/solidusio/solidus/blob/660f751d5a109f15f3aa635268ca3dbcd15b2a3b/core/app/models/spree/refund.rb#L53-L81) once the gateway accepts the credit. When B failed, Solidus kept A’s refund and still owed $5 on B.

## Why I chose equal payments

If A had been $3 and B $7, a $7 retry might have convinced me that Solidus had picked B. With two $5 payments, I had to look at the original payment reference to tell them apart.

I made two copies of the successful run’s log. In one, I changed the recorded retry from B to A. In the other, I kept B and changed the amount from $5 to $4.99. Both mistakes were deliberate. With the fix in place, Solidus asked the gateway for $5 on B.

## One miss before, one miss after

I built [RefundSpec](https://github.com/mailaustin37/refundspec) to see which mistakes a test would let through. I ran its [GitHub Action](https://github.com/mailaustin37/refundspec/blob/2ea4766570fb248f214184f8cd5c0a1495dfc35a/action/README.md) locally with those four cases. I marked the run with the fix as the only correct one and told RefundSpec which fields to compare.

Final status, refund count and recorded total made all four cases look identical. I added the balance and refund count after the decline, the final order payment total and the retry count. That exposed the missing retry. RefundSpec suggested checking the retry amount and payment reference together. Did I need both?

| Extra check on the retry | Which retries the test would accept |
| --- | --- |
| Amount alone | $5 to B or $5 to A |
| Payment reference alone | $5 to B or $4.99 to B |
| Amount and payment reference | Only $5 to B |

I swapped the amount check for the reference check. The number of missed cases stayed at **one**. The Action failed that comparison in `regressions` mode because a test that used to catch the missing cent would now let it through. I kept both checks.

## Try the swap yourself

[Open the four Solidus cases in RefundSpec](https://mailaustin37.github.io/refundspec/#solidus). Choose **Check payment instead**. Which mistake slips through now? Tick **Amount** as well to check both fields.

Paste these four shortened cases into [RefundSpec’s JSON editor](https://mailaustin37.github.io/refundspec/#custom). The test checks the fields in `observe`. In `old`, zero cents and the reference `none` mean there was no retry.

```json
{
  "version": 1, "kind": "cases",
  "observe": ["cents"], "candidates": ["ref"],
  "cases": [
    {"id":"old",   "outcome":"reject","facts":{"ref":"none","cents":0}},
    {"id":"fixed", "outcome":"accept","facts":{"ref":"B","cents":500}},
    {"id":"wrong", "outcome":"reject","facts":{"ref":"A","cents":500}},
    {"id":"short", "outcome":"reject","facts":{"ref":"B","cents":499}}
  ]
}
```

You’ll see **1 conflict** between `fixed` and `wrong`. Swap `cents` and `ref` on the third line. The count stays at one. Now `fixed` and `short` match because both name B.

Set `"observe": ["cents", "ref"]` and `"candidates": []`. You’ll see **No conflicts** for these four cases.

## The assertion I sent to Solidus

In [the RSpec example I shared on the PR](https://github.com/solidusio/solidus/pull/6812#issuecomment-8078833369), I checked the full sequence of credit requests in cents. I expected A for 500, B for 500, then B for 500 again. The second call to B is the retry.

Counting three calls let both altered recordings pass. Checking the sequence caught both. The example failed with the old code and passed with the PR. All 307 examples in five related spec files passed locally with SQLite and the test gateway.

If that last $5 went to A, [which assertion in your test would fail?](https://github.com/mailaustin37/refundspec/issues/new?template=playground.yml) Please use invented references and amounts in any public reply.
