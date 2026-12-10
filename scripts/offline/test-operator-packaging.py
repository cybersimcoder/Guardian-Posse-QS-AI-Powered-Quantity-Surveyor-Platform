#!/usr/bin/env python3
"""Exercise real service archives with synthetic runtime bytes, never a service."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[2]

class OperatorPackaging(unittest.TestCase):
    def test_every_service_target_carries_same_assembled_local_guide(self):
        with tempfile.TemporaryDirectory(prefix="gp-service-fixture-") as tmp:
            tmp = Path(tmp)
            runtime = tmp / "synthetic-runtime"
            runtime.mkdir()
            (runtime / "index.mjs").write_text("// synthetic packaging input, not a usable runtime\n")
            env = dict(os.environ, SPIDERCLAW_RUNTIME_DIR=str(runtime),
                       SPIDERCLAW_PACKAGE_OUT_DIR=str(tmp / "output"),
                       SPIDERCLAW_VERSION="fixture", SOURCE_DATE_EPOCH="0")
            subprocess.run(["bash", "scripts/spiderclaw-service/build-package.sh"],
                           cwd=ROOT, env=env, check=True, capture_output=True, timeout=60)
            guide = (ROOT / "generated-artifacts/guardian-posse-operator-manual/Guardian-Posse-Operator-Manual.html").read_bytes()
            archives = sorted((tmp / "output").glob("*.tar.gz")) + sorted((tmp / "output").glob("*.zip"))
            self.assertEqual(len(archives), 4)
            for archive in archives:
                if archive.suffix == ".zip":
                    with zipfile.ZipFile(archive) as z:
                        self.assertEqual(z.read("docs/QuickStart.html"), guide)
                else:
                    with tarfile.open(archive) as t:
                        self.assertEqual(t.extractfile("./docs/QuickStart.html").read(), guide)
                manifest = json.loads(Path(str(archive) + ".manifest.json").read_text())
                self.assertEqual(manifest["archive"]["sha256"], hashlib.sha256(archive.read_bytes()).hexdigest())

if __name__ == "__main__":
    unittest.main()
