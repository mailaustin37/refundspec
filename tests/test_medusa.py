"""Check the five histories and the conclusions of the Medusa exercise."""
import json
from pathlib import Path
import unittest

from refundspec import analyse

FIXTURE = Path(__file__).resolve().parents[1] / "examples" / "medusa" / "retries.json"


class RefundRetryTests(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(FIXTURE.read_text(encoding="utf-8"))

    def test_correct_requires_both_totals_to_equal_the_intended_sum(self):
        self.assertEqual([c["id"] for c in self.data["cases"]], list("ABCDE"))
        for case in self.data["cases"]:
            with self.subTest(case=case["id"]):
                facts = case["facts"]
                self.assertEqual(facts["count"], 2)
                total = facts["earlier"] + facts["latest"]
                correct = facts["first_retry_total"] == facts["second_retry_total"] == total
                self.assertEqual(case["outcome"], "correct" if correct else "incorrect")

    def test_earlier_refund_and_second_retry_catch_different_mistakes(self):
        earlier, second = "earlier", "second_retry_total"
        for extra, pairs, additions in [
            ([], [("A", "B"), ("D", "E")], [[earlier, second]]),
            ([earlier], [("D", "E")], [[second]]),
            ([second], [("A", "B")], [[earlier]]),
            ([earlier, second], [], []),
        ]:
            with self.subTest(extra=extra):
                result = analyse(self.data, add=extra)
                self.assertEqual(result["result"], "ambiguous" if pairs else "distinct")
                self.assertEqual(result["minimum_additions"], additions)
                self.assertEqual([(a["id"], b["id"]) for a, b in result["witnesses"]], pairs)
