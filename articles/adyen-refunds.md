# How a €25 refund test can miss €8.33 going to the wrong card

By Augustine Nwabuwe

A customer spends €100, paying €50 on each of two cards. They return a €50 item. You request €25 back on each card. The refund to card A succeeds. The refund to card B fails because the merchant has insufficient funds.

Later, the merchant has enough funds and confirms no one has retried the refund manually. You want exactly one €25 request for card B.

I tried passing that outstanding €25 through a proportional refund calculation. It gave me two requests.

| Payment | Amount still available to refund | Proposed allocation | What the retry needs |
| --- | ---: | ---: | ---: |
| A | €25 | €8.33 | €0 |
| B | €50 | €16.67 | €25 |
| Total | €75 | €25 | €25 |

A test checking the bottom line would have passed.

## Where the €8.33 came from

A merchant [asked Adyen about automatically retrying failed refunds in Magento](https://github.com/Adyen/adyen-magento2/issues/3461). I wanted to understand how that might work when a customer uses more than one payment method.

The [proposed calculation in PR #3432](https://github.com/Adyen/adyen-magento2/blob/97530d9e625559485d9c68c9f3dffb318f545297/Gateway/Request/RefundDataBuilder.php#L239-L268) divides a new refund in proportion to the amount left on each payment. A has a third of the remaining €75. A third of €25, rounded to cents, is €8.33.

The calculation answered the question I gave it. I had asked it to divide a new €25 refund. The customer was still waiting for a specific €25 refund on B.

I simulated the notifications locally and deliberately called the proposed builder a second time with the outstanding amount. No payment provider received a request. The example explores a possible design for a future retry feature. It doesn't describe an automatic retry I observed in a live shop.

## Which test would you write?

I built [RefundSpec](https://github.com/mailaustin37/refundspec) to check whether the information a test records can distinguish outcomes that need different decisions. I used the local result above as case B. A is the expected request. C to E are invented alternatives to challenge the test.

| Case | Proposed requests | Total | Accept? |
| --- | --- | ---: | --- |
| A | €25 to B | €25 | Yes |
| B | €8.33 to A and €16.67 to B | €25 | No |
| C | €25 to A | €25 | No |
| D | Two requests of €12.50 each to B | €25 | No |
| E | €20 to B | €20 | No |

For this exercise the requirement is a single request to the payment that failed. Try the following before looking at the answer.

1. [Open the five Adyen cases in RefundSpec](https://mailaustin37.github.io/refundspec/#adyen). Only **Total** is ticked. Compare A and B.
2. Tick **Requests** to check how many requests went out. Which wrong request still looks right?
3. Untick **Requests** and tick **Cards**. That column lists each distinct card once.
4. Tick **Requests** again so all three checks are on. Now untick **Total**. What slips through?

You can also [view the five cases as JSON](../examples/adyen/retry-cases.json). The amounts in the file are in cents.

With the total and count, C slips through. With the total and payment references, D slips through. Drop the total and E slips through. All three checks together separate the five cases.

## What I would assert in the integration test

For this particular retry I would capture the outgoing requests and compare the entire list with the one I expected. In Python, with amounts in cents, that could be as short as this.

```python
assert [(r.payment_reference, r.currency, r.amount) for r in requests] == [
    ("paymentB", "EUR", 2500)
]
```

That comparison catches an extra request, a wrong destination and a wrong amount. For retries involving several failed payments, a total and a set of references can still hide swapped amounts. Keep each amount paired with its payment reference.

Would case C fail in a test you maintain? [Tell me which check would catch it, or what you would change](https://github.com/mailaustin37/refundspec/issues/new?template=playground.yml). A sentence is enough. If you got stuck, tell me where. Replies are public, so please use invented examples and leave out customer data, real payment references and private code.
