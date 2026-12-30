import { retryOnce, startWorker } from "./loader.mjs";
import {
  columns,
  headings,
  nameOf,
  labelOf,
  caseValue,
  newRow,
  retryOutcome,
  toggle,
  exampleFromHash,
} from "./model.mjs?v=6";
import { monthlyTable, monthlyResults } from "./dj-stripe.mjs";
import { icon } from "./icons.mjs";

const $ = (id) => document.getElementById(id);
const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const repo = "https://github.com/mailaustin37/refundspec";
const pretty = (value) => JSON.stringify(value, null, 2);
for (const node of document.querySelectorAll("[data-icon]"))
  node.replaceWith(document.createRange().createContextualFragment(icon(node.dataset.icon)));

let worker;
let samples,
  docs,
  own,
  starter,
  current = "medusa",
  mode = "table",
  seq = 0,
  active,
  timer,
  failure = false;
const doc = () => docs[current];
const rawData = () => (current === "custom" ? own : pretty(doc()));
let usage, changedCases, copied = "", queuedAction = null, exportTicket = null;
// The checker still starts when optional measurement code is unavailable.
void Promise.all([import("./counts.mjs"), import("./case-changes.mjs")])
  .then(([counts, cases]) => {
    changedCases = cases.hasDifferentCases;
    usage = counts.install();
  }).catch(() => {});
const caseId = (id) =>
  current === "stripe" ? String.fromCharCode(65 + doc().cases.findIndex((c) => c.id === id)) : id;

function fault() {
  failure = true;
  invalidate();
  $("runtime").className = "error";
  $("runtime").textContent = "Playground unavailable";
  $("analysis").setAttribute("aria-busy", "false");
  $("analysis").innerHTML =
    '<h2>Could not load the playground</h2><p>Check your connection. You can also run the examples from GitHub with Python 3.9 or later.</p><button class="primary wide" id="restart">Try again</button>';
  $("restart").onclick = () => (docs ? start() : location.reload());
  $("announce").textContent = "Could not load the playground. Try again.";
}
async function start() {
  worker?.terminate();
  worker = null;
  failure = false;
  $("runtime").className = "";
  $("runtime").textContent = "Loading Python";
  $("analysis").setAttribute("aria-busy", "true");
  $("analysis").innerHTML =
    "<h2>Checking the cases…</h2><p>Loading Python in your browser. The first visit downloads about 14 MB of files.</p>";
  try {
    worker = await retryOnce(() =>
      startWorker(() => new Worker(new URL("./worker.mjs", import.meta.url), { type: "module" })),
    );
  } catch {
    return fault();
  }
  worker.onerror = fault;
  worker.onmessage = onAnalysis;
  $("runtime").textContent = "Runs in your browser";
  $("runtime").className = "ready";
  const invalid = mode === "table" && $("grid").querySelector("[aria-invalid=true]");
  if (invalid) return errorPanel("Enter a whole number for " + invalid.getAttribute("aria-label") + ".");
  queue(0, null, queuedAction);
}
function onAnalysis({ data }) {
  if (failure || data.id !== seq) return;
  if (data.error) return errorPanel(data.error);
  active = data;
  $("export").disabled = false;
  drawAnalysis(data.report);
  const action = queuedAction;
  queuedAction = null;
  if (!action || !usage || action.ticket === null || action.ticket !== usage.capture()) return;
  if (action.kind === "example" && current !== "custom") {
    usage.record("example_edit", action.ticket);
  } else if (action.kind === "edit" && current === "custom" && changedCases(data.raw, starter, samples, copied)) {
    exportTicket = action.ticket;
    usage.record("cases_checked", action.ticket);
  }
}
function invalidate() {
  queuedAction = null;
  exportTicket = null;
  clearTimeout(timer);
  active = null;
  seq++;
  $("export").disabled = true;
  $("analysis").setAttribute("aria-busy", "true");
  for (const el of $("analysis").querySelectorAll("button")) el.disabled = true;
  closeExport();
}
function queue(delay = 0, kind = null, action = null) {
  if (failure) return;
  invalidate();
  queuedAction = action || (kind && usage ? {kind, ticket:usage.capture()} : null);
  if (!worker) return;
  timer = setTimeout(() => worker.postMessage({ id: seq, raw: rawData() }), delay);
}
function markPair(ids = []) {
  for (const row of $("grid").querySelectorAll("tbody tr")) {
    row.classList.toggle("highlight", ids.includes(row.dataset.id));
    row.classList.toggle("muted", ids.length > 0 && !ids.includes(row.dataset.id));
  }
}
function errorPanel(msg) {
  markPair();
  $("analysis").setAttribute("aria-busy", "false");
  $("analysis").innerHTML =
    '<h2 class="notice">' + icon("warning") + "Check your input</h2><p>" + escape(msg) + "</p>";
  $("announce").textContent = msg;
  $("export").disabled = true;
}
const expected = (c) =>
  current === "prestashop" ? caseValue(current, "outcome", c.outcome) : labelOf(c.outcome);

