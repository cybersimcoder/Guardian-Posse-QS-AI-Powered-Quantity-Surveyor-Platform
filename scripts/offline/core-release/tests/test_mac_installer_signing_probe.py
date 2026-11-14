"""Synthetic package bytes and tool responses only; no real signing/Apple calls."""
import ast
import base64
import gzip
import hashlib
import html
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import probe_mac_installer_signing as probe
import render_mac_installer_signing_probe as renderer
import mac_release_signatures as signatures

PIN = "f" * 64
DISPLAY = (
    "Status: signed by a developer certificate issued by Apple for distribution\n"
    "Signed with a trusted timestamp on: Nov 13, 2026\nCertificate Chain:\n"
    " 1. Developer ID Installer: Synthetic fixture (" + probe.TEAM + ")\n"
    "    SHA256 Fingerprint:\n     " +
    " ".join(probe.CERTIFICATE_SHA256[i:i+2] for i in range(0, 64, 2)) +
    "\n 2. Developer ID Certification Authority\n"
)


class ProbeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / probe.FOLDER
        for mocked in (
                patch.object(probe, "root_path", return_value=self.root),
                patch.object(probe.platform, "system", return_value="Darwin"),
                patch.object(probe.platform, "machine", return_value="arm64")):
            mocked.start()
            self.addCleanup(mocked.stop)
        self.calls = []

    def fake(self, args):
        self.calls.append(args)
        self.assertEqual(args, probe.commands(self.root)[len(self.calls)-1])
        if args[0] == probe.TOOLS[3]:
            return DISPLAY
        Path(args[-1]).write_bytes(b"SYNTHETIC-NOT-DISTRIBUTABLE:" + args[0].encode())
        return ""

    def execute(self, **kwargs):
        return probe.execute(PIN, approve=True, check=lambda: None, run=kwargs.get("run", self.fake))

    def prepare_payload(self):
        self.root.mkdir(mode=0o700)
        (self.root / "payload").mkdir(mode=0o700)
        probe.write_new(self.root / "payload/NEVER-INSTALL.txt", probe.TEXT)

    def test_success_has_exact_one_signing_call_retained_receipt_and_no_release_claim(self):
        result = self.execute()
        self.assertEqual(result["status"], "DISPOSABLE_INSTALLER_SIGNING_TIMESTAMP_VERIFIED_NOT_RELEASE_ACCEPTED",
                         json.dumps(result))
        self.assertEqual(len(self.calls), 4)
        self.assertEqual(self.calls[2][1:4], ["--sign", probe.CERTIFICATE_SHA1, "--timestamp"])
        self.assertEqual(result["productsignInvocationAttempts"], 1)
        self.assertTrue(result["signatureAndTimestampVerified"])
        self.assertTrue(result["receiptWritten"])
        self.assertEqual(json.loads((self.root / "probe-report.json").read_text()), result)
        self.assertEqual((self.root / "payload/NEVER-INSTALL.txt").read_bytes(), probe.TEXT)
        for flag in ("packageInstalled", "packageOpened", "appExecuted", "nodeExecuted",
                     "stageRead", "keysCreated", "privateKeyExported", "keychainUnlocked",
                     "trustSettingsChanged", "notarizationSubmitted", "applicationIdentityChanged",
                     "baselineRepeated", "servicesChanged", "restartPerformed", "releaseReady"):
            self.assertIs(result[flag], False, flag)
        self.assertNotIn(str(self.root), json.dumps(result))

    def test_repeated_command_cannot_sign_again_or_modify_existing_results(self):
        first = self.execute()
        retained = (self.root / "probe-report.json").read_bytes()
        self.calls.clear()
        second = self.execute()
        self.assertFalse(second["signingAttempted"])
        self.assertEqual(second["reason"], "PROBE_FOLDER_ALREADY_EXISTS_DO_NOT_RETRY_OR_DELETE")
        self.assertEqual(self.calls, [])
        self.assertEqual(retained, (self.root / "probe-report.json").read_bytes())
        self.assertTrue(first["signatureAndTimestampVerified"])

    def test_unapproved_wrong_host_root_mismatched_effective_user_bad_pin_fail_before_writes(self):
        cases = ((False, "Darwin", "arm64", 1000, 1000, PIN),
                 (True, "Linux", "arm64", 1000, 1000, PIN),
                 (True, "Darwin", "x86_64", 1000, 1000, PIN),
                 (True, "Darwin", "arm64", 0, 0, PIN),
                 (True, "Darwin", "arm64", 1000, 2000, PIN),
                 (True, "Darwin", "arm64", 1000, 1000, "bad"))
        for approved, system, machine, uid, euid, pin in cases:
            run, check = Mock(), Mock()
            with patch.object(probe.platform, "system", return_value=system), \
                 patch.object(probe.platform, "machine", return_value=machine), \
                 patch.object(probe.os, "getuid", return_value=uid), \
                 patch.object(probe.os, "geteuid", return_value=euid):
                result = probe.execute(pin, approve=approved, run=run, check=check)
            self.assertFalse(result["signingAttempted"])
            self.assertFalse(self.root.exists())
            run.assert_not_called()
            check.assert_not_called()

    def test_existing_file_directory_or_symlink_is_never_reused_or_removed(self):
        for kind in ("file", "directory", "symlink"):
            if kind == "directory":
                self.root.mkdir()
            elif kind == "symlink":
                self.root.symlink_to(Path(self.temp.name) / "missing")
            else:
                self.root.write_text("PRESERVE")
            self.assertEqual(self.execute()["reason"], "PROBE_FOLDER_ALREADY_EXISTS_DO_NOT_RETRY_OR_DELETE")
            self.assertEqual(self.calls, [])
            if kind == "directory":
                self.root.rmdir()
            else:
                self.root.unlink()

    def test_build_error_retains_folder_and_claims_no_signing(self):
        result = self.execute(run=lambda args: (_ for _ in ()).throw(RuntimeError("PRIVATE PATH /Users/test")))
        self.assertFalse(result["signingAttempted"])
        self.assertEqual(result["phase"], "BUILD_DISPOSABLE_COMPONENT")
        self.assertTrue(result["receiptWritten"])
        self.assertNotIn("PRIVATE PATH", json.dumps(result))
        self.assertEqual(self.execute()["reason"], "PROBE_FOLDER_ALREADY_EXISTS_DO_NOT_RETRY_OR_DELETE")

    def test_signing_failure_or_interrupt_keeps_key_and_timestamp_outcomes_possible_no_retry(self):
        def failed(args):
            if args[0] == probe.TOOLS[2]:
                self.calls.append(args)
                raise KeyboardInterrupt()
            return self.fake(args)
        result = self.execute(run=failed)
        self.assertEqual(result["reason"], "PROBE_INTERRUPTED")
        self.assertTrue(result["signingAttempted"])
        self.assertTrue(result["privateKeyMayHaveBeenUsed"])
        self.assertTrue(result["timestampServiceMayHaveBeenContacted"])
        self.assertFalse(result["signingToolSucceeded"])
        self.assertFalse(result["signatureAndTimestampVerified"])
        self.assertEqual(result["productsignInvocationAttempts"], 1)
        self.assertEqual(len(self.calls), 3)
        self.assertTrue((self.root / "signing-attempt.claim").is_file())

    def test_wrong_role_team_leaf_untrusted_absent_placeholder_or_duplicate_timestamp_refused(self):
        variants = (
            DISPLAY.replace("Developer ID Installer:", "Developer ID Application:"),
            DISPLAY.replace(probe.TEAM, "OTHER12345"),
            DISPLAY.replace("27 dc", "AA AA"),
            DISPLAY.replace("signed by a developer certificate issued by Apple for distribution", "no signature"),
            DISPLAY.replace("Signed with a trusted timestamp on: Nov 13, 2026\n", ""),
            DISPLAY.replace("Nov 13, 2026", "none"),
            DISPLAY.replace("Nov 13, 2026", "unavailable"),
            DISPLAY + "Signed with a trusted timestamp on: Nov 13, 2026\n",
        )
        for value in variants:
            self.assertNotEqual(value, DISPLAY)
            with self.assertRaises(ValueError):
                signatures.validate_installer_identity_display(value, probe.TEAM, probe.CERTIFICATE_SHA256)
        for team, cert in (("", probe.CERTIFICATE_SHA256), (probe.TEAM, "bad")):
            with self.assertRaises(ValueError):
                signatures.validate_installer_identity_display(DISPLAY, team, cert)

    def test_failed_package_verification_is_not_successful_signing_acceptance(self):
        def bad_display(args):
            return "Status: no signature\n" if args[0] == probe.TOOLS[3] else self.fake(args)
        result = self.execute(run=bad_display)
        self.assertTrue(result["signingToolSucceeded"])
        self.assertFalse(result["signatureAndTimestampVerified"])
        self.assertEqual(result["reason"], "INSTALLER_SIGNATURE_OR_TIMESTAMP_VERIFICATION_FAILED")
        self.assertTrue(result["receiptWritten"])

    def test_signed_or_unsigned_mutation_is_detected_after_tool_operation(self):
        def change_unsigned(args):
            output = self.fake(args)
            if args[0] == probe.TOOLS[2]:
                (self.root / "DO-NOT-INSTALL-unsigned.pkg").write_bytes(b"CHANGED")
            return output
        result = self.execute(run=change_unsigned)
        self.assertEqual(result["reason"], "UNSIGNED_INPUT_CHANGED_DURING_SIGNING")
        self.assertFalse(result["signatureAndTimestampVerified"])

    def test_changed_payload_or_extra_script_is_refused(self):
        self.prepare_payload()
        (self.root / "payload/evil.sh").write_text("do not execute")
        with self.assertRaisesRegex(probe.Refusal, "ONLY_TEST_TEXT"):
            probe.validate_work(self.root)
        (self.root / "payload/evil.sh").unlink()
        (self.root / "payload/NEVER-INSTALL.txt").write_bytes(b"SUBSTITUTED")
        with self.assertRaisesRegex(probe.Refusal, "TEXT_CHANGED"):
            probe.validate_work(self.root)

    def test_executable_or_linked_text_cannot_enter_package(self):
        self.prepare_payload()
        payload = self.root / "payload/NEVER-INSTALL.txt"
        payload.chmod(0o700)
        with self.assertRaisesRegex(probe.Refusal, "NONEXECUTABLE"):
            probe.validate_work(self.root)
        payload.chmod(0o600)
        os.link(payload, self.root / "alias")
        with self.assertRaisesRegex(probe.Refusal, "PRIVATE_REGULAR_FILE"):
            probe.validate_work(self.root)

    def test_signed_package_mutation_is_detected_after_verification(self):
        def changed(args):
            if args[0] == probe.TOOLS[3]:
                (self.root / "DO-NOT-INSTALL-signed.pkg").write_bytes(b"SUBSTITUTED")
                return DISPLAY
            return self.fake(args)
        result = self.execute(run=changed)
        self.assertEqual(result["reason"], "SIGNED_PACKAGE_CHANGED_DURING_VERIFICATION")
        self.assertFalse(result["signatureAndTimestampVerified"])

    def test_receipt_write_failure_is_visible_and_does_not_allow_retry(self):
        original = probe.write_new
        def failed(path, data):
            if path.name == "probe-report.json":
                raise OSError("PRIVATE filesystem detail")
            return original(path, data)
        with patch.object(probe, "write_new", side_effect=failed):
            result = self.execute()
        self.assertTrue(result["signatureAndTimestampVerified"])
        self.assertFalse(result["receiptWritten"])
        self.assertEqual(result["status"], "STOPPED_VERIFIED_PROBE_RECEIPT_WRITE_FAILED")
        self.assertNotIn("PRIVATE filesystem", json.dumps(result))
        self.assertEqual(self.execute()["reason"], "PROBE_FOLDER_ALREADY_EXISTS_DO_NOT_RETRY_OR_DELETE")

    def test_home_and_native_tools_must_be_real_protected_and_correctly_owned(self):
        from types import SimpleNamespace
        import stat
        home = Path("/Users/SyntheticProbe")
        def metadata(item):
            tool = str(item) in probe.TOOLS
            return SimpleNamespace(st_mode=(stat.S_IFREG if tool else stat.S_IFDIR) | 0o755,
                                   st_uid=os.getuid() if item == home else 0)
        with patch.object(Path, "home", return_value=home), \
             patch.object(Path, "lstat", autospec=True, side_effect=metadata), \
             patch.object(Path, "stat", autospec=True, side_effect=metadata):
            probe.check_environment()
        def writable(item):
            data = metadata(item)
            if str(item) == probe.TOOLS[2]:
                data.st_mode |= 0o020
            return data
        with patch.object(Path, "home", return_value=home), \
             patch.object(Path, "lstat", autospec=True, side_effect=writable):
            with self.assertRaisesRegex(probe.Refusal, "UNSAFE_HOME_OR_SYSTEM"):
                probe.check_environment()

    def test_operation_guard_forbids_key_export_unlock_install_notary_wrong_signer_or_no_timestamp(self):
        args = probe.commands(self.root)
        wrong_signer = list(args[2])
        wrong_signer[2] = "a" * 40
        no_stamp = list(args[2])
        no_stamp[3] = "--timestamp=none"
        with patch.object(subprocess, "Popen") as spawn:
            for command in (["sudo", "installer", "-pkg", "probe.pkg"],
                            ["/usr/bin/security", "export"], ["/usr/bin/security", "unlock-keychain"],
                            ["/usr/bin/xcrun", "notarytool", "submit"], wrong_signer, no_stamp,
                            ["/usr/sbin/pkgutil", "--expand-full", "a", "b"]):
                with self.assertRaises(probe.Refusal):
                    probe.native(command)
            spawn.assert_not_called()

    def test_native_runner_checks_private_inputs_and_never_overwrites(self):
        self.prepare_payload()
        (self.root / "DO-NOT-INSTALL-component.pkg").write_bytes(b"DO NOT OVERWRITE")
        with patch.object(subprocess, "Popen") as spawn:
            with self.assertRaisesRegex(probe.Refusal, "NO_OVERWRITE"):
                probe.native(probe.commands(self.root)[0])
            spawn.assert_not_called()

    def test_native_runner_enforces_closed_stdin_safe_environment_output_and_timeout_bounds(self):
        self.prepare_payload()
        original = subprocess.Popen
        def harmless(args, **kwargs):
            self.assertEqual(set(kwargs["env"]), {"PATH", "LC_ALL"})
            self.assertEqual(kwargs["stdin"], subprocess.DEVNULL)
            self.assertNotIn("shell", kwargs)
            self.assertTrue(kwargs["start_new_session"])
            return original([sys.executable, "-I", "-B", "-c", source], **kwargs)
        for source, timeout, failure in (
                ("import sys;print('PUBLIC');print('ERR',file=sys.stderr)", 5, None),
                ("print('X'*270000)", 5, "OUTPUT_BOUND"),
                ("import time;time.sleep(10)", 0.05, "TIMEOUT"),
                ("raise SystemExit(1)", 5, "REJECTED_OPERATION")):
            (self.root / "tool-1.log").unlink(missing_ok=True)
            with patch.object(subprocess, "Popen", side_effect=harmless):
                if failure:
                    with self.assertRaisesRegex(probe.Refusal, failure):
                        probe.native(probe.commands(self.root)[0], timeout=timeout)
                else:
                    self.assertIn("ERR", probe.native(probe.commands(self.root)[0], timeout=timeout))

    def test_native_failure_keeps_private_log_and_returns_only_redacted_diagnostics(self):
        self.prepare_payload()
        original = subprocess.Popen
        def harmless(args, **kwargs):
            return original([sys.executable, "-I", "-B", "-c",
                             "print('Could not find appropriate signing identity /Users/PRIVATE');"
                             "raise SystemExit(2)"], **kwargs)
        with patch.object(subprocess, "Popen", side_effect=harmless):
            with self.assertRaises(probe.NativeFailure) as caught:
                probe.native(probe.commands(self.root)[0])
        error = caught.exception
        self.assertEqual(error.diagnostics["exitCode"], 2)
        self.assertEqual(error.diagnostics["messageCategory"], "PINNED_IDENTITY_UNAVAILABLE_MESSAGE")
        self.assertNotIn("PRIVATE", json.dumps(error.diagnostics))
        self.assertIn("PRIVATE", (self.root / "tool-1.log").read_text())
        self.assertEqual((self.root / "tool-1.log").stat().st_mode & 0o777, 0o600)

    def test_delivered_command_contains_exact_modules_hash_and_one_copy_button(self):
        command, pin = renderer.build()
        page = renderer.render()
        field = re.search(r'<textarea id="command"[^>]*>(.*?)</textarea>', page, re.S)
        self.assertEqual(html.unescape(field[1]), command)
        self.assertEqual(page.count("<button "), 1)
        program = command.split("\n", 1)[1].rsplit(renderer.MARKER + "\n", 1)[0]
        tree = ast.parse(program)
        packed = next(node.value.args[0].value for node in ast.walk(tree)
                      if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == "packed"
                                                            for t in node.targets))
        packed = base64.b64decode(packed)
        self.assertEqual(hashlib.sha256(packed).hexdigest(), pin)
        for name, source in json.loads(gzip.decompress(packed)).items():
            self.assertEqual(source, (renderer.HERE / (name + ".py")).read_text())
        for phrase in ("WI-SIGN-23", "Never open or install", "Do not delete/rename",
                       "Always Allow", "No automatic retries", "releaseReady", "180 seconds"):
            self.assertIn(phrase, page)

    def test_wrong_host_and_tampered_payload_stop_without_signing_or_folders(self):
        command, pin = renderer.build()
        for current in (command, command.replace(pin, "0"*64)):
            completed = subprocess.run(["/bin/bash"], input=current, text=True,
                                       capture_output=True, timeout=10)
            report = json.loads(next(line for line in completed.stdout.splitlines() if line.startswith("{")))
            self.assertFalse(report["signingAttempted"])
            self.assertTrue(report["status"].startswith("STOPPED"))
            self.assertFalse(self.root.exists())
            self.assertIn(renderer.MARKER + "_END", completed.stdout)

    def test_full_delivered_loader_and_probe_run_with_only_synthetic_mac_tools(self):
        command, _ = renderer.build()
        program = command.split("\n", 1)[1].rsplit(renderer.MARKER + "\n", 1)[0]
        wrapper = (
            "import sys,platform,subprocess\nfrom pathlib import Path\n"
            "platform.system=lambda:'Darwin'\nplatform.machine=lambda:'arm64'\n"
            "def no_native(*a,**kw):raise AssertionError('NO REAL APPLE TOOLS IN TEST')\n"
            "subprocess.Popen=no_native\n"
            "def fake_run(args):\n"
            " if args[0]=='/usr/sbin/pkgutil':return " + repr(DISPLAY) + "\n"
            " Path(args[-1]).write_bytes(b'SYNTHETIC PROBE NOT DISTRIBUTABLE')\n"
            " return ''\n"
            "def inject(frame,event,arg):\n"
            " if event=='call' and frame.f_code.co_name=='execute' and frame.f_code.co_filename=='<embedded-probe_mac_installer_signing>':\n"
            "  frame.f_globals['check_environment']=lambda:None\n"
            "  frame.f_globals['root_path']=lambda:Path(" + repr(str(self.root)) + ")\n"
            "  frame.f_globals['native']=fake_run\n"
            "sys.setprofile(inject)\nexec(compile(" + repr(program) + ",'<synthetic-probe-loader>','exec'))\n"
        )
        completed = subprocess.run([sys.executable, "-I", "-B", "-c", wrapper],
                                   capture_output=True, text=True, timeout=10)
        self.assertEqual(completed.returncode, 0, completed.stdout + completed.stderr)
        report = json.loads(next(line for line in completed.stdout.splitlines() if line.startswith("{")))
        self.assertTrue(report["signatureAndTimestampVerified"], report)
        self.assertFalse(report["releaseReady"])
        self.assertTrue(report["receiptWritten"])


if __name__ == "__main__":
    unittest.main()
