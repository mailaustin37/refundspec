# RefundSpec Playground

Use the browser to check what a refund test can distinguish. Start with [Solidus split retry](https://mailaustin37.github.io/refundspec/#solidus), [PrestaShop refunds](https://mailaustin37.github.io/refundspec/#prestashop), [Adyen split refunds](https://mailaustin37.github.io/refundspec/#adyen), [Medusa retries](https://mailaustin37.github.io/refundspec/#medusa), [StacksJS fee flags](https://mailaustin37.github.io/refundspec/#stacksjs) or [Stripe Connect fees](https://mailaustin37.github.io/refundspec/#stripe).

In the [Solidus example](../articles/solidus-refunds.md), the amount alone makes the correct retry look identical to a retry on the wrong payment. Choose **Check payment instead** and compare the two requests to B. Tick **Amount** too. The JSON and Python downloads keep the original payment references and integer cents.

In the [PrestaShop example](../articles/prestashop-refunds.md), tick **Edited** and switch between the two rules. The selected checks stay the same. **Expected** shows what the rule calls for when the quantity returns to three. The JSON and Python downloads use the selected rule, with amounts in cents.

Click a pair to highlight the matching rows. Add one suggested field, then check what still looks identical. When you see no conflicts, the chosen fields separate the different outcomes in this sample. The incorrect cases still need attention.

## Check a test you maintain

[Start with two cases](https://mailaustin37.github.io/refundspec/#custom). Replace them with invented histories and choose outcomes independently. In a cases document, list the fields you check in `observe` and other possibilities in `candidates`. Move a field between lists to try it. See the [input guide](../README.md#supply-your-own-examples).

Export a standalone Python test before and after changing the observed fields. Run each with Python 3.9 or later. The generated test checks the examples in the file. To exercise your own application, replace the fixture observations with values from the payment integration under test.

[What changed in your test?](https://github.com/mailaustin37/refundspec/issues/new?template=playground.yml) A sentence about a missing check, an existing assertion that worked, or a blocker is useful. All feedback submitted on GitHub is public.

## Data and limitations

The static site loads fonts, the examples and the Python runtime from the same origin. RefundSpec runs in a browser worker. Cases are kept in the tab until reload. Nothing in the editor is added to a URL or copied into a feedback form. There are no tracking scripts or usage events. The hosting provider receives standard web requests for the site. Use synthetic data only.

The display shows one pair per conflicting group, up to six groups. The suggestions take all groups into account. Results apply only to the supplied examples. No payment provider is contacted.

## Build and test

From this directory, use Node.js 24 or later, npm and Python 3.9 or later.

```sh
npm ci --ignore-scripts
npm test
python3 serve.py
```

Open http://127.0.0.1:8765/ and refresh after each rebuild. The build recreates the generated `dist` directory. The [Pages workflow](../.github/workflows/pages.yml) checks the package and browser examples and publishes only this directory. See [notices](notices/README.txt) for the runtime and font sources.