function outcome(c) {
  if (current === "prestashop") return '<span class="fixed">' + escape(expected(c)) + "</span>";
  if (current === "stripe") return '<span class="policy">' + escape(labelOf(c.outcome)) + "</span>";
  const ok = c.outcome === "correct" || c.outcome === "valid" || c.outcome === "accept";
  return (
    '<span class="outcome ' +
    (ok ? "good" : "bad") +
    '">' +
    icon(ok ? "right" : "wrong") +
    labelOf(c.outcome) +
    "</span>"
  );
}

const tableHelp = {
  "dj-stripe": [
    "April’s two paid charges total $30.50. Only one has a refund, for $5.35. The test checks both totals. Each row shows a case that exposes a mistake. Tick a box to add that case to the test.",
    "USD amounts. None means there was no total to report.",
  ],
  solidus: [
    "A $10 order was split between two $5 payments. The refund to A succeeded and B’s failed. Which retry sends the remaining $5 to B?",
    "JSON amounts are in cents.",
  ],
  prestashop: [
    "Start with three €10 items. Reduce the quantity to two. Which fields tell you what to refund when it goes back up?",
    "Expected shows the refund at three items under your rule. JSON amounts are in cents.",
  ],
  medusa: [
    "Tick the columns your test checks. Edit an amount to try a different case.",
    "Amounts in whole units · Two successful refunds per case",
  ],
  adyen: [
    "Only card B is owed €25. Can your test pick out the single request that sends it all to B?",
    "Each card is listed once · JSON amounts are in cents",
  ],
  stacksjs: [
    "C and D both skip reversal. Tick Return fee to see which request breaks the rule.",
    "Four helper requests · Amounts in pence",
  ],
  stripe: [
    "Tick the fields your test checks. Each request refunds £25 of the same £100 charge.",
    "Recorded requests · Amounts in pence",
  ],
};

