"""Check the split refund exercise against the five request lists in the article."""
import json
from itertools import combinations
from pathlib import Path
import unittest

from refundspec import analyse

FIXTURE = Path(__file__).resolve().parents[1] / "examples" / "adyen" / "retry-cases.json"


class AdyenSplitRefundTests(unittest.TestCase):
    def setUp(self):
        self.sample = json.loads(FIXTURE.read_text(encoding="utf-8"))

    def test_payment_references_and_amounts(self):
        requests = {
            "A": [("paymentB", 2500)],
            "B": [("paymentA", 833), ("paymentB", 1667)],
            "C": [("paymentA", 2500)],
            "D": [("paymentB", 1250), ("paymentB", 1250)],
            "E": [("paymentB", 2000)],
        }
        self.assertEqual([case["id"] for case in self.sample["cases"]], list(requests))
        for case in self.sample["cases"]:
            with self.subTest(case=case["id"]):
                plan = requests[case["id"]]
                self.assertEqual(case["facts"], {
                    "total_cents": sum(amount for _, amount in plan),
                    "request_count": len(plan),
                    "payment_refs": sorted({ref for ref, _ in plan}),
                })
                expected = "accept" if plan == [("paymentB", 2500)] else "reject"
                self.assertEqual(case["outcome"], expected)

    def test_every_proper_subset_misses_a_rejected_case(self):
        self.assertEqual(self.sample["observe"], ["total_cents"])
        self.assertEqual(self.sample["candidates"], ["request_count", "payment_refs"])
        fields = self.sample["observe"] + self.sample["candidates"]
        for size in range(1, len(fields) + 1):
            for chosen in combinations(fields, size):
                with self.subTest(chosen=chosen):
                    remaining = sorted(set(fields) - set(chosen))
                    report = analyse(dict(self.sample, observe=list(chosen), candidates=remaining))
                    self.assertEqual(report["result"], "ambiguous" if remaining else "distinct")
                    self.assertEqual(report["minimum_additions"], [remaining] if remaining else [])
