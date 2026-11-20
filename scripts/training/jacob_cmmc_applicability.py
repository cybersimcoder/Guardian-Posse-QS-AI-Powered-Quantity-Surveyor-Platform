"""Validate retained official applicability-review excerpts without determining a contract."""
import hashlib
from pathlib import Path
from urllib.parse import urlsplit

SOURCE_IDS = {
    "far-52-204-21", "dfars-7012", "dfars-7019", "dfars-7020", "dfars-7021",
    "cfr-170-14", "cfr-170-19", "cfr-170-24", "pgi-204-73", "dod-methodology",
}
HOSTS = {
    "far-52-204-21": "www.acquisition.gov", "dfars-7012": "www.acquisition.gov",
    "dfars-7019": "www.acquisition.gov", "dfars-7020": "www.acquisition.gov",
    "dfars-7021": "www.acquisition.gov", "pgi-204-73": "www.acquisition.gov",
    "cfr-170-14": "www.ecfr.gov", "cfr-170-19": "www.ecfr.gov",
    "cfr-170-24": "www.ecfr.gov", "dod-methodology": "www.acq.osd.mil",
}


def require(value, message):
    if not value:
        raise ValueError(message)


def prepare_applicability(manifest, directory):
    require(manifest["schema"] == "jacob.cmmc.applicability-review.v1" and
            manifest["status"] == "DRAFT_NOT_ADMITTED_NOT_EXPERT_REVIEWED" and
            manifest["ownerAdmission"] is None and manifest["expertReview"] is None,
            "Applicability preparation cannot manufacture admission or review")
    sources = {s["id"]: s for s in manifest["sources"]}
    require(len(sources) == len(manifest["sources"]) and set(sources) == SOURCE_IDS,
            "Missing/duplicate applicability sources")
    texts = {}
    for key, source in sources.items():
        url = urlsplit(source["url"])
        require(url.scheme == "https" and url.hostname == HOSTS[key] and
                not url.username and not url.password and url.port in (None, 443),
                "Non-official applicability source URL")
        require(source["file"] == f"legal-{key}.md" and
                source["ownerApproval"] is None and
                all(source[field] for field in ("title", "edition", "authority", "legalStatus", "rights")),
                "Incomplete source custody or false approval")
        file = Path(directory) / source["file"]
        require(not file.is_symlink() and file.is_file() and file.stat().st_size <= 1024 * 1024,
                "Missing/oversized/symlinked applicability source")
        data = file.read_bytes()
        require(hashlib.sha256(data).hexdigest() == source["sha256"], "Applicability source byte drift")
        text = data.decode("utf-8")
        require("…[truncated]" not in text, "Truncated applicability source")
        texts[key] = text
    relationships = manifest["relationships"]
    require(len(relationships) == len(SOURCE_IDS) and
            len({r["id"] for r in relationships}) == len(relationships) and
            {r["sourceId"] for r in relationships} == SOURCE_IDS,
            "Missing/duplicate applicability relationships")
    for relation in relationships:
        require(relation["sourceId"] in texts and relation["locator"] and
                relation["supportingExcerpt"] and
                relation["supportingExcerpt"] in texts[relation["sourceId"]],
                "Invalid applicability citation or invented excerpt")
        require(relation["explanation"] and relation["relationshipKind"] and
                relation["contextRequired"] and
                all(isinstance(c, str) and c.strip() for c in relation["contextRequired"]) and
                relation["requirementIds"] == [],
                "Missing applicability context or fictitious clause/control mapping")
    return {
        **manifest,
        "contractContext": None,
        "contractApplicability": "NOT_ESTABLISHED",
        "automatedChecks": "Exact source hashes, literal excerpt membership and structural references only; not legal or semantic expert review",
        "actualLocalModelResults": None,
    }
