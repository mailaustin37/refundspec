"""Regression checks for the offline Stripe Connect request example."""
import copy
import json
from pathlib import Path
import unittest

from refundspec import analyse

FIXTURE = Path(__file__).resolve().parents[1] / "examples" / "stripe-connect" / "cases.json"


class RequestPolicyTests(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(FIXTURE.read_text())
        self.rows = {row["id"]: row for row in self.data["cases"]}

    def test_identical_default_behaviour_does_not_create_a_conflict(self):
        omitted, explicit = self.rows["defaults"], self.rows["explicit-defaults"]
        self.assertEqual(omitted["facts"], explicit["facts"])
        self.assertEqual(omitted["outcome"], explicit["outcome"])
        self.assertEqual(len(self.rows), 4)
        self.assertEqual(len({c["outcome"] for c in self.rows.values()}), 3)

    def test_each_field_on_its_own_misses_a_decision(self):
        for observed, missing, pair in [
            ("reverse_transfer", "refund_application_fee", {"reversal", "reversal-and-fee"}),
            ("refund_application_fee", "reverse_transfer", {"defaults", "reversal"}),
        ]:
            report = analyse(self.data, [observed])
            self.assertEqual(report["minimum_additions"], [[missing]])
            self.assertEqual({c["id"] for c in report["witnesses"][0]}, pair)

    def test_both_fields_are_needed_for_the_full_sample(self):
        fields = ["refund_application_fee", "reverse_transfer"]
        self.assertEqual(analyse(self.data)["minimum_additions"], [fields])
        self.assertEqual(analyse(self.data, fields)["result"], "distinct")

    def test_lost_fee_instruction_cannot_be_recovered_from_remaining_fields(self):
        # Change a copy of the captured fixture, never the SDK.
        damaged = copy.deepcopy(self.data)
        row = next(item for item in damaged["cases"] if item["id"] == "reversal-and-fee")
        row["facts"]["refund_application_fee"] = False
        report = analyse(damaged, damaged["candidates"])
        self.assertEqual(report["result"], "ambiguous")
        self.assertEqual(report["minimum_additions"], [])
