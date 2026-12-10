#!/usr/bin/env python3
"""Static signed frontend identity hints. No app import, login or VM access."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[2]
VERIFIER = ROOT / "scripts/cloud/verify-pilot-release.py"
VERIFIER_SHA256 = "accf2049200ff20175f37000e048ba39343b37aab7cd0f22ac66e1dd9acedd5b"
MANIFEST = "2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c"
RELEASE = ROOT / "generated-artifacts/gp-cloud-signing-candidate-20261114"
FRONTENDS = (
    "ai-governance-evidence", "forward-plan-engine", "guardian-crm", "guardian-qs",
    "guardianposse-grid", "kojie-talent-scout", "kojie-tools", "lsoa-desktop-agent",
    "sovereign-wl-composer", "verified-legal-ai",
)
MARKERS = {
    "localSetupPage": b"/platform-setup",
    "localLoginPage": b"/platform-login",
    "localApiCall": b"platform/login",
    "localAccountSession": b"platformToken",
    "clerkReference": b"clerk",
    "clerkProxyReference": b"/api/__clerk",
    "hostedSignInReference": b"/sign-in",
}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha256_file(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def scan_frontend(archive_path):
    flags = {name: False for name in MARKERS}
    files = count = 0
    with tarfile.open(archive_path, "r:gz") as archive:
        for member in archive:
            count += 1
            require(count <= 2048, "excessive signed frontend entries")
            if not member.isfile() or not member.name.endswith((".js", ".html")):
                continue
            require(0 <= member.size <= 24 * 1024 * 1024, "oversized frontend file")
            files += 1
            require(files <= 1024, "excessive signed frontend code files")
            raw = archive.extractfile(member).read()
            require(len(raw) == member.size, "short signed frontend read")
            for key, marker in MARKERS.items():
                flags[key] |= marker in raw.lower() if key == "clerkReference" else marker in raw
    return {"codeFilesScanned": files, "staticMarkerPresence": flags,
            "browserSignInQualified": False, "serverSideAuthorizationQualified": False}


def compare(release=RELEASE, *, verifier=VERIFIER, root=ROOT):
    require(release == RELEASE and verifier == VERIFIER and root == ROOT,
            "review only the retained signed candidate")
    require(sha256_file(verifier) == VERIFIER_SHA256, "archive verifier pin changed")
    namespace = {"__name__": "pinned_static_release_verifier"}
    exec(compile(verifier.read_bytes(), str(verifier), "exec"), namespace)
    with tempfile.TemporaryDirectory(prefix="gp-auth-compare-", dir=root / "generated-artifacts") as temporary:
        verified = namespace["verify_release"](
            release, Path(shutil.which("node")), owner=os.geteuid(),
            anchor=root, check_runtime=False, work_root=Path(temporary))
    require(verified["publisherSignatureVerified"] is True
            and verified["manifestSha256"] == MANIFEST, "publisher authority was not verified")
    manifest = json.loads((release / "release-manifest.json").read_text())
    expected = {item["path"]: item["sha256"] for item in manifest["files"]}
    observed = {}
    for product in FRONTENDS:
        name = f"payloads/{product}.tar.gz"
        archive = release / name
        require(name in expected and sha256_file(archive) == expected[name],
                "signed frontend payload changed: " + product)
        observed[product] = scan_frontend(archive)
        require(sha256_file(archive) == expected[name],
                "signed frontend changed during scan: " + product)
    return {
        "status": "IDENTITY_PATHS_COMPARED_NOT_QUALIFIED",
        "manifestSha256": MANIFEST, "publisherSignatureVerified": True,
        "staticFrontendMarkersOnly": True, "frontends": observed,
        "local": {
            "targetModeSelected": False, "ownerBoundFirstAdminQualified": False,
            "allProductRoutesQualified": False,
        },
        "hosted": {
            "targetModeSelected": False, "targetClerkEnvironmentAdmitted": False,
            "browserApiSessionQualified": False, "compatibleWithExistingEgressQualified": False,
        },
        "applicationStarted": False, "credentialsMoved": False,
        "outboundPolicyChanged": False, "activationBlocked": True,
    }


def main():
    require(len(sys.argv) == 2, "pass a new ignored output JSON path")
    output = Path(sys.argv[1]).resolve()
    allowed = ROOT / "generated-artifacts"
    require(allowed in output.parents and not output.exists(), "output must be a new ignored file")
    report = compare()
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x") as file:
        file.write(json.dumps(report, indent=2) + "\n")
    print(json.dumps({"status": report["status"], "frontendsScanned": len(report["frontends"]),
                      "applicationStarted": False, "output": str(output)}, indent=2))


if __name__ == "__main__":
    main()
