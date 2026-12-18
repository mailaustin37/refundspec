# When two successful refunds add up to the wrong total

By Augustine Nwabuwe

A customer spends £100 and returns two items a few days apart. You refund £10, then £15. Your system shows two successful refunds totalling £25. Everything adds up.

Now change the first refund to £25. The latest refund is still £15. Both records show success and the total still reads £25. This time the total is £15 short.

I came across both results while testing a refund fix in [Medusa](https://github.com/medusajs/medusa), an open source commerce platform. I used [RefundSpec](https://github.com/mailaustin37/refundspec), a Python tool I built, to see which checks could tell the two cases apart. Then I wrote a regression test and tried two ways of breaking the code.

[Try the five refund histories in your browser](https://mailaustin37.github.io/refundspec/#medusa). Can you find the two checks that separate them? You can follow along without installing Python or Medusa.

## Where the update stopped

In [Medusa issue #18260](https://github.com/medusajs/medusa/issues/18260), [petrhlavacekcz](https://github.com/petrhlavacekcz) reported that a refund could succeed while Medusa’s summary of refunds on the payment collection stayed at zero.

Medusa records that the refund succeeded, then updates the collection total. If the second write fails, the caller sees an error. The caller can retry with the same idempotency key, a reference that tells Medusa this is the same request.

[Version 2.24.0](https://github.com/medusajs/medusa/blob/v2.24.0/packages/modules/payment/src/services/payment-module.ts#L950-L991) recognised the successful refund and skipped the call to the provider. It also skipped the update that would have repaired the total. [Medusa’s fix](https://github.com/medusajs/medusa/pull/18261) lets a retry recalculate the total without sending another refund instruction.

## What if the customer already had a refund?

I adapted [the reporter’s reproduction](https://github.com/petrhlavacekcz/medusa-v2-reproductions/tree/ca587d43109ee0912e6e0d9349ab60e1f89fa927/medusa-refund-replay) and ran 30 scenarios across versions 2.24.0, 2.24.1 and 2.24.2. I used synthetic £100 payments, Medusa’s built-in provider and PostgreSQL. I interrupted the collection update once in half the runs. In every run I retried the latest request twice and checked the saved records through a separate database connection. No money moved. After the first retry, 25 of the 30 totals were correct. The five that were still wrong were all interrupted runs on 2.24.0.

In these four runs on 2.24.0, the provider saw the latest refund request only once.

| Case | Earlier | Latest | Interrupted? | Stored total | Expected |
| --- | ---: | ---: | --- | ---: | ---: |
| A | £10 | £15 | No | £25 | £25 |
| B | £25 | £15 | Yes | £25 | £40 |
| C | £10 | £15 | Yes | £10 | £25 |
| D | £25 | £15 | No | £40 | £40 |

Look at A and B. Both totals stayed at £25 through two retries. In B, the total had simply stopped changing too early.

## What RefundSpec could tell apart

I added up the amounts I’d requested, counting each refund once. That gave me an independent way to label the stored total as correct or stale. I then gave RefundSpec the fields my test checked and asked it to find cases with the same values but different labels.

When I included only first refunds, adding the stored total to the checks on the latest request was enough. Across all 30 scenarios, that left two groups of conflicting results. Counting successful records and checking that the total stayed stable still left A and B together.

RefundSpec found two ways to separate all the cases using the fields I supplied. I could compare the stored total with the sum of the successful refund records. Or I could check how much the total had increased since the previous refund. That second approach relies on a correct starting total and no other changes in the meantime.

On [2.24.1](https://github.com/medusajs/medusa/releases/tag/v2.24.1) and 2.24.2, case B reached £40 on the first retry and stayed there on the second. I wanted to know whether a future change could get that wrong and still pass the existing tests.

## Why I retried twice

The [tests added with Medusa’s fix](https://github.com/medusajs/medusa/blob/34b03895c1dca265b17e331a09851bcd55b6ae39/packages/modules/payment/integration-tests/__tests__/services/payment-module/index.spec.ts#L1833-L1866) start with a fresh payment. They cover full and partial refunds. In both cases the latest refund happens to be the entire amount refunded so far.

I added one integration test locally, using the amounts from case B in Medusa’s US dollar test setup. After a successful $25 refund, I interrupted the collection update for a second refund of $15. I retried that request twice. I expected $40 each time, the same two refund IDs and just one provider call for the $15.

With the 2.24.0 payment module, the new test failed on the first retry. The total was still $25. Then I deliberately introduced two different mistakes, one at a time, in a local copy of the corrected code. I wanted to see whether the test would catch each mistake. Neither change was part of Medusa’s fix.

| Change I made locally | First failure | Expected | Observed |
| --- | --- | ---: | ---: |
| Replace the total with the latest refund | First retry | $40 | $15 |
| Add the latest refund on every retry | Second retry | $40 | $55 |

**All 77 existing payment integration tests passed with each change. The new test caught both.** After I restored Medusa’s code, all 78 integration tests and all 24 payment unit tests passed on Node 22.

The earlier refund exposed the first mistake. The second was easier to miss. Adding $15 to $25 gave me exactly $40 on the first retry. If I’d stopped there, I’d never have seen the extra $15.

## Try the five cases yourself

Take the four histories from the first table and add E, the local experiment where the second retry added the latest refund again. Imagine your test checks the latest amount, the number of successful refunds and the total after the first retry. Which mistakes could slip through?

| Case | Earlier refund | Latest refund | Total after retry 1 | Total after retry 2 | Expected each time |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 10 | 15 | 25 | 25 | 25 |
| B | 25 | 15 | 25 | 25 | 40 |
| C | 10 | 15 | 10 | 10 | 25 |
| D | 25 | 15 | 40 | 40 | 40 |
| E | 25 | 15 | 40 | 55 | 40 |

I’ve used whole units so we can compare A to D from the sterling runs with E from the dollar experiment. Each case has two successful refunds. E illustrates a mistake I introduced locally. I didn’t see it in any of the three Medusa releases I tested.

[Download the tested example and RefundSpec together](https://github.com/mailaustin37/refundspec/archive/924363e759127a111b310267c6921363eb4b4717.zip). Unzip it, open a terminal in the folder containing the README and run this command with Python 3.9 or later.

```sh
python3 -m examples.medusa.check_retries
```

[The script](../examples/medusa/check_retries.py) reads [five saved cases](../examples/medusa/retries.json) offline. You don’t need Medusa, a database or a payment account. I labelled a case correct only if both totals equalled the sum of the two intended refunds, counting each once. RefundSpec uses those labels to find cases that look identical to the test but should have different outcomes.

| Extra checks | Cases the test still can’t tell apart |
| --- | --- |
| None | A and B, D and E |
| Earlier refund | D and E |
| Total after the second retry | A and B |
| Both | None in this sample |

A and B show why a stable total can still be wrong. D and E show why a correct first retry can be misleading. Case C is wrong too, so why doesn’t it appear in a pair? Its first retry total is 10. No other case has that value. RefundSpec can tell C apart from the others. Whether 10 is correct is a separate question.

In a real test I’d calculate the expected total from the refunds I requested, assert it after each retry and check that the refund IDs stayed the same. I’d also verify that the provider received the second refund request only once.

## Try it on a test you maintain

[Open the two-case starter](https://mailaustin37.github.io/refundspec/#custom) to try your own example in the browser, or use the command line below.

Copy `examples/medusa/retries.json` to `my-cases.json` in the project root. Start with two invented histories. Give each one an independent outcome, put the fields your test checks in `observe` and list other fields you could check in `candidates`. Include every field in each case’s `facts`.

```sh
python3 -m refundspec my-cases.json
```

An exit code of 1 means some different outcomes still look the same. A 0 means the checks distinguish the outcomes you supplied. Neither result tells you whether a customer received money.

If you try this, [tell me which assertion you changed, or why the checks you had were enough](https://github.com/mailaustin37/refundspec/issues/1). Please use invented examples and leave out customer details, real transactions, credentials and private code.

The next time I review a retry test, I’ll ask two questions. Was there anything to preserve before the first attempt? And if the first retry fixes the total, what happens on the next one?
