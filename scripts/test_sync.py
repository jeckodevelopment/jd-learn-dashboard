import unittest

from sync import validate_macroareas, release_readiness


def inputs(scope_total, declared_total=None):
    rows = [
        {"id": f"UI-{i}", "scope": "Misto" if i % 2 else "1.0.0"}
        for i in range(scope_total)
    ]
    rows.append({"id": "UI-later", "scope": "Fase 2"})
    progress = {
        "development_evidence_floor_percent": 60,
        "macroareas": [
            {
                "id": "ui", "requirements": scope_total if declared_total is None else declared_total,
                "development_evidence_floor_percent": 60,
            }
        ],
    }
    return rows, progress


class MacroareaReconciliationTest(unittest.TestCase):
    def test_accepts_old_and_expanded_scope_excluding_phase_two(self):
        for size in (214, 234, 250):
            with self.subTest(size=size):
                rows, progress = inputs(size)
                self.assertEqual(validate_macroareas(rows, progress)[0]["requirements"], size)

    def test_rejects_stale_rollup_after_scope_expands(self):
        with self.assertRaisesRegex(RuntimeError, r"214 differs from 234"):
            validate_macroareas(*inputs(234, 214))

    def test_rejects_duplicate_requirements_and_macroareas(self):
        rows, progress = inputs(234)
        with self.assertRaisesRegex(RuntimeError, "duplicate canonical requirement ID"):
            validate_macroareas(rows + [rows[0]], progress)
        progress["macroareas"].append(progress["macroareas"][0])
        with self.assertRaisesRegex(RuntimeError, "duplicate macroarea entry"):
            validate_macroareas(rows, progress)

    def test_rejects_wrong_weighted_progress(self):
        rows, progress = inputs(234)
        progress["development_evidence_floor_percent"] = 60.2
        with self.assertRaisesRegex(RuntimeError, "Weighted macroarea progress"):
            validate_macroareas(rows, progress)


class ReleaseReadinessTest(unittest.TestCase):
    def setUp(self):
        self.rows = [{"id": "SEC-P5", "scope": "1.0.0", "area": "SEC", "manual": "Superata"}]
        self.qa = {"cases": [{"id": "REL", "requirement_ids": ["REL-01"], "result": "passed",
                              "scope": "full", "tested_at": "2026-12-26",
                              "build": {"version": "1.0.0", "artifact_url": "https://github.com/x"},
                              "evidence_url": "https://github.com/verbale"}]}
        self.record = {
            "schema": 1, "version": "1.0.0", "reviewed_on": "2026-12-26",
            "plan_review": {"state": "reconciled", "total_requirements": 1,
                            "accepted_requirements": 1, "development_percent": 100,
                            "evidence": "docs/plan.md"},
            "installation": {"state": "candidate_verified", "evidence_case": "REL", "note": "Test"},
            "security": {"state": "internal_product_accepted_release_review_pending",
                         "note": "Review pending", "evidence": "docs/security.md"},
        }
    def get(self, releases=(), accepted=1):
        return release_readiness(self.record, self.rows, self.qa, 100,
                                 {"requirements_passed": accepted}, list(releases), "a" * 40)

    def test_candidate_verified_not_published(self):
        result = self.get()
        self.assertEqual(result["plan"]["state"], "reconciled")
        self.assertEqual(result["candidate"]["version"], "1.0.0")
        self.assertEqual(result["publication"]["state"], "not_published")
        self.assertEqual(result["security"]["state"], "internal_product_accepted_release_review_pending")

    def test_changed_acceptance_does_not_report_old_plan_as_current(self):
        self.assertEqual(self.get(accepted=0)["plan"]["state"], "review_required")
        self.rows[0]["manual"] = "Parziale"
        self.assertEqual(self.get()["security"]["state"], "review_required")

    def test_only_exact_published_stable(self):
        draft = {"tag_name": "v1.0.0", "draft": True, "published_at": "2026-12-26"}
        self.assertEqual(self.get([draft])["publication"]["state"], "not_published")
        stable = {"tag_name": "v1.0.0", "draft": False, "prerelease": False,
                  "published_at": "2026-12-26", "html_url": "https://github.com/release"}
        self.assertEqual(self.get([stable])["publication"]["state"], "published")

    def test_no_candidate_without_matching_record(self):
        self.qa["cases"][0]["scope"] = "partial"
        self.assertNotIn("candidate", self.get())


if __name__ == "__main__":
    unittest.main()
