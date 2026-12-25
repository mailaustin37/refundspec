"""Compare two sets of equality checks against identical RefundSpec examples."""
import argparse
import json
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from refundspec import analyse
from refundspec.__main__ import read_input
from refundspec.core import canonical, prepare

MODES = ("advisory", "regressions", "strict")
WITNESSES = 8


class InvalidComparison(ValueError):
    """Only fixed, non-input-bearing messages are safe to print."""


def load(path, extra):
    path = Path(path)
    if not path.is_file():
        raise InvalidComparison("Provide two readable JSON files.")
    workspace = os.getenv("GITHUB_WORKSPACE")
    if workspace and not path.resolve().is_relative_to(Path(workspace).resolve()):
        raise InvalidComparison("Use data files inside the workspace.")
    doc = read_input(path)
    rows, fields, _ = prepare(doc, extra)
    return doc, sorted(rows, key=lambda r: r["id"]), sorted(fields)


def check_same_cases(first, second, left, right):
    if first["kind"] != second["kind"]:
        raise InvalidComparison("Input kinds differ. Compare two views of the same cases.")
    if first["kind"] == "refunds":
        if first["currency"] != second["currency"] or first["requests"] != second["requests"]:
            raise InvalidComparison("Refund currency or requests changed. Review the fixture separately.")
    if [r["id"] for r in left] != [r["id"] for r in right]:
        raise InvalidComparison("Case IDs changed. Replay both checks on exactly the same examples.")
    for a, b in zip(left, right):
        if canonical(a["outcome"]) != canonical(b["outcome"]):
            raise InvalidComparison("Expected outcomes changed. Review the policy separately.")
        if canonical(a["facts"]) != canonical(b["facts"]):
            raise InvalidComparison("Case facts changed. Replay both checks on the same data.")


def groups(keys):
    """One integer per group. Each set bit identifies a member of that group."""
    masks = {}
    for i, key in enumerate(keys):
        masks[key] = masks.get(key, 0) | (1 << i)
    return [masks[key] for key in keys]


def count_pairs(rows, base_fields, head_fields):
    labels = groups([canonical(row["outcome"]) for row in rows])

    def matching(fields):
        return groups([canonical([row["facts"][field] for field in fields]) for row in rows])

    before, after = matching(base_fields), matching(head_fields)
    changes = {name: {"count": 0, "examples": []} for name in ("lost", "recovered", "persistent")}
    total = 0
    for i, row in enumerate(rows):
        # Count unordered pairs once. Equal expectations need no distinction.
        later = ((1 << len(rows)) - 1) ^ ((1 << (i + 1)) - 1)
        eligible = later & ~labels[i]
        total += bin(eligible).count("1")
        old, new = before[i] & eligible, after[i] & eligible
        for name, mask in (("lost", new & ~old), ("recovered", old & ~new), ("persistent", old & new)):
            group = changes[name]
            group["count"] += bin(mask).count("1")
            while mask and len(group["examples"]) < WITNESSES:
                first = mask & -mask
                other = rows[first.bit_length() - 1]
                group["examples"].append([row["id"], other["id"]])
                mask ^= first
    return total, changes


def compare(base, head, mode, base_add=(), head_add=()):
    if mode not in MODES:
        raise InvalidComparison("Choose advisory, regressions or strict mode.")
    first, left, a = load(base, base_add)
    second, right, b = load(head, head_add)
    check_same_cases(first, second, left, right)
    total, changes = count_pairs(left, a, b)
    lost, recovered, persistent = (changes[key]["count"] for key in ("lost", "recovered", "persistent"))
    remaining = lost + persistent
    result = analyse(second, head_add)
    if bool(remaining) != (result["result"] == "ambiguous"):
        raise InvalidComparison("The comparison disagrees with the RefundSpec checker.")
    block = (mode == "regressions" and lost > 0) or (mode == "strict" and remaining > 0)
    return {
        "mode": mode, "verdict": "fail" if block else "attention" if remaining else "clean",
        "cases": len(left), "pairs": total, "base_fields": a, "head_fields": b,
        "before": recovered + persistent, "remaining": remaining,
        "lost": lost, "recovered": recovered, "persistent": persistent,
        "examples": {k: v["examples"] for k, v in changes.items()},
        "minimum_additions": result["minimum_additions"],
    }


def markdown(data):
    def fields(names):
        return ", ".join(f"`{name}`" for name in names)

    comparison = ("1 pair needs different outcomes" if data["pairs"] == 1 else
                  f"{data['pairs']} pairs need different outcomes")
    lines = ["## RefundSpec | Refund test comparison", "",
             f"Across **{data['cases']} cases**, {comparison}.",
             "", "| Check | Fields compared | Pairs missed |", "| --- | --- | ---: |",
             f"| Before | {fields(data['base_fields'])} | {data['before']} |",
             f"| After | {fields(data['head_fields'])} | {data['remaining']} |",
             "", "| Change | Pairs | Example case IDs |",
             "| --- | ---: | --- |"]
    for key, label in (("lost", "Newly missed"), ("recovered", "Now distinguished"),
                       ("persistent", "Missed by both")):
        shown = [f"`{x}` and `{y}`" for x, y in data["examples"][key]]
        if data[key] > len(shown):
            shown.append(f"{data[key] - len(shown)} more")
        lines.append(f"| {label} | {data[key]} | {', '.join(shown) or 'None'} |")
    lines.extend(["", f"The `{data['mode']}` policy returned **{data['verdict']}**."])
    if data["remaining"]:
        suggestions = data["minimum_additions"]
        if suggestions:
            lines.append("Adding " + fields(suggestions[0]) + " would separate all required outcomes in this sample.")
        else:
            lines.append("The available fields cannot distinguish every required outcome.")
    lines.extend(["", "Only the supplied cases and checks are compared. No payment was processed.", ""])
    return "\n".join(lines)


def emit(text, outputs):
    print(text, end="")
    for var, body in (("GITHUB_STEP_SUMMARY", text),
                      ("GITHUB_OUTPUT", "".join(f"{k}={v}\n" for k, v in outputs.items()))):
        if os.getenv(var):
            with open(os.environ[var], "a", encoding="utf-8") as file:
                file.write(body)


def main():
    parser = argparse.ArgumentParser()
    for name in ("base", "head", "report-dir"):
        parser.add_argument("--" + name, type=Path, required=True)
    parser.add_argument("--mode", default="advisory")
    parser.add_argument("--base-add", default="")
    parser.add_argument("--head-add", default="")
    args = parser.parse_args()
    try:
        data = compare(args.base, args.head, args.mode, args.base_add.split(), args.head_add.split())
        summary = markdown(data)
        args.report_dir.mkdir(parents=True, exist_ok=True)
        report = args.report_dir / "report.json"
        report.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        (args.report_dir / "summary.md").write_text(summary, encoding="utf-8")
    except (ValueError, TypeError, OSError, RecursionError, OverflowError, LookupError, RuntimeError) as err:
        reason = str(err) if isinstance(err, InvalidComparison) else "Check both JSON files, field names and output path."
        emit("## RefundSpec | Invalid comparison\n\n" + reason + "\n", {"verdict": "invalid"})
        return 2
    outputs = {k: data[k] for k in ("verdict", "cases", "pairs", "lost", "recovered", "persistent", "remaining")}
    emit(summary, dict(outputs, report=report.resolve()))
    return 1 if data["verdict"] == "fail" else 0


if __name__ == "__main__":
    sys.exit(main())
