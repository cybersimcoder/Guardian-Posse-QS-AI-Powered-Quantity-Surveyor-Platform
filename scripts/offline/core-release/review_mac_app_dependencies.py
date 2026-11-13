"""Inspect an already pinned dependency layout without resolving or running it."""
import json
import re

from mac_app_inputs import file_below
from packaging_inputs import digest, inventory, regular_bytes
from review_mac_app_stage import MANIFESTS, review

PACKAGE = re.compile(r"(?:@[a-z0-9_.-]+/)?[a-z0-9_.-]+", re.I)


def public_candidates(expected):
    rows = expected.get("publicSourceCandidates")
    if not isinstance(rows, list) or len(rows) != expected["proposedPublicFileCount"] or len(rows) > 64:
        raise ValueError("missing returned public-source metadata")
    result = {}
    for row in rows:
        path, hashed = row["path"], row["sha256"]
        if (not isinstance(path, str) or len(path) > 512 or
                not re.fullmatch(r"[A-Za-z0-9_./@+-]+", path) or
                any(part in ("", ".", "..") for part in path.split("/")) or
                not path.startswith("hub-runtime/") or
                not re.fullmatch(r"[a-f0-9]{64}", hashed) or path in result or
                row.get("contentReview") != "REQUIRED_LOCALLY_NOT_APPROVED"):
            raise ValueError("invalid public-source metadata")
        result[path] = hashed
    return result


def dependency_layout(runtime, entries):
    """Inspect inventoried paths only; directory presence is not dependency closure."""
    indexed = {row["path"]: row for row in entries}
    locations = []
    for prefix in ("node_modules", "artifacts/api-server/node_modules",
                   "lib/nucleus-sdk/node_modules"):
        base = "hub-runtime/" + prefix
        row = indexed.get(base)
        descendants = [r for path, r in indexed.items() if path.startswith(base + "/")]
        top = [r for r in descendants if "/" not in r["path"][len(base) + 1:]]
        sample = []
        for r in sorted(top, key=lambda x: x["path"])[:12]:
            name = r["path"].rsplit("/", 1)[-1]
            if not re.fullmatch(r"[A-Za-z0-9_.@+-]{1,150}", name):
                raise ValueError("unsafe layout metadata")
            sample.append({"name": name, "type": r["type"]})
        locations.append({
            "path": prefix,
            "status": "ABSENT" if row is None else
                      "LINK_NOT_FOLLOWED" if row["type"] == "symlink" else "INVENTORIED_" + row["type"].upper(),
            "inventoriedFileCount": sum(r["type"] == "file" for r in descendants),
            "inventoriedBytes": sum(r.get("size", 0) for r in descendants if r["type"] == "file"),
            "packageManifestFileCount": sum(r["type"] == "file" and r["path"].endswith("/package.json")
                                           for r in descendants),
            "topLevelEntryCount": len(top), "topLevelSample": sample,
            "sampleTruncated": len(top) > len(sample),
        })
    manifests = []
    for relative in MANIFESTS:
        path = "hub-runtime/" + relative
        if path not in indexed:
            manifests.append({"manifest": relative, "status": "MISSING_FROM_INVENTORY"})
            continue
        data = json.loads(regular_bytes(file_below(runtime, relative), 1024**2))
        declared = {}
        for field in ("dependencies", "optionalDependencies", "peerDependencies"):
            values = data.get(field, {})
            if not isinstance(values, dict) or len(values) > 5000:
                raise ValueError("invalid dependency metadata")
            for name in values:
                if not isinstance(name, str) or len(name) > 150 or not PACKAGE.fullmatch(name):
                    raise ValueError("unsafe dependency name")
                declared.setdefault(name, []).append(field)
        if len(declared) > 100:
            raise ValueError("dependency report would exceed bound")
        parent = relative.rsplit("/", 1)[0] + "/" if "/" in relative else ""
        observations = []
        for name, kinds in sorted(declared.items()):
            bases = list(dict.fromkeys((parent + "node_modules/" + name, "node_modules/" + name)))
            statuses = []
            for base in bases:
                row = indexed.get("hub-runtime/" + base)
                entry = indexed.get("hub-runtime/" + base + "/package.json")
                statuses.append({
                    "path": base,
                    "status": "PACKAGE_LINK_NOT_FOLLOWED" if row and row["type"] == "symlink" else
                              "DIRECT_MANIFEST_INVENTORIED_NOT_RESOLVED" if entry and entry["type"] == "file" else
                              "NO_DIRECT_MANIFEST_IN_LAYOUT",
                })
            observations.append({"package": name, "declarationKinds": kinds, "directLayoutChecks": statuses})
        manifests.append({"manifest": relative, "status": "DECLARATIONS_INSPECTED_NOT_RESOLVED",
                          "packages": observations})
    return {"locations": locations, "declaredPackageLayout": manifests}


def inspect(stage_root, expected):
    expected_public = public_candidates(expected)
    result = review(stage_root, expected)
    proposal_path = file_below(stage_root, "staged-input-review-proposal.json")
    raw = regular_bytes(proposal_path, 64 * 1024**2)
    if digest(raw) != expected["reviewProposalSha256"]:
        raise ValueError("changed proposal")
    proposal = json.loads(raw)
    if proposal["proposedPublicSourceFiles"] != expected_public:
        raise ValueError("returned public-source metadata mismatch")
    runtime = stage_root / "inputs/hub-runtime"
    layout = dependency_layout(runtime, proposal["proposedInventory"]["entries"])
    if inventory(stage_root / "inputs", expected_public) != proposal["proposedInventory"]:
        raise ValueError("changed staged layout")
    if regular_bytes(proposal_path, 64 * 1024**2) != raw:
        raise ValueError("changed proposal during inspection")
    result.update({
        "schema": "gp.mac-hub.app-dependency-review.v1",
        "status": "LAYOUT_INSPECTED_CONTENT_REVIEW_AND_CLOSURE_REQUIRED",
        "dependencyLayout": layout,
        "runtimeDependencyClosure": "NOT_ESTABLISHED_LAYOUT_ONLY_NO_NODE_RESOLUTION",
        "publicChecklist": "PROVIDED_FOR_LOCAL_REVIEW_NO_APPROVAL_COLLECTED",
        "dependenciesExecuted": False, "dependencyStoresFollowed": False,
    })
    return result
