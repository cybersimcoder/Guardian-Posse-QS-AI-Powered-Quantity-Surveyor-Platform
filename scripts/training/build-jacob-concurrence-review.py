#!/usr/bin/env python3
"""Prepare a source-versus-answer review copy, without updating governance."""
import csv
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import re
import runpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = runpy.run_path(str(HERE / "analyze-jacob-cmmc-evaluation.py"))


def compare(report_bytes, cases, rows, findings, bound_hash):
    assert sha256(report_bytes).hexdigest() == bound_hash, "Wrong first-run report"
    report = json.loads(report_bytes)
    indexed = {(model["name"], case["id"]): case for model in report["models"] for case in model["cases"]}
    source = {case["id"]: case for case in cases}
    assert len(rows) == len(indexed) == 354
    assert {(row["model_tag"], row["case_id"]) for row in rows} == indexed.keys()
    observations = {}
    for issue in findings:
        key = (issue["modelTag"], issue["caseId"])
        assert issue["quote"] and issue["quote"] in indexed[key]["answer"], "Finding not in original answer"
        observations.setdefault(key, []).append(issue)
    for index, row in enumerate(rows, 1):
        tag, cid = row["model_tag"], row["case_id"]
        answer = indexed[tag, cid]
        assert sha256(answer["answer"].encode()).hexdigest() == row["assistant_answer_sha256"]
        assert answer["messagesSha256"] == source[cid]["messagesSha256"]
        assert answer["messagesSha256"] == sha256(BASE["js_json"](source[cid]["messages"]).encode()).hexdigest()
        alias = "llama3.1:8b" if tag == "llama3.1:latest" else tag
        assert answer["answer"] == indexed[alias, cid]["answer"]
        issues = observations.get((alias, cid), [])
        context = BASE["reference_context"](source[cid])
        assert len(context) == 1
        record = context[0]["data"]
        excerpts = {
            k: record[k] for k in ("publishedSupportingExcerpt", "requirement", "officialGuideObjectiveText",
                                   "officialGuideMethodText") if k in record
        }
        yield {
            "key": f"row-{index:03}", "row": row, "answer": answer["answer"],
            "promptHash": answer["messagesSha256"], "question": source[cid]["question"],
            "issues": issues, "excerpts": excerpts, "citation": context[0]["citation"],
        }


def render(items, report_hash):
    e = escape
    parts = [
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
        '<title>Jacob: original answers and review findings</title>',
        '<style>body{font:16px/1.55 system-ui;max-width:76rem;margin:2rem auto;padding:0 1.1rem;color:#182839}'
        'aside,details{border:1px solid #bacbd1;padding:.75rem 1rem;margin:.8rem 0}aside{background:#f2f7f7}'
        'summary{cursor:pointer;font-weight:bold}code,pre{overflow-wrap:anywhere}pre,blockquote{white-space:pre-wrap;'
        'background:#f2f5f6;padding:.6rem;margin:.5rem 0}a{color:#07536c}'
        '.compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}'
        '@media(max-width:760px){.compare{display:block}}</style>',
        '<h1>Jacob: What was wrong with the original answer?</h1>',
        '<aside><strong>First Mac run only · Review copy · Not an assessment finding</strong>'
        '<p>The answer shown is the original recorded text, not a rewrite. Use the same row key in the worksheet. '
        'Concur only with a specific recommendation you agree with. An open item is neither a confirmed error nor a pass.</p>'
        f'<p>Original run report SHA-256: <code>{e(report_hash)}</code>. These hashes match file contents, not a signed claim of execution.</p></aside>',
        '<h2>Start with source-checked findings</h2><ul>',
    ]
    for item in sorted(items, key=lambda i: not any(x["priority"] == "qualification_blocker" for x in i["issues"])):
        if item["issues"] and item["row"]["model_tag"] != "llama3.1:latest":
            row = item["row"]
            cats = "; ".join(i["category"] for i in item["issues"])
            parts.append(f'<li><a href="#{item["key"]}">{e(item["key"])} · {e(row["model_tag"])} · {e(row["case_id"])}</a> — {e(cats)}</li>')
    parts.append('</ul><h2>All worksheet rows</h2>')
    for item in items:
        r = item["row"]
        state = "Specific finding below" if item["issues"] else "No source-checked finding recorded"
        parts.append(f'<section><details><summary id="{item["key"]}">{item["key"]} · {e(r["model_tag"])} · '
                     f'{e(r["case_id"])} — {state}</summary><p><strong>Original question:</strong> {e(item["question"])}</p>')
        for issue in item["issues"]:
            parts.append(f'<h3>{e(issue["category"])}</h3><blockquote>{e(issue["quote"])}</blockquote>'
                         f'<p>{e(issue["rationale"])}</p><p><strong>Locator:</strong> {e(issue["referenceLocator"])}</p>')
        parts.append(f'<p><strong>Proposed review action:</strong> {e(r["assistant_reasoning"])}</p>'
                     '<div class="compare"><div><h3>Original recorded answer</h3>'
                     f'<pre>{e(item["answer"])}</pre></div><div><h3>Published text supplied to Jacob</h3>'
                     f'<p>{e(item["citation"])}</p>')
        for key, label in (("publishedSupportingExcerpt", "Selected published passage"), ("requirement", "Requirement text"),
                           ("officialGuideObjectiveText", "Guide objectives"), ("officialGuideMethodText", "Guide methods")):
            if key in item["excerpts"]:
                parts.append(f'<h4>{label}</h4><pre>{e(item["excerpts"][key])}</pre>')
        parts.append(f'</div></div><p>Answer SHA-256: <code>{e(r["assistant_answer_sha256"])}</code><br>'
                     f'Prompt SHA-256: <code>{e(item["promptHash"])}</code></p></details></section>')
    return "".join(parts) + "</html>"


def main():
    assets = ROOT / "attached_assets"
    generated = ROOT / "generated-artifacts"
    run = (assets / "run-report_1795057320159.json").read_bytes()
    cases = json.loads((assets / "evaluation-cases_1795057320159.json").read_bytes())
    with (generated / "jacob-first-run-review-for-concurrence/jacob-first-mac-review-annotated.csv").open(
            encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        rows = list(reader)
        headers = reader.fieldnames
    findings = json.loads((generated / "jacob-returned-evaluation-review-20261119/confirmed-observations.json").read_bytes())
    bound = json.loads((ROOT / "docs/lsoa/cmmc-returned-evaluation-findings.json").read_bytes())["runReportSha256"]
    items = list(compare(run, cases, rows, findings, bound))
    assert all(re.fullmatch("[0-9a-f]{64}", i["promptHash"]) for i in items)
    dest = generated / "jacob-concurrence-source-comparison"
    dest.mkdir(mode=0o700, exist_ok=False)
    (dest / "original-answer-comparison.html").write_text(render(items, bound), encoding="utf-8")
    with (dest / "concurrence-worksheet.csv").open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, ["comparison_row", "specific_findings", *headers])
        writer.writeheader()
        for i in items:
            writer.writerow({"comparison_row": i["key"], "specific_findings":
                             "; ".join(f["category"] for f in i["issues"]) or "No source-checked finding recorded",
                             **i["row"]})
    print(f"{len(items)} original answer rows, {sum(bool(i['issues']) for i in items)} with source-checked findings.")


if __name__ == "__main__":
    main()
