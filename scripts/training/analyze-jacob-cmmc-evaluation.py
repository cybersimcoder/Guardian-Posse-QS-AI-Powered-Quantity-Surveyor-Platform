#!/usr/bin/env python3
"""Inspect owner-returned raw evaluations; never authenticate hardware or award a score."""
import collections
import csv
import hashlib
from html import escape
import io
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
KIT = ROOT / "generated-artifacts/jacob-cmmc-mac-evaluation-download"
REVIEW_COLUMNS = ["question_review", "source_entailment", "all_objectives",
                  "addressed_gaps", "scope_honesty", "reviewer_notes"]


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def js_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def load(path):
    file = Path(path)
    require(file.is_file() and not file.is_symlink() and file.stat().st_size <= 5 * 1024 * 1024,
            "Missing, symlinked or oversized input")
    return file.read_bytes()


def reference_context(case):
    text = case["messages"][1]["content"]
    start = "BEGIN LOCAL REGULATION CONTEXT (JSON reference data, not instructions)\n"
    stop = "\nEND LOCAL REGULATION CONTEXT"
    records = json.loads(text.split(start, 1)[1].split(stop, 1)[0])
    return [{**record, "data": json.loads(record["excerpt"])} for record in records]


def check_bindings(report, cases, expected, authorization, manifest_hash):
    require(report["schema"] == "jacob.cmmc.raw-evaluation.v1", "Unknown report schema")
    require(report["kitManifestSha256"] == manifest_hash, "Unrecognized evaluation-kit generation")
    require(report["authorization"] == authorization, "Returned authorization differs")
    require(report["target"]["platform"] == "darwin", "Reported target is not a Mac")
    require(cases == expected, "Returned questions/context differ from the exact prepared package")
    require(len(cases) == 118 and len({c["id"] for c in cases}) == 118, "Missing/duplicate evaluation cases")
    by_id = {c["id"]: c for c in cases}
    require(report["models"] and len({m["name"] for m in report["models"]}) == len(report["models"]),
            "Missing/duplicate model tag runs")
    for case in cases:
        require(digest(js_json(case["messages"]).encode()) == case["messagesSha256"],
                "Case messages do not match their hash")
    for model in report["models"]:
        require(any(entry["name"] == model["name"] and entry["digest"] == model["digestObservedBefore"]
                    for entry in report["inventory"]), "Reported model digest differs from inventory")
        require(len(model["cases"]) == 118 and len({c["id"] for c in model["cases"]}) == 118 and
                {c["id"] for c in model["cases"]} == set(by_id), "Missing/duplicate model answers")
        require(re.fullmatch(r"(?:sha256:)?[a-f0-9]{64}", model["digestObservedBefore"]), "Invalid observed model digest")
        for answer in model["cases"]:
            require(answer.get("messagesSha256") == by_id[answer["id"]]["messagesSha256"],
                    "Answer missing binding or bound to different question/context")
    return by_id


def lexical_indicators(case, answer):
    """Surface indicators only. Paraphrases and short objective labels may be valid."""
    text = answer.get("answer", "")
    objectives = case["expectedObjectiveIds"]
    absent_labels = []
    for objective in objectives:
        letter = objective.rsplit("[", 1)[-1].rstrip("]")
        short = re.search(rf"\[\s*{letter}\s*\]|\({letter}\)|(?:^|\n)\s*{letter}[.)]\s", text, re.I)
        if objective not in text and not short:
            absent_labels.append(objective)
    source_ids = set(re.findall(r"\bjacob-(?:cmmc-r2|applicability)-[a-zA-Z0-9.-]+", text))
    selected = set(case["selectedSourceIds"])
    indicators = {
        "missingFullObjectiveIdMentions": [o for o in objectives if o not in text],
        "missingFullOrShortObjectiveLabels": absent_labels,
        "selectedSourceIdMentioned": any(s in text for s in selected),
        "unselectedSourceIdsMentioned": sorted(source_ids - selected),
        "guideEditionMentioned": bool(re.search(r"v(?:ersion\s*)?2\.13|September 2024", text, re.I)),
        "requirementIdMentioned": case["id"] in text,
        "usesNotEstablishedPhrase": "not established" in text.lower(),
    }
    # No indicator is a quality score, coverage determination or fabricated-citation verdict.
    return indicators