function grid() {
  if (mode !== "table") return;
  const recorded = current !== "medusa";
  $("add").hidden = recorded;
  $("swapCheck").hidden = true;
  [$("hint").textContent, $("units").textContent] = tableHelp[current];
  if (current === "dj-stripe") {
    $("grid").innerHTML = monthlyTable(doc());
    return;
  }
  const fields = columns[current];
  const d = doc();
  const checked = (k) => d.observe.includes(k);
  const th = fields
    .map(
      (k) =>
        `<th class="${checked(k) ? "on" : ""}" scope="col"><label title="${nameOf(k)}"><input type="checkbox" aria-label="${nameOf(k)}" value="${k}" ${checked(k) ? "checked" : ""} ${checked(k) && d.observe.length === 1 ? "disabled" : ""}><span>${headings[k] || nameOf(k)}</span></label></th>`,
    )
    .join("");
  const rows = d.cases
    .map((c) => {
      const id = caseId(c.id);
      const cells = fields
        .map((k) => {
          const v = c.facts[k];
          const content =
            recorded || k === "count"
              ? '<span class="fixed">' + escape(caseValue(current, k, v)) + "</span>"
              : `<input aria-label="Case ${id}, ${nameOf(k)}" data-key="${k}" inputmode="numeric" value="${v}" autocomplete="off" maxlength="9">`;
          return `<td class="${checked(k) ? "on" : ""}">${content}</td>`;
        })
        .join("");
      return `<tr data-id="${c.id}"><th scope="row"><span class="chip" title="${c.id}">${id}</span></th>${cells}<td class="out">${outcome(c)}</td>${recorded ? "" : `<td><button class="remove" aria-label="Remove case ${id}" title="Remove case ${id}" ${d.cases.length === 2 ? "disabled" : ""}>${icon("cross")}</button></td>`}</tr>`;
    })
    .join("");
  const resultHeading = current === "prestashop" ? "Expected" : "Outcome";
  $("grid").innerHTML =
    `<table class="${current}"><thead><tr><th scope="col">Case</th>${th}<th scope="col">${resultHeading}</th>${recorded ? "" : '<th scope="col" aria-label="Remove"></th>'}</tr></thead><tbody>${rows}</tbody></table>`;
  $("add").disabled = d.cases.length >= 26;
  const swap = $("swapCheck");
  swap.hidden = current !== "solidus" || d.observe.length !== 1;
  if (!swap.hidden) {
    swap.textContent = checked("cents") ? "Check payment instead" : "Check amount instead";
    swap.onclick = () => {
      [d.observe, d.candidates] = [d.candidates, d.observe];
      showMode("table", "example");
    };
  }
}
function showMode(next, action = null) {
  mode = next;
  const table = mode === "table";
  $("tableView").hidden = !table;
  $("jsonView").hidden = table;
  $("tableMode").setAttribute("aria-pressed", table);
  $("jsonMode").setAttribute("aria-pressed", !table);
  $("tableMode").hidden = current === "custom";
  $("jsonMode").hidden = current === "custom";
  $("copyToCustom").hidden = current === "custom";
  $("editor").readOnly = current !== "custom";
  $("reset").title =
    current === "custom" ? "Restore the two starter cases" : "Restore the original example";
  $("editor").previousElementSibling.textContent =
    current === "custom"
      ? "Use invented data only. Changes run as you type."
      : "This JSON matches the current table. Edit a copy to choose your own fields or labels.";
  if (table) grid();
  else $("editor").value = rawData();
  queue(0, action);
}
const guide = {
  "dj-stripe": [
    "Why use two $5.35 refunds?",
    "The largest refund and the sum of distinct amounts both give $5.35 for April. When both charges have a $5.35 refund, the total should be $10.70. The first row shows the original cents error. The other four mistakes were introduced in local copies to test the assertions.",
    "Read the dj-stripe investigation",
    "/blob/main/articles/dj-stripe-refunds.md",
  ],
  solidus: [
    "Why did the retry matter?",
    "In the old run Solidus marked the $10 return as reimbursed without retrying B. With the fix, it retried B once for $5. The wrong and short cases are deliberate edits to the recorded request. Swap the check, then tick both columns.",
    "Read the Solidus investigation",
    "/blob/main/articles/solidus-refunds.md",
  ],
  prestashop: [
    "Why did €20.01 become €30?",
    "In C the form capped €20.01 at €20 and remembered it as a suggestion. In D the €20 entry needed no cap. Back at three items the proposed code showed €30 in C and €20 in D. Tick Edited, then try both rules. What else would you need to restore the original entry?",
    "Read the PrestaShop investigation",
    "/blob/main/articles/prestashop-refunds.md",
  ],
  adyen: [
    "Why does card A get €8.33?",
    "Card A already received its refund. In case B, a local simulation splits the outstanding €25 again, allocating €8.33 to A and €16.67 to B. Both cases A and B total €25. Only case A sends it all to B in one request.",
    "Read the Adyen investigation",
    "/blob/main/articles/adyen-refunds.md",
  ],
  medusa: [
    "How the totals work",
    "Each retry should show the earlier refund plus the latest refund, counted once. Both totals must match that sum for a correct result. In the original example, A to D come from Medusa runs. E is a deliberate local change.",
    "Read the Medusa investigation",
    "/blob/main/articles/medusa-refunds.md",
  ],
  stacksjs: [
    "Why the fee flag matters",
    "For this destination charge, returning a platform fee requires reversing the transfer. Only D requests a fee refund without reversing the transfer. These cases show the original helper behaviour before the fix.",
    "Read the StacksJS investigation",
    "/blob/main/articles/stacksjs-refunds.md",
  ],
  stripe: [
    "Who pays for the refund?",
    "A and B use equivalent defaults. C reverses the seller’s transfer and D also returns the platform fee. The outcomes describe the intended instructions. No money moves.",
    "Read the Stripe Connect example",
    "/tree/main/examples/stripe-connect",
  ],
  custom: [
    "Try a test you maintain",
    "In the starter example, only the shirt should be refunded. Move refunded_item from candidates to observe and leave candidates as an empty list. Then replace the example with two invented histories and define the expected outcomes independently.",
    "Read the input guide",
    "#supply-your-own-examples",
  ],
};
function choose(next) {
  current = next;
  if (location.hash !== "#" + current && (location.hash || current !== "medusa")) {
    history.replaceState(null, "", "#" + current);
  }
  $("tryOwn").hidden = current === "custom";
  $("refundRule").hidden = current !== "prestashop";
  $("invitation").textContent =
    current === "custom"
      ? "Which check did you add, keep or find difficult to use? A sentence is enough."
      : "Try two invented cases from a payment flow you maintain.";
  $("jsonMode").disabled = false;
  $("example").value = current;
  const [title, blurb, name, href] = guide[current];
  $("guideTitle").textContent = title;
  $("guideText").textContent = blurb;
  $("article").href = repo + href;
  $("article").innerHTML = name + icon("out");
  $("histories").textContent = {
    "dj-stripe": "Monthly refund totals",
    solidus: "Split payment retries",
    prestashop: "Partial refunds",
    medusa: "Refund histories",
    adyen: "Split refund retries",
    stacksjs: "Refund requests",
    stripe: "Refund requests",
    custom: "Your cases",
  }[current];
  showMode(current === "custom" ? "json" : "table");
  if (current === "custom") usage?.record("editor_open", usage.capture());
}
function disableForInput(invalid) {
  for (const el of $("grid").querySelectorAll("input[type=checkbox]")) {
    el.disabled = invalid || (el.checked && doc().observe.length === 1);
  }
  $("add").disabled = invalid || doc().cases.length >= 26;
  $("jsonMode").disabled = invalid;
}
$("grid").addEventListener("input", (e) => {
  const input = e.target;
  if (!input.dataset.key) return;
  const tr = input.closest("tr");
  const c = doc().cases.find((row) => row.id === tr.dataset.id);
  const valid = /^\d{1,9}$/.test(input.value);
  input.setAttribute("aria-invalid", !valid);
  if (valid) c.facts[input.dataset.key] = Number(input.value);
  c.outcome = retryOutcome(c.facts);
  tr.querySelector(".out").innerHTML = tr.querySelector("[aria-invalid=true]") ? "?" : outcome(c);
  const invalid = $("grid").querySelector("[aria-invalid=true]");
  disableForInput(Boolean(invalid));
  if (invalid) {
    invalidate();
    return errorPanel(
      "Enter a whole number from 0 to 999999999 for " + invalid.getAttribute("aria-label") + ".",
    );
  }
  queue(100, "example");
});
$("grid").addEventListener("change", (e) => {
  if (e.target.type !== "checkbox") return;
  const field = e.target.value;
  toggle(doc(), field);
  const scroll = $("grid").scrollLeft;
  grid();
  $("grid").scrollLeft = scroll;
  $("grid")
    .querySelector('input[value="' + field + '"]')
    .focus({ preventScroll: true });
  queue(0, "example");
});
$("grid").addEventListener("click", (e) => {
  const btn = e.target.closest(".remove");
  if (!btn || doc().cases.length <= 2) return;
  const id = btn.closest("tr").dataset.id;
  doc().cases = doc().cases.filter((c) => c.id !== id);
  btn.closest("tr").remove();
  if (doc().cases.length === 2) for (const el of $("grid").querySelectorAll(".remove")) el.disabled = true;
  const invalid = $("grid").querySelector("[aria-invalid=true]");
  disableForInput(Boolean(invalid));
  if (!invalid) queue(0, "example");
  else errorPanel("Enter a whole number for " + invalid.getAttribute("aria-label") + ".");
});
$("add").onclick = () => {
  const row = newRow(doc().cases);
  if (!row) return;
  doc().cases.push(row);
  grid();
  $("grid").querySelector("tr:last-child td input").select();
  queue(0, "example");
};
$("tryOwn").onclick = () => {
  choose("custom");
  $("editor").focus();
};
$("example").onchange = (e) => choose(e.target.value);
$("refundRule").onchange = (e) => {
  // Change the expected amounts without losing the reader's selected checks.
  const source = e.target.value === "restore" ? samples.prestashopRestore : samples.prestashop;
  docs.prestashop.cases = structuredClone(source.cases);
  showMode(mode, "example");
};
$("reset").onclick = () => {
  if (
    current === "custom" &&
    own !== starter &&
    !window.confirm("Replace your JSON draft with the two starter cases?")
  )
    return;
  if (current === "custom") {
    own = starter;
    copied = "";
  }
  else docs[current] = structuredClone(samples[current]);
  if (current === "prestashop") $("refundRule").querySelector('[value="keep"]').checked = true;
  $("jsonMode").disabled = false;
  choose(current);
};
$("tableMode").onclick = () => showMode("table");
$("jsonMode").onclick = () => showMode("json");
$("copyToCustom").onclick = () => {
  const next = rawData();
  if (
    own !== starter &&
    own !== next &&
    !window.confirm("Replace your previous JSON draft with this example?")
  )
    return;
  own = next;
  copied = next;
  choose("custom");
  $("editor").focus();
};
$("editor").oninput = () => {
  if (current !== "custom") return;
  own = $("editor").value;
  queue(240, "edit");
};

