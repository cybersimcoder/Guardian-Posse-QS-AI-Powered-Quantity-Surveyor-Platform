#!/usr/bin/env python3
"""Export data for operator KMS signing; never installs or signs anything."""
import hashlib
import json
from pathlib import Path

ROOT = Path.cwd()
GEN = ROOT / "generated-artifacts"
RELEASE = GEN / "gp-cloud-application-auth-candidate"
EXPECTED = "ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072"
sha = lambda raw: hashlib.sha256(raw).hexdigest()

raw = (RELEASE / "release-manifest.json").read_bytes()
if sha(raw) != EXPECTED:
    raise SystemExit("STOP: candidate differs from reviewed manifest")
report = json.loads((GEN / "cloudshell-browser-qa/application-auth-candidate/browser-report.json").read_bytes())
if not (
    report["status"] == "PASS"
    and report["candidateManifestSha256"] == EXPECTED
    and report["proxyAuthorizationConflictModeled"] is True
    and report["proxyAuthorizationRejections"] == 0
    and report["applicationHeaderReadbacks"] >= 10
    and len(report["apps"]) == 10
    and report["realVmLoginVerified"] is False
    and report["realDataImported"] is False
):
    raise SystemExit("STOP: exact candidate lacks compiled browser qualification")
manifest = json.loads(raw)
for entry in manifest["files"]:
    content = (RELEASE / entry["path"]).read_bytes()
    if len(content) != entry["size"] or sha(content) != entry["sha256"]:
        raise SystemExit("STOP: candidate payload differs")
if (RELEASE / "release-signature.json").exists():
    raise SystemExit("STOP: candidate already has a signature; do not repeat signing")
destination = GEN / "gp-application-auth-manifest-ecb1419c8427.json"
if destination.exists():
    if destination.read_bytes() != raw:
        raise SystemExit("STOP: existing export differs; no overwrite")
else:
    with destination.open("xb") as stream:
        stream.write(raw)
print(json.dumps({
    "status": "SIGNING_MANIFEST_EXPORTED_NOT_SIGNED",
    "path": str(destination.relative_to(ROOT)),
    "bytes": len(raw), "sha256": EXPECTED,
    "vmChanged": False, "liveDataTransferred": False,
}, indent=2))
