import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { makeCounter } from "../dist/counts.mjs";
import { hasDifferentCases } from "../dist/case-changes.mjs";

test("Only actions started with current consent count, once per page", () => {
  const sent = [];
  const counter = makeCounter(0, async stage => sent.push(stage), () => 100);
  const before = counter.capture();
  counter.choose(true);
  counter.record("example_edit", before);
  const pending = counter.capture();
  counter.choose(false);
  counter.choose(true);
  counter.record("cases_checked", pending);
  counter.record("unexpected", counter.capture());
  assert.deepEqual(sent, []);

  const stages = ["example_edit", "editor_open", "cases_checked", "python_requested", "json_requested"];
  for (const stage of stages) {
    counter.record(stage, counter.capture());
    counter.record(stage, counter.capture());
  }
  assert.deepEqual(sent, stages);
});

test("The pilot ends after 30 days even when the tab stays open", () => {
  const start = 1000;
  let now = start - 1;
  const sent = [];
  const counter = makeCounter(start, async stage => sent.push(stage), () => now);
  assert.equal(counter.open(), false);
  now = start;
  counter.choose(true);
  counter.record("editor_open", counter.capture());
  const pending = counter.capture();
  now += 30 * 86400000;
  counter.record("cases_checked", pending);
  assert.equal(counter.open(), false);
  assert.deepEqual(sent, ["editor_open"]);
});

test("Reformatting, changing assertions or copying an example adds no new cases", async () => {
  const load = name => readFile(new URL("../dist/" + name, import.meta.url), "utf8");
  const starter = await load("starter.json");
  const samples = JSON.parse(await load("examples.json"));
  const changed = (doc, copy) => hasDifferentCases(JSON.stringify(doc), starter, samples, copy);
  for (const sample of Object.values(samples)) assert.equal(changed(sample), false);
  const draft = JSON.parse(starter);
  draft.cases.reverse();
  draft.cases[0].id = "C";
  draft.observe.push(draft.candidates.pop());
  assert.equal(changed(draft), false);
  draft.cases[0].facts.refunded_item = "scarf";
  assert.equal(changed(draft), true);
  assert.equal(changed(draft, JSON.stringify(draft)), false);
});
