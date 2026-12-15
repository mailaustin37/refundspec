# A £25 refund with three marketplace policies

A marketplace wants to refund £25 of a £100 destination charge that included an application fee. Its test checks the HTTP method, route, charge reference and refund amount. Would it notice a change in how the marketplace handles the seller's transfer or the platform fee?

## Try it with Python

From the repository root, run the following against [the recorded cases](cases.json). Python 3.9 or later is sufficient. No account, Node installation or API key is needed for this step.

```sh
python3 -m refundspec examples/stripe-connect/cases.json --add reverse_transfer
```

Expect exit 1. Two policies both request transfer reversal, but only one requests a fee refund. Check that distinction as well.

```sh
python3 -m refundspec examples/stripe-connect/cases.json --add reverse_transfer --add refund_application_fee
```

Expect exit 0. The four examples represent three distinct instructions. Two requests pass the same instructions using different syntax.

| Synthetic instruction | Reverse the transfer | Return the application fee |
| --- | --- | --- |
| Platform covers the refund, options omitted | No | No |
| Platform covers the refund, explicit defaults | No | No |
| Reverse the transfer and keep the fee | Yes | No |
| Reverse the transfer and return the fee | Yes | Yes |

[Stripe's destination charge documentation](https://docs.stripe.com/connect/destination-charges?platform=web&ui=stripe-hosted) describes these options. For this charge type, requesting an application fee refund requires transfer reversal. This example normalises omitted flags to false. It holds the currency and original charge fixed. The two flags describe the request sent to the SDK, without proving the resulting balances or settlement.

To apply this to your own synthetic test, choose a business instruction first. Record the request your application actually produced. Avoid putting the expected instruction itself into the observed fields. If the captured request lost a required field, adding more assertions over the same data may be insufficient.

## Verify the captured requests with Node.js

The [recorder](capture.cjs) uses the [Stripe Node SDK](https://github.com/stripe/stripe-node/blob/789543169b8e4483881c92b74cde57c914995b2e/src/resources/Refunds.ts#L690-L718), version 23.3.0. It replaces HTTP transport with an in-memory recorder. The input IDs and replies are synthetic. The script requires Node 26 or later and checks that [network access is disabled](https://nodejs.org/api/permissions.html). The package installation step uses the npm registry.

```sh
cd examples/stripe-connect
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

The recorder checks each serialised request against the expected policy and compares the complete normalised output with the saved fixture. It does not write files. To check fresh captures directly, run this from the repository root after installing the SDK.

```sh
(cd examples/stripe-connect && node --permission --allow-fs-read=. capture.cjs --print) |
  python3 -m refundspec - --add reverse_transfer --add refund_application_fee
```

The standard Python suite also checks a deliberately altered copy where the fee instruction is missing. Even both fields then fail to distinguish two expected outcomes. That negative control is local to the test. No Stripe defect is claimed.

## Try one test from your application

Pick two refund policies your application supports for the same amount. In a local test, pass synthetic inputs to your own request builder and capture its output using a fake transport. Give each row in a copy of `cases.json` the intended policy as its `outcome` and the captured values as its `facts`. Put only the fields your test already checks in `observe`. Put other available fields in `candidates`. Leave out identifiers that change on every run.

If RefundSpec suggests a field, add the assertion to your application test. Change just that field in a local test double and check the test fails, then restore it. A passing catalogue alone cannot prove the values are correct. For example, swapping the two fee policies could still produce distinct requests.

## Share a useful result

If you tried this, [leave a comment on the example](https://github.com/mailaustin37/refundspec/issues/1). What did your test check, and would you change anything? If you got stuck, tell me where. Use invented examples and leave out customer information, live identifiers and payment credentials.
