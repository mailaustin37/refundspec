# Why €20.01 became €30 in a PrestaShop refund test

By Augustine Nwabuwe

I tested a partial refund on three €10 items. I replaced the suggested €30 with €20, reduced the quantity to two and put it back to three. The amount stayed at €20.

With €20.01, the form showed €30. How did one cent make a €10 difference?

[Try the five cases in RefundSpec](https://mailaustin37.github.io/refundspec/#prestashop). Tick **Edited**, switch from **Keep capped amount** to **Restore original entry**, then tick **Typed**. Watch which cases the test can tell apart.

## Why remember a suggestion?

In [PrestaShop issue #38630](https://github.com/PrestaShop/PrestaShop/issues/38630), sandra2n reported that the refund amount fell with the quantity but stayed down when the quantity went back up. [One shop](https://github.com/PrestaShop/PrestaShop/issues/38630#issuecomment-7767857062) issued a credit slip for a third of the intended amount after changing the quantity from one to three.

Recalculating every time would overwrite any smaller refund the merchant had entered.

In [PR #42296](https://github.com/PrestaShop/PrestaShop/pull/42296), boo-code proposed remembering the last amount the form suggested. If the field still matches that suggestion, the form can update it when the quantity changes.

An [earlier review](https://github.com/PrestaShop/PrestaShop/pull/42296#pullrequestreview-6369773080) tested a manual amount below the price of one item. I wanted to try an amount that was fine for three items but too high for two.

## What happened at two items

I ran [the proposed handler](https://github.com/PrestaShop/PrestaShop/blob/7cfce38a7de548b709f0eee734c62cb32678b849/admin-dev/themes/new-theme/js/pages/order/view/order-product-cancel.ts#L153-L169) in a simplified form and checked these five cases in headless Chrome. After the initial entry, I changed only the quantity. I didn’t submit a refund.

| Case | At three items | At two | Stored suggestion at two | Back at three |
| --- | --- | ---: | ---: | ---: |
| A | Kept the suggested €30 | €20 | €20 | €30 |
| B | Entered €25 | €20 | €20 | €30 |
| C | Entered €20.01 | €20 | €20 | €30 |
| D | Entered €20 | €20 | €30 | €20 |
| E | Entered €19.99 | €19.99 | €30 | €19.99 |

Compare C and D. The handler checks whether the entry is **greater than** the new limit. Exactly €20 can stay, so the stored suggestion remains €30. When the quantity goes back up, the form sees the difference and leaves the €20 alone.

At €20.01 the form caps the entry. It writes €20 into both the amount field and `suggestedAmount`. On the next change, that €20 looks just like the untouched suggestion in A.

I tried every cent from €0.01 to €29.99 in a local script. A check on the refund limit alone would have passed all 2,999 runs, including the 999 entries above €20 that ended at €30.

## What RefundSpec found

Just before the quantity goes back up, A, B and C all show €20, store €20 as the last suggestion and total €20. Even the unit price, refundable balance and next quantity match.

I built [RefundSpec](https://github.com/mailaustin37/refundspec) to find cases that look identical to a test but need different outcomes. I gave it the five histories and tried two rules.

**Keep the capped amount.** A should return to €30. B and C should stay at €20. RefundSpec grouped all three together until I included whether the merchant had edited the field.

**Restore the original entry.** B should return to €25 and C to €20.01. RefundSpec flagged B and C. Both entries were manual, but the amounts were different.

With A and B alone, an “edited” flag looks sufficient for either rule. C shows why restoring the entry requires remembering the amount the merchant typed.

## Try changing the rule

Paste these cases over the starter text in [RefundSpec’s JSON editor](https://mailaustin37.github.io/refundspec/#custom). Amounts are in cents. The `now` field shows the amount at two items. The `outcome` is what you expect at three.

```json
{
  "version": 1, "kind": "cases",
  "observe": ["now", "edited"], "candidates": ["typed"],
  "cases": [
    {"id":"A", "outcome":3000, "facts":{"now":2000, "edited":false, "typed":null}},
    {"id":"B", "outcome":2000, "facts":{"now":2000, "edited":true, "typed":2500}},
    {"id":"C", "outcome":2000, "facts":{"now":2000, "edited":true, "typed":2001}}
  ]
}
```

You should see **No conflicts**. Change B’s `outcome` to `2500` and C’s to `2001`. What changes?

Move `"typed"` from `candidates` to `observe`, leaving `"candidates": []`. The conflict disappears.

## The change I proposed

I [asked the author which behaviour they wanted](https://github.com/PrestaShop/PrestaShop/pull/42296#issuecomment-7872465251) and shared a [reproducer and patch](https://github.com/user-attachments/files/36595817/prestashop-42296-replay-and-patch.zip) for the first rule. The patch clears the stored suggestion when it caps a manual entry. That distinguishes A from B and C without adding a field.

Under that rule, the PR passed 11 of my 15 local checks. The patch passed all 15. If the merchant expects €25 back in B, the patch still gives them the wrong answer.

Would you keep €20 or restore €25? [Tell me what you’d assert and why](https://github.com/mailaustin37/refundspec/issues/new?template=playground.yml). Please use invented examples and leave out customer details and private code.
