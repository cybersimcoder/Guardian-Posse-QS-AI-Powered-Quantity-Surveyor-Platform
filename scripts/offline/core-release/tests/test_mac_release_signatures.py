"""Synthetic signed-artifact outputs only; no native qualification or signing."""
import copy
import hashlib
import json
import os
from pathlib import Path
import plistlib
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import mac_release_signatures as signatures

POLICY = {
    "schema": "gp.mac-release.apple-policy.v1", "teamId": "SYNTH12345",
    "applicationCertificateSha1": "a" * 40, "installerCertificateSha256": "b" * 64,
    "bundleId": "works.kojie.guardian-posse-offline",
}
DISPLAY = ("Identifier=works.kojie.guardian-posse-offline\nTeamIdentifier=SYNTH12345\n"
           "Timestamp=Nov 13, 2026 at 12:00:00 PM\nCodeDirectory flags=0x10000(runtime)\n")
INSTALLER = ("Status: signed by a developer certificate issued by Apple for distribution\n"
             "Signed with a trusted timestamp on: Nov 13, 2026\nCertificate Chain:\n"
             " 1. Developer ID Installer: Synthetic fixture (SYNTH12345)\n"
             "    SHA256 Fingerprint:\n     " + " ".join(["BB"] * 32) +
             "\n 2. Developer ID Certification Authority\n    SHA256 Fingerprint:\n     " +
             " ".join(["CC"] * 32) + "\n")


class SignatureTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.package = self.root / "media/mac-hub-arm64.pkg"
        self.package.parent.mkdir()
        self.package.write_bytes(b"SYNTHETIC PACKAGE: NOT DISTRIBUTABLE")
        self.package_hash = hashlib.sha256(self.package.read_bytes()).hexdigest()
        self.app = self.make_app(self.root)
        self.calls = []
        original_temp = tempfile.mkdtemp
        mocked = patch.object(signatures.tempfile, "mkdtemp",
                              side_effect=lambda prefix: original_temp(prefix=prefix, dir=self.root))
        mocked.start()
        self.addCleanup(mocked.stop)

    def make_app(self, parent):
        app = parent / "Guardian Posse.app"
        executable = app / "Contents/MacOS/Owner"
        executable.parent.mkdir(parents=True)
        executable.write_bytes(b"SYNTHETIC ARM64 OWNER")
        executable.chmod(0o755)
        (executable.parent / "AAA-not-the-declared-executable").write_bytes(b"do not select me")
        (app / "Contents/Info.plist").write_bytes(plistlib.dumps({
            "CFBundleIdentifier": POLICY["bundleId"], "CFBundleExecutable": "Owner"}))
        return app

    def fake(self, args):
        self.calls.append(args)
        if args[:2] == ["/usr/bin/codesign", "--verify"]:
            requirement = args[args.index("-R") + 1]
            for wanted in (POLICY["applicationCertificateSha1"], POLICY["teamId"], POLICY["bundleId"],
                           "anchor apple generic", "1.2.840.113635.100.6.1.13"):
                self.assertIn(wanted, requirement)
            return ""
        if args[:2] == ["/usr/bin/codesign", "--display"]:
            return DISPLAY
        if args[0] == "/usr/bin/lipo":
            self.assertTrue(args[-1].endswith("/Owner"), "must use CFBundleExecutable, not first file")
            return "arm64\n"
        if args[:2] == ["/usr/sbin/pkgutil", "--check-signature"]:
            return INSTALLER
        if args[:2] == ["/usr/sbin/pkgutil", "--expand-full"]:
            expanded = Path(args[-1])
            expanded.mkdir()
            self.make_app(expanded)
            return ""
        if args[:3] == ["/usr/bin/xcrun", "stapler", "validate"] or args[0] == "/usr/sbin/spctl":
            return ""
        raise AssertionError("unexpected Apple operation")

    def test_app_requirement_pins_leaf_team_bundle_and_uses_declared_binary(self):
        result = signatures.validate_app(self.app, POLICY, self.fake)
        self.assertFalse(result["appExecuted"])
        self.assertEqual(result["applicationSignature"], "approved-leaf-team-bundle-verified")

    def test_wrong_bundle_team_timestamp_runtime_architecture_are_refused(self):
        changes = (
            ("Identifier=" + POLICY["bundleId"], "Identifier=unrelated.bundle"),
            ("TeamIdentifier=SYNTH12345", "TeamIdentifier=OTHER12345"),
            ("Timestamp=Nov 13, 2026 at 12:00:00 PM", "Timestamp=none"),
            ("flags=0x10000(runtime)", "flags=0x0(none)"))
        for old, new in changes:
            def changed(args):
                return DISPLAY.replace(old, new) if "--display" in args else self.fake(args)
            with self.assertRaises(ValueError):
                signatures.validate_app(self.app, POLICY, changed)
        def wrong_arch(args):
            return "arm64 x86_64" if "-archs" in args else self.fake(args)
        with self.assertRaises(ValueError):
            signatures.validate_app(self.app, POLICY, wrong_arch)

    def test_invalid_signature_wrong_certificate_or_revoked_signature_stops(self):
        def rejected(args):
            if "--verify" in args:
                raise ValueError("Apple verification rejected wrong or revoked leaf")
            return self.fake(args)
        with self.assertRaises(ValueError):
            signatures.validate_app(self.app, POLICY, rejected)

    def test_linked_or_wrong_declared_executable_and_bundle_info_refused(self):
        executable = self.app / "Contents/MacOS/Owner"
        executable.unlink()
        executable.symlink_to(executable.parent / "AAA-not-the-declared-executable")
        with self.assertRaises(ValueError):
            signatures.validate_app(self.app, POLICY, self.fake)
        self.assertEqual(self.calls, [])
        executable.unlink()
        executable.write_bytes(b"fixture")
        executable.chmod(0o755)
        info = self.app / "Contents/Info.plist"
        info.write_bytes(plistlib.dumps({"CFBundleIdentifier": "wrong", "CFBundleExecutable": "Owner"}))
        with self.assertRaises(ValueError):
            signatures.validate_app(self.app, POLICY, self.fake)

    def test_installer_leaf_not_intermediate_is_pinned(self):
        result = signatures.validate_installer_display(INSTALLER, POLICY)
        self.assertEqual(result["installerSignature"], "approved-leaf-team-verified")
        wrong_policy = dict(POLICY, installerCertificateSha256="c" * 64)
        with self.assertRaises(ValueError):
            signatures.validate_installer_display(INSTALLER, wrong_policy)
        for changed in (INSTALLER.replace("SYNTH12345", "OTHER12345"),
                        INSTALLER.replace("Developer ID Installer:", "Developer ID Application:"),
                        INSTALLER.replace("Status: signed", "Status: unsigned"),
                        INSTALLER.replace("Signed with a trusted timestamp on:", "No timestamp:"),
                        INSTALLER.replace("BB BB", "BB", 1)):
            with self.assertRaises(ValueError):
                signatures.validate_installer_display(changed, POLICY)

    def test_final_package_checks_both_publishers_notarization_gatekeeper_and_hash(self):
        result = signatures.validate_package(self.package, POLICY, self.package_hash, self.fake)
        self.assertEqual(result["status"], "APPLE_SIGNATURE_CHECKS_PASSED_NOT_RELEASE_ACCEPTED")
        self.assertEqual(result["packageSha256"], self.package_hash)
        self.assertFalse(result["releaseReady"])
        self.assertFalse(result["installed"])
        self.assertFalse(result["appExecuted"])
        self.assertEqual(sum(args[0] == "/usr/sbin/spctl" for args in self.calls), 2)

    def test_package_bad_hash_blocked_before_apple_tools(self):
        with self.assertRaises(ValueError):
            signatures.validate_package(self.package, POLICY, "0" * 64, self.fake)
        self.assertEqual(self.calls, [])

    def test_stapler_gatekeeper_or_tampering_cannot_pass(self):
        for target in ("stapler", "/usr/sbin/spctl"):
            def reject(args):
                if target in args:
                    raise ValueError("synthetic trust rejection")
                return self.fake(args)
            with self.assertRaises(ValueError):
                signatures.validate_package(self.package, POLICY, self.package_hash, reject)
        def changed(args):
            result = self.fake(args)
            if "--expand-full" in args:
                self.package.write_bytes(b"changed exact bytes")
            return result
        with self.assertRaises(ValueError):
            signatures.validate_package(self.package, POLICY, self.package_hash, changed)

    def test_zero_or_multiple_packaged_apps_refused(self):
        for count in (0, 2):
            def expanded(args):
                if "--expand-full" not in args:
                    return self.fake(args)
                output = Path(args[-1])
                output.mkdir()
                for index in range(count):
                    parent = output / str(index)
                    parent.mkdir()
                    self.make_app(parent)
                return ""
            with self.assertRaises(ValueError):
                signatures.validate_package(self.package, POLICY, self.package_hash, expanded)

    def test_external_policy_checksum_schema_duplicates_and_location_are_enforced(self):
        policy = self.root / "approved.json"
        policy.write_text(json.dumps(POLICY))
        pin = hashlib.sha256(policy.read_bytes()).hexdigest()
        self.assertEqual(signatures.load_policy(policy, pin, self.package.parent), POLICY)
        with self.assertRaises(ValueError):
            signatures.load_policy(policy, "0" * 64, self.package.parent)
        with self.assertRaises(ValueError):
            signatures.load_policy(policy, pin, self.root)
        policy.write_text('{"schema":"one","schema":"two"}')
        with self.assertRaises(ValueError):
            signatures.load_policy(policy, hashlib.sha256(policy.read_bytes()).hexdigest(), self.package.parent)
        for key in POLICY:
            bad = copy.deepcopy(POLICY)
            bad.pop(key)
            with self.assertRaises(ValueError):
                signatures.validate_policy(bad)
        bad = dict(POLICY, bundleId='"; run something')
        with self.assertRaises(ValueError):
            signatures.validate_policy(bad)

    def test_operation_guard_rejects_signing_and_submitting_before_spawn(self):
        with patch.object(subprocess, "Popen") as spawn:
            for args in (["/usr/bin/codesign", "--sign", "id", str(self.app)],
                         ["/usr/bin/xcrun", "notarytool", "submit", str(self.package)]):
                with self.assertRaises(ValueError):
                    signatures.native_run(args)
            spawn.assert_not_called()

    def test_actual_pipe_runner_merges_stderr_and_enforces_timeout_and_output_bound(self):
        original = subprocess.Popen
        def harmless(args, **kwargs):
            self.assertEqual(set(kwargs["env"]), {"PATH", "LC_ALL"})
            return original([sys.executable, "-I", "-B", "-c", source], **kwargs)
        for source, timeout, failure in (
                ("import sys; print('DISPLAY',file=sys.stderr)", 5, False),
                ("import time; time.sleep(10)", 0.05, True),
                ("print('X'*1100000)", 5, True)):
            with patch.object(subprocess, "Popen", side_effect=harmless):
                args = ["/usr/bin/codesign", "--display", "--verbose=4", str(self.app)]
                if failure:
                    with self.assertRaises(ValueError):
                        signatures.native_run(args, timeout)
                else:
                    self.assertIn("DISPLAY", signatures.native_run(args, timeout))


if __name__ == "__main__":
    unittest.main()
