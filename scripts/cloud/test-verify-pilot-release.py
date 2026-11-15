#!/usr/bin/env python3
"""Real P-256 fixture verification and installation guards; no cloud or app execution."""
import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, HERE / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


verifier = load("pilot_verifier", "verify-pilot-release.py")
fixtures = load("stage_fixtures", "test-stage-pilot-release.py")


class VerifierTests(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.StageTests("runTest")
        self.fixture.setUp()
        self.addCleanup(self.fixture.doCleanups)
        self.fixture.write_zip()
        staged = self.fixture.run_stage()
        self.release = Path(staged["path"])
        self.pins = copy.deepcopy(self.fixture.pins)
        self.pins["trust"]["keys"][0]["algorithm"] = "ECDSA_P256_SHA256"
        self.pins["filesCount"] = 3
        self.pins["componentsCount"] = 1

    def verify(self):
        return verifier.verify_release(
            self.release, fixtures.NODE, self.pins, owner=os.geteuid(),
            anchor=self.fixture.base, check_runtime=False, work_root=self.fixture.base)

    def replace(self, name, data):
        path = self.release / name
        path.chmod(0o644)
        path.write_bytes(data)
        path.chmod(0o444)

    def test_real_p256_signature_and_all_bytes_pass_without_application_execution(self):
        with patch.dict(os.environ, {"NODE_OPTIONS": "--require /never-load-me.js"}):
            result = self.verify()
        self.assertEqual(result["status"], "PILOT_SIGNED_ARCHIVES_VERIFIED")
        self.assertTrue(result["publisherSignatureVerified"])
        self.assertEqual(result["filesVerified"], 3)
        for flag in ["applicationStarted", "extractedRuntimeVerified", "serviceGateWired"]:
            self.assertFalse(result[flag])

    def test_embedded_verifier_and_pins_do_not_drift(self):
        original = (HERE.parent / "product-packages/verify-release-signature.mjs").read_text()
        self.assertEqual(verifier.VERIFY_JS, original)
        self.assertEqual(verifier.PINS["trust"], fixtures.stager.PINS["trust"])
        self.assertEqual(verifier.PINS["manifestSha256"], fixtures.stager.PINS["manifestSha256"])

    def test_payload_tampering_is_rejected(self):
        self.replace("payloads/api-server.tar.gz", b"x" * len(self.fixture.payload))
        with self.assertRaisesRegex(RuntimeError, "payload hash mismatch"):
            self.verify()

    def test_manifest_tampering_is_rejected_before_signature_execution(self):
        self.replace("release-manifest.json", b"{}")
        with patch.object(subprocess, "run") as run:
            with self.assertRaisesRegex(RuntimeError, "manifest pin mismatch"):
                self.verify()
            run.assert_not_called()

    def test_invalid_signature_is_rejected(self):
        envelope = json.loads((self.release / "release-signature.json").read_text())
        envelope["signature"] = "AAAA"
        self.replace("release-signature.json", json.dumps(envelope).encode())
        with self.assertRaisesRegex(RuntimeError, "publisher signature rejected"):
            self.verify()

    def test_wrong_key_id_and_algorithm_are_rejected(self):
        for field, value in [("keyId", "other-key"), ("algorithm", "Ed25519")]:
            with self.subTest(field=field):
                original = (self.release / "release-signature.json").read_bytes()
                envelope = json.loads(original)
                envelope[field] = value
                self.replace("release-signature.json", json.dumps(envelope).encode())
                with self.assertRaisesRegex(RuntimeError, "unexpected signing authority"):
                    self.verify()
                self.replace("release-signature.json", original)

    def test_wrong_spki_is_rejected(self):
        self.pins["trust"]["keys"][0]["spkiSha256"] = "0" * 64
        with self.assertRaisesRegex(RuntimeError, "publisher signature rejected"):
            self.verify()

    def test_revoked_and_ambiguous_keys_are_rejected(self):
        self.pins["trust"]["keys"][0]["revoked"] = True
        with self.assertRaisesRegex(RuntimeError, "inactive or ambiguous"):
            self.verify()
        self.pins["trust"]["keys"][0].pop("revoked")
        self.pins["trust"]["keys"] *= 2
        with self.assertRaisesRegex(RuntimeError, "inactive or ambiguous"):
            self.verify()

    def test_extra_file_or_empty_directory_is_rejected(self):
        for directory in [False, True]:
            with self.subTest(directory=directory):
                extra = self.release / "unexpected"
                extra.mkdir() if directory else extra.write_bytes(b"extra")
                with self.assertRaisesRegex(RuntimeError, "unexpected or missing"):
                    self.verify()
                extra.rmdir() if directory else extra.unlink()

    def test_missing_file_is_rejected(self):
        (self.release / "payloads/api-server.tar.gz").unlink()
        with self.assertRaises(FileNotFoundError):
            self.verify()

    def test_symlink_or_hardlink_payload_is_rejected(self):
        path = self.release / "payloads/api-server.tar.gz"
        path.unlink()
        target = self.fixture.base / "outside"
        target.write_bytes(self.fixture.payload)
        path.symlink_to(target)
        with self.assertRaisesRegex(RuntimeError, "unsafe type"):
            self.verify()
        path.unlink()
        os.link(target, path)
        with self.assertRaisesRegex(RuntimeError, "hardlinked"):
            self.verify()

    def test_symlinked_directory_is_rejected(self):
        (self.release / "alias").symlink_to(self.release / "payloads", target_is_directory=True)
        with self.assertRaisesRegex(RuntimeError, "unsafe type"):
            self.verify()

    def test_writable_file_or_ancestor_is_rejected(self):
        path = self.release / "payloads/api-server.tar.gz"
        path.chmod(0o666)
        with self.assertRaisesRegex(RuntimeError, "unsafe type"):
            self.verify()
        path.chmod(0o444)
        self.fixture.base.chmod(0o777)
        with self.assertRaisesRegex(RuntimeError, "unsafe type"):
            self.verify()
        self.fixture.base.chmod(0o700)

    def test_wrong_owner_and_wrong_counts_are_rejected(self):
        with self.assertRaisesRegex(RuntimeError, "unsafe type"):
            verifier.verify_release(self.release, fixtures.NODE, self.pins,
                                    owner=os.geteuid() + 1, anchor=self.fixture.base,
                                    check_runtime=False)
        self.pins["filesCount"] = 99
        with self.assertRaisesRegex(RuntimeError, "wrong file count"):
            self.verify()

    def test_detects_payload_change_after_hashing(self):
        real = verifier.read_checked
        def changed(path, *args, **kwargs):
            result = real(path, *args, **kwargs)
            if str(path).endswith("api-server.tar.gz"):
                self.replace("payloads/api-server.tar.gz", b"z" * len(self.fixture.payload))
            return result
        with patch.object(verifier, "read_checked", side_effect=changed):
            with self.assertRaisesRegex(RuntimeError, "release changed"):
                self.verify()

    def test_node_timeout_fails_closed(self):
        with patch.object(subprocess, "run", side_effect=subprocess.TimeoutExpired("node", 30)):
            with self.assertRaises(subprocess.TimeoutExpired):
                self.verify()

    def test_temporary_metadata_ignores_inherited_tmpdir(self):
        with patch.dict(os.environ, {"TMPDIR": "/must-not-be-used"}):
            self.assertEqual(self.verify()["status"], "PILOT_SIGNED_ARCHIVES_VERIFIED")


class InstallationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.destination = self.base / "libexec/guardian/verify.py"
        self.source = b"fixture verifier bytes\n"

    def publish(self):
        verifier.publish_verifier(self.source, self.destination,
                                  owner=os.geteuid(), anchor=self.base)

    def test_installs_read_only_and_reuses_identical_bytes(self):
        self.publish()
        initial = self.destination.stat()
        self.assertEqual(initial.st_mode & 0o777, 0o444)
        self.assertEqual(initial.st_nlink, 1)
        self.publish()
        self.assertEqual(self.destination.stat().st_ino, initial.st_ino)
        self.assertEqual(self.destination.read_bytes(), self.source)

    def test_different_existing_verifier_is_never_overwritten(self):
        self.publish()
        self.source = b"replacement"
        with self.assertRaises(RuntimeError):
            self.publish()
        self.assertEqual(self.destination.read_bytes(), b"fixture verifier bytes\n")

    def test_symlinked_destination_or_parent_is_rejected(self):
        self.destination.parent.mkdir(parents=True)
        outside = self.base / "outside"
        outside.write_bytes(b"untouched")
        self.destination.symlink_to(outside)
        with self.assertRaisesRegex(RuntimeError, "unsafe type"):
            self.publish()
        self.assertEqual(outside.read_bytes(), b"untouched")
        self.destination.unlink()
        self.destination.parent.rmdir()
        self.destination.parent.symlink_to(self.base, target_is_directory=True)
        with self.assertRaisesRegex(RuntimeError, "unsafe type"):
            self.publish()

    def test_no_installation_when_release_verification_fails(self):
        with patch.object(verifier, "require_target"), \
                patch.object(verifier, "verify_release", side_effect=RuntimeError("tampered")), \
                patch.object(verifier, "publish_verifier") as publish:
            with self.assertRaisesRegex(RuntimeError, "tampered"):
                verifier.install_from_source(self.source)
            publish.assert_not_called()

    def test_installed_bytes_are_rechecked_in_isolated_fresh_python(self):
        checked = {"status": "PILOT_SIGNED_ARCHIVES_VERIFIED", "serviceGateWired": False}
        with patch.object(verifier, "require_target"), \
                patch.object(verifier, "verify_release") as verify, \
                patch.object(verifier, "publish_verifier") as publish, \
                patch.object(subprocess, "run", return_value=subprocess.CompletedProcess(
                    [], 0, json.dumps(checked), "")) as run, \
                patch("builtins.print"):
            verifier.install_from_source(self.source)
        verify.assert_called_once()
        publish.assert_called_once_with(self.source)
        self.assertEqual(run.call_args.args[0], ["/usr/bin/python3", "-I", str(verifier.INSTALL)])
        self.assertEqual(run.call_args.kwargs["env"], {"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"})
        self.assertTrue(run.call_args.kwargs["check"])


if __name__ == "__main__":
    unittest.main()
