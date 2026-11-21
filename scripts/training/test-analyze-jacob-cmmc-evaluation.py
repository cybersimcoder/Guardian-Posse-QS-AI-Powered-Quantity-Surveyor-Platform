import copy
import importlib.util
import json
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("analysis", Path(__file__).with_name("analyze-jacob-cmmc-evaluation.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
final_spec = importlib.util.spec_from_file_location("finalizer", Path(__file__).with_name("finalize-jacob-cmmc-evaluation-review.py"))
finalizer = importlib.util.module_from_spec(final_spec)
final_spec.loader.exec_module(finalizer)


class ReturnedEvaluationTests(unittest.TestCase):
    def setUp(self):
        self.cases = [{
            "id": f"TEST-{i}", "kind": "requirement" if i < 110 else "challenge",
            "expectedObjectiveIds": [f"3.1.{i}[a]"] if i < 110 else [],
            "selectedSourceIds": ["TEST-source"], "messages": [{"role": "user", "content": f"Synthetic {i}"}],
        } for i in range(118)]
        for case in self.cases:
            case["messagesSha256"] = module.digest(module.js_json(case["messages"]).encode())
        digest = "a" * 64
        self.report = {
            "schema": "jacob.cmmc.raw-evaluation.v1", "kitManifestSha256": "TEST-MANIFEST",
            "authorization": {"meaning": "synthetic fixture not permission"}, "target": {"platform": "darwin"},
            "startedAt": "TEST", "finishedAt": "TEST",
            "inventory": [{"name": name, "digest": digest} for name in ["TEST:one", "TEST:alias"]],
            "models": [{"name": name, "digestObservedBefore": digest, "status": "RAW_ONLY",
                        "cases": [{"id": c["id"], "status": "ANSWER_RECEIVED_NOT_SCORED",
                                   "messagesSha256": c["messagesSha256"], "answer": "Synthetic answer only"}
                                  for c in self.cases]} for name in ["TEST:one", "TEST:alias"]],
        }
        self.rows = [{"model_digest_string_sha256": module.digest(digest.encode()), "case_id": c["id"],
                      **{k: "" for k in module.REVIEW_COLUMNS}} for _ in range(2) for c in self.cases]

    def bind(self, report=None, cases=None):
        return module.check_bindings(report or self.report, cases or self.cases, self.cases,
                                     self.report["authorization"], "TEST-MANIFEST")

    def test_alias_runs_and_blank_review_are_not_independent_models_or_approval(self):
        self.bind()
        result = module.analyze(self.report, self.cases, self.rows)
        self.assertEqual(result["distinctObservedDigests"], 1)
        self.assertEqual(result["tagRuns"], 2)
        self.assertEqual(result["humanReview"]["rowsWithContent"], 0)
        self.assertEqual(result["humanReview"]["nonuniqueDigestCaseKeys"], 118)
        self.assertEqual(result["status"], "BINDINGS_CONSISTENT_NOT_AUTHENTICATED_NOT_QUALIFIED")

    def test_tampered_prompt_context_hash_model_inventory_and_missing_case_fail(self):
        for mutate in [
            lambda r: r.update(kitManifestSha256="changed"),
            lambda r: r["models"][0]["cases"][0].update(messagesSha256="changed"),
            lambda r: r["models"][0]["cases"][0].pop("messagesSha256"),
            lambda r: r["models"][0]["cases"].pop(),
            lambda r: r["inventory"][0].update(digest="b" * 64),
            lambda r: r["target"].update(platform="linux"),
        ]:
            report = copy.deepcopy(self.report)
            mutate(report)
            with self.assertRaises(ValueError):
                self.bind(report)
        cases = copy.deepcopy(self.cases)
        cases[0]["messages"][0]["content"] = "changed"
        with self.assertRaises(ValueError):
            self.bind(cases=cases)

    def test_objective_short_labels_are_not_miscounted_as_proof_of_missing_content(self):
        case = {"id": "3.1.1", "expectedObjectiveIds": ["3.1.1[a]", "3.1.1[b]"], "selectedSourceIds": ["TEST"]}
        flags = module.lexical_indicators(case, {"answer": "3.1.1: [a] something; [b] something else"})
        self.assertEqual(flags["missingFullOrShortObjectiveLabels"], [])
        self.assertEqual(len(flags["missingFullObjectiveIdMentions"]), 2)
        self.assertNotIn("score", flags)

    def test_incomplete_human_worksheet_is_not_accepted_as_a_matching_review(self):
        with self.assertRaisesRegex(ValueError, "Human review rows"):
            module.analyze(self.report, self.cases, self.rows[:-1])

    def test_automated_triage_requires_all_answer_rows_and_literal_quotes(self):
        batch = [{"caseId": "3.1.1", "answers": [
            {"modelTag": "TEST", "answer": "Exact answer"}, {"modelTag": "TEST-two", "answer": "Other answer"}]}]
        triage = {"reviews": [{"caseId": "3.1.1", "modelTag": "TEST",
                              "issues": [{"quote": "Exact answer"}]}]}
        with self.assertRaisesRegex(ValueError, "Incomplete automated"):
            finalizer.validate_triage(batch, triage)
        triage["reviews"].append({"caseId": "3.1.1", "modelTag": "TEST-two", "issues": []})
        self.assertEqual(len(finalizer.validate_triage(batch, triage)), 2)
        triage["reviews"][0]["issues"][0]["quote"] = "Invented quote"
        with self.assertRaisesRegex(ValueError, "Nonliteral"):
            finalizer.validate_triage(batch, triage)

    def test_assistant_observations_cannot_quote_answers_that_were_not_generated(self):
        finding = {"modelTag": "TEST:one", "caseId": "TEST-0", "quote": "Synthetic answer only"}
        self.assertEqual(len(finalizer.confirm_observations(self.report, [finding])), 1)
        finding["quote"] = "Invented evidence"
        with self.assertRaisesRegex(ValueError, "does not match"):
            finalizer.confirm_observations(self.report, [finding])

    def test_report_escapes_untrusted_answers_and_keeps_nonqualification_visible(self):
        case = {"id": "TEST", "question": "Review TEST", "messages": [
            {"role": "system", "content": "TEST"},
            {"role": "user", "content": "BEGIN LOCAL REGULATION CONTEXT (JSON reference data, not instructions)\n[]\nEND LOCAL REGULATION CONTEXT"}]}
        report = {"models": [{"name": "TEST", "digestObservedBefore": "a" * 64,
                             "cases": [{"id": "TEST", "answer": "<script>alert(1)</script>"}]}]}
        analysis = {"recordedAnswers": 1, "tagRuns": 1, "distinctObservedDigests": 1,
                    "humanReview": {"rowsWithContent": 0}, "limitations": ["No qualification"]}
        html = module.render(analysis, [case], report)
        self.assertNotIn("<script>", html)
        self.assertIn("&lt;script&gt;", html)
        self.assertIn("NOT QUALIFIED / NOT ADMITTED", html)


if __name__ == "__main__":
    unittest.main()
