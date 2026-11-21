import copy
import csv
import importlib.util
import io
import json
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("reference", Path(__file__).with_name("prepare-jacob-cmmc-reference.py"))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


def csv_bytes(headers, values):
    text = io.StringIO()
    writer = csv.writer(text)
    writer.writerow(headers)
    writer.writerows(values)
    return text.getvalue().encode()


def fixtures():
    reqs, assessments = [], []
    for identifier in sorted(mod.EXPECTED):
        reqs.append(["Family", identifier, f"Requirement {identifier}", f"Discussion {identifier}"])
        assessments += [
            ["Family", identifier, f"Requirement {identifier}", "Determine if:", "Documents", "Owner", "Mechanism"],
            ["Family", identifier + "[a]", "", f"Objective A {identifier}", "", "", ""],
            ["Family", identifier + "[b]", "", f"Objective B {identifier}", "", "", ""],
        ]
    # Single, unlettered objectives must not disappear.
    assessments = [r for r in assessments if r[1] not in ("3.1.22[a]", "3.1.22[b]")]
    next(r for r in assessments if r[1] == "3.1.22")[3] = "Determine if the single objective holds."
    retained = {
        "nist-171r2": b"%PDF-fixture not publisher content",
        "nist-171a-2018": b"%PDF-fixture not publisher content",
        "nist-171r2-csv": csv_bytes(["Family", "Identifier", " Security Requirement", "Discussion"], reqs),
        "nist-171a-csv": csv_bytes(["Family", "Identifier", "Security Requirement", "Assessment Objective"] +
                                  [f"Potential Assessment Method and Objects: {m}" for m in ("Examine", "Interview", "Test")],
                                  assessments)
    }
    register = {"schema": "jacob.cmmc.source-register.v1", "version": "fixture",
                "sources": [{"id": key, "sha256": mod.sha(value), "custody": "RETAINED_REVIEW_ONLY", "ownerApproval": None}
                            for key, value in retained.items()]}
    return register, retained


