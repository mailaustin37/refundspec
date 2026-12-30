# RefundSpec Playground

Use the browser to check what a refund test can distinguish. Start with [dj-stripe monthly totals](https://mailaustin37.github.io/refundspec/#dj-stripe), [Solidus split retry](https://mailaustin37.github.io/refundspec/#solidus), [PrestaShop refunds](https://mailaustin37.github.io/refundspec/#prestashop), [Adyen split refunds](https://mailaustin37.github.io/refundspec/#adyen), [Medusa retries](https://mailaustin37.github.io/refundspec/#medusa), [StacksJS fee flags](https://mailaustin37.github.io/refundspec/#stacksjs) or [Stripe Connect fees](https://mailaustin37.github.io/refundspec/#stripe).

In the [dj-stripe example](../articles/dj-stripe-refunds.md), April’s charge and refund totals stay checked. Tick **Equal refunds** to catch two more mistakes, then **No paid charges** and **Paid with no refunds** to distinguish a missing total from zero. The table compares the proposed calculation with five alternatives. All the alternatives still matching the proposed result form one conflict group.

In the [Solidus example](../articles/solidus-refunds.md), the amount alone makes the correct retry look identical to a retry on the wrong payment. Choose **Check payment instead** and compare the two requests to B. Tick **Amount** too. The JSON and Python downloads keep the original payment references and integer cents.

In the [PrestaShop example](../articles/prestashop-refunds.md), tick **Edited** and switch between the two rules. The selected checks stay the same. **Expected** shows what the rule calls for when the quantity returns to three. The JSON and Python downloads use the selected rule, with amounts in cents.

If the results show a pair, click it to highlight the matching rows. In dj-stripe, look for **Missed** in the table. Add one suggested check, then see what still looks identical. When you see no conflicts, the chosen fields separate the different outcomes in this sample. The incorrect cases still need attention.

## Check a test you maintain

[Start with two cases](https://mailaustin37.github.io/refundspec/#custom). Replace them with invented histories and choose outcomes independently. In a cases document, list the fields you check in `observe` and other possibilities in `candidates`. Move a field between lists to try it. See the [input guide](../README.md#supply-your-own-examples).

Export a standalone Python test before and after changing the observed fields. Run each with Python 3.9 or later. The generated test checks the examples in the file. To exercise your own application, replace the fixture observations with values from the payment integration under test.

[What changed in your test?](https://github.com/mailaustin37/refundspec/issues/new?template=playground.yml) A sentence about a missing check, an existing assertion that worked, or a blocker is useful. All feedback submitted on GitHub is public.

## Data and limitations

The static site loads fonts, the examples and the Python runtime from the same origin. RefundSpec runs in a browser worker. Cases are kept in the tab until reload. Nothing in the editor is added to a URL or copied into a feedback form. The hosting provider receives standard web requests for the site. Use synthetic data only.

### Optional usage counts

From 28 December 2026 at 23:00 UTC until 27 January 2027 at 23:00 UTC, the hosted playground offers an opt-in counter. It starts off and resets on reload. Untick the box to stop sharing. Local builds and the Python package do not send counts.

With sharing on, the browser sends only an action name to a Cloudflare Worker. It counts a deliberate example change, opening the custom editor (including opting in with it open), checking changed cases, and requesting Python or JSON exports of checked changes. Each action counts once per page load. The automatic analysis on page load adds nothing.

The counter uses no cookies or visitor IDs. Cloudflare handles connection information such as IP addresses. The database keeps only a UTC day, action and total for up to 30 days. It receives no refund details, source text or results. Counts help identify which features people try. They cannot establish how many people used the tool or whether a test ran after export.

The dj-stripe table shows all five comparisons. Other examples show one pair per conflicting group, up to six groups. The suggestions take all groups into account. Results apply only to the supplied examples. No payment provider is contacted.

## Build and test

From this directory, use Node.js 24 or later, npm and Python 3.9 or later.

```sh
npm ci --ignore-scripts
npm test
python3 serve.py
```

Open http://127.0.0.1:8765/ and refresh after each rebuild. The build recreates the generated `dist` directory. The [Pages workflow](../.github/workflows/pages.yml) checks the package and browser examples and publishes only this directory. See [notices](notices/README.txt) for the runtime and font sources.
