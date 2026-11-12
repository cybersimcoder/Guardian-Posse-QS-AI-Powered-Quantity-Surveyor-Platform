#!/usr/bin/env python3
"""Real cryptography against disposable fixture keys, never production authority."""
import hashlib
import importlib.util
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location(
    "mac_sign", Path(__file__).with_name("sign-gp-rtos-mac-candidate.py"))
signer = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(signer)


class MacPublisherSigningTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.root.chmod(0o700)
        executable = shutil.which("openssl")
        if not executable:
            self.fail("OpenSSL with Ed25519 raw signing support is a required test prerequisite")
        self.openssl = Path(executable).resolve()
        self.key, self.public = self.root / "fixture.key", self.root / "fixture.pub"
        self.command("genpkey", "-algorithm", "ED25519", "-out", self.key)
        self.command("pkey", "-in", self.key, "-pubout", "-out", self.public)
        self.key.chmod(0o600)
        self.public.chmod(0o600)
        der = self.command("pkey", "-pubin", "-in", self.public, "-outform", "DER").stdout
        self.key_id = hashlib.sha256(der).hexdigest()
        self.archive = self.root / "fixture.tar.gz"
        self.archive.write_bytes(b"SYNTHETIC approved archive bytes; not a Mac release")
        self.archive.chmod(0o600)
        self.digest = hashlib.sha256(self.archive.read_bytes()).hexdigest()
        self.signature = self.root / "fixture.sig"

    def command(self, *args):
        return subprocess.run([str(self.openssl), *map(str, args)],
                              capture_output=True, check=True, timeout=10)

    def sign(self, key_id=None, digest=None, key=None):
        return signer.sign(self.archive, self.signature, key or self.key, self.public,
                           key_id or self.key_id, digest or self.digest, self.openssl)

    def test_detached_signature_verifies_exact_archive_and_preserves_authority(self):
        key_before = self.key.read_bytes()
        report = self.sign()
        self.assertEqual(self.signature.stat().st_size, 64)
        self.assertEqual(self.signature.stat().st_mode & 0o777, 0o600)
        self.assertEqual(self.key.read_bytes(), key_before)
        self.command("pkeyutl", "-verify", "-pubin", "-inkey", self.public,
                     "-rawin", "-in", self.archive, "-sigfile", self.signature)
        self.assertEqual(report["archivePublisherSignature"], "CREATED_AND_VERIFIED")
        self.assertEqual(report["nativeServiceAcceptance"], "NOT_VERIFIED")
        self.assertEqual(report["activation"], "NOT_PERFORMED")

    def test_unpinned_key_is_not_trusted(self):
        with self.assertRaises(ValueError):
            self.sign(key_id="0" * 64)
        self.assertFalse(self.signature.exists())

    def test_changed_archive_is_not_signed(self):
        self.archive.write_bytes(b"changed")
        with self.assertRaises(ValueError):
            self.sign()
        self.assertFalse(self.signature.exists())

    def test_wrong_private_key_is_not_substituted(self):
        other = self.root / "other-fixture.key"
        self.command("genpkey", "-algorithm", "ED25519", "-out", other)
        other.chmod(0o600)
        with self.assertRaises(ValueError):
            self.sign(key=other)
        self.assertFalse(self.signature.exists())

    def test_existing_signature_is_not_overwritten(self):
        self.signature.write_bytes(b"retained signature")
        with self.assertRaises(ValueError):
            self.sign()
        self.assertEqual(self.signature.read_bytes(), b"retained signature")

    def test_insecure_private_key_or_symlink_is_refused(self):
        self.key.chmod(0o644)
        with self.assertRaises(ValueError):
            self.sign()
        self.key.chmod(0o600)
        link = self.root / "key-link"
        link.symlink_to(self.key)
        with self.assertRaises(ValueError):
            self.sign(key=link)
        self.assertFalse(self.signature.exists())

    def test_verification_failure_never_publishes_signature(self):
        real_run = signer.subprocess.run

        def fail_verify(args, **kwargs):
            if "pkeyutl" in args and "-verify" in args:
                raise subprocess.CalledProcessError(1, ["fixture-verification"])
            return real_run(args, **kwargs)

        with patch.object(signer.subprocess, "run", side_effect=fail_verify):
            with self.assertRaises(subprocess.CalledProcessError):
                self.sign()
        self.assertFalse(self.signature.exists())
        self.assertEqual(list(self.root.glob(".gp-rtos-sign-*")), [])


if __name__ == "__main__":
    unittest.main()