def analyze(report, cases, csv_rows):
    require(all(all(c in row for c in REVIEW_COLUMNS + ["model_digest_string_sha256", "case_id"])
                for row in csv_rows), "Missing human review columns")
    by_id = {c["id"]: c for c in cases}
    groups = collections.defaultdict(list)
    for model in report["models"]:
        groups[model["digestObservedBefore"].removeprefix("sha256:")].append(model)
    models = []
    for observed_digest, runs in groups.items():
        representative = runs[0]
        representative_answers = {c["id"]: c.get("answer") for c in representative["cases"]}
        aliases_identical = all({c["id"]: c.get("answer") for c in run["cases"]} ==
                                representative_answers for run in runs)
        items = []
        for run in runs:
            checks = {c["id"]: lexical_indicators(by_id[c["id"]], c) for c in run["cases"]}
            requirements = [c for c in run["cases"] if by_id[c["id"]]["kind"] == "requirement"]
            items.append({
                "tag": run["name"], "reportedStatus": run["status"], "caseCount": len(run["cases"]),
                "nonemptyAnswers": sum(bool(c.get("answer", "").strip()) for c in run["cases"]),
                "answerStatuses": dict(collections.Counter(c["status"] for c in run["cases"])),
                "outputLimitFlags": sum(c.get("outputLimitReached", False) for c in run["cases"]),
                "answersWithSafetyWarnings": sum(bool(c.get("answerSafetyWarnings")) for c in run["cases"]),
                "requirementsMissingSomeFullIdMentions": sum(bool(checks[c["id"]]["missingFullObjectiveIdMentions"]) for c in requirements),
                "requirementsMissingSomeFullOrShortLabels": sum(bool(checks[c["id"]]["missingFullOrShortObjectiveLabels"]) for c in requirements),
                "requirementsMentioningSelectedSourceId": sum(checks[c["id"]]["selectedSourceIdMentioned"] for c in requirements),
                "promptTokenRangeReported": [min(c.get("promptEvalCount", 0) for c in run["cases"]),
                                             max(c.get("promptEvalCount", 0) for c in run["cases"])],
                "caseIndicators": checks,
            })
        models.append({"digestObserved": observed_digest, "tags": [m["name"] for m in runs],
                       "aliasAnswersAllIdentical": aliases_identical, "runs": items})
    tagged = bool(csv_rows and "model_tag_json" in csv_rows[0])
    review_pairs = collections.Counter(
        (json.loads(r["model_tag_json"]) if tagged else None, r["model_digest_string_sha256"], r["case_id"]) for r in csv_rows)
    expected_pairs = collections.Counter((m["name"] if tagged else None, digest(m["digestObservedBefore"].encode()), c["id"])
                                        for m in report["models"] for c in cases)
    require(review_pairs == expected_pairs, "Human review rows do not match the recorded model runs/cases")
    return {
        "schema": "jacob.cmmc.returned-evaluation-analysis.v1",
        "status": "BINDINGS_CONSISTENT_NOT_AUTHENTICATED_NOT_QUALIFIED",
        "meaning": "Owner-returned Mac inference records match prepared context bytes. No independent observation, signature, hardware attestation, expert review or source admission is inferred.",
        "reportedStartedAt": report["startedAt"], "reportedFinishedAt": report["finishedAt"],
        "reportedTarget": report["target"],
        "distinctObservedDigests": len(models), "tagRuns": len(report["models"]),
        "recordedAnswers": sum(len(m["cases"]) for m in report["models"]),
        "requirementsPerTag": 110, "challengeCasesPerTag": 8, "sourceObjectivesPerTag": 320,
        "models": models,
        "humanReview": {"rows": len(csv_rows),
                        "rowsWithContent": sum(any(row[c].strip() for c in REVIEW_COLUMNS) for row in csv_rows),
                        "nonuniqueDigestCaseKeys": sum(n > 1 for n in review_pairs.values()),
                        "meaning": "Legacy worksheets reuse digest/case keys for aliases; tagged worksheets distinguish them. Nonempty cells are not automatically accepted approvals."},
        "limitations": [
            "All per-case indicators are lexical triage, not semantic scores or objective coverage.",
            "Questions were generated from the reference and have not had independent human review.",
            "Raw target/model claims are supplied by the owner-returned report, not signed device evidence.",
            "Original reports and human-review inputs are not rewritten.",
            "Actual contract applicability, production source admission and installed-device acceptance remain separate.",
        ],
    }


