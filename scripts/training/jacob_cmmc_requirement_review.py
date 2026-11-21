"""Build the human review queue without admitting sources or judging compliance."""
import csv
import hashlib
from html import escape
import io
import json
import re


def require(ok, message):
    if not ok:
        raise ValueError(message)


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def objective_passages(block):
    headings = list(re.finditer(r"(?m)^[ \t]*(?:\*\*)?\[([a-z])\][ \t]*", block))
    passages = []
    for n, heading in enumerate(headings):
        end = headings[n + 1].start() if n + 1 < len(headings) else len(block)
        body = block[heading.end():end]
        # Standalone Markdown separators are not part of the objective.
        body = re.split(r"(?m)^[ \t]*(?:\*\*|#{1,6}|---)[ \t]*$", body, maxsplit=1)[0].strip()
        require(body, "Empty guide objective")
        passages.append((heading[1], body))
    return passages


def comparison_text(text):
    """Mechanical triage only: case, wrapping, bullets, and sequence punctuation."""
    text = re.sub(r"^\s*determine if\s+", "", text, flags=re.I)
    text = " ".join(text.casefold().split())
    text = re.sub(r";\s+and$", "", text)
    return text.rstrip(".;")


def prepare(draft, guide, register):
    records = draft["records"]
    source_by_id = {s["id"]: s for s in register["sources"]}
    require(len(records) == len(guide["requirements"]) == 110
            and len({r["family"] for r in records}) == 14
            and {r["id"] for r in records} == set(guide["requirements"]), "Incomplete requirement review")
    sources = [source_by_id[key] for key in ("nist-171r2", "nist-171r2-csv", "nist-171a-2018",
                                            "nist-171a-csv", "dod-l2-assessment-extraction")]
    require(all(s["sha256"] and s["ownerApproval"] is None for s in sources),
            "Missing custody or already admitted source outside this draft workflow")
    source_hashes = {s["id"]: s["sha256"] for s in sources}
    groups, items = [], []

    def add(rid, key, kind, value, triage):
        row = {"key": key, "requirementId": rid, "kind": kind, "content": value, "comparison": triage,
               "sourceHashes": source_hashes}
        row["reviewSha256"] = fingerprint(row)
        items.append(row)
        return row

    for record in records:
        rid, cmmc_id = record["id"], record["cmmcId"]
        g = guide["requirements"][rid]
        require(g["cmmcId"] == cmmc_id and record["baseline"] == "800-171r2",
                f"Review guide edition/identity mismatch: {rid}")
        guidance = add(rid, f"{rid}:guidance", "requirement-guidance", {
            "canonicalRequirement": record["canonicalText"], "nistRequirementCitation": record["requirementCitation"],
            "draftExplanation": record["plainLanguageExplanation"], "draftImplementation": record["practicalImplementation"],
            "scopeGap": record["applicableScope"], "guideCitation": g["citation"],
            "guidePublishedMethodBlock": g["publishedMethodBlock"],
            "companionMethodSelections": record["assessmentMethods"],
        }, "REVIEW_REQUIRED")
        passages = objective_passages(g["publishedObjectiveBlock"])
        ids = [f"{rid}[{letter}]" for letter, _ in passages]
        require(ids == g["objectiveIds"] and len(ids) == len(record["objectives"]),
                f"Objective comparison coverage mismatch: {rid}")
        objs = []
        for gid, (_, text), obj in zip(ids, passages, record["objectives"]):
            same_id = obj["publishedIdentifier"] == gid
            require(obj["id"] == gid or (len(ids) == 1 and obj["id"] == rid),
                    f"Unexpected cross-publication objective index: {gid}")
            same_words = comparison_text(text) == comparison_text(obj["text"])
            alternatives = [other["publishedIdentifier"] for other in record["objectives"]
                            if other["id"] != obj["id"] and comparison_text(other["text"]) == comparison_text(text)]
            labels = [key for same, key in ((same_id, "LABEL"), (same_words, "WORDING")) if not same]
            triage = f'CHECK_{"_AND_".join(labels)}' if labels else "NORMALIZED_TEXT_MATCH_REVIEW_REQUIRED"
            objs.append(add(rid, f"{gid}:objective", "objective-pair", {
                "guideObjectiveId": gid, "guideRetainedText": text,
                "guideCitation": g["citation"], "companionPublishedIdentifier": obj["publishedIdentifier"],
                "companionPublishedText": obj["text"], "companionCitation": obj["citation"],
                "otherCompanionLabelsMatchingNormalizedWording": alternatives,
            }, triage))
        groups.append({"id": rid, "cmmcId": cmmc_id, "family": record["family"], "guidance": guidance, "objectives": objs})
    require(len(items) == len({r["key"] for r in items}) == 430, "Missing or duplicate review item")
    return {
        "schema": "jacob.cmmc.requirement-review-queue.v1",
        "status": "DRAFT_NOT_ADMITTED_NOT_EXPERT_REVIEWED",
        "sources": sources,
        "records": groups,
        "counts": {"requirements": 110, "objectivePairs": 320,
                   "labelOrWordingFlags": sum(r["comparison"].startswith("CHECK_") for r in items)},
    }


def worksheet(packet):
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(["review_key", "requirement_id", "item_type", "mechanical_comparison",
                     "review_item_sha256", "decision", "reviewer", "reviewed_utc", "corrections"])
    for r in packet["records"]:
        for item in [r["guidance"], *r["objectives"]]:
            writer.writerow([item["key"], r["id"], item["kind"], item["comparison"], item["reviewSha256"], "", "", "", ""])
    return stream.getvalue()


