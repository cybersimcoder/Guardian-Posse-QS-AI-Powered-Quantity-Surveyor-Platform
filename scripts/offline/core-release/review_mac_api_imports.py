"""Inspect every inventoried API code output without loading any JavaScript."""
import platform
import os
import re
from collections import Counter

from packaging_inputs import digest, directory, regular_bytes
from review_mac_app_stage import validate_expected
from stage_mac_hub_app import RECORDS, retained_records
from scan_mac_api_imports import (PREFIX, ENTRYPOINTS, MAX_FILE, classify, literal_candidates)


def retained_api_inputs(root, expected, folder):
    validate_expected(expected)
    if (not re.fullmatch(r"GuardianPosseHub-isolated-build\.[A-Za-z0-9]+", folder) or
            platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0):
        raise ValueError("native operator and exact retained folder required")
    root = directory(root)
    if root.name != folder or root.stat().st_uid != os.getuid() or root.stat().st_mode & 0o077:
        raise ValueError("wrong or unsafe retained build")
    source, raw, build, rows = retained_records(root, expected["sourceCommit"])
    for name, field in zip(RECORDS, ("retainedBuildReceiptSha256",
                                   "artifactInventorySha256", "postbuildSourceInventorySha256")):
        if digest(raw[name]) != expected[field]:
            raise ValueError("retained pin mismatch")
    if build["artifactCount"] != expected["artifactCount"] or len(rows) != expected["copiedInventoriedFileCount"]:
        raise ValueError("retained count mismatch")
    code = sorted(p for p in rows if p.startswith(PREFIX) and p.endswith((".js", ".mjs", ".cjs")))
    if not code or len(code) > 4096 or sum(rows[p]["bytes"] for p in code) > 256 * 1024**2:
        raise ValueError("API code scan bound exceeded or no code")
    if not all(p in code for p in ENTRYPOINTS):
        raise ValueError("missing API or worker entrypoint")
    return source, raw, build, rows, code


def inspect(root, expected, folder):
    source, raw, build, rows, code = retained_api_inputs(root, expected, folder)
    files, packages, builtins, totals = [], {}, set(), Counter()
    for relative in code:
        if (len(relative) > 512 or not re.fullmatch(r"[A-Za-z0-9_./+-]+", relative) or
                rows[relative].get("mode") == "120000"):
            raise ValueError("unsupported output path")
        data = regular_bytes(source / relative, MAX_FILE)
        if digest(data) != rows[relative]["sha256"]:
            raise ValueError("API bytes changed")
        observations, gaps = literal_candidates(data.decode("utf8"))
        kinds, edges, external_roots = Counter(), set(), set()
        for kind, specifier in sorted(observations):
            classification, value = classify(specifier, relative, rows)
            kinds[classification] += 1
            if classification == "external-package-candidate":
                external_roots.add(value)
                package = packages.setdefault(value, {"files": set(), "kinds": set()})
                package["files"].add(relative)
                package["kinds"].add(kind)
            elif classification == "builtin-candidate":
                builtins.add(value)
            elif value and classification.startswith("relative-"):
                edges.add((value, classification))
        if len(edges) > 512 or len(external_roots) > 256 or len(packages) > 256:
            raise ValueError("candidate report bound exceeded")
        totals.update(gaps)
        files.append({
            "path": relative, "sha256": rows[relative]["sha256"],
            "candidateCounts": dict(kinds), "externalPackageCandidates": sorted(external_roots),
            "relativeCandidates": [{"target": target, "status": status} for target, status in sorted(edges)],
            "lexicalGaps": gaps,
        })
    _, after, _, _ = retained_records(root, expected["sourceCommit"])
    if raw != after:
        raise ValueError("retained evidence changed")
    return {
        "schema": "gp.mac-hub.api-import-review.v1",
        "status": "STATIC_IMPORT_CANDIDATES_REVIEW_REQUIRED",
        "retainedBuildFolder": folder, "sourceCommit": expected["sourceCommit"],
        "retainedBuildReceiptSha256": expected["retainedBuildReceiptSha256"],
        "scannedCodeFileCount": len(files), "scannedBytes": sum(rows[p]["bytes"] for p in code),
        "requiredEntrypoints": list(ENTRYPOINTS), "files": files,
        "externalPackageCandidates": [
            {"package": name, "fileCount": len(value["files"]), "candidateKinds": sorted(value["kinds"])}
            for name, value in sorted(packages.items())],
        "builtinCandidates": sorted(builtins), "lexicalGapCounts": dict(totals),
        "analysis": "CONSERVATIVE_LEXICAL_CANDIDATES_NOT_A_JAVASCRIPT_PARSER",
        "unresolvedScope": [
            "template expressions and regex/division grammar",
            "computed paths, loader aliases and runtime conditions",
            "relative extension/package resolution and conditional exports",
            "transitive dependencies, native assets and non-JavaScript resources",
            "other products, SDK standalone consumers and installed runtime behavior"],
        "completeImportGraph": False, "runtimeDependencyClosure": "NOT_ESTABLISHED",
        "inputApproval": "NOT_GRANTED", "writeScope": "NO_APPLICATION_FILES_WRITTEN",
        "packagesExecuted": False, "buildPerformed": False, "dependenciesCopied": False,
        "dependenciesInstalled": False, "keychainAccessed": False, "signingPerformed": False,
        "appExecuted": False, "servicesChanged": False, "networkRequested": False,
        "installed": False, "published": False, "releaseReady": False,
    }
