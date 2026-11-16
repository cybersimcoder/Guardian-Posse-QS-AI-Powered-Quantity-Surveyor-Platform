#!/usr/bin/env python3
"""No-download, metadata-only preparation on the operator's Cloud Shell."""
import hashlib
import json
import subprocess
from pathlib import Path

OLD = "ce4ef360f5756246b97bf07b22483c510728cfa5a09159db7616b5c92fa5ad4c"
NEW = "ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072"


def prepare(run=subprocess.check_output, home=None):
    raw = run([
        "gcloud", "compute", "ssh", "gp-cloud-pilot-1",
        "--project=creatorvault-467515", "--zone=us-central1-a",
        "--tunnel-through-iap",
        "--command=sudo -n /usr/bin/cat /srv/guardian-posse/cloud-releases/"
        + OLD + "/release-manifest.json",
    ], timeout=180)
    sha = lambda value: hashlib.sha256(value).hexdigest()
    if sha(raw) != OLD:
        raise RuntimeError("Existing manifest checksum differs; nothing written")
    manifest = json.loads(raw)
    entries = [entry for entry in manifest["files"]
               if entry["path"] == "controls/cloudshell-gateway-template.py"]
    if len(entries) != 1:
        raise RuntimeError("Expected exactly one gateway entry")
    entries[0].update(
        size=10906,
        sha256="9daa354833207be042ea1c409f61291ffd93b70074ec5db1d727b36526d4625b")
    updated = (json.dumps(manifest, indent=2, ensure_ascii=False) + "\n").encode()
    if sha(updated) != NEW:
        raise RuntimeError("New manifest checksum differs; nothing written")
    target = (Path.home() if home is None else Path(home)) / "gp-application-auth-manifest-ecb1419c8427.json"
    if target.exists():
        if target.is_symlink() or target.read_bytes() != updated:
            raise RuntimeError("Existing destination differs; refusing overwrite")
    else:
        with target.open("xb") as stream:
            stream.write(updated)
    print("MANIFEST_READY:", target)
    print("SHA256_VERIFIED:", NEW)
    print("No signing, installation, account changes or data transfer performed.")
    return target


if __name__ == "__main__":
    try:
        prepare()
    except Exception as error:
        raise SystemExit("STOP: " + str(error))
