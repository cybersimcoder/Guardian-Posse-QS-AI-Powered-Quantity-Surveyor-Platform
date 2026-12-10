#!/usr/bin/env bash
# Download stage-pilot-release.py, upload it to Cloud Shell home, then run this.
# Sends a single checksum-verified in-memory copy; never embeds compressed code.
set -euo pipefail
python3 -I - <<'PY'
from pathlib import Path
import hashlib
import subprocess

helper = Path.home() / "stage-pilot-release.py"
if not helper.is_file():
    raise SystemExit("STOP: upload stage-pilot-release.py to Cloud Shell home first.")
source = helper.read_bytes()
expected = "a8b787c42b58df3afc03fc46a183569b6bb9413d76c72e7e145cc0f1a9bb44b3"
if hashlib.sha256(source).hexdigest() != expected:
    raise SystemExit("STOP: helper checksum mismatch; nothing sent to the VM.")
print("Staging helper checksum: OK", flush=True)
subprocess.run([
    "gcloud", "compute", "ssh", "gp-cloud-pilot-1",
    "--project=creatorvault-467515",
    "--zone=us-central1-a",
    "--tunnel-through-iap",
    '--command=sudo -n /usr/bin/python3 -I - "$HOME/gp-cloud-signed-candidate.zip"',
], input=source, check=True)
PY
