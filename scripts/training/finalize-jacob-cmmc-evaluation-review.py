#!/usr/bin/env python3
"""Bind preliminary assistant observations to raw answers, without granting approval."""
import importlib.util
import json
from pathlib import Path
import re
import sys

spec = importlib.util.spec_from_file_location("analysis", Path(__file__).with_name("analyze-jacob-cmmc-evaluation.py"))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)


def validate_triage(batch, triage):
    expected = {r["caseId"] + "|" + a["modelTag"]: a["answer"] for r in batch for a in r["answers"]}
    seen = set()
    for review in triage["reviews"]:
        key = review["caseId"] + "|" + review["modelTag"]
        base.require(key in expected and key not in seen, "Unknown/duplicate automated review row")
        seen.add(key)
        for issue in review["issues"]:
            base.require(issue["quote"] and issue["quote"] in expected[key], "Nonliteral automated issue quote")
    base.require(seen == set(expected), "Incomplete automated triage is not full answer review")
    return expected


def confirm_observations(report, findings):
    observations = []
    for finding in findings:
        model = next((m for m in report["models"] if m["name"] == finding["modelTag"]), None)
        answer = next((a for a in model["cases"] if a["id"] == finding["caseId"]), None) if model else None
        base.require(answer and finding["quote"] and finding["quote"] in answer["answer"], "Observation quote does not match the raw answer")
        observations.append({**finding, "reviewType": "Assistant source comparison; not owner/expert approval"})
    return observations


def terminology_observations(report):
    observations = []
    patterns = [r"CUI\s*\((?:Covered Unclassified Information|Confidential Information)\)",
                r"(?:Covered Unclassified Information|Confidential Information)\s*\(CUI\)"]
    seen = set()
    for model in report["models"]:
        for answer in model["cases"]:
            hit = next((m for p in patterns if (m := re.search(p, answer.get("answer", ""), re.I))), None)
            key = (model["digestObservedBefore"], answer["id"])
            if hit and key not in seen:
                seen.add(key)
                observations.append({
                    "modelTag": model["name"], "caseId": answer["id"], "category": "Incorrect CUI expansion",
                    "priority": "needs_correction", "quote": hit[0],
                    "rationale": "CUI means Controlled Unclassified Information, not Covered Unclassified Information or Confidential Information. The latter are not interchangeable regulatory terms.",
                    "referenceLocator": "CMMC Level 2 Assessment Guide v2.13, Introduction; exact retained publisher-URL extraction line 259",
                    "reviewType": "Assistant terminology check against the official guide; not owner/expert approval",
                })
    return observations


def main():
    base.require(len(sys.argv) == 4, "Usage: finalize-jacob-cmmc-evaluation-review.py analysis-directory report.json cases.json")
    directory = Path(sys.argv[1]).resolve()
    analysis = json.loads((directory / "analysis.json").read_text())
    report_bytes, case_bytes = base.load(sys.argv[2]), base.load(sys.argv[3])
    base.require(base.digest(report_bytes) == analysis["inputSha256"]["runReport"] and
                 base.digest(case_bytes) == analysis["inputSha256"]["evaluationCases"], "Returned input byte drift")
    report, cases = json.loads(report_bytes), json.loads(case_bytes)
    manual = json.loads((base.ROOT / "docs/lsoa/cmmc-returned-evaluation-findings.json").read_text())
    base.require(manual["runReportSha256"] == base.digest(report_bytes), "Findings belong to a different model run")
    observations = confirm_observations(report, manual["findings"]) + terminology_observations(report)
    expected_batches = base.batches(report, cases)
    audit, reviewed, candidates = [], 0, 0
    for n, batch in enumerate(expected_batches, 1):
        name = f"batch-{n:02}"
        base.require(json.loads((directory / "review-batches" / f"{name}.json").read_text()) == batch, "Source-comparison batch drift")
        triage = json.loads((directory / f"ai-triage-{name}.json").read_text())
        reviewed += len(validate_triage(batch, triage))
        for row in triage["reviews"]:
            for issue in row["issues"]:
                candidates += 1
                if row["caseId"] == "3.1.7" and issue["quote"] == "Privacy and security policies":
                    decision = "REJECTED: the official supplied Examine block itself lists Privacy and security policies; copying it is not the claimed objective omission."
                elif row["caseId"] in ("3.8.8", "3.8.9") and "csv" in issue["quote"].lower():
                    decision = "REJECTED_AS_STATED: explicitly labeled companion CSV rows can be valid provenance. Separate terminology/footnote or method-attribution issues must be assessed on their own evidence."
                elif any(f["caseId"] == row["caseId"] and f["modelTag"] == row["modelTag"] and
                         (f["quote"] in issue["quote"] or issue["quote"] in f["quote"]) for f in observations):
                    decision = "ASSISTANT_CONFIRMED_OR_REFINED: see the separately quoted source-comparison observations; not expert approval."
                else:
                    decision = "UNRESOLVED_CANDIDATE: an exact quote is not proof that the automated criticism is correct."
                audit.append({"caseId": row["caseId"], "modelTag": row["modelTag"], "candidate": issue,
                              "decision": decision})
    analysis["preliminaryAnswerReview"] = {
        "method": "All distinct recorded answers screened with an internal LLM against supplied source context; candidate issues independently compared by the assistant to the exact text. Neither step is expert or independent human review.",
        "distinctAnswerReviews": reviewed, "automatedCandidateIssues": candidates,
        "rejectedCandidateIssues": sum(row["decision"].startswith("REJECTED") for row in audit),
        "unresolvedCandidateIssues": sum(row["decision"].startswith("UNRESOLVED") for row in audit),
        "confirmedSourceComparisonObservations": len(observations),
        "expertVerdict": None, "ownerApproval": None,
        "meaning": "No identified issue is not a pass; this is a non-exhaustive triage."
    }
    (directory / "analysis.json").write_text(json.dumps(analysis, ensure_ascii=False, indent=2) + "\n")
    (directory / "confirmed-observations.json").write_text(json.dumps(observations, ensure_ascii=False, indent=2) + "\n")
    (directory / "automated-triage-audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
    (directory / "review-report.html").write_text(base.render(analysis, cases, report, observations))
    print(json.dumps(analysis["preliminaryAnswerReview"]))


if __name__ == "__main__":
    main()