def render(packet):
    e = escape
    parts = [
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
        '<title>Jacob CMMC Level 2 — requirement review queue</title>',
        '<style>body{font:16px/1.55 system-ui;color:#172935;max-width:72rem;margin:2rem auto;padding:0 1.25rem}'
        'aside,details{border:1px solid #bacbd0;border-radius:.3rem;padding:.7rem 1rem;margin:1rem 0}'
        'aside{background:#edf6f7}summary{font-weight:bold;cursor:pointer}a{color:#085a72}nav a{display:inline-block;margin:.25rem}'
        'pre,blockquote{background:#f3f5f6;white-space:pre-wrap;overflow-wrap:anywhere;padding:.7rem;margin:.5rem 0}'
        'code{overflow-wrap:anywhere}.pair{border-left:3px solid #bacbd0;padding-left:1rem;margin:1.5rem 0}</style>',
        '<h1>Jacob: CMMC Level 2 requirement review queue</h1>',
        '<aside><strong>Draft · Not admitted · Human review pending</strong>'
        '<p>110 requirement records and 320 paired objectives. Nothing on this page is a finding for a real system. '
        'No model was run to produce this queue. The companion and guide labels are shown as published. '
        'The DoD guide is a retained publisher-URL extraction, not original PDF custody.</p></aside>',
        f'<p>Start with the {packet["counts"]["labelOrWordingFlags"]} mechanically flagged objective pairs. '
        'Pairs align by index for review; they are not an approved crosswalk. '
        'A flag means the labels or normalized wording differ, not that the requirements conflict. '
        'A text match is not expert review. Review each requirement’s draft advice and proposed evidence separately.</p>',
        '<h2>Jump to a requirement</h2><nav aria-label="Requirements">',
    ]
    for r in packet["records"]:
        parts.append(f'<a href="#{e(r["cmmcId"])}">{e(r["cmmcId"])}</a>')
    parts.append('</nav><details><summary>Jump to mechanically flagged objectives</summary><nav aria-label="Flagged objectives">')
    for r in packet["records"]:
        for item in r["objectives"]:
            if item["comparison"].startswith("CHECK_"):
                parts.append(f'<a href="#{e(item["key"])}">{e(item["content"]["guideObjectiveId"])}</a>')
    parts.append('</nav></details><h2>Source editions and custody</h2><ul>')
    for s in packet["sources"]:
        parts.append(f'<li><a href="{e(s["url"])}" rel="noreferrer">{e(s["title"])}</a> — {e(s["edition"])}'
                     f'<br>{e(s["custody"])} · <code>{e(s["sha256"])}</code></li>')
    parts.append('</ul><h2>Review records</h2>')
    for r in packet["records"]:
        g = r["guidance"]
        t = g["content"]
        c = t["guideCitation"]
        parts.append(
            f'<section id="{e(r["cmmcId"])}"><h2>{e(r["cmmcId"])}</h2>'
            f'<h3>NIST SP 800-171 Revision 2, {e(t["nistRequirementCitation"]["section"])}</h3>'
            f'<blockquote>{e(t["canonicalRequirement"])}</blockquote>'
            f'<h3>Draft interpretation and suggested action</h3><p>{e(t["draftExplanation"])}</p>'
            f'<p>{e(t["draftImplementation"])}</p><p><strong>Scope gap:</strong> {e(t["scopeGap"])}</p>'
            f'<p>Guide: {e(c["edition"])}, {e(c["section"])}, retained extraction lines '
            f'{c["startLine"]}–{c["endLine"]} (not PDF pages).</p>'
            f'<details><summary>Potential assessment methods from both sources</summary>'
            f'<h4>DoD CIO guide, retained method block</h4><pre>{e(t["guidePublishedMethodBlock"])}</pre>'
            '<h4>NIST SP 800-171A companion selections</h4>')
        for method in t["companionMethodSelections"]:
            parts.append(f'<h5>{e(method["method"])}</h5><pre>{e(method["publishedSelection"] or "No companion value; reconcile the assessment PDF.")}</pre>')
        parts.append(f'</details><p>Guidance review key: <code>{e(g["key"])}</code></p><h3>Compare objectives</h3>')
        for obj in r["objectives"]:
            t = obj["content"]
            parts.append(
                f'<article class="pair" id="{e(obj["key"])}"><h4>{e(t["guideObjectiveId"])}</h4><p><strong>DoD CIO guide:</strong></p>'
                f'<blockquote>{e(t["guideRetainedText"])}</blockquote>'
                f'<p><strong>NIST SP 800-171A June 2018 companion:</strong> {e(t["companionPublishedIdentifier"])} '
                f'· CSV row {t["companionCitation"]["csvRow"]} (not a PDF page)</p>'
                f'<blockquote>{e(t["companionPublishedText"])}</blockquote>'
                f'<p>{e(obj["comparison"])} · Review key: <code>{e(obj["key"])}</code></p>')
            if t["otherCompanionLabelsMatchingNormalizedWording"]:
                parts.append('<p><strong>Check the label:</strong> The normalized wording also matches companion objective '
                             f'{e(", ".join(t["otherCompanionLabelsMatchingNormalizedWording"]))}. This is not an approved mapping.</p>')
            parts.append('</article>')
        parts.append('</section>')
    parts.append('<p>Record reviewer decisions and corrections in the separate worksheet. '
                 'Filling it in does not admit sources or make Jacob a credentialed assessor.</p></html>')
    return "".join(parts)
