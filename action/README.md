# Which refund mistakes can a changed test still catch?

The [Action development preview](https://github.com/mailaustin37/refundspec/releases/tag/action-v0.1.0-dev.1) compares two sets of equality checks on the same labelled examples. It reports which pairs of outcomes the proposed check can no longer distinguish. It also shows which pairs it can now tell apart and which ones both versions miss.

The existing RefundSpec command answers whether one set of checks separates the outcomes. The Action adds a comparison between two sets, a GitHub job summary and a policy you can use on pull requests.

## Use the Action in your project

Use a Linux runner with Bash and Python 3.12. After checkout and the step that generates your two [RefundSpec inputs](../README.md#supply-your-own-examples), add this step to the same job. The Action includes the checker and requires no payment credentials.

```yaml
- name: Compare refund assertions
  uses: mailaustin37/refundspec@action-v0.1.0-dev.1
  id: refund
  with:
    base: results/before.json
    head: results/after.json
    mode: advisory
```

Both files must contain the same examples, outcomes and facts. For labelled cases, list the fields each test checks in `observe` and the remaining available fields in `candidates`. See [Connect a test suite](#connect-a-test-suite) for the export step. The Action reads files from the workspace. It never runs your application or checks out another revision.

To see a working example, [inspect the hosted workflow runs](https://github.com/mailaustin37/refundspec/actions/workflows/refundspec-preview.yml). In a fork with Actions enabled, choose **RefundSpec comparison preview**, then **Run workflow**. Leave the policy on **advisory** for the first run. Open the job summary to see both comparisons.

## Try the example without a GitHub account

With Python 3.12 from this checkout's root, run the following. No package installation is required.

```sh
case_file=examples/adyen/retry-cases.json
python3 -I action/compare.py \
  --base "$case_file" --head "$case_file" \
  --base-add request_count --head-add payment_refs \
  --mode advisory --report-dir results/adyen
```

Open `results/adyen/summary.md`. The new check detects a refund going to the wrong card but misses two requests to the intended card. Both checks miss exactly one pair. Try the same command with `--head-add "payment_refs request_count"` and a fresh output directory. The proposed check now separates all required outcomes in this example.

## Run the Action in a RefundSpec checkout

This step assumes the Action is checked out at the workspace root. It needs Bash and Python on the runner. The [manual preview workflow](../.github/workflows/refundspec-preview.yml) includes checkout and the separate, optional Node 26 example.

```yaml
- name: Compare the same five refund cases
  uses: ./
  id: refund
  with:
    base: examples/adyen/retry-cases.json
    head: examples/adyen/retry-cases.json
    base-add: request_count
    head-add: payment_refs
    mode: advisory
```

The manual workflow uses advisory mode by default. Selecting regressions or strict deliberately blocks the weakened example. No payment credentials are needed. The Python comparison itself has no third-party dependencies. The Stripe demonstration installs a pinned SDK before the offline capture.

## Connect a test suite

Use two [RefundSpec input files](../README.md#supply-your-own-examples), one for each version of the test. You can use the same file twice and supply different additional fields as in the example. For a real comparison, derive each side's fields from the equality checks your tests use. The Action cannot inspect a test suite or detect a missing assertion that your exported description still claims to make.

1. Agree on synthetic examples and expected decisions independently of the code under test. Keep all possible fields in each case. Put the current equality checks in `observe` and the other fields in `candidates`.
2. Replay both versions on those cases. The [Stripe adapter](../examples/stripe-connect/assertions.cjs) shows how one helper can select the same fields for a test and its export. Its two helpers illustrate different test designs in one checkout.
3. Pass the exported files to the Action. The optional `base-add` and `head-add` inputs contain space-separated candidate names. Native `refunds` inputs use the normal totals by default and accept the reference fields as additions.
4. Keep the report in the job summary. Use `steps.refund.outputs.report` in a later step of the same job for the JSON file. Paths in this example assume the step ID is `refund`.

The comparison requires matching IDs, facts and expected outcomes. For generated refund cases it also checks currency and request definitions. If the expected rule or fixture changes, rerun both checks on the revised fixture. Different event histories that produce identical terminal facts are indistinguishable in the current RefundSpec model.

Only pairs with different expected outcomes matter. A pair is missed if both rows have equal values on all checked fields. Repeated observations with the same intended outcome are allowed. A single group can contain multiple missed pairs. Pair counts are exact. Reports include up to eight example pairs per category.

| Mode | What stops the job |
| --- | --- |
| advisory | Invalid or incomparable input |
| regressions | Invalid input or any newly missed pair, even if the total falls |
| strict | Invalid input or any pair still missed by the proposed check |

Outputs include `verdict`, `cases`, `pairs`, `lost`, `recovered`, `persistent`, `remaining` and `report`. Invalid input returns only the invalid verdict. A policy block exits 1 and invalid input exits 2. A valid advisory report can return attention and exit 0.

Use synthetic case IDs and generic field names. Those are visible in the report. Raw facts and decision labels stay out of the summary and comparison JSON. Input files themselves contain the original examples and should never contain customer information. This comparison cannot establish correctness beyond the supplied cases or decide if a business rule is sound.
