#!/usr/bin/env python3
"""Verify returned review metadata. Never authenticate a human or activate a source."""
import argparse
from collections import Counter
import csv
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import re
import runpy

import jacob_cmmc_requirement_review as queue

ROOT = Path(__file__).resolve().parents[2]
RETAINED = ROOT / "generated-artifacts/jacob-cmmc-primary"
DECISIONS = {"ACCEPT_AS_WRITTEN", "CORRECTION_REQUIRED", "DEFER"}
FORMATS = {
    "requirements": ("review_key", "decision", ("requirement_id", "item_type", "mechanical_comparison", "review_item_sha256")),
    "applicability": ("card_id", "review_decision", ("answer_review_sha256", "source_sha256")),
}


def official_template(kind):
    here = Path(__file__).parent
    if kind == "requirements":
        reference = runpy.run_path(str(here / "prepare-jacob-cmmc-reference.py"))
        register, packet, guide = reference["load_review_inputs"](RETAINED)
        return queue.worksheet(queue.prepare(packet, guide, register))
    cards = runpy.run_path(str(here / "build-jacob-cmmc-applicability-cards.py"))
    docs = ROOT / "docs/lsoa"
    authorization = json.loads((docs / "cmmc-evaluation-authorization.json").read_bytes())
    return cards["worksheet"](cards["prepare"](
        (docs / "cmmc-applicability-review.json").read_bytes(),
        authorization["pins"]["applicability-source-register.json"],
        (docs / "cmmc-applicability-answer-drafts.json").read_bytes(),
        RETAINED,
    ))


def parse_rows(text, fields=None):
    reader = csv.DictReader(io.StringIO(text, newline=""), strict=True)
    headers = reader.fieldnames
    queue.require(headers and len(headers) == len(set(headers)), "Missing or duplicate worksheet columns")
    if fields:
        queue.require(set(fields) == set(headers), "Worksheet columns do not match the original template")
    rows = list(reader)
    queue.require(all(None not in row and all(v is not None for v in row.values()) for row in rows),
                  "Malformed worksheet row or incorrect column count")
    return headers, rows


def review_date(value, now):
    queue.require(re.fullmatch(r"\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}Z)?", value),
                  "Use YYYY-MM-DD or YYYY-MM-DDTHH:MM:SSZ for reviewed_utc")
    parsed = datetime.fromisoformat(value.removesuffix("Z")).replace(tzinfo=timezone.utc)
    queue.require(parsed <= now, "Review date cannot be in the future")
    return value


def verify(kind, official, submitted_bytes, now):
    key, decision, immutable = FORMATS[kind]
    cols, originals = parse_rows(official)
    expected = {row[key]: row for row in originals}
    queue.require(len(expected) == len(originals) == (430 if kind == "requirements" else 5),
                  "Incomplete or invalid source template")
    _, rows = parse_rows(submitted_bytes.decode("utf-8-sig"), cols)
    queue.require(len(rows) == len(expected) and {row[key] for row in rows} == set(expected),
                  "Worksheet has missing, duplicate or unknown items; keep every row, even blanks")
    decisions = {}
    for row in rows:
        rid = row[key]
        queue.require(all(expected[rid][k] == row[k] for k in immutable),
                      f"Stale or altered source binding for {rid}")
        outcome, reviewer, when, notes = (row[field].strip() for field in (decision, "reviewer", "reviewed_utc", "corrections"))
        if not outcome:
            queue.require(not (reviewer or when or notes), f"Select a decision before adding details for {rid}")
            continue
        queue.require(outcome in DECISIONS, f"Unknown review decision for {rid}")
        queue.require(0 < len(reviewer) <= 120 and not any(ord(ch) < 32 for ch in reviewer) and when,
                      f"Reviewer name/reference and date are required for {rid}")
        queue.require(len(notes) <= 3000 and not any(ord(ch) < 32 and ch not in "\r\n\t" for ch in notes),
                      f"Review notes are too long or malformed for {rid}")
        needs_reason = outcome != "ACCEPT_AS_WRITTEN" or row.get("mechanical_comparison", "").startswith("CHECK_")
        queue.require(not needs_reason or notes, f"Add the rationale or correction for {rid}")
        decisions[rid] = {"id": rid, "decision": outcome, "reviewerAsSupplied": reviewer,
                          "reviewedUtcAsSupplied": review_date(when, now), "notes": notes,
                          "binding": {k: row[k] for k in immutable}}
    counts = Counter(r["decision"] for r in decisions.values())
    return {
        "schema": "jacob.cmmc.returned-human-review.v1",
        "kind": kind,
        "status": "WORKSHEET_BOUND_IDENTITY_AND_ADMISSION_NOT_VERIFIED",
        "worksheetSha256": hashlib.sha256(submitted_bytes).hexdigest(),
        "expectedTemplateSha256": hashlib.sha256(official.encode()).hexdigest(),
        "counts": {"total": len(rows), "unreviewed": len(rows) - len(decisions),
                   **{k.lower(): counts[k] for k in sorted(DECISIONS)}},
        "decisions": [decisions[rid] for rid in expected if rid in decisions],
        "humanIdentityAuthenticated": False,
        "reviewerQualificationsVerified": False,
        "sourceAdmission": None,
        "runtimeActivation": None,
        "meaning": "Metadata checks only, not proof of substantive review, valid conclusions, credentials or live assessment acceptance.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=FORMATS)
    parser.add_argument("worksheet", type=Path)
    parser.add_argument("output_label")
    args = parser.parse_args()
    queue.require(re.fullmatch(r"[a-zA-Z0-9-]{1,60}", args.output_label), "Invalid output label")
    p = args.worksheet
    queue.require(p.is_file() and not p.is_symlink() and p.stat().st_size <= 2 * 1024 * 1024,
                  "Missing, symlinked or oversized worksheet")
    result = verify(args.kind, official_template(args.kind), p.read_bytes(), datetime.now(timezone.utc))
    output = ROOT / "generated-artifacts" / args.output_label
    output.mkdir(mode=0o700, exist_ok=False)
    (output / "review-intake.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result["counts"]))


if __name__ == "__main__":
    main()
