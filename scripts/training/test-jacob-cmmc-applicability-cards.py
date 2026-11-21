import csv
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "cards", Path(__file__).with_name("build-jacob-cmmc-applicability-cards.py"))
cards = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cards)


class ApplicabilityCardsTests(unittest.TestCase):
    def test_iot_uses_level_two_row_not_repeat_from_other_level(self):
        text = "\n".join([
            "| Specialized Assets | level one synthetic |",
            "(c) _CMMC Level 2 Scoping._",
            "| Specialized Assets | level two synthetic |",
            "Table 3 to source (c)(1)",
            "| Specialized Assets | level three synthetic |",
        ])
        self.assertEqual(cards.excerpts(text, "cfr-170-19", ["| Specialized Assets |"]), [
            {"retainedLine": 3, "text": "| Specialized Assets | level two synthetic |"},
        ])
        with self.assertRaisesRegex(ValueError, "table boundary"):
            cards.excerpts(text.replace("Table 3", "Table 1"), "cfr-170-19", ["| Specialized Assets |"])

    def test_missing_ambiguous_duplicate_or_out_of_order_passages_fail(self):
        for selectors in [["Missing"], ["First", "First"], ["Second", "First"]]:
            with self.assertRaises(ValueError):
                cards.excerpts("First text\nSecond text", "cfr-170-14", selectors)
        with self.assertRaisesRegex(ValueError, "ambiguous"):
            cards.excerpts("First A\nFirst B", "cfr-170-14", ["First"])

    def test_source_register_drift_and_manufactured_approval_fail(self):
        with self.assertRaisesRegex(ValueError, "pinned generation"):
            cards.prepare(b"{}", cards.sha(b'{"different":true}'), b"{}", Path("."))
        draft = json.dumps({"schema": "jacob.cmmc.applicability-answer-drafts.v1",
                            "status": "APPROVED", "cards": []}).encode()
        with patch.object(cards, "prepare_applicability", return_value={}):
            with self.assertRaisesRegex(ValueError, "unverified approval"):
                cards.prepare(b"{}", cards.sha(b"{}"), draft, Path("."))

    def test_render_escapes_prose_and_worksheet_starts_blank(self):
        c = {"id": "fixture", "question": "What?", "draftAnswer": "<script>NO</script>",
             "suggestedNextStep": "Synthetic", "locator": "Synthetic section", "reviewRecordSha256": "a" * 64,
             "publishedExcerpts": [{"retainedLine": 1, "text": "verbatim <example>"}],
             "source": {"url": "https://www.ecfr.gov/", "title": "Synthetic", "edition": "Synthetic",
                        "legalStatus": "Synthetic", "sha256": "b" * 64}}
        packet = {"cards": [c]}
        rendered = cards.render(packet)
        self.assertNotIn("<script>", rendered)
        self.assertIn("Draft · Not admitted · Human review pending", rendered)
        self.assertIn("verbatim &lt;example&gt;", rendered)
        row, = csv.DictReader(cards.worksheet(packet).splitlines())
        self.assertEqual(row["answer_review_sha256"], c["reviewRecordSha256"])
        self.assertEqual(row["review_decision"], "")
        self.assertEqual(row["reviewer"], "")


if __name__ == "__main__":
    unittest.main()
