"""Portable extractor regressions using synthetic DOCX, never customer contacts."""
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import xml.etree.ElementTree as ET
import zipfile

spec = importlib.util.spec_from_file_location("eteba_extractor", Path(__file__).with_name("extract-eteba-strategy.py"))
extractor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(extractor)
W = extractor.W


def synthetic_doc(path, ranks=47):
    doc = ET.Element(W + "document")
    body = ET.SubElement(doc, W + "body")
    def paragraph(parent, value):
        p = ET.SubElement(parent, W + "p")
        ET.SubElement(ET.SubElement(p, W + "r"), W + "t").text = value
    def table(rows):
        t = ET.SubElement(body, W + "tbl")
        for values in rows:
            row = ET.SubElement(t, W + "tr")
            for value in values:
                paragraph(ET.SubElement(row, W + "tc"), value)
    tier = lambda n: "A" if n <= 6 else "B" if n <= 28 else "C"
    table([["#", "Tier", "Name", "Company"]] + [
        [str(n), tier(n), f"Person{n}", f"Company{n}"] for n in range(1, ranks + 1)
    ])
    for n in range(1, ranks + 1):
        paragraph(body, f"{n}. Person{n}, Example Role, Company{n}")
        email = {
            27: "person27@example.test; shared@example.test",
            31: "UNREADABLE (looks like guessed@ at example.test; verify)",
            34: "UNREADABLE", 46: "person46@example.test; shared@example.test",
            47: "Printed as 'uncertain@example.test' (verify)",
        }.get(n, f"person{n}@example.test")
        paragraph(body, f"Contact email: {email}")
        paragraph(body, "Phone: 555-0000 (verify)")
        paragraph(body, "Strategy: Proposed partner fit; confirm conversation assessment.")
        paragraph(body, "Follow-up: Call after actual email; coordinate with lead contact.")
        paragraph(body, "Email draft")
        table([["DRAFT_BODY_MUST_NOT_BE_IMPORTED_AS_ACTIVITY"]])
    paragraph(body, "Excluded Cards (17)")
    table([["Name", "Title", "Company", "Why excluded"]] + [
        [f"Excluded{n}", "Role", "Company", "Not part of this campaign"] for n in range(17)
    ])
    paragraph(body, "Unreadable or Uncertain Fields (verify before sending)")
    paragraph(body, "Person31 (Company31): confirm identity before emailing.")
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("word/document.xml", ET.tostring(doc))


class ExtractionTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "fixture.docx"
        synthetic_doc(self.path)

    def test_inventory_and_original_byte_checksum(self):
        result = extractor.extract(self.path)
        self.assertEqual(len(result["entries"]), 64)
        self.assertEqual([sum(e["proposedStrategy"]["priority"] == t for e in result["entries"])
                          for t in ("A", "B", "C", "unrated")], [6, 22, 19, 17])
        self.assertEqual(result["sourceSha256"], hashlib.sha256(self.path.read_bytes()).hexdigest())

    def test_uncertain_and_multiple_addresses_stay_non_actionable(self):
        entries = extractor.extract(self.path)["entries"]
        for rank in (27, 31, 34, 46, 47):
            self.assertIsNone(entries[rank - 1]["email"])
            self.assertTrue(any(flag.startswith("Email needs review") for flag in entries[rank - 1]["proposedStrategy"]["verificationFlags"]))
        self.assertEqual(entries[0]["email"], "person1@example.test")

    def test_drafts_do_not_become_actions_or_buying_authority(self):
        result = extractor.extract(self.path)
        self.assertNotIn("DRAFT_BODY_MUST_NOT_BE_IMPORTED_AS_ACTIVITY", json.dumps(result))
        for entry in result["entries"]:
            self.assertEqual(entry["proposedStrategy"]["relationshipType"], "unclassified")
            self.assertNotIn("stage", entry["proposedStrategy"])
            self.assertNotIn("sentAt", entry["proposedStrategy"])
        self.assertIn("not a scheduled due date", result["entries"][0]["proposedStrategy"]["followUpPlan"])

    def test_changed_inventory_fails_closed(self):
        synthetic_doc(self.path, ranks=46)
        with self.assertRaises(ValueError):
            extractor.extract(self.path)


if __name__ == "__main__":
    unittest.main()