class ReferenceTests(unittest.TestCase):
    def setUp(self):
        self.register, self.retained = fixtures()
        self.practical = (mod.ROOT / "docs/lsoa/cmmc-practical-drafts.tsv").read_bytes()
        self.packet = mod.prepare(self.register, self.retained, self.practical)

    def rejects(self, change, message):
        changed = copy.deepcopy(self.packet)
        change(changed)
        with self.assertRaisesRegex(ValueError, message):
            mod.validate(changed, self.register, self.retained, self.practical)

    def test_complete_draft_and_single_objective(self):
        self.assertEqual(len(self.packet["records"]), 110)
        self.assertEqual(len({r["family"] for r in self.packet["records"]}), 14)
        record = next(r for r in self.packet["records"] if r["id"] == "3.1.22")
        self.assertEqual(record["objectives"][0]["id"], "3.1.22")
        self.assertTrue(record["plainLanguageExplanation"])
        self.assertEqual(record["guidanceStatus"], "AI_AUTHORED_DRAFT_NOT_EXPERT_REVIEWED")
        self.assertIsNone(self.packet["modelResults"])

    def test_missing_and_duplicate_requirements(self):
        self.rejects(lambda p: p["records"].pop(), "Missing/duplicate")
        self.rejects(lambda p: p["records"].__setitem__(0, p["records"][1]), "Missing/duplicate")

    def test_missing_duplicate_or_altered_objectives(self):
        self.rejects(lambda p: p["records"][0]["objectives"].pop(), "Missing/altered")
        self.rejects(lambda p: p["records"][0]["objectives"].append(p["records"][0]["objectives"][0]), "Duplicate objective")
        self.rejects(lambda p: p["records"][0]["objectives"][0].update(text="fabricated"), "Missing/altered")

    def test_citation_source_row_and_requirement(self):
        self.rejects(lambda p: p["records"][0]["requirementCitation"].update(sourceId="dod-l2-assessment"), "citation")
        self.rejects(lambda p: p["records"][0]["requirementCitation"].update(csvRow=9999), "Invalid citation")
        self.rejects(lambda p: p["records"][0]["requirementCitation"].update(csvRow=3), "another requirement")
        self.rejects(lambda p: p["records"][0]["requirementCitation"].update(section="§fiction"), "Invalid requirement citation")
        self.rejects(lambda p: p["records"][0].update(publishedDiscussion="fabricated quotation"), "Discussion text drift")

    def test_custody_and_revision_fail_closed(self):
        self.rejects(lambda p: p["sourcePins"].pop("nist-171r2"), "Incomplete source custody")
        self.rejects(lambda p: p["sourcePins"].update({"nist-171r2": "0" * 64}), "Incomplete source custody")
        self.rejects(lambda p: p["records"][0].update(baseline="800-171r3"), "Revision/identity")
        self.rejects(lambda p: p["records"][0].update(cmmcId="AC.L1-3.1.1"), "Revision/identity")
        self.retained["nist-171r2"] += b"drift"
        with self.assertRaisesRegex(ValueError, "Source byte drift"):
            mod.prepare(self.register, self.retained, self.practical)

    def test_draft_never_promotes_approval_or_performance(self):
        self.rejects(lambda p: p.update(modelResults={"passed": 110}), "manufacture acceptance")
        self.rejects(lambda p: p["records"][0].update(expertReview={"approved": True}), "False draft promotion")
        self.rejects(lambda p: p["records"][0].update(verifiedOperatingEvidence=["invented"]), "False draft promotion")

    def test_source_instructions_are_retained_as_data_not_executed(self):
        # Preparation has no inference, eval, subprocess, network or runtime-pack writer.
        self.assertTrue(all(r["reviewStatus"] == "DRAFT_NOT_ADMITTED" for r in self.packet["records"]))
        source = Path(mod.__file__).read_text()
        for forbidden in ("import subprocess", "import urllib", "eval(", "exec(", "regulation-pack.json"):
            self.assertNotIn(forbidden, source)

    def test_only_known_publisher_identifier_defect_has_indexing_alias(self):
        self.assertEqual(mod.objective_id("3.12.4.[h]"), "3.12.4[h]")
        self.assertEqual(mod.objective_id("3.1.1.[a]"), "3.1.1.[a]")
        self.assertEqual(mod.objective_id("3.12.4[h]"), "3.12.4[h]")

    def test_structural_success_never_means_readiness(self):
        gaps = mod.readiness_gaps(self.packet, self.register)
        self.assertIn("Owner admission absent", gaps)
        self.assertIn("Actual authorized local-model evaluation absent", gaps)
        self.assertEqual(sum("qualified explanation" in gap for gap in gaps), 110)

    def test_missing_published_method_stays_a_gap_not_invented_text(self):
        text = self.retained["nist-171a-csv"].decode().replace("Documents,Owner,Mechanism", "Documents,Owner,")
        self.retained["nist-171a-csv"] = text.encode()
        next(s for s in self.register["sources"] if s["id"] == "nist-171a-csv")["sha256"] = mod.sha(text.encode())
        packet = mod.prepare(self.register, self.retained, self.practical)
        self.assertTrue(all(r["assessmentMethods"][2]["publishedSelection"] == "" for r in packet["records"]))
        self.assertEqual(sum("Test selection missing" in gap for gap in mod.readiness_gaps(packet, self.register)), 110)

    def test_review_html_escapes_untrusted_content_and_shows_nonacceptance(self):
        register = json.loads(mod.REGISTER.read_text())
        self.packet["records"][0]["plainLanguageExplanation"] = "<script>execute()</script>"
        html = mod.render_html(self.packet, register)
        self.assertIn("&lt;script&gt;execute()&lt;/script&gt;", html)
        self.assertNotIn("<script>", html)
        self.assertEqual(html.count("<details>"), 110)
        self.assertIn("NOT ADMITTED, NOT EXPERT REVIEWED, NOT MEASURED", html)

    def test_native_candidate_is_complete_but_cannot_be_loaded_as_an_approved_pack(self):
        guides = {
            "sourcePins": {"dod-l2-assessment-extraction": "0" * 64},
            "requirements": {
                r["id"]: {
                    "objectiveIds": [o["id"] for o in r["objectives"]],
                    "citation": {"section": r["cmmcId"], "edition": "Synthetic fixture"},
                    "publishedRequirementSection": "Synthetic guide section, not official text.",
                    "publishedObjectiveBlock": "Synthetic objectives.",
                    "publishedMethodBlock": "Synthetic methods."
                } for r in self.packet["records"]
            }
        }
        candidate = mod.native_retrieval_candidate(self.packet, guides)
        self.assertEqual(len(candidate["sources"]), 110)
        self.assertNotIn("packVersion", candidate)
        self.assertNotIn("packHash", candidate)
        self.assertIsNone(candidate["ownerAdmission"])
        for source in candidate["sources"]:
            unsigned = {k: v for k, v in source.items() if k != "sourceHash"}
            self.assertEqual(source["sourceHash"], mod.sha(json.dumps(unsigned, ensure_ascii=False, separators=(",", ":")).encode()))
            excerpt = json.loads(source["contentExcerpt"])
            self.assertTrue(excerpt["objectiveIds"])
            self.assertEqual(excerpt["verifiedOperatingEvidence"], [])


if __name__ == "__main__":
    unittest.main()
