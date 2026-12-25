"""Contract checks for the local composite Action."""
import copy
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from action.compare import compare, InvalidComparison, markdown

ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = ROOT / "examples"
ADYEN = EXAMPLES / "adyen/retry-cases.json"
STRIPE = EXAMPLES / "stripe-connect/cases.json"
EVENTS = EXAMPLES / "events.json"


class RefundActionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="refund comparisons ")
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        protected = patch.dict(os.environ, {"GITHUB_WORKSPACE": ""})
        protected.start()
        self.addCleanup(protected.stop)
        self.doc = json.loads(ADYEN.read_text())

    def snapshot(self, doc, name="other.json"):
        path = self.folder / name
        path.write_text(json.dumps(doc), encoding="utf-8")
        return path

    def cli(self, source, proposed, mode, *extra):
        summary = self.folder / "summary.txt"
        outputs = self.folder / "outputs.txt"
        run = subprocess.run([sys.executable, "-B", "-I", ROOT / "action/compare.py",
                              "--base", source, "--head", proposed, "--report-dir", self.folder,
                              "--mode", mode, *extra], capture_output=True, text=True,
                             env=dict(os.environ, GITHUB_STEP_SUMMARY=str(summary), GITHUB_OUTPUT=str(outputs)))
        self.assertEqual(run.stderr, "")
        self.assertEqual(summary.read_text(), run.stdout)
        return run.returncode, run.stdout, dict(line.split("=", 1) for line in outputs.read_text().splitlines())

    def test_solidus_swap_loses_the_short_retry_even_when_the_count_stays_at_one(self):
        amount = EXAMPLES / "solidus/retry-cases.json"
        doc = json.loads(amount.read_text())
        doc["observe"], doc["candidates"] = doc["candidates"], doc["observe"]
        reference = self.snapshot(doc)
        report = compare(amount, reference, "regressions")
        self.assertEqual(report["verdict"], "fail")
        self.assertEqual((report["before"], report["remaining"]), (1, 1))
        self.assertEqual(report["examples"]["lost"], [["fixed", "short"]])
        self.assertEqual(report["examples"]["recovered"], [["fixed", "wrong"]])
        both = compare(amount, reference, "strict", head_add=["cents"])
        self.assertEqual(both["verdict"], "clean")

    def test_equal_count_different_pair(self):
        report = compare(ADYEN, ADYEN, "advisory", ["request_count"], ["payment_refs"])
        self.assertEqual((report["before"], report["remaining"], report["persistent"]), (1, 1, 0))
        self.assertEqual(report["examples"]["lost"], [["A", "D"]])
        self.assertEqual(report["examples"]["recovered"], [["A", "C"]])
        self.assertEqual(report["minimum_additions"], [["request_count"]])
        self.assertEqual(report["verdict"], "attention")

    def test_multiple_witnesses_in_one_group(self):
        report = compare(ADYEN, ADYEN, "regressions", ["request_count", "payment_refs"])
        self.assertEqual(report["pairs"], 4)
        self.assertEqual(report["lost"], 3)
        self.assertEqual(report["examples"]["lost"], [["A", "B"], ["A", "C"], ["A", "D"]])

    def test_reports_every_pair_when_total_improves(self):
        # Four earlier misses are fixed, but a new miss still blocks regression mode.
        rows = [dict(id=str(i), outcome=i, facts=dict(before=x, after=y))
                for i, (x, y) in enumerate(((0, 0), (0, 1), (0, 2), (1, 0), (1, 3)))]
        a = dict(version=1, kind="cases", cases=rows, observe=["before"], candidates=["after"])
        b = dict(a, observe=["after"], candidates=["before"])
        result = compare(self.snapshot(a, "first.json"), self.snapshot(b), "regressions")
        self.assertEqual((result["before"], result["remaining"], result["lost"]), (4, 1, 1))
        self.assertEqual(result["verdict"], "fail")

    def test_old_gaps_advisory_in_regression_mode(self):
        result = compare(ADYEN, ADYEN, "regressions")
        self.assertEqual((result["verdict"], result["persistent"]), ("attention", 3))
        self.assertEqual(compare(ADYEN, ADYEN, "strict")["verdict"], "fail")

    def test_equal_labels_can_match(self):
        result = compare(STRIPE, STRIPE, "strict", ["reverse_transfer"],
                         ["reverse_transfer", "refund_application_fee"])
        self.assertEqual((result["pairs"], result["recovered"], result["verdict"]), (5, 1, "clean"))

    def test_refund_histories(self):
        result = compare(EVENTS, EVENTS, "strict", [], ["succeeded_refs"])
        self.assertEqual(result["verdict"], "clean")
        self.assertEqual(result["examples"]["recovered"], [["first", "second"]])

    def test_missing_reference_from_automatic_history(self):
        equal = EXAMPLES / "equal.json"
        self.assertGreater(compare(equal, equal, "advisory")["persistent"], 0)
        self.assertEqual(compare(equal, equal, "strict", [], ["pending_refs", "failed_refs"])["remaining"], 0)

    def test_reorder_is_neutral(self):
        self.doc["cases"].reverse()
        self.doc["candidates"].reverse()
        report = compare(ADYEN, self.snapshot(self.doc), "regressions")
        self.assertEqual((report["lost"], report["recovered"]), (0, 0))

    def test_changed_policy_is_invalid(self):
        a = EXAMPLES / "prestashop/keep.json"
        b = EXAMPLES / "prestashop/restore.json"
        with self.assertRaisesRegex(InvalidComparison, "outcomes"):
            compare(a, b, "advisory")

    def test_incomparable_inputs_are_invalid(self):
        for mutation in ("remove", "new_fact", "label", "type", "duplicate"):
            with self.subTest(mutation=mutation):
                doc = copy.deepcopy(self.doc)
                row = doc["cases"][0]
                if mutation == "remove":
                    doc["cases"].pop()
                elif mutation == "new_fact":
                    row["facts"]["total_cents"] += 1
                elif mutation == "label":
                    doc["cases"][-1]["outcome"] = "accept"
                elif mutation == "type":
                    row["facts"]["request_count"] = True
                else:
                    doc["cases"].append(row)
                with self.assertRaises(ValueError):
                    compare(ADYEN, self.snapshot(doc), "advisory")

    def test_mismatched_refund_context(self):
        doc = json.loads(EVENTS.read_text())
        doc["currency"] = "EUR"
        with self.assertRaisesRegex(InvalidComparison, "currency"):
            compare(EVENTS, self.snapshot(doc), "advisory")

    def test_identical_all_fields(self):
        self.doc["cases"][1]["facts"] = self.doc["cases"][0]["facts"]
        source = self.snapshot(self.doc)
        result = compare(source, source, "strict")
        self.assertEqual(result["minimum_additions"], [])
        self.assertIn("cannot distinguish", markdown(result))

    def test_cli_writes_actions_outputs_on_failure(self):
        code, summary, outputs = self.cli(ADYEN, ADYEN, "regressions", "--base-add", "request_count",
                                          "--head-add", "payment_refs")
        self.assertEqual(code, 1)
        self.assertEqual((outputs["lost"], outputs["recovered"], outputs["verdict"]), ("1", "1", "fail"))
        self.assertTrue(Path(outputs["report"]).is_file())
        self.assertIn("request_count", summary)

    def test_cli_rejects_duplicate_keys_without_echo(self):
        bad = self.folder / "broken.json"
        bad.write_text('{"marker_never_print":1,"marker_never_print":2}')
        code, text, outputs = self.cli(ADYEN, bad, "advisory")
        self.assertEqual((code, outputs), (2, {"verdict": "invalid"}))
        self.assertNotIn("marker_never_print", text)

    def test_no_raw_facts_or_labels_in_reports(self):
        document = self.doc
        document["cases"][0]["facts"]["payment_refs"] = ["sensitive_marker"]
        document["cases"][0]["outcome"] = "secret_label"
        source = self.snapshot(document)
        code, text, outputs = self.cli(source, source, "advisory")
        self.assertEqual(code, 0)
        for word in ("sensitive_marker", "secret_label"):
            self.assertNotIn(word, text + Path(outputs["report"]).read_text())

    def test_unknown_field_or_mode_fails_closed(self):
        with self.assertRaises(ValueError):
            compare(ADYEN, ADYEN, "advisory", ["unavailable"])
        with self.assertRaises(ValueError):
            compare(ADYEN, ADYEN, "typo")

    def test_workspace_boundary(self):
        with patch.dict(os.environ, {"GITHUB_WORKSPACE": str(self.folder)}):
            with self.assertRaisesRegex(InvalidComparison, "workspace"):
                compare(ADYEN, ADYEN, "strict")

    def test_large_group_counts_are_exact_with_bounded_examples(self):
        doc = dict(kind="cases", version=1, observe=["same"], candidates=[],
                   cases=[dict(id=str(i), outcome=i, facts={"same": 1}) for i in range(1024)])
        source = self.snapshot(doc)
        report = compare(source, source, "strict")
        self.assertEqual(report["persistent"], 523776)
        self.assertEqual(len(report["examples"]["persistent"]), 8)
        self.assertIn("523768 more", markdown(report))
