#!/usr/bin/env python3
"""Fixture tests for immutable GP-MEZA evidence verification."""

from __future__ import annotations

import importlib.util
import tempfile
import unittest
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("gp_meza_validator", HERE / "validate-gp-meza-portfolio.py")
validator = importlib.util.module_from_spec(spec)
assert spec.loader
spec.loader.exec_module(validator)


class EvidenceInventoryTests(unittest.TestCase):
    def fixture(self) -> Path:
        root = Path(tempfile.mkdtemp())
        specs = root / "patent-filing/drawings/specs"
        specs.mkdir(parents=True)
        for number in range(1, 41):
            base = f"gp-meza-{number:02d}-candidate"
            (specs / f"{base}.mjs").write_text(f"export default {{ title: 'Candidate {number}' }};\n")
        return root

    def add_candidate_one(self, root: Path) -> None:
        app = root / "patent-filing/applications"
        app.mkdir(parents=True)
        base = "gp-meza-01-candidate"
        status = "**Internal docket:** GP-MEZA-01\n**Status:** In preparation — not filed\n"
        (app / f"{base}.md").write_text(status)
        (app / f"{base}-provisional-specification.md").write_text(status)
        for suffix in (".docx", "-provisional-specification.docx"):
            with zipfile.ZipFile(app / f"{base}{suffix}", "w") as archive:
                archive.writestr("word/document.xml", "GP-MEZA-01 Status: Draft — not filed")
        # Deliberately invalid: structural validation must reject token-shaped bytes.
        (app / f"{base}-drawings.pdf").write_bytes(b"/Type /Page\n" * 3)

    def test_missing_and_duplicate_are_incomplete(self) -> None:
        root = self.fixture()
        self.add_candidate_one(root)
        # Same docket, unselected basename: must never be silently substituted.
        (root / "patent-filing/applications/gp-meza-01-alternate.md").write_text("alternate")
        report = validator.inventory(root)
        self.assertEqual(report["candidates"][0]["materialsPosture"], "INCOMPLETE")
        self.assertTrue(any("pdfinfo rejected PDF" in value for value in report["candidates"][0]["failures"]))
        self.assertTrue(any("unselected alternate" in value for value in report["globalFailures"]))
        self.assertEqual(report["candidates"][1]["materialsPosture"], "INCOMPLETE")
        self.assertEqual(report["candidates"][0]["toolingProof"]["state"], "INCOMPLETE")
        self.assertEqual(report["candidates"][4]["toolingProof"]["state"], "NOT_REGISTERED")

    def test_tamper_and_status_are_detected_against_baseline(self) -> None:
        root = self.fixture()
        self.add_candidate_one(root)
        baseline = validator.inventory(root)
        packet = root / "patent-filing/applications/gp-meza-01-candidate.md"
        packet.write_text("**Internal docket:** GP-MEZA-01\n**Status:** filed\n")
        report = validator.inventory(root, baseline)
        item = report["candidates"][0]["canonicalFiles"][0]
        self.assertEqual(item["state"], "DIGEST_MISMATCH")
        self.assertTrue(any("not explicitly draft" in failure for failure in report["candidates"][0]["failures"]))

    def test_status_check_is_line_scoped(self) -> None:
        contradictory = (
            "Internal docket: GP-MEZA-01\n"
            "Status: Filed\n"
            "Historical note: this was once a draft — not filed\n"
        )
        self.assertFalse(validator.status_ok(contradictory, "GP-MEZA-01"))

    def test_report_cannot_target_immutable_inputs(self) -> None:
        with self.assertRaises(ValueError):
            validator.safe_output_path(
                Path("/tmp/fake-input-root"),
                validator.REPOSITORY_ROOT / "patent-filing/tmp/report.json",
            )

    def test_current_corpus_is_explicitly_mapped_without_mutation(self) -> None:
        report = validator.inventory(validator.REPOSITORY_ROOT)
        self.assertTrue(all(x["materialsPosture"] == "VERIFIED" for x in report["candidates"]))
        self.assertEqual(report["globalFailures"], [])
        legacy = sum(len(x["relatedLegacyFiles"]) for x in report["candidates"])
        self.assertEqual(legacy, 8)


if __name__ == "__main__":
    unittest.main()