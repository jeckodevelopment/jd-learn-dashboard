"""Regression coverage for current vs historical manual acceptance."""
from copy import deepcopy
import unittest

from scripts.sync import validate_manual_qa


class ManualAcceptanceTest(unittest.TestCase):
    def setUp(self):
        self.rows = [
            {"id": "AUT-01", "manual": "Parziale"},
            {"id": "CORE-04", "manual": "Superata"},
        ]
        self.qa = {"schema": 1, "cases": [
            self.case("AUT-01", "historical-pass"),
            self.case("CORE-04", "current-pass"),
        ]}
        self.current = {
            "CORE-04": {"evidence_case": "current-pass", "scope": "1.0.0",
                        "report": "docs/current-pass.md", "tested_at": "2026-12-19",
                        "build": {"version": "0.74.69-dev"}},
        }

    @staticmethod
    def case(requirement_id, case_id):
        return {"id": case_id, "requirement_ids": [requirement_id],
                "scope": "full", "result": "passed", "tested_at": "2026-12-19",
                "build": {"version": "0.74.69-dev"},
                "evidence_url": (
                    "https://github.com/jeckodevelopment/jd_learn/blob/main/docs/"
                    + case_id + ".md#case"
                )}

    def test_retains_historical_pass_without_counting_it(self):
        original = deepcopy(self.qa)
        validate_manual_qa(self.rows, self.qa, self.current)
        self.assertEqual(self.qa, original)
        self.assertNotIn("AUT-01", self.current)

    def test_accepted_csv_row_requires_current_index_entry(self):
        with self.assertRaisesRegex(RuntimeError, r"missing: CORE-04"):
            validate_manual_qa(self.rows, self.qa, {})

    def test_historical_pass_cannot_stay_in_current_index_after_downgrade(self):
        self.current["AUT-01"] = {"evidence_case": "historical-pass"}
        with self.assertRaisesRegex(RuntimeError, r"extra: AUT-01"):
            validate_manual_qa(self.rows, self.qa, self.current)

    def test_current_entry_requires_matching_passed_full_case(self):
        original = self.current["CORE-04"]
        variants = [
            {"evidence_case": "not-in-registry"},
            {"evidence_case": "historical-pass"},
            {"build": {"version": "another-build"}},
            {"tested_at": "2026-12-20"},
            {"report": "docs/another-report.md"},
        ]
        for change in variants:
            with self.subTest(change=change):
                self.current["CORE-04"] = {**original, **change}
                with self.assertRaisesRegex(RuntimeError, r"Invalid current .*CORE-04"):
                    validate_manual_qa(self.rows, self.qa, self.current)
        self.current["CORE-04"] = original
        self.qa["cases"][1]["result"] = "failed"
        with self.assertRaisesRegex(RuntimeError, r"Invalid current .*CORE-04"):
            validate_manual_qa(self.rows, self.qa, self.current)

    def test_invalid_historical_records_still_fail_validation(self):
        self.qa["cases"].append(self.case("AUT-01", "historical-pass"))
        with self.assertRaisesRegex(RuntimeError, "duplicate QA case ID"):
            validate_manual_qa(self.rows, self.qa, self.current)


if __name__ == "__main__":
    unittest.main()
