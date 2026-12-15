"""Command line and portable examples for RefundSpec."""
import argparse
import json
from pathlib import Path
import sys

from . import __version__
from .core import analyse, canonical, prepare

LIMIT = 2 * 1024 * 1024


def unique(items):
    data = {}
    for key, value in items:
        if key in data:
            raise ValueError("Duplicate JSON key")
        data[key] = value
    return data


def read_input(path):
    if path == "-":
        raw = sys.stdin.buffer.read(LIMIT + 1)
    else:
        with open(path, "rb") as stream:
            raw = stream.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError("Input exceeds 2 MiB")
    doc = json.loads(raw.decode("utf-8"), object_pairs_hook=unique)
    canonical(doc)  # Reject nonfinite numbers, including floating point overflow.
    return doc


def describe(report):
    print("{result} | {cases} histories | {ambiguous_groups} ambiguous groups".format(**report))
    print("Observed:", ", ".join(report["observed"]))
    if not report["witnesses"]:
        print("These fields separate the different outcomes in this sample.")
        return
    a, b = report["witnesses"][0]
    print("Same observations:", canonical({k: a["facts"][k] for k in report["observed"]}))
    for case in (a, b):
        print(" ", case["id"], "expected", canonical(case["outcome"]))
    if report["minimum_additions"]:
        print("Smallest additional field sets in this sample:")
        for option in report["minimum_additions"]:
            print(" ", " + ".join(option))
    else:
        print("Even all candidate fields leave ambiguity. Collect a different observation.")


def test_source(doc, report):
    cases, _, _ = prepare(doc)
    # Only serialised data crosses into the generated test. The logic below
    # is independent of the checker and uses the entire supplied catalogue.
    return '''"""Can the chosen observations distinguish every different expected result?"""
import json
import unittest

OBSERVE = ''' + repr(report["observed"]) + '''
OPTIONS = ''' + repr(report["minimum_additions"]) + '''
CASES = json.loads(''' + repr(canonical(cases)) + ''')


def key(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def observations(facts):
    return [facts[name] for name in OBSERVE]


class TestRefundObservations(unittest.TestCase):
    def test_different_results_are_distinguishable(self):
        seen = {}
        for case in CASES:
            signature = key(observations(case["facts"]))
            earlier = seen.setdefault(signature, case)
            if key(earlier["outcome"]) != key(case["outcome"]):
                self.fail("{} and {} look identical. Extra field sets: {}".format(
                    earlier["id"], case["id"], OPTIONS or "none available"))


if __name__ == "__main__":
    unittest.main()
'''


def main(argv=None):
    parser = argparse.ArgumentParser(description="Check synthetic refund histories for ambiguous assertions.")
    parser.add_argument("input", help="JSON file or - for stdin")
    parser.add_argument("--version", action="version", version=__version__)
    parser.add_argument("--json", action="store_true", help="Print a machine-readable report")
    parser.add_argument("--add", action="append", default=[], metavar="FIELD",
                        help="Also observe this candidate field. Repeat for multiple fields.")
    parser.add_argument("--test", type=Path, help="Create a standalone Python regression test")
    args = parser.parse_args(argv)
    try:
        doc = read_input(args.input)
        report = analyse(doc, args.add)
        if args.test:
            content = test_source(doc, report)
            with args.test.open("x", encoding="utf-8") as out:
                out.write(content)
    except (ValueError, OSError, RecursionError) as exc:
        print("refundspec:", exc, file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(report, indent=2, allow_nan=False))
    else:
        describe(report)
    return int(report["result"] == "ambiguous")


if __name__ == "__main__":
    sys.exit(main())
