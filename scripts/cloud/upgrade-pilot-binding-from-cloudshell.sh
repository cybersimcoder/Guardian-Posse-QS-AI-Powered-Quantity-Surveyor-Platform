#!/usr/bin/env bash
# Upgrade only the exact known older readable helper, then run the checked bytes.
set -euo pipefail
python3 -I - <<'PY'
from pathlib import Path
import hashlib
import os
import shlex
import subprocess
import tempfile

helper = Path.home() / "bind-pilot-runtime.py"
if helper.is_symlink() or not helper.is_file():
    raise SystemExit("STOP: expected a regular bind-pilot-runtime.py in Cloud Shell home.")
source = helper.read_bytes()
old = "92c12b1092d8981230573d41f462514bfeaacb88846b6b387333947288bef1b7"
new = "1580ae556161c1c973eccb072cafc1a8d4d4283d9ad63afc59da7dd0f0cc3be7"
actual = hashlib.sha256(source).hexdigest()
addition = b'''def private_lock_directory(path=Path("/run/guardian-posse-cloud"), *, owner=0,
                           anchor=Path("/")):
    """Never require the system-wide shared /run/lock directory to be private."""
    path = Path(path)
    secure_path(path.parent, owner=owner, anchor=anchor, directory=True)
    try:
        path.mkdir(mode=0o700)
    except FileExistsError:
        pass
    secure_path(path, owner=owner, anchor=anchor, directory=True)
    require(stat.S_IMODE(path.lstat().st_mode) == 0o700,
            "private binding lock directory must have mode 0700")
    return path


'''
before = b'    secure_path(Path("/run/lock"), directory=True)\n    fd = os.open("/run/lock/gp-cloud-runtime-binding.lock",'
after = b'    lock_directory = private_lock_directory()\n    fd = os.open(lock_directory / "binding.lock",'
if actual == old:
    updated = source.replace(b"def load_archive_verifier():\n",
                             addition + b"def load_archive_verifier():\n", 1)
    updated = updated.replace(before, after, 1)
elif actual == new:
    updated = source
else:
    raise SystemExit("STOP: unknown helper checksum; nothing changed or sent.")
if hashlib.sha256(updated).hexdigest() != new:
    raise SystemExit("STOP: corrected-byte check failed; nothing changed or sent.")
if updated != source:
    fd, temporary = tempfile.mkstemp(prefix=".binding-update-", dir=helper.parent)
    try:
        with os.fdopen(fd, "wb") as output:
            output.write(updated)
            output.flush()
            os.fchmod(output.fileno(), 0o644)
            os.fsync(output.fileno())
        if helper.is_symlink() or helper.read_bytes() != source:
            raise SystemExit("STOP: helper changed during update; nothing sent.")
        os.replace(temporary, helper)
    finally:
        if os.path.lexists(temporary):
            os.unlink(temporary)
print("Corrected binding helper checksum: OK", flush=True)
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
], input=updated, check=True, timeout=900)
PY
