"""Run a pinned parser with existing native Node; never execute API code."""
from collections import Counter
import json
import os
from pathlib import Path
import re
import signal
import stat
import struct
import subprocess

from mac_app_inputs import file_digest
from packaging_inputs import digest, regular_bytes
from review_mac_api_imports import retained_api_inputs
from scan_mac_api_imports import MAX_FILE, ENTRYPOINTS, classify
from stage_mac_hub_app import retained_records


def select_node():
    """Fixed standard locations only; no inherited PATH, installs or cache search."""
    for candidate in (Path("/opt/homebrew/bin/node"), Path("/usr/local/bin/node")):
        if not candidate.exists():
            continue
        resolved = candidate.resolve(strict=True)
        if not str(resolved).startswith(("/opt/homebrew/", "/usr/local/")):
            raise ValueError("unsupported Node target")
        for path in (resolved, *resolved.parents):
            mode = path.stat()
            if mode.st_uid not in (0, os.getuid()) or mode.st_mode & 0o022:
                raise ValueError("unsafe Node executable path")
        st = resolved.stat()
        if not stat.S_ISREG(st.st_mode) or not os.access(resolved, os.X_OK):
            raise ValueError("Node executable unavailable")
        fd = os.open(resolved, os.O_RDONLY | os.O_NOFOLLOW)
        try:
            header = os.read(fd, 8)
        finally:
            os.close(fd)
        # Require the existing thin native ARM64 Mach-O, not a script/wrapper.
        if len(header) != 8 or struct.unpack("<II", header) != (0xFEEDFACF, 0x0100000C):
            raise ValueError("native ARM64 Node required")
        return resolved
    raise ValueError("no supported existing Node; no install fallback")


def run_parser(node, driver, request):
    child = subprocess.Popen(
        [str(node), "--no-addons", "--disable-proto=throw", "--max-old-space-size=1024",
         "--input-type=module", "--eval", driver],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        cwd="/", env={"PATH": "/usr/bin:/bin", "LC_ALL": "C", "LANG": "C", "TZ": "UTC"},
        start_new_session=True)
    try:
        out, _ = child.communicate(json.dumps(request).encode(), timeout=240)
        if child.returncode != 0 or len(out) > 8 * 1024**2:
            raise ValueError("parser execution refused")
        return json.loads(out)
    finally:
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        child.wait(timeout=10)


