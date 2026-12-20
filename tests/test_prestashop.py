"""Check the two expected behaviours for the same five partial refund histories."""
import json
from pathlib import Path
import unittest

from refundspec import analyse

EXAMPLES = Path(__file__).resolve().parents[1] / "examples" / "prestashop"


class PrestaShopRefundTests(unittest.TestCase):
    def setUp(self):
        self.keep = json.loads((EXAMPLES / "keep.json").read_text(encoding="utf-8"))
        self.restore = json.loads((EXAMPLES / "restore.json").read_text(encoding="utf-8"))

    def test_three_units_at_ten_euros_reduced_to_two(self):
        entries = {"A": None, "B": 2500, "C": 2001, "D": 2000, "E": 1999}
        for rule in (self.keep, self.restore):
            self.assertEqual([c["id"] for c in rule["cases"]], list(entries))
            for case in rule["cases"]:
                typed = entries[case["id"]]
                initial = 3000 if typed is None else typed
                self.assertEqual(case["facts"], {
                    "now": min(initial, 2000),
                    "suggested": 2000 if initial > 2000 else 3000,
                    "edited": typed is not None,
                    "typed": typed,
                })
                capped = rule is self.keep and typed is not None
                self.assertEqual(case["outcome"], min(initial, 2000) if capped else initial)

    def test_changing_the_rule_changes_the_missing_check(self):
        for sample in (self.keep, self.restore):
            report = analyse(sample)
            self.assertEqual(report["observed"], ["now", "suggested"])
            self.assertEqual([case["id"] for case in report["witnesses"][0]], ["A", "B"])
        self.assertEqual(analyse(self.keep, ["edited"])["result"], "distinct")
        conflict = analyse(self.restore, ["edited"])
        self.assertEqual([c["id"] for c in conflict["witnesses"][0]], ["B", "C"])
        self.assertEqual(conflict["minimum_additions"], [["typed"]])
        self.assertEqual(analyse(self.restore, ["edited", "typed"])["result"], "distinct")
        without_c = dict(self.restore, cases=[c for c in self.restore["cases"] if c["id"] != "C"])
        self.assertEqual(analyse(without_c, ["edited"])["result"], "distinct")