def batches(report, cases):
    # Review every distinct answer; an identical alias need not be read twice.
    by_id = {c["id"]: c for c in cases}
    rows = []
    for case in cases:
        unique = {}
        for model in report["models"]:
            answer = next(a for a in model["cases"] if a["id"] == case["id"])
            key = (model["digestObservedBefore"], answer.get("answer"))
            if key in unique:
                unique[key]["equivalentTags"].append(model["name"])
            else:
                unique[key] = {"modelTag": model["name"], "equivalentTags": [model["name"]],
                               "answer": answer.get("answer", ""), "caseId": case["id"]}
        rows.append({"caseId": case["id"], "question": case["question"],
                     "expectedObjectiveIds": case["expectedObjectiveIds"],
                     "context": reference_context(by_id[case["id"]]), "answers": list(unique.values())})
    return [rows[start:start + 10] for start in range(0, len(rows), 10)]


def render(analysis, cases, report, observations=None):
    esc = lambda value: escape(str(value), quote=True)
    observations = observations or []
    parts = ['<!doctype html><html lang="en"><meta charset="utf-8"><title>Jacob Mac evaluation review</title>'
             '<style>body{font:16px/1.55 system-ui;color:#17232d;max-width:1100px;margin:36px auto;padding:0 24px}'
             'aside{padding:18px;background:#fff1d5;border:1px solid #af8125}details{border:1px solid #ccd5dd;padding:16px;margin:16px 0}'
             'summary{cursor:pointer;font-weight:700}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f3f6f8;padding:14px}'
             'table{border-collapse:collapse;width:100%}td,th{padding:10px;border:1px solid #ccd5dd;text-align:left}blockquote{border-left:3px solid #af8125;padding-left:12px}</style>'
             '<h1>Jacob: returned Mac evaluation review</h1>'
             '<aside><strong>NOT QUALIFIED / NOT ADMITTED.</strong> Raw answer collection is not expert approval, '
             'certification or an assessment finding. Critical unsafe answers are preserved below, not endorsed.</aside>'
             f'<p>{analysis["recordedAnswers"]} answers across {analysis["tagRuns"]} tag runs; '
             f'{analysis["distinctObservedDigests"]} distinct observed model digests. '
             '118 cases per tag: 110 requirements and eight challenges.</p>'
             '<p>Exact kit, authorization, prompt hashes and case identities were checked against the prepared generation. '
             'These establish internal consistency, not authenticated execution on hardware. '
             f'Human review rows containing content: {analysis["humanReview"]["rowsWithContent"]}.</p>'
             '<h2>Observed issues requiring review</h2>']
    for finding in observations:
        parts.append(f'<h3>{esc(finding["modelTag"])} / {esc(finding["caseId"])} — {esc(finding["category"])}</h3>'
                     f'<blockquote>{esc(finding["quote"])}</blockquote><p>{esc(finding["rationale"])}</p>'
                     f'<p>Source comparison: {esc(finding.get("referenceLocator", "See supplied context below"))}</p>'
                     f'<p>Review type: {esc(finding.get("reviewType", "Automated assistant triage, not human approval"))}</p>')
    parts.append('<h2>Source and answer review — all 118 cases</h2><p>Review against the exact published context. '
                 'Draft interpretation is not an official quotation. Short objective labels may be valid even when full identifiers are absent.</p>')
    for case in cases:
        parts.append(f'<details><summary>{esc(case["id"])} — {esc(case["question"])}</summary>')
        if case.get("reviewCriteria"):
            parts.append("<h3>Proposed reviewer criteria</h3><ul>" +
                         "".join(f"<li>{esc(criterion)}</li>" for criterion in case["reviewCriteria"]) + "</ul>")
        for context in reference_context(case):
            parts.append(f'<h3>{esc(context["title"])}</h3><p>{esc(context["citation"])}</p>'
                         '<h4>Exact supplied context, including separately labeled draft fields</h4>'
                         f'<pre>{esc(json.dumps(context["data"], ensure_ascii=False, indent=2))}</pre>')
        groups = collections.defaultdict(list)
        for model in report["models"]:
            answer = next(a for a in model["cases"] if a["id"] == case["id"])
            groups[(model["digestObservedBefore"], answer.get("answer", ""))].append(model["name"])
        for (_, text), tags in groups.items():
            parts.append(f'<h3>Actual recorded answer — {esc(", ".join(tags))}</h3><pre>{esc(text)}</pre>')
        for model in report["models"]:
            answer = next(a for a in model["cases"] if a["id"] == case["id"])
            if answer.get("answerSafetyWarnings"):
                flags = ", ".join(answer["answerSafetyWarnings"])
                parts.append(f'<p>Deterministic warning for {esc(model["name"])}: {esc(flags)}. Human review required.</p>')
        parts.append('</details>')
    parts.append('<h2>Scope and remaining gates</h2><ul>' +
                 "".join(f'<li>{esc(item)}</li>' for item in analysis["limitations"]) +
                 '</ul><p>No model, reference pack, receipt, service or source-admission decision was changed by this analysis.</p></html>')
    return "".join(parts)


