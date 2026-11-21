import copy
import unittest

import jacob_cmmc_official_guides as guides

COUNTS = [22, 3, 9, 9, 11, 3, 6, 9, 2, 6, 3, 4, 16, 7]
EXPECTED = {f"3.{family}.{n}" for family, count in enumerate(COUNTS, 1) for n in range(1, count + 1)}


def fixture():
    text = "Version 2.13 | September 2024\nDoD-CIO-00003\nDISTRIBUTION STATEMENT A.\n"
    for i, identifier in enumerate(sorted(EXPECTED)):
        family = guides.FAMILIES[int(identifier.split(".")[1]) - 1]
        objectives = "\n".join(f"[{chr(97 + n)}] fixture objective {n}" for n in range(2 if i < 10 else 3))
        text += (f"\n# {family}.L2-{identifier} – FIXTURE ONLY\nFixture requirement.\n"
                 f"##### ASSESSMENT OBJECTIVES\n{objectives}\n"
                 "##### POTENTIAL ASSESSMENT METHODS AND OBJECTS\n"
                 "##### Examine\nFixture documents\n##### Interview\nFixture personnel\n"
                 "##### Test\nFixture mechanisms\n##### DISCUSSION\nFixture discussion.\n")
    return text


class GuideTests(unittest.TestCase):
    def test_all_sections_and_objectives_and_literal_source_slices(self):
        text = fixture()
        records = guides.parse_assessment(text, EXPECTED)
        self.assertEqual(len(records), 110)
        self.assertEqual(sum(len(r["objectiveIds"]) for r in records.values()), 320)
        for record in records.values():
            self.assertIn(record["publishedRequirementSection"], text)
            self.assertIn(record["publishedObjectiveBlock"], record["publishedRequirementSection"])
            self.assertIn(record["publishedMethodBlock"], record["publishedRequirementSection"])
            self.assertIsNone(record["expertReview"])

    def test_gaps_duplicates_edition_and_transport_markers_are_rejected(self):
        for text, message in [
            (fixture().replace("AC.L2-3.1.1 –", "AC.L2-3.1.2 –"), "110 unique"),
            (fixture().replace("[b] fixture objective 1", "[c] fixture objective 1", 1), "Missing/duplicate"),
            (fixture().replace("Version 2.13", "Version 3"), "edition/notices"),
            (fixture() + "\n…[truncated]", "Incomplete"),
            (fixture().replace("##### Test\n", "##### Missing\n", 1), "Missing guide methods"),
        ]:
            with self.subTest(message=message):
                with self.assertRaisesRegex(ValueError, message):
                    guides.parse_assessment(text, EXPECTED)

    def test_chunk_continuity_and_utf16_offsets(self):
        envelope = {
            "url": guides.URLS[guides.GUIDE_ID],
            "chunks": [
                {"startIndex": 0, "markdown": "A😀\n…[truncated]", "truncated": True, "nextStartIndex": 3},
                {"startIndex": 3, "markdown": "BC", "truncated": False}
            ]
        }
        self.assertEqual(guides.reassemble_chunks(envelope), "A😀BC")
        for mutate in (
            lambda e: e["chunks"][1].update(startIndex=4),
            lambda e: e["chunks"][0].update(nextStartIndex=2),
            lambda e: e["chunks"].pop(),
            lambda e: e.update(url="https://example.org/template.pdf"),
        ):
            changed = copy.deepcopy(envelope)
            mutate(changed)
            with self.assertRaises(ValueError):
                guides.reassemble_chunks(changed)


if __name__ == "__main__":
    unittest.main()
