#!/usr/bin/env python3
"""Quarantined packaging fixtures; no real Mac signature or release authority."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location(
    "mac_package", Path(__file__).with_name("package-gp-rtos-mac-candidate.py"))
pkg = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(pkg)
COMMIT, TEAM = "a" * 40, "ABCDE12345"


class MacPackagingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.root.chmod(0o700)
        self.candidate = self.root / "candidate"
        self.candidate.mkdir(mode=0o700)
        self.data = b"SYNTHETIC fixture, not an Apple binary"
        self.digest = hashlib.sha256(self.data).hexdigest()
        self.binary = self.candidate / "gp_rtos_service"
        self.binary.write_bytes(self.data)
        self.binary.chmod(0o700)
        self.manifest = self.candidate / "candidate-manifest.txt"
        self.manifest.write_text(
            f"source_commit={COMMIT}\nbinary_sha256={'b' * 64}\narchitecture=arm64\nreadiness=NOT_READY\n")
        self.manifest.chmod(0o600)
        self.output = self.root / "candidate.tar.gz"

    def run_package(self, digest=None):
        with patch.object(pkg.platform, "system", return_value="Darwin"), \
             patch.object(pkg.platform, "machine", return_value="arm64"):
            return pkg.package(self.candidate, self.output, COMMIT, digest or self.digest, TEAM)

    def test_non_mac_cannot_package(self):
        with patch.object(pkg.platform, "system", return_value="Linux"):
            with self.assertRaisesRegex(ValueError, "ARM64 Mac"):
                pkg.package(self.candidate, self.output, COMMIT, self.digest, TEAM)
        self.assertFalse(self.output.exists())

    def test_valid_snapshot_archive_matches_installer_contract_without_touching_inputs(self):
        before = {p.name: p.read_bytes() for p in self.candidate.iterdir()}
        with patch.object(pkg, "verify_mac_binary") as verify:
            report = self.run_package()
        verify.assert_called_once()
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.candidate.iterdir()})
        with tarfile.open(self.output) as archive:
            self.assertEqual(archive.getnames(), ["gp_rtos_service", "candidate-manifest.txt"])
            self.assertTrue(all(member.isfile() for member in archive))
            self.assertEqual(archive.extractfile("gp_rtos_service").read(), self.data)
            rows = archive.extractfile("candidate-manifest.txt").read().decode().splitlines()
            self.assertEqual(rows[1], "binary_sha256=" + self.digest)
            self.assertEqual(rows[2:], ["architecture=arm64", "readiness=NOT_READY"])
        self.assertEqual(self.output.stat().st_mode & 0o777, 0o600)
        self.assertEqual(report["archivePublisherSignature"], "NOT_CREATED")
        self.assertEqual(report["activation"], "NOT_PERFORMED")
        self.assertEqual(report["sourceReproducibility"], "NOT_VERIFIED")
        self.assertEqual(report["originalUnsignedBinarySha256Claim"], "b" * 64)
        self.assertEqual(report["originalBuildManifestSha256"],
                         hashlib.sha256(before["candidate-manifest.txt"]).hexdigest())
        self.assertEqual(report["buildSelfTestEvidence"], "NOT_VERIFIED_NOT_PACKAGED")
        self.assertEqual(report["unsignedToSignedEquivalence"], "NOT_VERIFIED")

    def test_private_self_test_is_not_read_adopted_or_archived(self):
        evidence = self.root / "candidate.self-test"
        evidence.mkdir(mode=0o700)
        # A malformed/missing terminal result cannot be adopted as passing by
        # packaging. Evidence review remains a separate prerequisite/authority.
        original = b'{"passed": true, "readiness": "READY"}'
        (evidence / "result.json").write_bytes(original)
        with patch.object(pkg, "verify_mac_binary"):
            report = self.run_package()
        self.assertEqual((evidence / "result.json").read_bytes(), original)
        self.assertEqual(report["buildSelfTestEvidence"], "NOT_VERIFIED_NOT_PACKAGED")
        with tarfile.open(self.output) as archive:
            self.assertEqual(archive.getnames(), ["gp_rtos_service", "candidate-manifest.txt"])

    def test_hash_mismatch_stops_before_native_verification(self):
        with patch.object(pkg, "verify_mac_binary") as verify:
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                self.run_package("f" * 64)
        verify.assert_not_called()
        self.assertFalse(self.output.exists())

    def test_wrong_manifest_pin_or_readiness_cannot_be_packaged(self):
        for old, new in [(COMMIT, "c" * 40), ("NOT_READY", "READY")]:
            original = self.manifest.read_text()
            self.manifest.write_text(original.replace(old, new))
            with self.assertRaises(ValueError):
                self.run_package()
            self.assertFalse(self.output.exists())
            self.manifest.write_text(original)

    def test_native_verification_failure_retains_inputs_without_archive(self):
        with patch.object(pkg, "verify_mac_binary", side_effect=ValueError("signature rejected")):
            with self.assertRaisesRegex(ValueError, "signature"):
                self.run_package()
        self.assertFalse(self.output.exists())
        self.assertEqual(self.binary.read_bytes(), self.data)
        self.assertEqual(list(self.root.glob(".gp-rtos-package-*")), [])

    def test_timeout_cannot_produce_archive(self):
        with patch.object(pkg, "verify_mac_binary", side_effect=subprocess.TimeoutExpired("spctl", 30)):
            with self.assertRaises(subprocess.TimeoutExpired):
                self.run_package()
        self.assertFalse(self.output.exists())

    def test_existing_output_and_symlinks_are_not_overwritten(self):
        self.output.write_bytes(b"retained release")
        with self.assertRaisesRegex(ValueError, "never overwrite"):
            self.run_package()
        self.assertEqual(self.output.read_bytes(), b"retained release")
        self.output.unlink()
        self.binary.unlink()
        self.binary.symlink_to(self.manifest)
        with self.assertRaises(ValueError):
            self.run_package()
        self.assertFalse(self.output.exists())

    def test_publication_race_preserves_other_archive(self):
        def verify(*_):
            self.output.write_bytes(b"concurrent publisher")
        with patch.object(pkg, "verify_mac_binary", side_effect=verify):
            with self.assertRaises(FileExistsError):
                self.run_package()
        self.assertEqual(self.output.read_bytes(), b"concurrent publisher")

    def test_snapshot_mutation_fails_closed(self):
        def verify(binary, _team):
            binary.write_bytes(b"changed after verification")
        with patch.object(pkg, "verify_mac_binary", side_effect=verify):
            with self.assertRaisesRegex(ValueError, "changed"):
                self.run_package()
        self.assertFalse(self.output.exists())

    def test_native_verification_requires_architecture_team_authority_and_gatekeeper(self):
        def native(args, **_):
            stdout = "arm64\n" if args[0].endswith("lipo") else ""
            stderr = "TeamIdentifier=" + TEAM + "\nAuthority=Developer ID Application: Approved\n"
            return subprocess.CompletedProcess(args, 0, stdout, stderr)
        with patch.object(pkg.subprocess, "run", side_effect=native) as run:
            pkg.verify_mac_binary(self.binary, TEAM)
        self.assertEqual(run.call_count, 4)
        self.assertIn("/usr/sbin/spctl", run.call_args_list[-1].args[0])
        for metadata in ["TeamIdentifier=ZZZZZ12345\nAuthority=Developer ID Application: Bad\n",
                         "TeamIdentifier=" + TEAM + "\nAuthority=Ad Hoc\n"]:
            def wrong(args, **_):
                return subprocess.CompletedProcess(args, 0, "arm64\n", metadata)
            with patch.object(pkg.subprocess, "run", side_effect=wrong):
                with self.assertRaises(ValueError):
                    pkg.verify_mac_binary(self.binary, TEAM)


if __name__ == "__main__":
    unittest.main()
