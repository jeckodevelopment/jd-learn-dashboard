import unittest

from sync import validate_macroareas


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


if __name__ == "__main__":
    unittest.main()
