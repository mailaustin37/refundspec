# What my £25 refund test missed in StacksJS

By Augustine Nwabuwe

Suppose you buy something for £100 on a marketplace. The seller pays the marketplace a £4 fee. You get a £25 refund. Who covers that £25, and what happens to the fee?

With a [Stripe Connect destination charge](https://docs.stripe.com/connect/destination-charges#issue-refunds), the marketplace can cover the refund itself or recover the £25 from the seller by reversing part of the original transfer. It also has to decide whether to give the seller back a share of the fee.

While reviewing how StacksJS builds refund requests, I wondered whether my test would catch a mistake in either decision. I used [RefundSpec](https://github.com/mailaustin37/refundspec), a Python tool I built to find cases where two different outcomes look identical to a test.

[Try the four requests in your browser](https://mailaustin37.github.io/refundspec/#stacksjs). Look at C and D. Both refund the same amount and leave the seller’s transfer alone. Which field would you check next?

## Two checks that passed

I wanted the marketplace to cover the £25. I ran [the Stripe Connect refund helper in StacksJS](https://github.com/stacksjs/stacks/blob/4b6d143bb51d640b168f58cdebb0e11fc3d6b317/storage/framework/core/payments/src/connect/refund.ts#L90-L109) locally with a synthetic destination charge. I checked the amount in pence and made sure the request didn’t ask Stripe to reverse the transfer.

```ts
const source = {
  id: 'ch_example', transfer: 'tr_example', application_fee: 'fee_example'
}
const params = connectRefundParams(source, { amount: 2500, reverseTransfer: false })

expect(params.amount).toBe(2500)
expect(params.reverse_transfer).toBeUndefined()
```

Both checks passed. Then I looked at the last field in the request the helper had built.

```json
{ "charge": "ch_example", "amount": 2500, "refund_application_fee": true }
```

The £25 refund covers a quarter of the £100 sale, so that last field asks Stripe to return £1 of the £4 fee to the seller’s connected account. For a destination charge, [Stripe requires a transfer reversal](https://docs.stripe.com/connect/destination-charges?platform=web&ui=stripe-hosted#refunding-app-fee) when you refund the fee as part of the same request.

The helper worked out the two defaults separately. Switching off reversal left the fee refund on.

## The option I left out

Setting `refundApplicationFee: false` as well made the unwanted field disappear. If I’d written my regression test that way, it would have passed on the original code.

I ran four cases with the same charge and amount. “No” means the helper omitted the flag.

| Case | Options supplied alongside the amount | Reverse transfer? | Return fee? |
| --- | --- | --- | --- |
| A | Neither option | Yes | Yes |
| B | Switch off the fee refund | Yes | No |
| C | Switch off both | No | No |
| D | Switch off the reversal only | No | Yes |

Only D breaks the rule. The [existing tests](https://github.com/stacksjs/stacks/blob/4b6d143bb51d640b168f58cdebb0e11fc3d6b317/storage/framework/core/payments/tests/connect-destination.test.ts#L150-L171) covered the defaults and keeping the fee. I wanted to know how little a test could check and still catch D.

## What RefundSpec added

Could the wrong result pass every assertion in this test?

Look at the reversal column alone. C and D look identical. Now look at the fee column alone. This time A and D look identical.

I used Stripe’s rule to label each request. RefundSpec grouped requests by the fields my test checked and looked for a pair with matching values but different labels. Where it found one, it tried the extra fields I’d supplied, starting with one field at a time.

With only the charge and amount, RefundSpec needed both flags to separate D from every valid case. With the reversal already checked, it showed me C and D and suggested adding `refund_application_fee`.

For four rows, you can do that by eye. What I found useful was being able to change the examples and check whether my conclusion still held. Take A out of the table. Now the fee flag alone catches D. Put A back and a test that rejects every fee refund would reject a perfectly valid request.

The case I’d be most tempted to drop, the one where the caller does nothing special, is the one that stops me writing the wrong rule.

## The test I wanted to keep

I’d keep the input exactly as it was, with the fee option omitted. For that particular input, I’d check the whole request.

```ts
expect(params).toEqual({ charge: 'ch_example', amount: 2500 })
```

That’s a stronger check than asking whether the two flags are compatible. If a future change quietly switched reversal back on, both flags could be true. Stripe’s rule would be satisfied, but the helper would have ignored the caller.

I [reported the case to StacksJS](https://github.com/stacksjs/stacks/issues/3692) and suggested treating an omitted fee option differently from an explicit request to return the fee. Glenn Michael Torregosa [implemented the fix](https://github.com/stacksjs/stacks/commit/617711061bc130dc746a21782a9460134c20d34e) and [added regression tests](https://github.com/stacksjs/stacks/blob/617711061bc130dc746a21782a9460134c20d34e/storage/framework/core/payments/tests/connect-destination.test.ts#L166-L178). Disabling reversal now suppresses the default fee refund on a destination charge. Explicitly asking for both a fee refund and no reversal raises an error. Direct charges keep their previous behaviour.

Four of my seven focused checks passed on the original helper. All seven passed on Glenn’s revision. [Glenn reported 57 passing checks](https://github.com/stacksjs/stacks/issues/3692#issuecomment-7740146826) across three test files. My checks ran locally against the request builder. No money moved.

## Try the four cases yourself

In the [playground](https://mailaustin37.github.io/refundspec/#stacksjs), tick **Return fee**. Then untick **Reverse transfer** and see which pair looks identical now. The Python version below runs the same comparisons offline.

You need Python 3.9 or later. You don’t need a Stripe account or any extra packages. To run [the example](../examples/stacksjs/check_fee.py) from a fresh copy of the repository, use these commands.

```sh
git clone https://github.com/mailaustin37/refundspec.git
cd refundspec
python3 -m examples.stacksjs.check_fee
```

If you prefer to skip Git, [download the RefundSpec source](https://github.com/mailaustin37/refundspec/archive/3cca4590f42687a4252ae8a7c454921ee32ad71d.zip) and unzip it. Save the code below as `check_fee.py` beside the project’s README and run `python3 check_fee.py`.

This replays the four requests from the table. The labels describe whether each pair of flags follows the rule. Omitted flags become `False` for the comparison.

```python
from refundspec import analyse

rows = [
    ("A", True,  True,  "valid"),
    ("B", True,  False, "valid"),
    ("C", False, False, "valid"),
    ("D", False, True,  "conflict"),
]
reverse = "reverse_transfer"
fee = "refund_application_fee"
sample = {
    "version": 1,
    "kind": "cases",
    "observe": ["charge", "amount"],
    "candidates": [reverse, fee],
    "cases": [
        {"id": name, "outcome": label,
         "facts": {"charge": "ch_example", "amount": 2500,
                   reverse: rev, fee: give_back}}
        for name, rev, give_back, label in rows
    ],
}

for fields in ([reverse], [fee], [reverse, fee]):
    result = analyse(sample, add=fields)
    pairs = [(a["id"], b["id"]) for a, b in result["witnesses"]]
    print(result["result"], pairs, result["minimum_additions"])
```

The first line pairs C with D and suggests checking the fee. The second pairs A with D and suggests checking the reversal. With both fields, the result is `distinct`. That means the test can see the difference in this sample. You still have to tell it which request is correct.

Try deleting row A and running the script again. Which result changes?

If you work on marketplace payments, [share a case your own test would miss](https://github.com/mailaustin37/refundspec/issues/1). I’d be interested in the assertion you’d change and why. Please use invented values and leave out customer details, credentials and private code.