function comparison(a, b, contrast) {
  const { key } = contrast;
  let values = contrast.values;
  let gap = key ? nameOf(key) : "No separating field";
  if (current === "prestashop") {
    gap = "Expected at three";
    values = [expected(a), expected(b)];
  } else if ((current === "adyen" || current === "solidus") && key) {
    values = [a, b].map((row) => caseValue(current, key, row.facts[key]));
  }
  const first = escape(caseId(a.id)),
    second = escape(caseId(b.id));

  return `<button class="pair" aria-pressed="false">
    <span class="sr-only">Compare cases</span>
    <span class="badges"><span class="chip">${first}</span><span class="chip">${second}</span></span>
    <svg class="fork" viewBox="0 0 36 54" aria-hidden="true"><path d="M1 9H8C19 9 12 27 24 27H35M1 45H8C19 45 12 27 24 27"/></svg>
    <span class="contrast"><span>${escape(gap)}</span><strong>${escape(values[0])} <small>vs</small> ${escape(values[1])}</strong></span>
  </button>`;
}
function drawAnalysis(r) {
  const n = r.ambiguous_groups;
  const title = n ? (n === 1 ? "1 conflict" : n + " conflicts") : "No conflicts";
  const set = r.minimum_additions[0] || [];
  let detail = n
    ? ["medusa", "stacksjs", "adyen", "prestashop"].includes(current)
      ? "Different outcomes look identical to your test."
      : "One example pair from each group of matching values with different outcomes."
    : "Your checks distinguish the different outcomes in this sample.";
  if (current === "solidus" && n) {
    detail = r.observed.includes("cents")
      ? "Both retries are for $5.00. One goes back to A, which already received its refund."
      : "Both retries go to B. One leaves the customer a cent short.";
  }
  // The monthly table shows every comparison with the PR, including all
  // missed pairs in the same conflict group. Other tables show one witness.
  const monthly = current === "dj-stripe";
  if (monthly) {
    const { missed, rows } = monthlyResults(doc());
    detail = missed
      ? `${missed} ${missed === 1 ? "mistake gives" : "mistakes give"} the expected totals on every selected check. RefundSpec groups these matching results into one conflict.`
      : `Your test catches all ${rows.length} mistakes. Untick Equal refunds to see which two slip through again.`;
  }
  const suggested = set.map(nameOf);
  let advice = "";
  if (n && !set.length)
    advice =
      "<p>Even all available fields leave a conflict. Try recording a different fact about the refund.</p>";
  else if (n) {
    const fields = (current === "custom" ? set : suggested).map(escape).join(" + ");
    const button =
      set.length === 1
        ? "Add this check"
        : set.length === 2
          ? "Add both checks"
          : "Add " + set.length + " checks";
    const action =
      current === "custom"
        ? "<p>For a cases document, move the suggested fields from candidates to observe. Keep both lists in the JSON.</p>"
        : `<button class="primary wide" id="apply">${button}${icon("arrow")}</button>`;
    advice = `<h3>${r.minimum_additions.length === 1 ? (set.length === 1 ? "Suggested check" : "Suggested checks") : "One minimal set of checks"}</h3><p class="fields">${fields}</p>${action}`;
  } else {
    advice =
      '<h3>Try it outside the playground</h3><p>Export the standalone test and run it with Python. It checks these saved examples without calling a payment provider.</p><button class="primary wide" id="takeTest">' +
      icon("download") +
      "Download Python test</button>";
  }
  $("analysis").innerHTML =
    `<div class="analysisHead"><span class="indicator ${n ? "warning" : "success"}">${icon(n ? "warning" : "right")}</span><h2>${title}</h2></div><p>${detail}</p>
  <div class="pairs">${(monthly ? [] : r.witnesses)
    .slice(0, 6)
    .map(([a, b], i) => comparison(a, b, active.contrasts[i]))
    .join("")}</div>
  ${n > 6 ? "<p>Showing 6 of " + n + " conflicting groups.</p>" : ""}
  <div class="advice">${advice}</div>`;
  $("analysis").setAttribute("aria-busy", "false");
  $("announce").textContent = title + ". " + detail + " " + suggested.join(", ");
  const pairs = Array.from($("analysis").querySelectorAll(".pair"));
  let selected = -1;
  const select = (i) => markPair(i === -1 ? [] : r.witnesses[i].map((c) => c.id));
  select(-1);
  pairs.forEach((el, i) => {
    const [a, b] = r.witnesses[i];
    const [first, second] =
      current === "custom" ? active.contrasts[i].labels : [expected(a), expected(b)];
    let text =
      caseId(a.id) +
      " (" +
      first +
      ") and " +
      caseId(b.id) +
      " (" +
      second +
      ") match on " +
      r.observed.map(nameOf).join(", ") +
      ".";
    if (current === "adyen") {
      const reason = {
        B: "Case B splits €25 across both cards.",
        C: "Case C sends the whole €25 to card A.",
        D: "Case D sends two requests of €12.50 to card B.",
        E: "Case E sends only €20 to card B.",
      };
      text += " " + reason[b.id];
    }
    el.title = text;
    el.onmouseenter = () => select(i);
    el.onmouseleave = () => select(selected);
    el.onclick = () => {
      selected = selected === i ? -1 : i;
      pairs.forEach((btn, index) => btn.setAttribute("aria-pressed", index === selected));
      select(selected);
      $("analysis").querySelector(".explanation")?.remove();
      if (selected !== -1) {
        const explanation = document.createElement("p");
        explanation.className = "explanation";
        explanation.textContent = text;
        el.after(explanation);
      }
    };
  });
  if ($("apply"))
    $("apply").onclick = () => {
      for (const field of set) toggle(doc(), field);
      showMode(mode, "example");
    };
  if ($("takeTest")) $("takeTest").onclick = () => download(true);
}

