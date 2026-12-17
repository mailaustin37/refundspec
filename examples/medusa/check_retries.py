"""Run with python3 -m examples.medusa.check_retries from the project root."""
import json
from pathlib import Path

from refundspec import analyse


def main():
    sample = json.loads(Path(__file__).with_name("retries.json").read_text(encoding="utf-8"))
    for extra in ([], ["earlier"], ["second_retry_total"], ["earlier", "second_retry_total"]):
        report = analyse(sample, add=extra)
        pairs = [a["id"] + "/" + b["id"] for a, b in report["witnesses"]]
        print("Extra checks:", " + ".join(extra) or "none")
        print("  Conflicting pairs:", ", ".join(pairs) or "none")
        if report["result"] == "distinct":
            print("  The checks separate the outcomes in this sample.")
        elif report["minimum_additions"]:
            for fields in report["minimum_additions"]:
                print("  Try adding:", " + ".join(fields))
        else:
            print("  The available fields cannot separate all outcomes.")


if __name__ == "__main__":
    main()
