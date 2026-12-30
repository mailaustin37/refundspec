import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPyodide } from "pyodide";
import { connect } from "../dist/engine.mjs";
import { newRow, retryOutcome, toggle } from "../dist/model.mjs";
import { monthlyResults, monthlyTable } from "../dist/dj-stripe.mjs";

const samples = JSON.parse(readFileSync("dist/examples.json", "utf8"));
const files = Object.fromEntries(
  ["core.py", "__init__.py", "__main__.py"].map((f) => [f, readFileSync("dist/engine/" + f, "utf8")]),
);
const run = connect(await loadPyodide(), files);
const fromTable = (input, fields = []) => {
  const doc = structuredClone(input);
  fields.forEach((field) => toggle(doc, field));
  return run(JSON.stringify(doc));
};

test("browser fixtures and Python sources match RefundSpec", () => {
  for (const [file, content] of Object.entries(files))
    assert.equal(content, readFileSync("../refundspec/" + file, "utf8"));
  for (const [sample, path] of [
    ["medusa", "medusa/retries.json"],
    ["dj-stripe", "dj-stripe/cases.json"],
    ["solidus", "solidus/retry-cases.json"],
    ["prestashop", "prestashop/keep.json"],
    ["prestashopRestore", "prestashop/restore.json"],
    ["adyen", "adyen/retry-cases.json"],
    ["stripe", "stripe-connect/cases.json"],
  ]) {
    assert.deepEqual(samples[sample], JSON.parse(readFileSync("../examples/" + path, "utf8")));
  }
});
test("the four combinations reproduce the article and export independent tests", () => {
  for (const [fields, expected] of [
    [[], ["AB", "DE"]],
    [["earlier"], ["DE"]],
    [["second_retry_total"], ["AB"]],
    [["earlier", "second_retry_total"], []],
  ]) {
    const result = fromTable(samples.medusa, fields);
    assert.equal(result.report.ambiguous_groups, expected.length);
    assert.deepEqual(
      result.report.witnesses.map(([a, b]) => a.id + b.id),
      expected,
    );
    const native = spawnSync("python3", ["-B", "-m", "refundspec", "-", "--json"], {
      cwd: "..",
      input: result.raw,
      encoding: "utf8",
    });
    assert.deepEqual(JSON.parse(native.stdout), result.report);
    const test = spawnSync("python3", ["-I", "-"], { input: result.test, encoding: "utf8" });
    assert.equal(test.status, expected.length ? 1 : 0, test.stderr);
    if (expected.length) assert.match(test.stderr, /look identical/);
    else assert.match(test.stderr, /OK/);
  }
});
test("Stripe Connect needs the fee and transfer fields", () => {
  const { stripe } = samples;
  assert.equal(fromTable(stripe).report.ambiguous_groups, 1);
  for (const key of stripe.candidates) assert.equal(fromTable(stripe, [key]).report.result, "ambiguous");
  assert.equal(fromTable(stripe, stripe.candidates).report.result, "distinct");
});
test("editable totals use the intended sum after both retries", () => {
  for (const row of samples.medusa.cases) assert.equal(retryOutcome(row.facts), row.outcome);
  const more = newRow(samples.medusa.cases);
  assert.equal(more.id, "F");
  assert.equal(more.outcome, "correct");
  more.facts.second_retry_total += 1;
  assert.equal(retryOutcome(more.facts), "incorrect");
  assert.equal(samples.medusa.cases.at(-1).facts.second_retry_total, 55);
});
test("bad JSON and duplicate keys yield messages and the next run recovers", () => {
  assert.match(run("{").error, /Line 1/);
  assert.match(run('{"version":1,"version":1}').error, /Duplicate/);
  assert.match(run("{}").error, /version/);
  assert.equal(run(readFileSync("../examples/events.json", "utf8")).report.result, "ambiguous");
});
test("indistinguishable labels and underspecified cases have different results", () => {
  const doc = structuredClone(samples.medusa);
  doc.cases = doc.cases.slice(0, 2);
  doc.cases[1].facts = { ...doc.cases[0].facts };
  assert.deepEqual(fromTable(doc).report.minimum_additions, []);
  doc.cases[1].outcome = doc.cases[0].outcome;
  assert.match(fromTable(doc).error, /two distinct outcomes/);
});
test("comparisons retain exact integers and distinguish strings from numbers", () => {
  const json =
    '{"version":1,"kind":"cases","observe":["amount"],"candidates":["ref"],"cases":[{"id":"one","outcome":1,"facts":{"amount":4,"ref":9007199254740992}},{"id":"two","outcome":2,"facts":{"amount":4,"ref":9007199254740993}}]}';
  assert.deepEqual(run(json).contrasts[0].values, ["9007199254740992", "9007199254740993"]);
  const other = json.replace("9007199254740993", '"9007199254740992"');
  assert.deepEqual(run(other).contrasts[0].values, ["9007199254740992", '"9007199254740992"']);
});
import { adyenValue, caseValue, exampleFromHash } from "../dist/model.mjs";
test("article links open the matching fixtures without accepting arbitrary inputs", () => {
  for (const name of ["stacksjs", "medusa", "stripe", "adyen", "prestashop", "solidus", "dj-stripe", "custom"])
    assert.equal(exampleFromHash("#" + name), name);
  for (const hash of ["", "#bogus", "#constructor", "#__proto__", "#medusa?amount=5", "#prestashopRestore"])
    assert.equal(exampleFromHash(hash), "medusa");
});
test("dj-stripe counts individual mistakes like the Action, even within one conflict group", () => {
  const sample = samples["dj-stripe"];
  const missedByMask = [4, 2, 3, 1, 3, 1, 2, 0];
  const script = [
    "import json, sys",
    "from action.compare import compare",
    "p = 'examples/dj-stripe/cases.json'",
    "print(json.dumps(compare(p, p, 'advisory', head_add=sys.argv[1:])))",
  ].join("\n");
  for (const [mask, expected] of missedByMask.entries()) {
    const extra = sample.candidates.filter((_, i) => mask & (1 << i));
    const action = spawnSync("python3", ["-B", "-c", script, ...extra], { cwd: "..", encoding: "utf8" });
    assert.equal(action.status, 0, action.stderr);
    const comparison = JSON.parse(action.stdout);
    const result = fromTable(sample, extra);
    const doc = JSON.parse(result.raw);
    assert.deepEqual(doc.cases, sample.cases);
    const { rows, missed } = monthlyResults(doc);
    assert.equal(missed, expected);
    assert.equal(missed, comparison.remaining);
    assert.deepEqual(
      rows.filter((r) => !r.caught).map((r) => r.id).sort(),
      comparison.examples.persistent.flat().filter((id) => id !== "proposed").sort(),
    );
    assert.match(monthlyTable(doc), new RegExp(`<caption>${5 - expected} of 5 mistakes caught</caption>`));
    assert.equal(result.report.ambiguous_groups, expected ? 1 : 0);
    assert.deepEqual(result.report.minimum_additions, comparison.minimum_additions);
    const exported = spawnSync("python3", ["-I", "-"], { input: result.test, encoding: "utf8" });
    assert.equal(exported.status, expected ? 1 : 0, exported.stderr);
    assert.match(exported.stderr, expected ? /look identical/ : /OK/);
  }
});
test("dj-stripe keeps equal refunds separate and distinguishes a missing total from zero", () => {
  const { rows } = monthlyResults(samples["dj-stripe"]);
  assert.deepEqual(rows.map((r) => [r.id, r.expected, r.reported]), [
    ["old_cents", "$5.35", "$535.00"],
    ["largest_only", "$10.70", "$5.35"],
    ["distinct_values", "$10.70", "$5.35"],
    ["empty_as_zero", "None", "$0.00"],
    ["zero_as_empty", "$0.00", "None"],
  ]);
});
test("Solidus swaps the missed retry and keeps the article's references and cents in exports", () => {
  const { solidus } = samples;
  const article = readFileSync("../articles/solidus-refunds.md", "utf8");
  assert.deepEqual(JSON.parse(article.split("```json\n")[1].split("\n```")[0]), solidus);
  assert.equal(caseValue("solidus", "ref", "none"), "No retry");
  assert.equal(caseValue("solidus", "ref", "B"), "B");
  assert.equal(caseValue("solidus", "cents", 500), "$5.00");
  assert.equal(caseValue("solidus", "cents", 499), "$4.99");
  for (const [fields, missed, suggestion] of [
    [[], "wrong", "ref"],
    [["ref", "cents"], "short", "cents"],
    [["ref"], null, null],
  ]) {
    const result = fromTable(solidus, fields);
    assert.deepEqual(JSON.parse(result.raw).cases, solidus.cases);
    assert.deepEqual(result.report.witnesses.map((pair) => pair.map((c) => c.id)), missed ? [["fixed", missed]] : []);
    if (missed) assert.deepEqual(result.report.minimum_additions, [[suggestion]]);
    const test = spawnSync("python3", ["-I", "-"], { input: result.test, encoding: "utf8" });
    assert.equal(test.status, missed ? 1 : 0, test.stderr);
    assert.match(test.stderr, missed ? /look identical/ : /OK/);
  }
});
test("PrestaShop compares the same five cases under two rules and exports the selected outcomes", () => {
  const { prestashop: keep, prestashopRestore: restore } = samples;
  assert.equal(caseValue("prestashop", "typed", null), "Auto");
  assert.equal(caseValue("prestashop", "edited", false), "No");
  assert.equal(caseValue("prestashop", "typed", 2001), "€20.01");
  assert.equal(caseValue("prestashop", "outcome", 2000), "€20.00");
  assert.deepEqual(keep.cases.map((c) => c.facts), restore.cases.map((c) => c.facts));
  for (const [sample, fields, pair] of [
    [keep, [], "AB"],
    [keep, ["edited"], null],
    [restore, ["edited"], "BC"],
    [restore, ["edited", "typed"], null],
  ]) {
    const result = fromTable(sample, fields);
    assert.deepEqual(JSON.parse(result.raw).cases, sample.cases);
    assert.deepEqual(result.report.witnesses.map(([a, b]) => a.id + b.id), pair ? [pair] : []);
    const test = spawnSync("python3", ["-I", "-"], { input: result.test, encoding: "utf8" });
    assert.equal(test.status, pair ? 1 : 0, test.stderr);
    assert.match(test.stderr, pair ? /look identical/ : /OK/);
  }
});
test("Adyen shows euros and cards while keeping the original observations in exports", () => {
  const { adyen } = samples;
  assert.equal(adyenValue("total_cents", 2500), "€25.00");
  assert.equal(adyenValue("payment_refs", ["paymentA", "paymentB"]), "A + B");
  assert.equal(adyenValue("request_count", 2), "2");
  for (const [fields, expected] of [
    [[], "AB"],
    [["request_count"], "AC"],
    [["payment_refs"], "AD"],
    [["request_count", "payment_refs", "total_cents"], "AE"],
    [["request_count", "payment_refs"], null],
  ]) {
    const result = fromTable(adyen, fields);
    assert.deepEqual(JSON.parse(result.raw).cases, adyen.cases);
    assert.deepEqual(result.report.witnesses.map(([a, b]) => a.id + b.id), expected ? [expected] : []);
    const test = spawnSync("python3", ["-I", "-"], { input: result.test, encoding: "utf8" });
    assert.equal(test.status, expected ? 1 : 0, test.stderr);
    assert.match(test.stderr, expected ? /look identical/ : /OK/);
  }
});
test("StacksJS opens on C and D and supports the alternative fee-only exercise", () => {
  const { stacksjs } = samples;
  const first = fromTable(stacksjs).report;
  assert.deepEqual(
    first.witnesses[0].map((c) => c.id),
    ["C", "D"],
  );
  assert.deepEqual(first.minimum_additions, [["refund_application_fee"]]);
  const opposite = fromTable(stacksjs, ["reverse_transfer", "refund_application_fee"]).report;
  assert.deepEqual(
    opposite.witnesses[0].map((c) => c.id),
    ["A", "D"],
  );
  assert.equal(fromTable(stacksjs, ["refund_application_fee"]).report.result, "distinct");
});
test("the custom starter has a single useful extra check", () => {
  const starter = JSON.parse(readFileSync("dist/starter.json", "utf8"));
  assert.deepEqual(fromTable(starter).report.minimum_additions, [["refunded_item"]]);
  assert.equal(fromTable(starter, ["refunded_item"]).report.result, "distinct");
});

import { retryOnce, startWorker } from "../dist/loader.mjs";
test("a failed runtime is terminated and a fresh one can recover", async () => {
  let attempts = 0,
    stops = 0;
  const create = () => {
    attempts++;
    const w = { terminate: () => stops++ };
    queueMicrotask(() => w.onmessage({ data: attempts === 1 ? { failed: true } : { ready: true } }));
    return w;
  };
  const ready = await retryOnce(
    () => startWorker(create),
    async () => {},
  );
  assert.equal(attempts, 2);
  assert.equal(stops, 1);
  assert.equal(ready.onerror, null);
});
test("a persistent failure stops after one retry and a successful load runs once", async () => {
  let attempts = 0;
  await assert.rejects(
    retryOnce(
      async () => {
        attempts++;
        throw Error("Offline");
      },
      async () => {},
    ),
    /Offline/,
  );
  assert.equal(attempts, 2);
  assert.equal(await retryOnce(async () => ++attempts), 3);
  assert.equal(attempts, 3);
});
