#!/usr/bin/env python3
"""Isolated ZIP staging tests. No cloud, service, database, or credentials used."""
import base64
import copy
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import warnings
import zipfile
from contextlib import redirect_stdout

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("stager", HERE / "stage-pilot-release.py")
stager = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stager)
NODE = shutil.which("node")
digest = lambda data: hashlib.sha256(data).hexdigest()


class StageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.root = self.base / "releases"
        self.payload = b"compressed application bytes must remain opaque"
        self.manifest = {"schema": "gp.cloud-release-manifest.v1",
                         "product": "guardian-posse-cloud-platform",
                         "components": [{"kind": "api"}],
                         "files": [{"path": "payloads/api-server.tar.gz",
                                    "size": len(self.payload), "sha256": digest(self.payload)}]}
        raw = json.dumps(self.manifest).encode()
        # Private fixture keys never leave this short-lived Node process.
        fixture = json.loads(subprocess.check_output([NODE, "-e", """
const c=require('node:crypto'),fs=require('node:fs');
const {privateKey,publicKey}=c.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const b=fs.readFileSync(0);
console.log(JSON.stringify({pem:publicKey.export({type:'spki',format:'pem'}),
pin:c.createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex'),
sig:c.sign('sha256',b,privateKey).toString('base64')}));
"""], input=raw))
        envelope = {"schema": "gp.release-signature-envelope.v1",
                    "algorithm": "ECDSA_P256_SHA256", "keyId": "fixture",
                    "signature": fixture["sig"]}
        self.prefix = "fixture/"
        self.entries = [
            ("fixture/", b""), ("fixture/payloads/", b""),
            ("fixture/release-manifest.json", raw),
            ("fixture/release-signature.json", json.dumps(envelope).encode()),
            ("fixture/payloads/api-server.tar.gz", self.payload)]
        self.pins = {"prefix": self.prefix, "manifestSha256": digest(raw),
                     "trust": {"keys": [{"keyId": "fixture", "status": "active",
                                       "spkiSha256": fixture["pin"],
                                       "publicKeyPem": fixture["pem"]}]}}
        self.archive = self.base / "candidate.zip"

    def write_zip(self):
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            with zipfile.ZipFile(self.archive, "w") as out:
                for name, content in self.entries:
                    out.writestr(name, content)
        self.pins["zipSize"] = self.archive.stat().st_size
        self.pins["zipSha256"] = digest(self.archive.read_bytes())

    def run_stage(self):
        with redirect_stdout(io.StringIO()):
            return stager.stage_release(self.archive, self.root, NODE, self.pins)

    def reject(self, message):
        with self.assertRaisesRegex(Exception, message):
            self.run_stage()
        self.assertFalse(os.path.lexists(self.root / self.pins["manifestSha256"]))
        if self.root.exists():
            self.assertFalse(any(p.name.startswith(".staging-") for p in self.root.iterdir()))

    def test_stages_genuinely_signed_fixture_without_unpacking_or_execution(self):
        self.write_zip()
        result = self.run_stage()
        target = Path(result["path"])
        self.assertEqual(result["status"], "PILOT_RELEASE_STAGED_NOT_ACTIVATED")
        self.assertFalse(result["applicationStarted"])
        self.assertEqual(result["filesVerified"], 3)
        self.assertEqual((target / "payloads/api-server.tar.gz").read_bytes(), self.payload)
        self.assertEqual((target / "release-manifest.json").stat().st_mode & 0o777, 0o444)
        self.assertEqual({p.relative_to(target).as_posix() for p in target.rglob("*") if p.is_file()},
                         {"release-manifest.json", "release-signature.json", "payloads/api-server.tar.gz"})

    def test_rejects_outer_checksum_mismatch(self):
        self.write_zip()
        self.pins["zipSha256"] = "0" * 64
        self.reject("archive checksum mismatch")

    def test_verifier_does_not_inherit_node_preload_options(self):
        self.write_zip()
        with patch.dict(os.environ, {"NODE_OPTIONS": "--require /must-not-be-loaded.js"}):
            self.assertEqual(self.run_stage()["status"], "PILOT_RELEASE_STAGED_NOT_ACTIVATED")

    def test_rejects_outer_size_mismatch(self):
        self.write_zip()
        self.pins["zipSize"] += 1
        self.reject("wrong archive type or size")

    def test_rejects_changed_manifest_even_with_recomputed_transport_hash(self):
        self.entries[2] = (self.entries[2][0], self.entries[2][1] + b"\n")
        self.write_zip()
        self.reject("manifest pin mismatch")

    def test_rejects_invalid_signature_even_with_recomputed_transport_hash(self):
        envelope = json.loads(self.entries[3][1])
        signature = bytearray(base64.b64decode(envelope["signature"]))
        signature[-1] ^= 1
        envelope["signature"] = base64.b64encode(signature).decode()
        self.entries[3] = (self.entries[3][0], json.dumps(envelope).encode())
        self.write_zip()
        self.reject("publisher signature rejected")

    def test_rejects_wrong_publisher_spki_pin(self):
        self.write_zip()
        self.pins["trust"]["keys"][0]["spkiSha256"] = "0" * 64
        self.reject("publisher signature rejected")

    def test_rejects_revoked_authority(self):
        self.write_zip()
        self.pins["trust"]["keys"][0]["revoked"] = True
        self.reject("inactive publisher authority")

    def test_rejects_payload_tampering_with_valid_signature(self):
        self.entries[-1] = (self.entries[-1][0], b"X" * len(self.payload))
        self.write_zip()
        self.reject("payload hash mismatch")

    def test_rejects_duplicate_zip_members(self):
        self.entries.append(self.entries[-1])
        self.write_zip()
        self.reject("duplicate or excessive ZIP entries")

    def test_rejects_path_traversal(self):
        self.entries.append(("fixture/../../escape", b"no"))
        self.write_zip()
        self.reject("unexpected ZIP file")
        self.assertFalse((self.base / "escape").exists())

    def test_rejects_zip_symlink(self):
        link = zipfile.ZipInfo("fixture/escape")
        link.create_system = 3
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        self.entries.append((link, b"/etc/passwd"))
        self.write_zip()
        self.reject("ZIP link or special entry")

    def test_rejects_missing_payload(self):
        self.entries.pop()
        self.write_zip()
        self.reject("missing release files")

    def test_refuses_existing_release_without_changing_it(self):
        self.write_zip()
        result = self.run_stage()
        with self.assertRaisesRegex(Exception, "release already exists"):
            self.run_stage()
        self.assertEqual((Path(result["path"]) / "payloads/api-server.tar.gz").read_bytes(), self.payload)

    def test_refuses_archive_symlink(self):
        self.write_zip()
        link = self.base / "link.zip"
        link.symlink_to(self.archive)
        self.archive = link
        self.reject("Too many levels")

    def test_refuses_world_writable_staging_root(self):
        self.write_zip()
        self.root.mkdir(mode=0o777)
        self.root.chmod(0o777)
        self.reject("unsafe staging root permissions")

    def test_embedded_verifier_matches_existing_source_exactly(self):
        original = (HERE.parent / "product-packages/verify-release-signature.mjs").read_text()
        self.assertEqual(stager.VERIFY_JS, original)

    def test_pinned_public_authority_matches_external_registry(self):
        original = json.loads((HERE.parent.parent / "deploy/google-cloud/publisher-trust.json").read_text())
        self.assertEqual(stager.PINS["trust"], original)


if __name__ == "__main__":
    unittest.main()
