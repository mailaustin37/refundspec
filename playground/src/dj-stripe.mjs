import { caseValue, columns, nameOf } from "./model.mjs?v=6";
import { icon } from "./icons.mjs";

const mistakes = {
  old_cents: "Reports cents in a dollar field",
  largest_only: "Takes the largest refund",
  distinct_values: "Counts each amount once",
  empty_as_zero: "Returns zero for no paid charges",
  zero_as_empty: "Drops a zero total",
};

const checks = {
  equal_pair: "$5.35 + $5.35",
  no_paid: "Only a pending charge",
  paid_zero: "$0.00 + $0.00",
};

// Only the bundled recordings reach this view. All amounts are decimal
// strings or null. Keep the same five comparisons as the Action.
export function monthlyResults(doc) {
  const reference = doc.cases.find((c) => c.outcome === "accept");
  const rows = doc.cases.filter((c) => c.outcome === "reject").map(({ id, facts }) => {
    const different = (key) => facts[key] !== reference.facts[key];
    const detectedBy = doc.observe.find(different);
    const field = detectedBy ?? columns["dj-stripe"].find(different);
    return {
      id, field, caught: detectedBy !== undefined,
      expected: caseValue("dj-stripe", field, reference.facts[field]),
      reported: caseValue("dj-stripe", field, facts[field]),
    };
  });
  return { rows, missed: rows.filter((row) => !row.caught).length };
}

export function monthlyTable(doc) {
  const { rows, missed } = monthlyResults(doc);
  const options = Object.entries(checks).map(([key, input]) => `
    <label>
      <input type="checkbox" value="${key}" aria-label="${nameOf(key)}"
        ${doc.observe.includes(key) ? "checked" : ""}>
      <span>${nameOf(key)}<small>${input}</small></span>
    </label>`).join("");
  const results = rows.map(({ id, field, caught, expected, reported }) => `
    <tr data-id="${id}">
      <th scope="row">${mistakes[id]}<small>${nameOf(field)}</small></th>
      <td class="fixed">${expected}</td>
      <td class="fixed">${reported}</td>
      <td><span class="outcome ${caught ? "good" : "warning"}">
        ${icon(caught ? "right" : "warning")}${caught ? "Caught" : "Missed"}</span></td>
    </tr>`).join("");
  return `<fieldset class="monthly-checks">
    <legend>Additional checks</legend><div>${options}</div>
  </fieldset>
  <table class="monthly">
    <caption>${rows.length - missed} of ${rows.length} mistakes caught</caption>
    <thead><tr>
      <th scope="col">Mistake</th><th scope="col">Expected</th>
      <th scope="col">Reported</th><th scope="col">Test</th>
    </tr></thead>
    <tbody>${results}</tbody>
  </table>`;
}
