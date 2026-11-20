#!/usr/bin/env python3
"""Build a read-only, digest-bound review aid. No model or runtime pack is used."""
import argparse
import csv
import hashlib
import html
import io
import json
from pathlib import Path
import re

from jacob_cmmc_applicability import prepare_applicability, require

ROOT = Path(__file__).resolve().parents[2]
STATUS = "DRAFT_NOT_ADMITTED_NOT_EXPERT_REVIEWED"
EXPECTED = {
    "level-2-baseline": ("cfr-170-14", 1),
    "iot-level-2-scope": ("cfr-170-19", 7),
    "dfars-7012-contract": ("dfars-7012", 6),
    "assessment-authority": ("cfr-170-24", 4),
    "inherited-evidence": ("cfr-170-24", 1),
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def excerpts(text, source_id, prefixes):
    lines = text.splitlines()
    locations = []
    for prefix in prefixes:
        require(isinstance(prefix, str) and prefix.strip(), "Empty excerpt selector")
        # 170.19 repeats Specialized Asset rows for different levels.
        # Do not use a matching row outside the Level 2 subsection.
        candidates = [i for i, line in enumerate(lines) if line.startswith(prefix)]
        if source_id == "cfr-170-19":
            first = next((i for i, line in enumerate(lines) if line.startswith("(c) _CMMC Level 2 Scoping._")), -1)
            last = next((i for i, line in enumerate(lines) if line.startswith("Table 3 to ") and "(c)(1)" in line), -1)
            require(0 <= first < last, "Level 2 scoping table boundary not established")
            candidates = [i for i in candidates if first <= i < last]
        require(len(candidates) == 1, "Missing or ambiguous published excerpt")
        locations.append(candidates[0])
    require(locations == sorted(set(locations)), "Duplicate or out-of-order published excerpts")
    return [{"retainedLine": i + 1, "text": lines[i]} for i in locations]


def prepare(register_bytes, authorized_sha, draft_bytes, retained):
    require(sha(register_bytes) == authorized_sha, "Applicability source register is not the pinned generation")
    manifest = prepare_applicability(json.loads(register_bytes), retained)
    draft = json.loads(draft_bytes)
    require(set(draft) == {"schema", "status", "cards"} and
            draft["schema"] == "jacob.cmmc.applicability-answer-drafts.v1" and
            draft["status"] == STATUS, "Invalid draft or unverified approval")
    require(len(draft["cards"]) == len(EXPECTED) and {c["id"] for c in draft["cards"]} == set(EXPECTED),
            "Incomplete or duplicate answer cards")
    sources = {s["id"]: s for s in manifest["sources"]}
    cards = []
    for card in draft["cards"]:
        require(set(card) == {"id", "question", "answer", "nextStep", "evidence"} and
                all(isinstance(card[k], str) and card[k].strip() for k in ("question", "answer", "nextStep")) and
                len(card["evidence"]) == 1, "Invalid answer card")
        evidence = card["evidence"][0]
        source_id, count = EXPECTED[card["id"]]
        require(set(evidence) == {"sourceId", "locator", "prefixes"} and evidence["sourceId"] == source_id and
                isinstance(evidence["locator"], str) and evidence["locator"].strip() and len(evidence["prefixes"]) == count,
                "Missing expected source citation or excerpt selector")
        source = sources[source_id]
        raw = (retained / source["file"]).read_bytes()
        require(sha(raw) == source["sha256"], "Source bytes changed during preparation")
        selected = excerpts(raw.decode("utf-8"), source_id, evidence["prefixes"])
        record = {
            "id": card["id"], "question": card["question"], "draftAnswer": card["answer"],
            "suggestedNextStep": card["nextStep"], "locator": evidence["locator"],
            "publishedExcerpts": selected, "source": source, "expertReview": None, "ownerAdmission": None,
        }
        record["reviewRecordSha256"] = sha(json.dumps(record, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode())
        cards.append(record)
    return {
        "schema": "jacob.cmmc.applicability-answer-review.v1",
        "status": STATUS,
        "sourceRegisterSha256": authorized_sha,
        "draftSha256": sha(draft_bytes),
        "modelUsed": False,
        "cards": cards,
    }


def render(packet):
    e = html.escape
    content = [
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
        '<title>Jacob | CMMC applicability answer review</title>',
        '<style>body{font:16px/1.6 system-ui;color:#172a32;max-width:66rem;margin:2rem auto;padding:0 1.3rem}'
        'aside,section{border:1px solid #bad1d5;padding:1rem 1.3rem;margin:1.2rem 0;border-radius:.4rem}'
        'aside{background:#f1f7f8}a{color:#00556c}pre{background:#f4f5f5;padding:.7rem;white-space:pre-wrap;overflow-wrap:anywhere}'
        'summary{cursor:pointer}code{overflow-wrap:anywhere}</style>',
        '<h1>Jacob: CMMC applicability answer review</h1>',
        '<aside><strong>Draft · Not admitted · Human review pending</strong><br>'
        'These five answers are written in advance, not model-generated. They do not classify your system, '
        'interpret an actual contract, or establish assessment findings. No case data is collected. '
        'The extracts are from retained publisher-URL text; recheck current authoritative text before relying on it.</aside>',
        '<nav aria-label="Questions"><ul>',
    ]
    for c in packet["cards"]:
        content.append(f'<li><a href="#{e(c["id"])}">{e(c["question"])}</a></li>')
    content.append('</ul></nav>')
    for c in packet["cards"]:
        s = c["source"]
        content.append(
            f'<section id="{e(c["id"])}"><h2>{e(c["question"])}</h2>'
            f'<h3>Draft answer</h3><p>{e(c["draftAnswer"])}</p><h3>Suggested next step</h3><p>{e(c["suggestedNextStep"])}</p>'
            f'<h3>Official source and locator</h3><p><a href="{e(s["url"])}" rel="noreferrer">{e(s["title"])}</a><br>'
            f'{e(s["edition"])} · {e(c["locator"])}</p><p>{e(s["legalStatus"])}</p>'
            '<details><summary>Exact selected text as retained</summary>'
            '<p>Lines below are selected independently and may not be contiguous. '
            'Line numbers refer to the retained text extraction, not official pages or clauses.</p>')
        for line in c["publishedExcerpts"]:
            content.append(f'<p>Retained line {line["retainedLine"]}</p><pre>{e(line["text"])}</pre>')
        content.append(
            f'</details><p>Retained text SHA-256: <code>{e(s["sha256"])}</code><br>'
            f'Answer review SHA-256: <code>{e(c["reviewRecordSha256"])}</code></p></section>')
    content.append('<p>Use the review worksheet to record corrections or substantive review against the exact answer hash. '
                   'Review is separate from source admission and runtime qualification.</p></html>')
    return "".join(content)


def worksheet(packet):
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(["card_id", "answer_review_sha256", "source_sha256", "review_decision", "reviewer", "reviewed_utc", "corrections"])
    for c in packet["cards"]:
        writer.writerow([c["id"], c["reviewRecordSha256"], c["source"]["sha256"], "", "", "", ""])
    return stream.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output_label")
    args = parser.parse_args()
    require(re.fullmatch(r"[a-zA-Z0-9-]{1,64}", args.output_label), "Invalid output label")
    docs = ROOT / "docs/lsoa"
    authorization = json.loads((docs / "cmmc-evaluation-authorization.json").read_bytes())
    packet = prepare((docs / "cmmc-applicability-review.json").read_bytes(),
                     authorization["pins"]["applicability-source-register.json"],
                     (docs / "cmmc-applicability-answer-drafts.json").read_bytes(),
                     ROOT / "generated-artifacts/jacob-cmmc-primary")
    output = ROOT / "generated-artifacts" / args.output_label
    output.mkdir(mode=0o700, exist_ok=False)
    (output / "answer-review.json").write_text(json.dumps(packet, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (output / "answer-review.html").write_text(render(packet), encoding="utf-8")
    (output / "answer-review-worksheet.csv").write_text(worksheet(packet), encoding="utf-8", newline="")
    print(f"{len(packet['cards'])} draft answers; no model, admission, or assessment findings. {output}")


if __name__ == "__main__":
    main()
