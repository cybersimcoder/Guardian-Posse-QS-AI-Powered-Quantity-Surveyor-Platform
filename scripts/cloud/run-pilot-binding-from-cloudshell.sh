#!/usr/bin/env bash
# Upload the readable binding helper only; do not re-upload or re-stage the ZIP.
set -euo pipefail
python3 -I - <<'PY'
from pathlib import Path
import hashlib
import shlex
import subprocess

helper = Path.home() / "bind-pilot-runtime.py"
if not helper.is_file():
    raise SystemExit("STOP: upload bind-pilot-runtime.py to Cloud Shell home first.")
source = helper.read_bytes()
expected = "1580ae556161c1c973eccb072cafc1a8d4d4283d9ad63afc59da7dd0f0cc3be7"
if hashlib.sha256(source).hexdigest() != expected:
    raise SystemExit("STOP: binding helper checksum mismatch; nothing sent to the VM.")
print("Binding helper checksum: OK", flush=True)
bootstrap = (
    "import sys; source=sys.stdin.buffer.read(65537); "
    "scope={'__name__':'pilot_binding_bootstrap'}; "
    "exec(compile(source,'<operator-admitted-binding-helper>','exec'),scope); "
    "scope['install_from_source'](source)"
)
subprocess.run([
    "gcloud", "compute", "ssh", "gp-cloud-pilot-1",
    "--project=creatorvault-467515", "--zone=us-central1-a",
    "--tunnel-through-iap",
    "--command=sudo -n /usr/bin/python3 -I -c " + shlex.quote(bootstrap),
], input=source, check=True, timeout=900)
PY
