#!/usr/bin/env bash
# Upload the readable native checker only. Never enable/start the API.
set -euo pipefail
python3 -I - <<'PY'
from pathlib import Path
import hashlib
import shlex
import subprocess

expected = "cef3d2b482f08d0546ebc9810426f5b2052f0581195efe2cfbea1db03b27127c"
matches = []
for helper in sorted(Path.home().glob("check-pilot-native-compatibility*.py"))[:32]:
    if helper.is_file() and helper.stat().st_size <= 65536:
        source = helper.read_bytes()
        if hashlib.sha256(source).hexdigest() == expected:
            matches.append((helper, source))
if not matches:
    raise SystemExit("STOP: no checksum-matching native helper in Cloud Shell home; nothing sent to the VM.")
helper, source = matches[0]
print("Native helper checksum: OK (" + helper.name + ")", flush=True)
bootstrap = (
    "import sys; source=sys.stdin.buffer.read(65537); "
    "scope={'__name__':'pilot_native_bootstrap'}; "
    "exec(compile(source,'<operator-admitted-native-helper>','exec'),scope); "
    "scope['run_probe_from_source'](source)"
)
subprocess.run([
    "gcloud", "compute", "ssh", "gp-cloud-pilot-1",
    "--project=creatorvault-467515", "--zone=us-central1-a",
    "--tunnel-through-iap",
    "--command=sudo -n /usr/bin/python3 -I -c " + shlex.quote(bootstrap),
], input=source, check=True, timeout=1200)
PY
