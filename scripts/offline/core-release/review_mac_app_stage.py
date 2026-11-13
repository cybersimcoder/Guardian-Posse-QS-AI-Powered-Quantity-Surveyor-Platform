"""Read staged bytes and bounded manifest metadata; never approve or execute them."""
import json
import os
from pathlib import Path
import platform
import re

from mac_app_inputs import file_below, validate_inputs
from packaging_inputs import directory, digest, inventory, regular_bytes

HASH_FIELDS = ("reviewProposalSha256", "retainedBuildReceiptSha256",
               "artifactInventorySha256", "postbuildSourceInventorySha256")
COUNTS = ("copiedInventoriedFileCount", "artifactCount", "proposedPublicFileCount")
MANIFESTS = ("package.json", "artifacts/api-server/package.json",
             "lib/nucleus-sdk/package.json")


def validate_expected(expected):
    if (expected.get("schema") != "gp.mac-hub.app-staging.v1" or
            expected.get("status") != "STAGED_FOR_REVIEW_NOT_APPROVED" or
            not re.fullmatch(r"~/GuardianPosseHub-app-staging\.[A-Za-z0-9]+",
                             expected.get("stageFolder", "")) or
            not re.fullmatch(r"[a-f0-9]{40}", expected.get("sourceCommit", ""))):
        raise ValueError("invalid expected staging result")
    for field in HASH_FIELDS:
        if not re.fullmatch(r"[a-f0-9]{64}", expected.get(field, "")):
            raise ValueError("missing expected digest")
    for field in COUNTS:
        if type(expected.get(field)) is not int or not 0 <= expected[field] <= 250000:
            raise ValueError("invalid expected count")


def metadata_summary(runtime):
    """Manifest declarations only, not Node resolution or dependency closure."""
    results = []
    for relative in MANIFESTS:
        candidate = runtime / relative
        if not candidate.exists() and not candidate.is_symlink():
            results.append({"manifest": relative, "status": "MISSING"})
            continue
        manifest = json.loads(regular_bytes(file_below(runtime, relative), 1024**2))
        counts = {}
        for field in ("dependencies", "optionalDependencies", "peerDependencies"):
            values = manifest.get(field, {})
            if not isinstance(values, dict) or len(values) > 5000:
                raise ValueError("invalid dependency declarations")
            counts[field] = len(values)
        # Do not traverse or resolve dependency stores, or run Node/package scripts.
        modules = candidate.parent / "node_modules"
        node_modules = ("LINK_NOT_FOLLOWED" if modules.is_symlink() else
                        "DIRECTORY_NOT_REVIEWED" if modules.is_dir() else "ABSENT")
        results.append({"manifest": relative, "status": "METADATA_READ_ONLY",
                        "declaredCounts": counts, "adjacentNodeModules": node_modules})
    return results


def review(stage_root, expected):
    validate_expected(expected)
    if platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0:
        raise ValueError("non-root native Apple Silicon review host required")
    stage_root = directory(stage_root)
    if stage_root.name != expected["stageFolder"].split("/")[-1]:
        raise ValueError("wrong stage")
    if stage_root.stat().st_uid != os.getuid() or stage_root.stat().st_mode & 0o077:
        raise ValueError("stage is not operator-private")
    receipt = json.loads(regular_bytes(file_below(stage_root, "staging-receipt.json"), 1024**2))
    for key in ("schema", "status", "sourceCommit", *HASH_FIELDS, *COUNTS):
        if receipt.get(key) != expected[key]:
            raise ValueError("staging receipt mismatch")
    for key in ("toolchainStaged", "buildPerformed", "signingPerformed", "appExecuted",
                "servicesChanged", "keychainAccessed", "releaseReady", "installed", "published"):
        if receipt.get(key) is not False:
            raise ValueError("unexpected staging effects")
    if (receipt.get("inputApproval") != "NOT_GRANTED" or
            receipt.get("writeScope") != "NEW_PRIVATE_STAGE_ONLY" or
            receipt.get("runtimeDependencyClosure") !=
            "NOT_REVIEWED_SOURCE_AND_INVENTORIED_BUILD_FILES_ONLY"):
        raise ValueError("unexpected staging authority")
    proposal_raw = regular_bytes(file_below(stage_root, "staged-input-review-proposal.json"), 64 * 1024**2)
    if digest(proposal_raw) != expected["reviewProposalSha256"]:
        raise ValueError("review proposal mismatch")
    proposal = json.loads(proposal_raw)
    if (proposal.get("schema") != "gp.mac-hub.staging-review-proposal.v1" or
            proposal.get("approval") != "NOT_GRANTED"):
        raise ValueError("unexpected proposal")
    inputs = directory(stage_root / "inputs")
    public = proposal["proposedPublicSourceFiles"]
    if not isinstance(public, dict) or len(public) != expected["proposedPublicFileCount"] or len(public) > 64:
        raise ValueError("unexpected public-source count")
    # This checks all staged files/modes/links, including unexpected additions.
    observed = inventory(inputs, public)
    if observed != proposal["proposedInventory"]:
        raise ValueError("staged inputs changed")
    shell, runtime, build = validate_inputs(inputs, expected["sourceCommit"])
    for name, field in (
            ("build-receipt.json", "retainedBuildReceiptSha256"),
            ("build-artifact-inventory.json", "artifactInventorySha256"),
            ("postbuild-source-inventory.json", "postbuildSourceInventorySha256")):
        raw = regular_bytes(file_below(inputs / "build-records", name), 64 * 1024**2)
        if digest(raw) != expected[field]:
            raise ValueError("retained record mismatch")
    # Keep full contents local; return only bounded public path/hash metadata.
    candidates = [{"path": path, "sha256": hashed,
                   "contentReview": "REQUIRED_LOCALLY_NOT_APPROVED"}
                  for path, hashed in sorted(public.items())]
    if any(len(row["path"]) > 512 or
           not re.fullmatch(r"[A-Za-z0-9_./@+-]+", row["path"]) for row in candidates):
        raise ValueError("unsafe public metadata")
    metadata = metadata_summary(runtime)
    # Recheck after all metadata reads; no writes or approval pin are generated.
    if inventory(inputs, public) != observed:
        raise ValueError("staged inputs changed during review")
    if regular_bytes(file_below(stage_root, "staged-input-review-proposal.json"), 64 * 1024**2) != proposal_raw:
        raise ValueError("proposal changed during review")
    return {
        "schema": "gp.mac-hub.app-stage-review.v1",
        "status": "STAGED_BYTES_MATCH_REVIEW_STILL_REQUIRED",
        "stageFolder": expected["stageFolder"], "sourceCommit": expected["sourceCommit"],
        "reviewProposalSha256": expected["reviewProposalSha256"],
        "artifactCount": build["artifactCount"],
        "publicSourceCandidates": candidates, "dependencyManifestObservations": metadata,
        "runtimeDependencyClosure": "NOT_ESTABLISHED_MANIFEST_METADATA_ONLY",
        "publicFileContentApproval": "NOT_GRANTED", "inputApproval": "NOT_GRANTED",
        "nativeTools": "NOT_INSPECTED_OR_STAGED",
        "writeScope": "NO_APPLICATION_FILES_WRITTEN",
        "buildPerformed": False, "signingPerformed": False, "appExecuted": False,
        "keychainAccessed": False, "servicesChanged": False, "networkRequested": False,
        "installed": False, "published": False, "releaseReady": False,
    }
