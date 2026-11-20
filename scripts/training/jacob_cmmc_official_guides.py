"""Review-only publisher-URL extractions. Never claims custody of original PDF bytes."""
import hashlib
import json
from pathlib import Path
import re

GUIDE_ID = "dod-l2-assessment-extraction"
SCOPE_ID = "dod-l2-scope-extraction"
FAMILIES = ["AC", "AT", "AU", "CM", "IA", "IR", "MA", "MP", "PS", "PE", "RA", "CA", "SC", "SI"]
URLS = {
    GUIDE_ID: "https://dowcio.war.gov/Portals/0/Documents/CMMC/AssessmentGuideL2v2.pdf",
    SCOPE_ID: "https://dowcio.war.gov/Portals/0/Documents/CMMC/ScopingGuideL2v2.pdf",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def reassemble_chunks(envelope):
    """Remove only the transport's declared suffix, never gaps in source content."""
    require(envelope["url"] == URLS[GUIDE_ID], "Unexpected publisher URL")
    chunks = envelope["chunks"]
    require(bool(chunks), "Missing extraction chunks")
    result, offset = [], 0
    for i, chunk in enumerate(chunks):
        require(chunk["startIndex"] == offset, "Extraction gap/overlap")
        text = chunk["markdown"]
        if chunk["truncated"]:
            suffix = "\n…[truncated]"
            require(text.endswith(suffix), "Unknown extraction truncation marker")
            text = text[:-len(suffix)]
            # Publisher extraction offsets count JS UTF-16 code units.
            offset += len(text.encode("utf-16-le")) // 2
            require(chunk["nextStartIndex"] == offset and i < len(chunks) - 1, "Incomplete extraction continuation")
        else:
            require(i == len(chunks) - 1 and chunk.get("nextStartIndex") is None, "Invalid extraction end")
        result.append(text)
    joined = "".join(result)
    require("…[truncated]" not in joined, "Unresolved extraction marker")
    return joined


def parse_assessment(text, expected):
    require("Version 2.13 | September 2024" in text and
            "DoD-CIO-00003" in text and
            "DISTRIBUTION STATEMENT A." in text, "Unexpected official guide edition/notices")
    require("…[truncated]" not in text, "Incomplete official guide extraction")
    headings = list(re.finditer(
        r"^(?:#{1,6}\s+|\*\*)([A-Z]{2})\.L2-(3\.\d+\.\d+)\s+[–—-]\s+(.+)", text, re.M))
    require(len(headings) == 110 and {m[2] for m in headings} == expected,
            "Official guide requires 110 unique requirement sections")
    records = {}
    for i, heading in enumerate(headings):
        require(heading[1] == FAMILIES[int(heading[2].split(".")[1]) - 1], "Guide requirement-family mismatch")
        begin = heading.start()
        end = headings[i + 1].start() if i + 1 < len(headings) else text.find("## Appendix", begin)
        if end < 0:
            end = len(text)
        section = text[begin:end]
        require("ASSESSMENT OBJECTIVES" in section and "POTENTIAL ASSESSMENT METHODS" in section,
                f"Missing guide assessment sections: {heading[2]}")
        start = section.index("ASSESSMENT OBJECTIVES")
        stop = section.index("POTENTIAL ASSESSMENT METHODS")
        objective_block = section[start:stop]
        objective_labels = re.findall(r"^\s*(?:\*\*)?\[([a-z])\]", objective_block, re.M)
        require(objective_labels and len(set(objective_labels)) == len(objective_labels) and
                objective_labels == [chr(ord("a") + n) for n in range(len(objective_labels))],
                f"Missing/duplicate guide objective: {heading[2]}")
        discussion = re.search(r"^(?:#{1,6}\s+|\*\*).*?DISCUSSION", section[stop:], re.M)
        require(discussion, f"Missing method boundary: {heading[2]}")
        methods = section[stop:stop + discussion.start()]
        require(all(re.search(rf"^#{{1,6}}\s+{name}\s*$", methods, re.M)
                    for name in ("Examine", "Interview", "Test")),
                f"Missing guide methods: {heading[2]}")
        records[heading[2]] = {
            "cmmcId": f"{heading[1]}.L2-{heading[2]}",
            "objectiveIds": [f"{heading[2]}[{letter}]" for letter in objective_labels],
            "publishedObjectiveBlock": objective_block,
            "publishedMethodBlock": methods,
            "publishedRequirementSection": section,
            "citation": {
                "sourceId": GUIDE_ID, "edition": "v2.13, September 2024",
                "section": f"{heading[1]}.L2-{heading[2]}",
                "startLine": text.count("\n", 0, begin) + 1,
                "endLine": text.count("\n", 0, end) + 1,
                "meaning": "Line offsets in exact retained publisher-URL text extraction, not PDF page numbers"
            },
            "expertReview": None,
        }
    require(sum(len(r["objectiveIds"]) for r in records.values()) == 320, "Guide objective count is not 320")
    return records


def prepare_official_guides(register, source_dir, expected):
    sources = {s["id"]: s for s in register["sources"]}
    required = {GUIDE_ID, SCOPE_ID}
    require(required <= sources.keys(), "Official extraction source register incomplete")
    documents = {}
    for key in required:
        source = sources[key]
        require(source["url"] == URLS[key] and
                source["custody"] == "RETAINED_PUBLISHER_URL_EXTRACTION_REVIEW_ONLY" and
                source["ownerApproval"] is None, "Unexpected guide provenance or false admission")
        file = Path(source_dir) / source["file"]
        require(not file.is_symlink() and file.is_file() and file.stat().st_size <= 2 * 1024 * 1024,
                "Missing/oversized/symlinked extraction")
        data = file.read_bytes()
        require(hashlib.sha256(data).hexdigest() == source["sha256"], "Official extraction byte drift")
        documents[key] = data.decode("utf-8")
    envelope_file = Path(source_dir) / "official-guide-web-extraction.json"
    require(not envelope_file.is_symlink() and envelope_file.is_file() and
            envelope_file.stat().st_size <= 2 * 1024 * 1024, "Invalid extraction envelope")
    envelope_bytes = envelope_file.read_bytes()
    require(hashlib.sha256(envelope_bytes).hexdigest() == sources[GUIDE_ID]["chunkEnvelopeSha256"],
            "Extraction envelope drift")
    envelope = json.loads(envelope_bytes)
    require(reassemble_chunks(envelope) == documents[GUIDE_ID], "Reconstructed extraction mismatch")
    scope = documents[SCOPE_ID]
    require("Version 2.13 | September 2024" in scope and "DoD-CIO-00006" in scope and
            "DISTRIBUTION STATEMENT A." in scope and "…[truncated]" not in scope, "Unexpected/incomplete scope guide")
    return {
        "schema": "jacob.cmmc.official-guide-review.v1",
        "status": "PUBLISHER_URL_TEXT_EXTRACTED_NOT_ADMITTED_NOT_EXPERT_REVIEWED",
        "meaning": "No original DoD PDF bytes or PDF hashes are claimed. No third-party templates used.",
        "sourcePins": {key: sources[key]["sha256"] for key in required},
        "requirements": parse_assessment(documents[GUIDE_ID], expected),
        "scope": {
            "sourceId": SCOPE_ID, "edition": "v2.13, September 2024",
            "publishedText": scope, "expertReview": None,
            "citation": "Level 2 scoping guidance; source refers to 32 CFR 170.19. Exact contract and asset classification remain unestablished."
        },
        "ownerAdmission": None, "modelResults": None, "installedMacObservations": None,
    }
