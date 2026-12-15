import copy
from itertools import combinations, product
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from refundspec import analyse
from refundspec.core import prepare

ROOT = Path(__file__).resolve().parents[1]


def example(name):
    return json.loads((ROOT / "examples" / (name + ".json")).read_text())


def cli(*args, data=None):
    return subprocess.run([sys.executable, "-B", "-m", "refundspec", *args],
                          cwd=ROOT, input=data, text=True, capture_output=True)


class CatalogueTests(unittest.TestCase):
    def test_equal_amounts_need_two_reference_lists(self):
        doc = example("equal")
        result = analyse(doc)
        self.assertEqual((result["cases"], result["ambiguous_groups"]), (9, 3))
        self.assertEqual(len(result["minimum_additions"]), 3)
        for pair in result["minimum_additions"]:
            self.assertEqual(len(pair), 2)
            self.assertEqual(analyse(doc, pair)["result"], "distinct")
            self.assertEqual(analyse(doc, pair[:1])["result"], "ambiguous")

    def test_distinct_amounts_are_a_control(self):
        doc = example("equal")
        doc["requests"]["B"] = 1200
        self.assertEqual(analyse(doc)["result"], "distinct")

    def test_unequal_amounts_can_still_be_ambiguous(self):
        doc = example("equal")
        doc["requests"] = {"A": 100, "B": 200, "C": 300}
        self.assertGreater(analyse(doc)["ambiguous_groups"], 0)

    def test_import_matches_generated_histories(self):
        explicit = analyse(example("events"))
        generated = analyse(example("equal"))
        self.assertEqual(explicit["ambiguous_groups"], 1)
        for witness in explicit["witnesses"][0]:
            self.assertTrue(any(witness["outcome"] == row["outcome"] and
                                witness["facts"] == row["facts"]
                                for row in generated["witnesses"][0]))

    def test_source_capacity_requires_linked_observation(self):
        doc = example("split")
        self.assertEqual(analyse(doc)["minimum_additions"], [["booked_by_source"]])
        self.assertEqual(analyse(doc, ["booked_by_source"])["result"], "distinct")
        doc["cases"][1]["facts"]["booked_by_source"] = [333, 334, 0]
        result = analyse(doc)
        self.assertEqual((result["result"], result["minimum_additions"]), ("ambiguous", []))

    def test_second_and_third_outcome_need_different_observations(self):
        doc = dict(version=1, kind="cases", observe=["x"], candidates=["a", "b"], cases=[
            dict(id=str(i), outcome=i, facts=dict(x=4, a=a, b=b))
            for i, (a, b) in enumerate([(1, 1), (0, 0), (0, 1)])])
        self.assertEqual(analyse(doc)["minimum_additions"], [["a", "b"]])

    def test_object_keys_sorted_and_array_order_preserved(self):
        doc = example("split")
        doc["cases"][0]["facts"]["visible"] = {"a": 1, "b": 2}
        doc["cases"][1]["facts"]["visible"] = {"b": 2, "a": 1}
        self.assertEqual(analyse(doc)["result"], "ambiguous")
        doc["cases"][0]["facts"]["visible"] = [2, 1]
        doc["cases"][1]["facts"]["visible"] = [1, 2]
        self.assertEqual(analyse(doc)["result"], "distinct")

    def test_boolean_and_integer_are_distinct(self):
        doc = example("split")
        for c, x in zip(doc["cases"], [True, 1]):
            c["facts"]["parts"] = x
        self.assertEqual(analyse(doc)["result"], "distinct")

    def test_minimum_matches_independent_pair_coverage(self):
        for amounts in product([1, 2, 3], repeat=3):
            doc = dict(kind="refunds", version=1, requests=dict(zip("ABC", amounts)), currency="GBP")
            cases, fields, extra = prepare(doc)
            pairs = [(a["facts"], b["facts"]) for a, b in combinations(cases, 2)
                     if all(a["facts"][k] == b["facts"][k] for k in fields)]
            answers = []
            for n in range(1, 4):
                answers = [list(opts) for opts in combinations(extra, n)
                           if all(any(a[k] != b[k] for k in opts) for a, b in pairs)]
                if answers:
                    break
            self.assertEqual(analyse(doc)["minimum_additions"], answers if pairs else [])

    def test_reject_unsupported_inputs(self):
        base = example("events")
        invalid = []
        for ref, status in [("A", "reversed"), ("Z", "failed"), ("A", "failed")]:
            bad = copy.deepcopy(base)
            bad["histories"][0]["events"].append(dict(ref=ref, status=status))
            invalid.append(bad)
        for amount in [0, -1, 1.5, True, None]:
            invalid.append(dict(base, requests={"A": amount, "B": 1100}))
        invalid.extend([dict(base, currency="gbp"), dict(base, histories=[]),
                        dict(base, requests={str(x): 5 for x in range(7)}),
                        dict(base, histories=[base["histories"][0]] * 2)])
        for data in invalid:
            with self.subTest(data=data), self.assertRaises(ValueError):
                analyse(data)

    def test_reject_incomplete_inputs(self):
        doc = example("split")
        with self.assertRaises(ValueError):
            analyse(doc, ["invented"])
        with self.assertRaises(ValueError):
            analyse(doc, ["currency", "currency"])
        with self.assertRaises(ValueError):
            analyse(dict(doc, candidates=["currency", "parts"]))
        del doc["cases"][1]["facts"]["currency"]
        with self.assertRaises(ValueError):
            analyse(doc)


class CommandTests(unittest.TestCase):
    def test_status_codes_and_stdin(self):
        self.assertEqual(cli("examples/split.json").returncode, 1)
        result = cli("-", "--json", "--add", "booked_by_source", data=json.dumps(example("split")))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["result"], "distinct")
        for data in ['{"version":1,"version":1}', '["bad"]', 'null', '{', 'NaN', '1e500']:
            invalid = cli("-", data=data)
            self.assertEqual(invalid.returncode, 2)
            self.assertNotIn("Traceback", invalid.stderr)

    def test_generated_test_fails_and_then_passes_in_isolation(self):
        with tempfile.TemporaryDirectory() as work:
            for new in (False, True):
                target = Path(work) / ("fixed.py" if new else "original.py")
                add = ["--add", "succeeded_refs"] if new else []
                check = cli("examples/events.json", "--test", target, *add)
                self.assertEqual(check.returncode, 0 if new else 1, check.stderr)
                run = subprocess.run([sys.executable, "-I", "-B", target], cwd=work,
                                     text=True, capture_output=True)
                self.assertEqual(run.returncode, 0 if new else 1, run.stderr)
                self.assertIn("OK" if new else "look identical", run.stderr)
                previous = target.read_bytes()
                self.assertEqual(cli("examples/split.json", "--test", target).returncode, 2)
                self.assertEqual(target.read_bytes(), previous)


if __name__ == "__main__":
    unittest.main()
