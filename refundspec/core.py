"""Finite examples only. The caller defines what the test needs to distinguish."""
from itertools import combinations, product
import json
import re

STATES = ("pending", "succeeded", "failed")
TOTALS = ["pending_total", "succeeded_total", "failed_total"]
LINKS = ["pending_refs", "succeeded_refs", "failed_refs"]


def need(condition, message):
    if not condition:
        raise ValueError(message)


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def keys(obj, required, optional=()):
    need(isinstance(obj, dict), "Expected a JSON object")
    need(set(required) <= set(obj), "Missing required fields: " + ", ".join(sorted(set(required) - set(obj))))
    need(set(obj) <= set(required) | set(optional), "Unexpected field in input")


def token(text):
    return isinstance(text, str) and re.fullmatch(r"[a-zA-Z0-9_.-]{1,72}", text)


def event_cases(doc):
    keys(doc, ("version", "kind", "currency", "requests"), ("histories",))
    amounts = doc["requests"]
    need(isinstance(doc["currency"], str) and re.fullmatch("[A-Z]{3}", doc["currency"]),
         "Use one three-letter currency code")
    need(isinstance(amounts, dict) and 1 <= len(amounts) <= 6, "Provide 1 to 6 requests")
    need(all(token(k) and type(v) is int and v > 0 for k, v in amounts.items()),
         "Use short synthetic references and positive integer minor units")
    refs = sorted(amounts)
    rows = []
    if "histories" in doc:
        histories = doc["histories"]
        need(isinstance(histories, list) and 2 <= len(histories) <= 1024, "Provide 2 to 1024 histories")
        for history in histories:
            keys(history, ("id", "events"))
            events = history["events"]
            need(isinstance(events, list), "Events must be a list")
            states = dict.fromkeys(refs, "pending")
            for event in events:
                keys(event, ("ref", "status"))
                ref, status = event["ref"], event["status"]
                need(token(ref) and ref in states, "Unrecognised request reference")
                need(status in ("failed", "succeeded"), "Only terminal observations are supported")
                need(states[ref] == "pending", "Repeated or conflicting terminal event")
                states[ref] = status
            rows.append((history["id"], states))
    else:
        for i, states in enumerate(product(STATES, repeat=len(refs)), start=1):
            rows.append(("h" + str(i), dict(zip(refs, states))))

    cases = []
    for name, states in rows:
        facts = {}
        for state in STATES:
            members = [ref for ref in refs if states[ref] == state]
            facts[state + "_total"] = sum(amounts[k] for k in members)
            facts[state + "_refs"] = members
        cases.append(dict(id=name, outcome=states, facts=facts))
    return cases, list(TOTALS), list(LINKS)


def prepare(doc, add=()):
    need(isinstance(doc, dict) and type(doc.get("version")) is int and doc["version"] == 1,
         "Expected input version 1")
    if doc.get("kind") == "refunds":
        cases, observed, extras = event_cases(doc)
    else:
        keys(doc, ("version", "kind", "cases", "observe", "candidates"))
        need(doc["kind"] == "cases", "Choose refunds or cases")
        cases, observed, extras = doc["cases"], doc["observe"], doc["candidates"]
        need(isinstance(observed, list) and observed and isinstance(extras, list),
             "Provide a nonempty observe list and a candidates list")
        need(len(observed) <= 32 and len(extras) <= 10, "At most 32 observed and 10 candidate fields")
    fields = observed + extras
    need(all(token(f) for f in fields) and len(set(fields)) == len(fields), "Invalid or duplicate field")
    need(len(set(add)) == len(add) and all(f in extras for f in add), "Choose distinct fields from candidates")
    need(isinstance(cases, list) and 2 <= len(cases) <= 1024, "Provide 2 to 1024 cases")
    seen = set()
    for case in cases:
        keys(case, ("id", "outcome", "facts"))
        need(token(case["id"]) and case["id"] not in seen, "Invalid or duplicate case ID")
        seen.add(case["id"])
        need(case["outcome"] is not None, "Missing outcome")
        keys(case["facts"], fields)
    need(len({canonical(c["outcome"]) for c in cases}) > 1,
         "Provide at least two distinct outcomes to test")
    return cases, observed + list(add), sorted(set(extras) - set(add))


def analyse(doc, add=()):
    cases, observed, extra = prepare(doc, add)
    # Group once by what the test sees. Extra fields only need to separate
    # rows inside groups that actually contain conflicting expectations.
    groups = {}
    truth = []
    values = []
    for index, case in enumerate(cases):
        facts = case["facts"]
        signature = canonical([facts[k] for k in observed])
        groups.setdefault(signature, []).append(index)
        truth.append(canonical(case["outcome"]))
        values.append({k: canonical(facts[k]) for k in extra})

    conflicts = []
    witnesses = []
    for group in groups.values():
        first = group[0]
        other = next((i for i in group if truth[i] != truth[first]), None)
        if other is None:
            continue
        conflicts.append(group)
        witnesses.append([cases[first], cases[other]])

    def separates(choice):
        for group in conflicts:
            known = {}
            for i in group:
                state = tuple(values[i][f] for f in choice)
                if known.setdefault(state, truth[i]) != truth[i]:
                    return False
        return True

    suggestions = []
    if conflicts and separates(extra):
        for size in range(1, len(extra) + 1):
            suggestions = [list(fields) for fields in combinations(extra, size) if separates(fields)]
            if suggestions:
                break
    return dict(result="ambiguous" if conflicts else "distinct",
                cases=len(cases), observed=observed, ambiguous_groups=len(conflicts),
                minimum_additions=suggestions, witnesses=witnesses)
