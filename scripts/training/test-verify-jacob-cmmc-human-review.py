import csv
from datetime import datetime, timezone
import io
from pathlib import Path
import runpy
import unittest


INTAKE = runpy.run_path(str(Path(__file__).with_name("verify-jacob-cmmc-human-review.py")))
NOW = datetime(2026, 11, 20, tzinfo=timezone.utc)


class IntakeTests(unittest.TestCase):
    def fixture(self, kind="applicability"):
        key, decision, immutable = INTAKE["FORMATS"][kind]
        cols = [key, *immutable, decision, "reviewer", "reviewed_utc", "corrections"]
        rows = [{**dict.fromkeys(cols, ""), key: f"TEST-{i}",
                 **{k: "a" * 64 for k in immutable}}
                for i in range(5 if kind == "applicability" else 430)]
        if kind == "requirements":
            rows[0]["mechanical_comparison"] = "CHECK_WORDING"
        self.kind, self.cols, self.rows, self.key, self.decision = kind, cols, rows, key, decision
        self.original = self.encode().decode()

    def encode(self):
        stream = io.StringIO(newline="")
        writer = csv.DictWriter(stream, fieldnames=self.cols)
        writer.writeheader()
        writer.writerows(self.rows)
        return stream.getvalue().encode()

    def verify(self, data=None):
        return INTAKE["verify"](self.kind, self.original, data if data is not None else self.encode(), NOW)

    def test_blank_and_partial_review_never_admit_or_authenticate(self):
        self.fixture()
        self.assertEqual(self.verify()["counts"]["unreviewed"], 5)
        self.rows[0].update(review_decision="CORRECTION_REQUIRED", reviewer="TEST",
                            reviewed_utc="2026-11-19", corrections="Check legal\nlocator.")
        receipt = self.verify(b"\xef\xbb\xbf" + self.encode())
        self.assertEqual(receipt["counts"]["correction_required"], 1)
        self.assertEqual(receipt["counts"]["unreviewed"], 4)
        self.assertIsNone(receipt["sourceAdmission"])
        self.assertIsNone(receipt["runtimeActivation"])
        self.assertFalse(receipt["humanIdentityAuthenticated"])
        self.assertFalse(receipt["reviewerQualificationsVerified"])

    def test_tampered_hash_changed_metadata_and_missing_or_duplicate_rows_fail(self):
        self.fixture("requirements")
        self.rows[0]["review_item_sha256"] = "b" * 64
        with self.assertRaisesRegex(ValueError, "Stale or altered"):
            self.verify()
        self.fixture("requirements")
        self.rows[0]["mechanical_comparison"] = "REVIEW_REQUIRED"
        with self.assertRaisesRegex(ValueError, "Stale or altered"):
            self.verify()
        self.fixture()
        self.rows.pop()
        with self.assertRaisesRegex(ValueError, "missing, duplicate"):
            self.verify()
        self.rows.append(self.rows[0])
        with self.assertRaisesRegex(ValueError, "missing, duplicate"):
            self.verify()

    def test_flagged_acceptance_needs_rationale_and_dates_cannot_be_future(self):
        self.fixture("requirements")
        self.rows[0].update(decision="ACCEPT_AS_WRITTEN", reviewer="TEST", reviewed_utc="2026-11-19")
        with self.assertRaisesRegex(ValueError, "rationale"):
            self.verify()
        self.rows[0].update(corrections="Reason for the source-specific label.", reviewed_utc="2026-11-22")
        with self.assertRaisesRegex(ValueError, "future"):
            self.verify()
        self.rows[0]["reviewed_utc"] = "2026-11-19T23:23:00Z"
        self.assertEqual(self.verify()["counts"]["accept_as_written"], 1)
        self.rows[0]["decision"] = "ADMIT_SOURCE"
        with self.assertRaisesRegex(ValueError, "Unknown review decision"):
            self.verify()

    def test_malformed_and_orphaned_cells_do_not_count_as_review(self):
        self.fixture()
        self.rows[0]["corrections"] = "Unassigned note"
        with self.assertRaisesRegex(ValueError, "Select a decision"):
            self.verify()
        with self.assertRaisesRegex(ValueError, "duplicate worksheet columns"):
            self.verify(self.encode().replace(b"corrections", b"reviewer", 1))
        with self.assertRaisesRegex(ValueError, "incorrect column count"):
            self.verify(self.encode() + b"TEST\n")


if __name__ == "__main__":
    unittest.main()
