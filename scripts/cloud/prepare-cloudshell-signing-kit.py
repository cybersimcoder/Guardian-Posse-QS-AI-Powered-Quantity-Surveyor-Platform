#!/usr/bin/env python3
"""Package a signing-only handoff after compiled-browser qualification."""
import hashlib
import json
from pathlib import Path
import shutil
import zipfile

ROOT = Path.cwd()
GEN = ROOT / "generated-artifacts"
SOURCE = GEN / "workspace-governance-pr"
RELEASE = SOURCE / "generated-artifacts/gp-cloud-cloudshell-transport-candidate"
KIT = GEN / "gp-cloud-cloudshell-signing-kit"
ZIP = GEN / (KIT.name + ".zip")
PRIOR = GEN / "gp-cloud-signing-handoff-20261115-governance-pr"
sha = lambda raw: hashlib.sha256(raw).hexdigest()

raw = (RELEASE / "release-manifest.json").read_bytes()
manifest = json.loads(raw)
report_path = GEN / "cloudshell-browser-qa/candidate/browser-report.json"
report = json.loads(report_path.read_bytes())
assert report["status"] == "PASS" and len(report["apps"]) == 10
assert report["candidateManifestSha256"] == sha(raw)
assert report["proxyCookieRejections"] == 0 and report["realVmLoginVerified"] is False
assert not (RELEASE / "release-signature.json").exists()
for entry in manifest["files"]:
    content = (RELEASE / entry["path"]).read_bytes()
    assert len(content) == entry["size"] and sha(content) == entry["sha256"]
assert any(entry["path"] == "controls/cloudshell-gateway-template.py" for entry in manifest["files"])
KIT.mkdir(mode=0o700, exist_ok=False)
(KIT / "release-manifest.json").write_bytes(raw)
for name in ("kms-sign-manifest.mjs", "cloud-release.mjs", "fresh-cloud-preflight.mjs"):
    target = KIT / "scripts/cloud" / name
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(SOURCE / "scripts/cloud" / name, target)
launcher = (PRIOR / "sign-candidate.sh").read_text()
prior_hash = sha((PRIOR / "release-manifest.json").read_bytes())
assert launcher.count(prior_hash) == 1
(KIT / "sign-candidate.sh").write_text(launcher.replace(prior_hash, sha(raw)))
shutil.copyfile(report_path, KIT / "synthetic-browser-qualification.json")
(KIT / "README.md").write_text(
    "# Private Cloud Shell browser transport correction\n\n"
    "Signing only, using the existing publisher KMS key in creatorvault-467515. "
    "No IAM/resource changes, VM activation, database writes or data export occur here. "
    "Return only release-signature.json; do not share credentials or authentication URLs.\n\n"
    "The candidate rebuilds ten VM-local-password browser apps with same-origin "
    "transport cookies and retains the exact previously signed API archive. "
    "The manifest also binds a new gateway template that normalizes only the "
    "explicit current Cloud Shell preview Origin and strips proxy cookies before "
    "forwarding requests. VM authority remains the existing verified platform JWT. "
    "Other origins are still passed to the unchanged API origin policy.\n\n"
    "The old compiled QS release reproduced the missing-cookie failure in a "
    "synthetic proxy. All ten new compiled apps passed that fixture, including "
    "wrong-password denial, reload, cross-app navigation and sign-out. This is "
    "not live Google proxy, VM/API/database acceptance or a production certification.\n\n"
    "The gateway is a template and deliberately cannot start until a later "
    "independently verified admission derives its manifest-bound executable. "
    "Do not copy it into the existing installation or edit installed signed files. "
    "A different Cloud Shell hostname needs a separately reviewed configuration; "
    "this does not authorize arbitrary *.cloudshell.dev origins.\n\n"
    "In an authenticated Cloud Shell, verify this ZIP's delivered SHA-256, extract "
    "into a fresh directory, and run bash sign-candidate.sh there. Stop on an "
    "authorization error; do not grant roles, change IAM or create another key. "
    "Signing does not promote or install this candidate.\n"
)
files = sorted(path for path in KIT.rglob("*") if path.is_file())
(KIT / "SHA256SUMS").write_text("".join(
    sha(path.read_bytes()) + "  " + path.relative_to(KIT).as_posix() + "\n" for path in files
))
with zipfile.ZipFile(ZIP, "x", compression=zipfile.ZIP_DEFLATED) as archive:
    for path in sorted(KIT.rglob("*")):
        if path.is_file():
            archive.write(path, path.relative_to(KIT).as_posix())
print(json.dumps({
    "status": "SIGNING_ONLY_HANDOFF_READY", "path": str(ZIP.relative_to(ROOT)),
    "size": ZIP.stat().st_size, "zipSha256": sha(ZIP.read_bytes()),
    "candidateManifestSha256": sha(raw), "signed": False, "vmChanged": False,
}, indent=2))
