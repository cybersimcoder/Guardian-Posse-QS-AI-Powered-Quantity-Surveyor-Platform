#!/usr/bin/env bash
# Upload the readable preparation helper. This applies no application configuration.
set -euo pipefail
python3 -I - <<'PY'
from pathlib import Path
import hashlib
import shlex
import subprocess

expected = "019c6a27d68d3dcef5c0afa514641b7f5b8d507dd033500a13ff4a9e17803032"
matches = []
for helper in sorted(Path.home().glob("prepare-pilot-configuration*.py"))[:32]:
    if helper.is_file() and helper.stat().st_size <= 65536:
        source = helper.read_bytes()
        if hashlib.sha256(source).hexdigest() == expected:
            matches.append((helper, source))
if not matches:
    raise SystemExit("STOP: upload prepare-pilot-configuration.py to Cloud Shell home; no matching checksum found and nothing sent.")
helper, source = matches[0]
print("Configuration helper checksum: OK (" + helper.name + ")", flush=True)
bootstrap = (
    "import sys; source=sys.stdin.buffer.read(65537); "
    "scope={'__name__':'pilot_configuration_bootstrap'}; "
    "exec(compile(source,'<operator-admitted-configuration-helper>','exec'),scope); "
    "scope['prepare_from_source'](source)"
)
subprocess.run([
    "gcloud", "compute", "ssh", "gp-cloud-pilot-1",
    "--project=creatorvault-467515", "--zone=us-central1-a",
    "--tunnel-through-iap",
    "--command=sudo -n /usr/bin/python3 -I -c " + shlex.quote(bootstrap),
], input=source, check=True, timeout=600)
PY
