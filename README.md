# RefundSpec

[![Tests](https://github.com/mailaustin37/refundspec/actions/workflows/tests.yml/badge.svg)](https://github.com/mailaustin37/refundspec/actions/workflows/tests.yml)

Two refunds are worth £11 each. One succeeded, one is pending. Would your test fail if the wrong one succeeded?

RefundSpec checks whether the fields in a test can distinguish different expected outcomes. It prints a conflicting pair, searches for the smallest extra sets of fields that separate every pair in the sample, and can write a standalone Python regression test.

**[Try RefundSpec in your browser](https://mailaustin37.github.io/refundspec/)**. Start with the five Medusa cases. Tick **Earlier** and watch one conflict disappear. Tick **Retry 2** to resolve the other. No sign-up or installation is needed.

| What would your test miss? | Try it in the playground |
| --- | --- |
| Two $5.35 refunds counted as one | [dj-stripe monthly totals](https://mailaustin37.github.io/refundspec/#dj-stripe) |
| A $5 retry on the wrong payment, or a retry one cent short | [Solidus split retry](https://mailaustin37.github.io/refundspec/#solidus) |
| A capped refund that jumps back to €30 | [PrestaShop refunds](https://mailaustin37.github.io/refundspec/#prestashop) |
| The right total sent to the wrong card | [Adyen split refunds](https://mailaustin37.github.io/refundspec/#adyen) |
| A stale total after a successful refund | [Medusa refund retries](https://mailaustin37.github.io/refundspec/#medusa) |
| A platform fee returned by mistake | [StacksJS fee flags](https://mailaustin37.github.io/refundspec/#stacksjs) |
| A change in who covers the refund | [Stripe Connect fees](https://mailaustin37.github.io/refundspec/#stripe) |

[Try two cases from a test you maintain](https://mailaustin37.github.io/refundspec/#custom). Use invented values. The playground runs in your browser and keeps your inputs in the tab. The Python command-line tool works offline with no runtime dependencies. Both are development previews.

[Which assertion did you change or keep?](https://github.com/mailaustin37/refundspec/issues/new?template=playground.yml) A short public report helps me improve the examples. You can also [join the £25 marketplace pilot](https://github.com/mailaustin37/refundspec/issues/1).

## Compare refund tests in GitHub Actions

One €25 refund should go to card B. A test that checks the total and the request count misses a refund to the wrong card. Swap the count for the set of card references and the test catches that mistake, but now two €12.50 requests to card B look like one €25 request. Both versions miss one case.

The [RefundSpec Action](action/README.md) shows which cases a test can no longer tell apart, which it now distinguishes and which both versions miss. The [example workflow](https://github.com/mailaustin37/refundspec/actions/workflows/refundspec-preview.yml) also checks whether a Stripe Connect refund returns the application fee. It uses synthetic inputs and makes no live payment requests.

To try the [development preview](https://github.com/mailaustin37/refundspec/releases/tag/action-v0.1.0-dev.1), export the fields your tests compare against the same labelled examples before and after a change. Start in `advisory` mode to see the result in your job summary. [Add the Action to your workflow](action/README.md#use-the-action-in-your-project) or [run the example locally](action/README.md#try-the-example-without-a-github-account).

## [Why I tested dj-stripe with two $5.35 refunds](articles/dj-stripe-refunds.md)

One charge has a $5.35 refund. The other has none. A test expecting $5.35 passes even if the report takes only the largest refund. What happens when both charges have a $5.35 refund?

[Try the six dj-stripe cases](https://mailaustin37.github.io/refundspec/#dj-stripe). Tick **Equal refunds** to catch two more mistakes. Add **No paid charges** and **Paid with no refunds** to distinguish a missing total from zero.

To check [the same recordings](examples/dj-stripe/cases.json) offline, run this from the project root.

```sh
python3 -m refundspec examples/dj-stripe/cases.json --add equal_pair --add no_paid --add paid_zero
```

## [Two $5 refunds and a missing retry in Solidus](articles/solidus-refunds.md)

Solidus marked a $10 reimbursement complete in a local test. The gateway had accepted only $5. After the fix, the retry went to the second payment. Would your test catch a retry on the first payment instead?

[Try the four Solidus cases](https://mailaustin37.github.io/refundspec/#solidus). Choose **Check payment instead**. The count stays at one conflict, but the missed case changes. Tick **Amount** as well to catch both mistakes.

To check the [same cases](examples/solidus/retry-cases.json) offline, run this from the project root. The example already checks the amount in cents.

```sh
python3 -m refundspec examples/solidus/retry-cases.json --add ref
```

## [Why €20.01 became €30 in a PrestaShop refund test](articles/prestashop-refunds.md)

Three items cost €10 each. A merchant enters €25, reduces the quantity to two and puts it back to three. Should the refund stay at €20 or return to €25?

[Try the five PrestaShop cases](https://mailaustin37.github.io/refundspec/#prestashop). Tick **Edited**. Switch to **Restore original entry** and compare B with C. Tick **Typed** to see why remembering the original entry matters.

To compare [keeping the capped amount](examples/prestashop/keep.json) with [restoring the original entry](examples/prestashop/restore.json) offline, run these commands from the project root. The middle command intentionally reports a conflict and exits with code 1.

```sh
python3 -m refundspec examples/prestashop/keep.json --add edited
python3 -m refundspec examples/prestashop/restore.json --add edited
python3 -m refundspec examples/prestashop/restore.json --add edited --add typed
```

## [How a €25 refund test can miss €8.33 going to the wrong card](articles/adyen-refunds.md)

Only card B is still owed €25. In a local simulation, recalculating the split allocated €8.33 to card A. [Try the five Adyen cases](https://mailaustin37.github.io/refundspec/#adyen). Tick **Requests**, then **Cards**, and see which mistakes each check catches.

To check [the same cases](examples/adyen/retry-cases.json) from the project root with Python 3.9 or later, run the following command.

```sh
python3 -m refundspec examples/adyen/retry-cases.json --add request_count --add payment_refs
```

## [When two successful refunds add up to the wrong total](articles/medusa-refunds.md)

A refund total stayed at £25 through two retries. In one case it was correct. In another it was £15 short. [Try the five Medusa cases](articles/medusa-refunds.md#try-the-five-cases-yourself) and see why checking the earlier refund and retrying twice catch different mistakes. From the project root, run the example with Python 3.9 or later.

```sh
python3 -m examples.medusa.check_retries
```

## [What my £25 refund test missed in StacksJS](articles/stacksjs-refunds.md)

My test checked the refund amount and the seller’s transfer, but missed a request to return part of the platform fee. The article walks through [the issue I reported](https://github.com/stacksjs/stacks/issues/3692), [the maintainer’s fix](https://github.com/stacksjs/stacks/issues/3692#issuecomment-7740146826) and the four requests I compared with RefundSpec. [Run the Python example](articles/stacksjs-refunds.md#try-the-four-cases-yourself) without a Stripe account.

## Try it in a minute

Use Python 3.9 or later. Run these commands from a terminal.

```sh
git clone https://github.com/mailaustin37/refundspec.git
cd refundspec
python3 -m refundspec examples/events.json
```

The example has two histories.

| History | Request A | Request B | Total succeeded | Total pending |
| --- | --- | --- | ---: | ---: |
| first | succeeded | pending | £11 | £11 |
| second | pending | succeeded | £11 | £11 |

The command exits with code 1 because the totals look identical. Rerun it with an observation of which references succeeded.

```sh
python3 -m refundspec examples/events.json --add succeeded_refs
```

That distinguishes these two examples. Try a wider sample.

```sh
python3 -m refundspec examples/equal.json --add succeeded_refs
python3 -m refundspec examples/equal.json --add succeeded_refs --add pending_refs
```

With nine possible histories, the first command still finds ambiguity. Neither request may have succeeded, and a pending request can trade places with a failed one. The second command distinguishes all nine histories because each request must be in exactly one of three states.

## Try a marketplace refund

The [Stripe Connect example](examples/stripe-connect/README.md) uses four offline captures from the Node.js SDK. Every request refunds £25, yet the instructions for the seller's transfer and platform fee differ. Run the saved cases with Python alone.

```sh
python3 -m refundspec examples/stripe-connect/cases.json --add reverse_transfer
```

The command exits with code 1. Look at the two matching requests, then add the field RefundSpec suggests.

## Write a regression test

```sh
python3 -m refundspec examples/events.json --test test_totals.py
python3 test_totals.py
```

Both commands above are expected to report a failure. The generated test is independent of this package and includes the supplied examples. To see the passing control, include the missing observation.

```sh
python3 -m refundspec examples/events.json --add succeeded_refs --test test_with_refs.py
python3 test_with_refs.py
```

Review the `observations` function before adopting the test. It reads fields from a fixture. To check a real integration, capture equivalent observations from the component you are testing and compare them with an independently specified expectation. The generated test checks the examples, without calling your application. Existing files are never overwritten.

## Supply your own examples

### Refund requests

Start with [equal.json](examples/equal.json) to generate all pending, succeeded and failed combinations for one to six requests. Amounts are positive integers in minor units for a single currency.

```json
{
  "version": 1,
  "kind": "refunds",
  "currency": "GBP",
  "requests": {"A": 1100, "B": 1100}
}
```

To supply exact histories instead, add the `histories` list from [events.json](examples/events.json). Each history has a unique `id` and an `events` array of objects with `ref` and `status`. A terminal status is either `succeeded` or `failed`. Each request can have at most one terminal observation in a history. No observation means pending in this model, even if an external system might already have completed the refund.

The expected outcome is the observed state of each reference. The default test sees just the three totals. The candidate observations are sorted reference lists for each state. This checks which information survives aggregation. It cannot infer settlement from a missing event.

### Labelled cases

Use [split.json](examples/split.json) for an independent answer key. The file defines `observe`, `candidates` and a list of `cases`. Each case supplies a unique `id`, an expected `outcome` and a `facts` object with exactly the stated fields. Only include observations your test could genuinely obtain. Putting the answer itself in a candidate field would make the result meaningless.

The example has three €10 payments. Both histories have €6.67 booked across two payments and a second proposal of €6.68, €4.45 and €6.67. If the first payment already carries €3.33, the proposal would take it to €10.01. If that €3.33 belongs to the last payment, all three fit.

```sh
python3 -m refundspec examples/split.json --json
python3 -m refundspec examples/split.json --add booked_by_source
```

The CLI accepts JSON on standard input with `-`. Use `--json` for machine-readable results, including one witness pair per ambiguous group. Use synthetic identifiers only. The report and any generated test may contain input data.

## Interpret the result

| Exit | Meaning |
| ---: | --- |
| 0 | All different outcomes have different observations in this sample. |
| 1 | At least two different outcomes share observations. |
| 2 | Input, usage or output error. |

The checker groups cases by observed values, then examines candidate field combinations in increasing size. It returns every smallest combination that resolves every conflicting group. An ambiguous result with no suggestions means even all supplied candidates were insufficient. A distinct result applies only to the supplied catalogue. Minimum size counts fields, with no weighting for availability or cost.

Objects compare by key and value. Array order matters. The checker distinguishes JSON booleans, integers and decimal values. Use 2 to 1,024 cases with at least two different outcomes, up to 32 observed fields and 10 candidates. Names and case IDs accept letters, digits, dots, hyphens and underscores up to 72 characters. Inputs are limited to 2 MiB.

This preview does not model partial completions within a request, reversals, contradictory events or currency conversion. It cannot authorise a refund or determine whether money moved. It has no direct connection to a payment provider.

## Develop locally

```sh
python3 -B -m unittest -v
```

You can also install the project into a virtual environment with `python3 -m pip install .` and invoke `refundspec` directly. The build uses setuptools. Running from the source directory requires only Python.

## Feedback

If a test case is hard to express, [open an issue](https://github.com/mailaustin37/refundspec/issues) with a small synthetic example, what the test can observe and which outcomes it needs to distinguish. Leave out real payment details and customer data.

## Licence

[MIT](LICENSE)