def inspect(root, expected, folder, assets, run=run_parser, node_selector=None):
    if (assets.get("parserVersion") != "8.16.0" or
            assets.get("parserSha256") != "efb0124a960b34d53f9928c4926bfcfd300bb6a3d7ab64ee949b3a8bed1c7e5f" or
            digest(assets["parserSource"].encode()) != assets["parserSha256"]):
        raise ValueError("parser source pin mismatch")
    source, raw, _, rows, code = retained_api_inputs(root, expected, folder)
    files = []
    for relative in code:
        if (len(relative) > 512 or not re.fullmatch(r"[A-Za-z0-9_./+-]+", relative) or
                rows[relative].get("mode") == "120000"):
            raise ValueError("unsupported code path")
        data = regular_bytes(source / relative, MAX_FILE)
        if digest(data) != rows[relative]["sha256"]:
            raise ValueError("changed API bytes")
        files.append({"path": relative, "sha256": rows[relative]["sha256"], "code": data.decode("utf8")})
    node = select_node() if node_selector is None else node_selector()
    binary_before = file_digest(node)
    result = run(node, assets["driverSource"], {
        "parserSource": assets["parserSource"], "parserSha256": assets["parserSha256"],
        "parserVersion": assets["parserVersion"], "requiredPlatform": "darwin",
        "requiredArchitecture": "arm64", "files": files})
    if (result.get("schema") != "gp.mac-hub.ast-parser-result.v1" or
            result.get("parserVersion") != "8.16.0" or result.get("platform") != "darwin" or
            result.get("architecture") != "arm64" or
            not re.fullmatch(r"(?:2[2-9]|[3-9][0-9])\.\d+\.\d+", result.get("nodeVersion", ""))):
        raise ValueError("parser runtime result mismatch")
    parsed = result.get("files")
    if not isinstance(parsed, list) or [f.get("path") for f in parsed] != code:
        raise ValueError("parser file coverage mismatch")
    summaries, packages, builtins, unresolved = [], {}, set(), Counter()
    failures = 0
    for file in parsed:
        relative = file["path"]
        if file.get("sha256") != rows[relative]["sha256"]:
            raise ValueError("parser byte binding mismatch")
        if file.get("status") == "PARSE_FAILED":
            failures += 1
            summaries.append(file)
            continue
        if file.get("status") != "AST_PARSED":
            raise ValueError("unexpected parser status")
        roots, edges, counts = set(), set(), Counter()
        for fact in file["imports"]:
            if fact["builtin"]:
                classification, value = "node-builtin", fact["specifier"]
            else:
                classification, value = classify(fact["specifier"], relative, rows)
                if classification == "builtin-candidate":
                    classification, value = "unsupported-node-specifier", None
            counts[classification] += 1
            if classification == "external-package-candidate":
                roots.add(value)
                package = packages.setdefault(value, {"files": set(), "kinds": set()})
                package["files"].add(relative)
                package["kinds"].add(fact["kind"])
            elif classification == "node-builtin":
                builtins.add(value)
            elif value and classification.startswith("relative-"):
                edges.add((value, classification))
        unresolved.update(file["unresolved"])
        summaries.append({
            "path": relative, "sha256": file["sha256"], "status": "AST_PARSED",
            "importCounts": dict(counts), "externalPackageCandidates": sorted(roots),
            "relativeImports": [{"target": target, "status": state} for target, state in sorted(edges)],
            "unresolved": file["unresolved"], "templateExpressionsParsed": file["templateExpressionsParsed"],
            "regexLiteralsParsed": file["regexLiteralsParsed"],
        })
    if file_digest(node) != binary_before:
        raise ValueError("Node executable changed")
    _, after, _, _ = retained_records(Path(root), expected["sourceCommit"])
    if after != raw:
        raise ValueError("retained evidence changed")
    return {
        "schema": "gp.mac-hub.api-ast-review.v1",
        "status": "AST_REVIEW_COMPLETED_WITH_PARSE_FAILURES" if failures else
                  "AST_PARSED_STATIC_IMPORTS_RUNTIME_CLOSURE_REQUIRED",
        "retainedBuildFolder": folder, "sourceCommit": expected["sourceCommit"],
        "retainedBuildReceiptSha256": expected["retainedBuildReceiptSha256"],
        "scannedCodeFileCount": len(code), "parsedFileCount": len(code) - failures,
        "parseFailedFileCount": failures, "requiredEntrypoints": list(ENTRYPOINTS),
        "parser": {"name": "acorn", "version": "8.16.0", "sourceSha256": assets["parserSha256"]},
        "runtime": {"nodeVersion": result["nodeVersion"], "platform": "darwin",
                    "architecture": "arm64", "executableSha256": binary_before[1]},
        "files": summaries, "unresolvedCounts": dict(unresolved),
        "externalPackageCandidates": [
            {"package": name, "fileCount": len(value["files"]), "syntaxKinds": sorted(value["kinds"])}
            for name, value in sorted(packages.items())],
        "nodeBuiltins": sorted(builtins), "allInventoriedCodeParsed": failures == 0,
        "completeImportGraph": False, "runtimeDependencyClosure": "NOT_ESTABLISHED",
        "limitations": ["require calls are syntactic, not binding/optionality verified",
                        "computed paths, loader aliases and runtime conditions remain unresolved",
                        "no Node resolution, conditional exports or transitive/native asset qualification",
                        "API outputs only, not every installed product or SDK standalone consumer"],
        "parserExecuted": True, "applicationCodeExecuted": False, "applicationDependenciesExecuted": False,
        "inputApproval": "NOT_GRANTED", "writeScope": "NO_APPLICATION_FILES_WRITTEN",
        "buildPerformed": False, "dependenciesCopied": False, "dependenciesInstalled": False,
        "keychainAccessed": False, "signingPerformed": False, "appExecuted": False,
        "servicesChanged": False, "networkRequested": False, "installed": False,
        "published": False, "releaseReady": False,
    }
