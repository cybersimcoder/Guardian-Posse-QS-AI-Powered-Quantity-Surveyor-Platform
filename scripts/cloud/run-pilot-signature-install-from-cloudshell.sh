#!/usr/bin/env bash
# Upload only the readable verifier to Cloud Shell home. The release ZIP stays put.
set -euo pipefail
python3 -I - <<'PY'
from pathlib import Path
import hashlib
import shlex
import subprocess

helper = Path.home() / "verify-pilot-release.py"
if not helper.is_file():
    raise SystemExit("STOP: upload verify-pilot-release.py to Cloud Shell home first.")
source = helper.read_bytes()
expected = "accf2049200ff20175f37000e048ba39343b37aab7cd0f22ac66e1dd9acedd5b"
if hashlib.sha256(source).hexdigest() != expected:
    raise SystemExit("STOP: verifier helper checksum mismatch; nothing sent to the VM.")
print("Verifier helper checksum: OK", flush=True)
bootstrap = (
    "import sys; source=sys.stdin.buffer.read(65537); "
    "scope={'__name__':'pilot_verifier_bootstrap'}; "
    "exec(compile(source,'<operator-admitted-verifier>','exec'),scope); "
    "scope['install_from_source'](source)"
)
subprocess.run([
    "gcloud", "compute", "ssh", "gp-cloud-pilot-1",
    "--project=creatorvault-467515", "--zone=us-central1-a",
    "--tunnel-through-iap",
    "--command=sudo -n /usr/bin/python3 -I -c " + shlex.quote(bootstrap),
], input=source, check=True, timeout=180)
PY
