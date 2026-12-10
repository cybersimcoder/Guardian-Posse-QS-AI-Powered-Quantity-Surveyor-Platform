#!/usr/bin/env bash
# Upload only connect-pilot-startup.py. This never starts the API service.
set -euo pipefail
python3 -I - <<'PY'
from pathlib import Path
import hashlib
import shlex
import subprocess

helper = Path.home() / "connect-pilot-startup.py"
if not helper.is_file():
    raise SystemExit("STOP: upload connect-pilot-startup.py to Cloud Shell home first.")
source = helper.read_bytes()
expected = "10a79c89b3767130094f2820b35e909716070e3139f03e63582ea90b62aa874c"
if hashlib.sha256(source).hexdigest() != expected:
    raise SystemExit("STOP: startup helper checksum mismatch; nothing sent to the VM.")
print("Startup helper checksum: OK", flush=True)
bootstrap = (
    "import sys; source=sys.stdin.buffer.read(65537); "
    "scope={'__name__':'pilot_startup_bootstrap'}; "
    "exec(compile(source,'<operator-admitted-startup-helper>','exec'),scope); "
    "scope['install_from_source'](source)"
)
subprocess.run([
    "gcloud", "compute", "ssh", "gp-cloud-pilot-1",
    "--project=creatorvault-467515", "--zone=us-central1-a",
    "--tunnel-through-iap",
    "--command=sudo -n /usr/bin/python3 -I -c " + shlex.quote(bootstrap),
], input=source, check=True, timeout=1200)
PY
