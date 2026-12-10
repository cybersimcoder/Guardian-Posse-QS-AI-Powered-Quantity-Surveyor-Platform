"""Synthetic resource/relocation checks; no macOS tools, installation or sign-in."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
from jacob_runtime import validate_unified, aliases, verify_alias
from mac_app_inputs import verify_rows


class JacobRuntimeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="jacob-runtime-synthetic-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / "runtime"
        self.root.mkdir()
        subprocess.run(["node", str(HERE / "tests/fixtures/unified-jacob.cjs"), str(self.root)], check=True)
        self.out = self.root / "artifacts/guardian-qs/dist/public"

    def test_relocated_runtime_needs_no_legacy_frontend_outputs(self):
        relocated = Path(self.temp.name) / "relocated"
        shutil.copytree(self.root, relocated, symlinks=True)
        shutil.rmtree(self.root)
        result = validate_unified(relocated, dependencies=True)
        self.assertEqual(result["frontendCount"], 1)
        self.assertEqual(result["moduleCount"], 10)
        self.assertEqual(result["nativeAcceptance"], "NOT_VERIFIED")

    def test_every_output_byte_is_bound(self):
        for p in ("guardian-crm/example.txt", "assets/main.js", "jacob-icons/jacob-32.png"):
            f = self.out / p
            before = f.read_bytes()
            f.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "mismatch"):
                validate_unified(self.root)
            f.write_bytes(before)

    def test_missing_native_services_and_runtime_dependencies_fail(self):
        for p in ("scripts/offline/install-spiderclaw.sh",
                  "lib/nucleus-sdk/dist/bin/nucleus-field.js",
                  "isolated-governance-monitor/hub-governance-monitor.mjs",
                  "artifacts/api-server/node_modules/express/package.json",
                  "artifacts/api-server/node_modules/express/node_modules/cookie/package.json",
                  "artifacts/guardian-qs/node_modules/vite/package.json"):
            f = self.root / p
            original = f.read_bytes()
            f.unlink()
            with self.assertRaises((FileNotFoundError, ValueError)):
                validate_unified(self.root, dependencies=True)
            f.write_bytes(original)

    def test_literal_source_links_and_their_rows_survive_relocation(self):
        rows = []
        for p, target in aliases(self.root).items():
            self.assertEqual(verify_alias(self.root, p), target)
            data = target.encode()
            rows.append({"path": p, "mode": "120000", "bytes": len(data),
                         "sha256": hashlib.sha256(data).hexdigest()})
        self.assertEqual(verify_rows(self.root, json.dumps(rows).encode()), len(rows))
        p = self.root / "artifacts/guardian-crm/src"
        p.unlink()
        p.symlink_to("../../lib/jacob-autospec/src")
        with self.assertRaises(ValueError):
            verify_rows(self.root, json.dumps(rows).encode())

    def test_hosted_or_disabled_auth_cannot_be_packaged_as_native_loopback(self):
        p = self.out / "jacob-desktop-build.json"
        record = json.loads(p.read_text())
        for mode in ({"authMode": "clerk", "localOperatorAccess": "disabled"},
                     {"authMode": "local", "localOperatorAccess": "disabled"}):
            record["auth"] = mode
            p.write_text(json.dumps(record))
            with self.assertRaisesRegex(ValueError, "mismatch"):
                validate_unified(self.root)


if __name__ == "__main__":
    unittest.main()