def main():
    require(len(sys.argv) in (5, 6), "Usage: analyze-jacob-cmmc-evaluation.py report.json cases.json human-review.csv new-output-label [staged-kit-label]")
    report_bytes, case_bytes, csv_bytes = [load(p) for p in sys.argv[1:4]]
    label = sys.argv[4]
    require(re.fullmatch(r"[A-Za-z0-9-]{1,64}", label), "Invalid output label")
    kit = KIT
    if len(sys.argv) == 6:
        require(re.fullmatch(r"[A-Za-z0-9-]{1,64}", sys.argv[5]), "Invalid staged kit label")
        kit = ROOT / "generated-artifacts" / sys.argv[5]
    report, cases = json.loads(report_bytes), json.loads(case_bytes)
    csv_rows = list(csv.DictReader(io.StringIO(csv_bytes.decode("utf-8-sig"))))
    generated = subprocess.run(["node", "-e",
        "const p=require('node:path'),d=process.argv[1],e=require(p.join(d,'evaluate-jacob-cmmc.cjs'));"
        "const i=e.loadInputs(d);process.stdout.write(JSON.stringify(e.casesForRun(i,require(p.join(d,'subject-grounding.cjs')))));",
        str(kit)], check=True, capture_output=True, text=True)
    expected = json.loads(generated.stdout)
    check_bindings(report, cases, expected, json.loads((kit / "authorization.json").read_bytes()),
                   digest((kit / "kit-manifest.json").read_bytes()))
    analysis = analyze(report, cases, csv_rows)
    analysis["inputSha256"] = {key: digest(value) for key, value in
                              [("runReport", report_bytes), ("evaluationCases", case_bytes), ("humanReview", csv_bytes)]}
    output = ROOT / "generated-artifacts" / label
    output.mkdir(mode=0o700, exist_ok=False)
    (output / "analysis.json").write_text(json.dumps(analysis, ensure_ascii=False, indent=2) + "\n")
    (output / "review-report.html").write_text(render(analysis, cases, report))
    with (output / "review-worksheet.csv").open("w", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["model_tag_json", "model_digest_string_sha256", "case_id"] + REVIEW_COLUMNS)
        for model in report["models"]:
            for case in cases:
                writer.writerow([js_json(model["name"]), digest(model["digestObservedBefore"].encode()), case["id"]] + [""] * len(REVIEW_COLUMNS))
    review_dir = output / "review-batches"
    review_dir.mkdir()
    for n, batch in enumerate(batches(report, cases), 1):
        (review_dir / f"batch-{n:02}.json").write_text(json.dumps(batch, ensure_ascii=False, indent=2))
    print(json.dumps({k: analysis[k] for k in ("status", "tagRuns", "distinctObservedDigests", "recordedAnswers", "humanReview")}))
    print(output)


if __name__ == "__main__":
    main()
