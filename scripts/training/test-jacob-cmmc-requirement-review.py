import copy
import csv
import json
from pathlib import Path
import unittest

import jacob_cmmc_requirement_review as queue


ROOT = Path(__file__).resolve().parents[2]
INPUT = ROOT / "generated-artifacts/jacob-applicability-native-review-20261119"


class ObjectiveTextTest(unittest.TestCase):
    def test_retained_objective_words_and_layout_are_not_normalized_in_extracts(self):
        text = "Determine if:\n[a] The first objective;\nand\n[b] Other\nwording.\n\n**\n"
        self.assertEqual(queue.objective_passages(text), [
            ("a", "The first objective;\nand"), ("b", "Other\nwording.")])
        self.assertEqual(queue.comparison_text("Determine if The first objective."), "the first objective")
        self.assertEqual(queue.comparison_text("The first objective;\nand"), "the first objective")
        with self.assertRaisesRegex(ValueError, "Empty"):
            queue.objective_passages("[a]\n---\n")


@unittest.skipUnless((INPUT / "reference-draft.json").is_file(), "Requires retained review generation")
class FullQueueTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.draft = json.loads((INPUT / "reference-draft.json").read_bytes())
        cls.guide = json.loads((INPUT / "official-guide-review.json").read_bytes())
        cls.register = json.loads((INPUT / "source-register.json").read_bytes())
        cls.packet = queue.prepare(cls.draft, cls.guide, cls.register)

    def test_paired_requirements_remain_unapproved_and_keep_labeled_differences(self):
        self.assertEqual(self.packet["counts"], {"requirements": 110, "objectivePairs": 320, "labelOrWordingFlags": 53})
        self.assertTrue(all(s["ownerApproval"] is None for s in self.packet["sources"]))
        records = {r["id"]: r for r in self.packet["records"]}
        item = records["3.1.17"]["objectives"][0]
        self.assertEqual(item["comparison"], "CHECK_WORDING")
        self.assertEqual(item["content"]["otherCompanionLabelsMatchingNormalizedWording"], ["3.1.17[b]"])
        self.assertEqual(records["3.12.4"]["objectives"][-1]["content"]["companionPublishedIdentifier"], "3.12.4.[h]")
        self.assertEqual(records["3.4.4"]["objectives"][0]["content"]["companionPublishedIdentifier"], "3.4.4")

    def test_430_blank_worksheet_rows_bind_to_exact_content(self):
        parsed = {row["review_key"]: row for row in csv.DictReader(queue.worksheet(self.packet).splitlines())}
        self.assertEqual(len(parsed), 430)
        for r in self.packet["records"]:
            for row in [r["guidance"], *r["objectives"]]:
                recorded = parsed[row["key"]]
                expected = queue.fingerprint({k: v for k, v in row.items() if k != "reviewSha256"})
                self.assertEqual(recorded["review_item_sha256"], expected)
                self.assertFalse(recorded["decision"] or recorded["reviewer"] or recorded["reviewed_utc"])

    def test_mismatched_guide_labels_and_revision_cannot_emit_a_review_queue(self):
        bad_guide = copy.deepcopy(self.guide)
        bad_guide["requirements"]["3.1.1"]["objectiveIds"][0] = "3.1.1[z]"
        with self.assertRaisesRegex(ValueError, "comparison coverage mismatch"):
            queue.prepare(self.draft, bad_guide, self.register)
        bad_draft = copy.deepcopy(self.draft)
        bad_draft["records"][0]["baseline"] = "800-171r3"
        with self.assertRaisesRegex(ValueError, "edition/identity mismatch"):
            queue.prepare(bad_draft, self.guide, self.register)


if __name__ == "__main__":
    unittest.main()