function closeExport() {
  $("downloads").hidden = true;
  $("export").setAttribute("aria-expanded", "false");
}
$("export").onclick = () => {
  if (!$("downloads").hidden) return closeExport();
  $("downloads").hidden = false;
  $("export").setAttribute("aria-expanded", "true");
  $("python").focus();
};
document.addEventListener("click", (e) => {
  if (!e.target.closest(".export-wrap")) closeExport();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("downloads").hidden) {
    closeExport();
    $("export").focus();
  }
});
document.addEventListener("focusin", (e) => {
  if (!e.target.closest(".export-wrap")) closeExport();
});
function download(test) {
  if (!active) return;
  const blob = new Blob([test ? active.test : active.raw], {
    type: test ? "text/plain;charset=utf-8" : "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  // Python's unittest discovery expects importable module names.
  a.download = test ? "test_refundspec_" + current.replaceAll("-", "_") + ".py" : "refundspec_" + current + ".json";
  a.click();
  if (current === "custom" && exportTicket !== null)
    usage?.record(test ? "python_requested" : "json_requested", exportTicket);
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  closeExport();
}
$("python").onclick = () => download(true);
$("json").onclick = () => download(false);
async function asset(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Example unavailable");
  return response;
}
try {
  [samples, starter] = await Promise.all([
    retryOnce(async () => (await asset("./examples.json?v=6")).json()),
    retryOnce(async () => (await asset("./starter.json")).text()),
  ]);
  docs = structuredClone(samples);
  own = starter;
  choose(exampleFromHash(location.hash));
  start();
  window.addEventListener("hashchange", () => choose(exampleFromHash(location.hash)));
} catch {
  fault();
}
