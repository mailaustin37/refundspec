export const names = {
  april_amount: "April charges",
  april_refund: "April refunds",
  equal_pair: "Equal refunds",
  no_paid: "No paid charges",
  paid_zero: "Paid with no refunds",
  earlier: "Earlier refund",
  latest: "Latest refund",
  count: "Refund count",
  first_retry_total: "First retry total",
  second_retry_total: "Second retry total",
  reverse_transfer: "Reverse transfer",
  refund_application_fee: "Return fee",
  method: "Method",
  route: "Route",
  charge: "Charge",
  amount: "Amount",
  total_cents: "Total",
  cents: "Amount",
  ref: "Payment",
  request_count: "Requests",
  payment_refs: "Cards",
  now: "At two",
  suggested: "Suggestion",
  edited: "Edited",
  typed: "Typed",
};
export const headings = {
  earlier: "Earlier",
  latest: "Latest",
  count: "Count",
  first_retry_total: "Retry 1",
  second_retry_total: "Retry 2",
};
export const columns = {
  "dj-stripe": ["april_amount", "april_refund", "equal_pair", "no_paid", "paid_zero"],
  medusa: ["earlier", "latest", "count", "first_retry_total", "second_retry_total"],
  adyen: ["total_cents", "request_count", "payment_refs"],
  solidus: ["cents", "ref"],
  prestashop: ["now", "suggested", "edited", "typed"],
  stacksjs: ["charge", "amount", "reverse_transfer", "refund_application_fee"],
  stripe: ["method", "route", "charge", "amount", "reverse_transfer", "refund_application_fee"],
};
export const labels = {
  platform_covers_refund: "Platform pays",
  reverse_transfer_keep_fee: "Keep fee",
  reverse_transfer_return_fee: "Return fee",
  accept: "Accept",
  reject: "Reject",
  valid: "Valid",
  conflict: "Conflict",
  correct: "Correct",
  incorrect: "Incorrect",
};
export function nameOf(key) {
  return Object.hasOwn(names, key) ? names[key] : key.replaceAll("_", " ");
}
export function display(value) {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}
// Keep the exported amounts in cents and the original payment references intact.
export function adyenValue(field, value) {
  if (field === "total_cents") return "€" + (value / 100).toFixed(2);
  if (field === "payment_refs") return value.map((ref) => ref.replace(/^payment/, "")).join(" + ");
  return display(value);
}

export function caseValue(example, key, value) {
  if (example === "dj-stripe") return value === null ? "None" : "$" + value;
  if (example === "adyen") return adyenValue(key, value);
  if (example === "solidus") {
    if (key === "cents") return "$" + (value / 100).toFixed(2);
    if (key === "ref" && value === "none") return "No retry";
  }
  if (example === "prestashop") {
    if (value === null) return "Auto";
    if (typeof value === "number") return "€" + (value / 100).toFixed(2);
  }
  return display(value);
}

export function labelOf(value) {
  return typeof value === "string" && Object.hasOwn(labels, value) ? labels[value] : display(value);
}

export function toggle(doc, field) {
  const included = doc.observe.includes(field);
  if (included && doc.observe.length === 1) return;
  const from = included ? doc.observe : doc.candidates;
  const to = included ? doc.candidates : doc.observe;
  if (!from.includes(field)) return;
  from.splice(from.indexOf(field), 1);
  to.push(field);
}

export function retryOutcome(facts) {
  const expected = facts.earlier + facts.latest;
  return facts.first_retry_total === expected && facts.second_retry_total === expected
    ? "correct"
    : "incorrect";
}

export function newRow(rows) {
  const id = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].find((letter) => !rows.some((c) => c.id === letter));
  if (!id) return;
  const facts = { ...rows.at(-1).facts };
  facts.first_retry_total = facts.second_retry_total = facts.earlier + facts.latest;
  return { id, outcome: retryOutcome(facts), facts };
}

export function exampleFromHash(hash) {
  const name = hash.slice(1);
  return Object.hasOwn(columns, name) || name === "custom" ? name : "medusa";
}
