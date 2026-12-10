#!/usr/bin/env python3
"""Export data for operator KMS signing; never installs or signs anything."""
import hashlib
import json
import base64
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
page = GEN / "download-google-cloud-signing-manifest.html"
html = """<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Download the Google Cloud signing manifest</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:32px 20px;background:#f3f6fa;
color:#172435;font:17px/1.6 system-ui,sans-serif}main{max-width:760px;margin:32px auto;
background:white;padding:32px;border:1px solid #d6dfe8;border-radius:12px}
h1{font-size:28px;line-height:1.25;margin-top:0}a{display:inline-block;padding:14px 22px;
background:#1258bd;color:white;font-weight:700;border-radius:7px;text-decoration:none}
a:focus-visible{outline:3px solid #172435;outline-offset:4px}
code{overflow-wrap:anywhere;font-size:14px}p{margin:18px 0}.note{color:#41546a}
</style></head><body><main>
<h1>Download the signing manifest</h1>
<p>This is the input file for signing the Google Cloud browser correction.</p>
<p><a id="download-manifest" download="gp-application-auth-manifest-ecb1419c8427.json"
href="data:application/json;base64,__MANIFEST__">Download manifest JSON</a></p>
<p><strong>1.</strong> Click the button above to save the manifest to your computer.</p>
<p><strong>2.</strong> In Google Cloud Shell, use its upload menu to upload that
JSON file to your home directory. Keep the filename unchanged.</p>
<p>Filename: <code>gp-application-auth-manifest-ecb1419c8427.json</code></p>
<p class="note"><strong>Not a signature:</strong> <code>release-signature.json</code>
does not exist yet. The signing command creates it later. This page does not
sign anything, contact Google, change the VM, or contain private keys.</p>
<p class="note">The full manifest is embedded in this page; no external download
server or sign-in is required. If the preview blocks the button, save this
HTML page and open it directly in your browser, then click the button.</p>
<p>Manifest SHA-256:<br><code>__DIGEST__</code></p>
</main></body></html>
""".replace("__MANIFEST__", base64.b64encode(raw).decode("ascii")).replace("__DIGEST__", EXPECTED).encode("utf-8")
if page.exists():
    if page.read_bytes() != html:
        raise SystemExit("STOP: existing download page differs; no overwrite")
else:
    with page.open("xb") as stream:
        stream.write(html)
print(json.dumps({
    "status": "SIGNING_MANIFEST_EXPORTED_NOT_SIGNED",
    "path": str(destination.relative_to(ROOT)),
    "bytes": len(raw), "sha256": EXPECTED,
    "downloadPage": str(page.relative_to(ROOT)),
    "vmChanged": False, "liveDataTransferred": False,
}, indent=2))
