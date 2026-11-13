"""Synthetic public bytes/tool results only; never imports into a real Keychain."""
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
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import import_mac_installer_certificate as importer
import render_mac_installer_import as renderer

PIN = "f" * 64


class ImportTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.raw = b"SYNTHETIC PUBLIC CERTIFICATE, NOT DISTRIBUTABLE".ljust(1481, b".")
        self.cert = self.root / "installer.cer"
        self.cert.write_bytes(self.raw)
        self.cert.chmod(0o600)
        self.fingerprint = hashlib.sha256(self.raw).hexdigest()
        for mocked in (
                patch.object(importer, "CERTIFICATE_SHA256", self.fingerprint),
                patch.object(importer, "login_keychain", return_value=self.root / "login.keychain-db")):
            mocked.start()
            self.addCleanup(mocked.stop)
        self.calls = []
        self.observations = [self.observation(False), self.observation(True)]

    def observation(self, present=True, valid=True):
        entries = [{"teamId": importer.TEAM, "certificateSha256": self.fingerprint,
                    "certificateSha1": importer.CERTIFICATE_SHA1, "validIdentityListed": valid}] if present else []
        return {"status": "PUBLIC_SIGNER_METADATA_OBSERVED_NOT_APPROVED",
                "keychainPublicMetadataRead": True, "installerCandidates": entries,
                "releaseReady": False, "signerApproved": False}

    def fake(self, args):
        self.calls.append(args)
        if args[0] == "/usr/bin/osascript":
            self.assertEqual(args, ["/usr/bin/osascript", "-e", importer.PICKER])
            return str(self.cert) + "\n"
        self.assertEqual(args[:3], ["/usr/bin/security", "add-certificates", "-k"])
        self.assertEqual(Path(args[3]), self.root / "login.keychain-db")
        public_copy = Path(args[4])
        self.assertEqual(importer.approved_bytes(public_copy), self.raw)
        self.assertEqual(public_copy.parent.stat().st_mode & 0o777, 0o700)
        return ""

    def execute(self, run=None, certificate_der=None):
        with patch.object(importer.platform, "system", return_value="Darwin"), \
             patch.object(importer.platform, "machine", return_value="arm64"):
            return importer.execute(PIN, run=run or self.fake,
                                    observe=lambda pin: self.observations.pop(0), check=lambda: None,
                                    certificate_der=certificate_der)

    def test_embedded_certificate_import_never_opens_a_picker_or_original_download(self):
        with patch.object(importer, "approved_bytes", wraps=importer.approved_bytes) as reader:
            result = self.execute(certificate_der=self.raw)
        self.assertEqual(result["status"], "PUBLIC_CERTIFICATE_IMPORTED_IDENTITY_LISTED_NOT_SIGNING_TESTED")
        self.assertEqual(result["certificateSource"], "EMBEDDED_APPROVED_PUBLIC_DER")
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(self.calls[0][:3], ["/usr/bin/security", "add-certificates", "-k"])
        self.assertTrue(all(call.args[0] != self.cert for call in reader.call_args_list))

    def test_bad_embedded_certificate_stops_before_keychain_or_native_tools(self):
        for raw in (b"PUBLIC CSR", b"X"*1481, "not bytes"):
            with patch.object(importer.platform, "system", return_value="Darwin"), \
                 patch.object(importer.platform, "machine", return_value="arm64"):
                run, observe, check = unittest.mock.Mock(), unittest.mock.Mock(), unittest.mock.Mock()
                result = importer.execute(PIN, run=run, observe=observe, check=check, certificate_der=raw)
            self.assertEqual(result["reason"], "NOT_THE_APPROVED_EMBEDDED_INSTALLER_CERTIFICATE")
            self.assertFalse(result["importAttempted"])
            run.assert_not_called()
            observe.assert_not_called()
            check.assert_not_called()

    def test_embedded_mode_needs_no_osascript_and_builder_refuses_other_bytes(self):
        with patch.object(importer.platform, "system", return_value="Darwin"), \
             patch.object(importer.platform, "machine", return_value="arm64"), \
             patch.object(importer.public, "check_tools") as public_tools, \
             patch.object(importer, "check_tools", side_effect=AssertionError("NO PICKER DEPENDENCY")):
            result = importer.execute(PIN, run=self.fake, observe=lambda pin: self.observations.pop(0),
                                      certificate_der=self.raw)
        public_tools.assert_called_once()
        self.assertTrue(result["importToolSucceeded"])
        with self.assertRaises(importer.public.Refusal):
            renderer.build(b"WRONG PUBLIC CERTIFICATE")

    def test_exact_certificate_is_copied_privately_imported_once_and_observed(self):
        result = self.execute()
        self.assertEqual(result["status"], "PUBLIC_CERTIFICATE_IMPORTED_IDENTITY_LISTED_NOT_SIGNING_TESTED")
        self.assertTrue(result["importToolSucceeded"])
        self.assertTrue(result["temporaryApprovedPublicCopyWritten"])
        self.assertEqual(len(self.calls), 2)
        self.assertFalse(Path(self.calls[-1][-1]).exists())
        self.assertNotIn(str(self.root), json.dumps(result))
        for key in ("signingPerformed", "privateKeyExported", "privateKeyImported", "keysCreated",
                    "keychainUnlocked", "trustSettingsChanged", "stageRead", "nodeExecuted",
                    "baselineRepeated", "servicesChanged", "restartPerformed", "releaseReady"):
            self.assertFalse(result[key], key)

    def test_wrong_host_or_pin_stops_before_any_keychain_or_tool_access(self):
        for system, machine, uid, pin in (("Linux", "arm64", 1000, PIN),
                                         ("Darwin", "x86_64", 1000, PIN),
                                         ("Darwin", "arm64", 0, PIN),
                                         ("Darwin", "arm64", 1000, "invalid")):
            with patch.object(importer.platform, "system", return_value=system), \
                 patch.object(importer.platform, "machine", return_value=machine), \
                 patch.object(importer.os, "getuid", return_value=uid):
                run, observe, check = unittest.mock.Mock(), unittest.mock.Mock(), unittest.mock.Mock()
                result = importer.execute(pin, run=run, observe=observe, check=check)
                self.assertFalse(result["importAttempted"])
                run.assert_not_called()
                observe.assert_not_called()
                check.assert_not_called()

    def test_existing_exact_certificate_never_imports_again_even_if_identity_invalid(self):
        for valid in (True, False):
            self.calls.clear()
            self.observations = [self.observation(True, valid)]
            result = self.execute()
            self.assertEqual(result["importOutcome"], "ALREADY_PRESENT_NO_IMPORT")
            self.assertFalse(result["importAttempted"])
            self.assertEqual(self.calls, [])
            self.assertEqual(result["status"].startswith("STOPPED"), not valid)

    def test_csr_application_cert_wrong_bytes_and_cancel_never_reach_import(self):
        wrong = self.root / "CertificateSigningRequest.certSigningRequest"
        wrong.write_bytes(b"PUBLIC CSR")
        for selected in (wrong, self.cert):
            if selected == self.cert:
                self.cert.write_bytes(b"OTHER APPLICATION CERTIFICATE".ljust(1481, b"."))
            self.observations = [self.observation(False)]
            operations = []
            def choose(args):
                operations.append(args)
                return str(selected) + "\n"
            result = self.execute(choose)
            self.assertFalse(result["importAttempted"])
            self.assertEqual(len(operations), 1)
        self.observations = [self.observation(False)]
        result = self.execute(lambda args: (_ for _ in ()).throw(
            importer.public.Refusal("PUBLIC_FILE_SELECTION_CANCELLED_OR_FAILED")))
        self.assertFalse(result["importAttempted"])
        self.assertFalse(result["temporaryApprovedPublicCopyWritten"])

    def test_link_hardlink_writable_size_and_mutation_are_refused(self):
        link = self.root / "linked.cer"
        link.symlink_to(self.cert)
        with self.assertRaises(importer.public.Refusal):
            importer.approved_bytes(link)
        link.unlink()
        os.link(self.cert, link)
        with self.assertRaises(importer.public.Refusal):
            importer.approved_bytes(self.cert)
        link.unlink()
        self.cert.chmod(0o666)
        with self.assertRaises(importer.public.Refusal):
            importer.approved_bytes(self.cert)
        self.cert.chmod(0o600)
        real_digest = hashlib.sha256
        def mutate(raw):
            self.cert.write_bytes(b"X" * 1481)
            return real_digest(raw)
        with patch.object(importer.hashlib, "sha256", side_effect=mutate):
            with self.assertRaisesRegex(importer.public.Refusal, "CHANGED"):
                importer.approved_bytes(self.cert)

    def test_failed_preinspection_is_not_absence_or_permission_to_import(self):
        self.observations = [{"status": "STOPPED_PUBLIC_SIGNER_INSPECTION"}]
        result = self.execute()
        self.assertEqual(result["reason"], "PRE_IMPORT_PUBLIC_INSPECTION_FAILED")
        self.assertFalse(result["importAttempted"])
        self.assertEqual(self.calls, [])

    def test_add_failure_keeps_outcome_unknown_never_retries_or_claims_rollback(self):
        def failed(args):
            if args[0] == "/usr/bin/security":
                raise RuntimeError("PRIVATE ERROR /Users/private")
            return self.fake(args)
        result = self.execute(failed)
        self.assertTrue(result["importAttempted"])
        self.assertFalse(result["importToolSucceeded"])
        self.assertEqual(result["importOutcome"], "UNKNOWN_AFTER_IMPORT_ATTEMPT")
        self.assertEqual(result["reason"], "PUBLIC_INSTALLER_IMPORT_FAILED")
        self.assertNotIn("PRIVATE ERROR", json.dumps(result))

    def test_successful_add_is_not_successful_pairing_if_post_read_fails_or_has_no_key(self):
        for after in ({"status": "STOPPED_PUBLIC_SIGNER_INSPECTION"},
                      self.observation(False), self.observation(True, False)):
            self.observations = [self.observation(False), after]
            result = self.execute()
            self.assertTrue(result["importToolSucceeded"])
            self.assertTrue(result["status"].startswith("STOPPED"))
            self.assertFalse(result["releaseReady"])

    def test_operation_guard_rejects_unlock_trust_key_exports_and_wrong_keychain(self):
        with patch.object(subprocess, "Popen") as spawn:
            for args in (["/usr/bin/security", "unlock-keychain"],
                         ["/usr/bin/security", "add-trusted-cert", str(self.cert)],
                         ["/usr/bin/security", "export"],
                         ["/usr/bin/security", "add-certificates", "-k", "/Library/Keychains/System.keychain",
                          str(self.cert)]):
                with self.assertRaises(importer.public.Refusal):
                    importer.native(args)
            spawn.assert_not_called()

    def test_real_bounded_native_runner_uses_no_shell_closed_stdin_and_safe_environment(self):
        original = subprocess.Popen
        def harmless(args, **kwargs):
            self.assertEqual(set(kwargs["env"]), {"PATH", "LC_ALL"})
            self.assertEqual(kwargs["stdin"], subprocess.DEVNULL)
            self.assertNotIn("shell", kwargs)
            return original([sys.executable, "-I", "-B", "-c", source], **kwargs)
        for source, timeout, failure in (
                ("import sys; print('PUBLIC');print('ERR',file=sys.stderr)", 5, None),
                ("print('X'*70000)", 5, "OUTPUT_BOUND"),
                ("import time;time.sleep(10)", 0.05, "TIMEOUT"),
                ("raise SystemExit(1)", 5, "CANCELLED_OR_FAILED")):
            with patch.object(subprocess, "Popen", side_effect=harmless):
                args = ["/usr/bin/osascript", "-e", importer.PICKER]
                if failure:
                    with self.assertRaisesRegex(importer.public.Refusal, failure):
                        importer.native(args, timeout=timeout)
                else:
                    self.assertIn("ERR", importer.native(args, timeout=timeout))

    def test_native_import_rechecks_private_copy_before_any_spawn(self):
        original = subprocess.Popen
        with tempfile.TemporaryDirectory(prefix="gp-installer-public-") as work:
            os.chmod(work, 0o700)
            public_copy = Path(work) / "approved.cer"
            public_copy.write_bytes(self.raw)
            public_copy.chmod(0o600)
            args = ["/usr/bin/security", "add-certificates", "-k",
                    str(self.root / "login.keychain-db"), str(public_copy)]
            def harmless(actual, **kwargs):
                self.assertEqual(actual, args)
                return original([sys.executable, "-I", "-B", "-c", "print('PUBLIC IMPORT FIXTURE')"], **kwargs)
            with patch.object(subprocess, "Popen", side_effect=harmless):
                self.assertIn("FIXTURE", importer.native(args, timeout=5))
            public_copy.write_bytes(b"X" * 1481)
            with patch.object(subprocess, "Popen") as spawn:
                with self.assertRaises(importer.public.Refusal):
                    importer.native(args)
                spawn.assert_not_called()

    def test_login_destination_metadata_requires_existing_owned_nonlinked_keychain(self):
        from types import SimpleNamespace
        import stat
        # setUp patches the locator for harmless action fixtures; exercise its
        # original implementation from the module source in an isolated namespace.
        namespace = {"__name__": "passive_import_metadata", "__file__": importer.__file__}
        exec(compile(Path(importer.__file__).read_text(), "<passive-import>", "exec"), namespace)
        def info(item):
            is_file = str(item).endswith("login.keychain-db")
            return SimpleNamespace(st_mode=(stat.S_IFREG if is_file else stat.S_IFDIR) | 0o700,
                                   st_uid=os.getuid(), st_nlink=1)
        with patch.object(Path, "lstat", autospec=True, side_effect=info):
            self.assertTrue(str(namespace["login_keychain"]()).endswith("login.keychain-db"))
        def linked(item):
            out = info(item)
            if str(item).endswith("login.keychain-db"):
                out.st_mode = stat.S_IFLNK | 0o777
            return out
        with patch.object(Path, "lstat", autospec=True, side_effect=linked):
            with self.assertRaises(importer.public.Refusal):
                namespace["login_keychain"]()

    def test_copied_command_is_exact_self_contained_current_source_and_single_phase(self):
        command, pin = renderer.build(self.raw)
        page = renderer.render(self.raw)
        self.assertEqual(page.count("<button "), 1)
        field = re.search(r'<textarea id="command"[^>]*>(.*?)</textarea>', page, re.S)
        self.assertEqual(html.unescape(field[1]), command)
        program = command.split("\n", 1)[1].rsplit(renderer.MARKER + "\n", 1)[0]
        tree = ast.parse(program)
        encoded = next(node.value.args[0].value for node in ast.walk(tree)
                       if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == "packed"
                                                              for t in node.targets))
        packed = base64.b64decode(encoded)
        self.assertEqual(hashlib.sha256(packed).hexdigest(), pin)
        payload = json.loads(gzip.decompress(packed))
        self.assertEqual(base64.b64decode(payload["certificateDerBase64"]), self.raw)
        for name, source in payload["modules"].items():
            self.assertEqual(source, (renderer.HERE / (name + ".py")).read_text())
        for phrase in ("KEYCHAIN WRITE", "NOT A READ-ONLY CHECK", "Configuration-management",
                       "No file chooser", "No manual hash comparison"):
            self.assertIn(phrase, page)
        if sys.platform != "darwin":
            result = subprocess.run(["/bin/bash"], input=command, capture_output=True, text=True, timeout=10)
            report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
            self.assertEqual(report["reason"], "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
            self.assertFalse(report["importAttempted"])

    def test_payload_tampering_refuses_before_loading_native_action(self):
        command, pin = renderer.build(self.raw)
        result = subprocess.run(["/bin/bash"], input=command.replace(pin, "0"*64),
                                capture_output=True, text=True, timeout=10)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["reason"], "EMBEDDED_IMPORT_PREREQUISITE_FAILED")
        self.assertFalse(report["importAttempted"])
        self.assertNotEqual(result.returncode, 0)

    def synthetic_wrapper(self, program, interrupt=False):
        return (
            "import sys,platform,os,subprocess\nfrom pathlib import Path\n"
            "platform.system=lambda:'Darwin'\nplatform.machine=lambda:'arm64'\n"
            "state={'reads':0}\n"
            "def no_native(*a,**kw): raise AssertionError('NO REAL KEYCHAIN OPERATIONS IN TEST')\n"
            "subprocess.Popen=no_native\n"
            "def fake_run(args):\n"
            " if args[0]=='/usr/bin/osascript': return " + repr(str(self.cert) + "\n") + "\n"
            " assert args[:3]==['/usr/bin/security','add-certificates','-k']\n"
            " assert Path(args[4]).read_bytes()==" + repr(self.raw) + "\n"
            " return ''\n"
            "def fake_observe(pin):\n"
            " state['reads']+=1\n"
            " return " + repr(self.observation(False)) + " if state['reads']==1 else " +
            repr(self.observation(True)) + "\n"
            "def inject(frame,event,arg):\n"
            " if event=='call' and frame.f_code.co_name=='execute' and frame.f_code.co_filename=='<embedded-import_mac_installer_certificate>':\n" +
            ("  raise KeyboardInterrupt()\n" if interrupt else
             "  frame.f_globals['native']=fake_run\n"
             "  frame.f_globals['check_tools']=lambda:None\n"
             "  frame.f_globals['public'].check_tools=lambda:None\n"
             "  frame.f_globals['public'].collect=fake_observe\n"
             "  frame.f_globals['login_keychain']=lambda:Path(" + repr(str(self.root / "login.keychain-db")) + ")\n"
             "  frame.f_globals['CERTIFICATE_SHA256']=" + repr(self.fingerprint) + "\n") +
            "sys.setprofile(inject)\nexec(compile(" + repr(program) + ",'<synthetic-handoff>','exec'))\n"
        )

    def test_complete_delivered_command_with_synthetic_mac_never_calls_real_tools(self):
        command, _ = renderer.build(self.raw)
        program = command.split("\n", 1)[1].rsplit(renderer.MARKER + "\n", 1)[0]
        result = subprocess.run([sys.executable, "-I", "-B", "-c", self.synthetic_wrapper(program)],
                                capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["status"], "PUBLIC_CERTIFICATE_IMPORTED_IDENTITY_LISTED_NOT_SIGNING_TESTED",
                         json.dumps(report))
        self.assertFalse(report["releaseReady"])
        self.assertIn(renderer.MARKER + "_END", result.stdout)

    def test_interrupted_action_never_reports_no_import_or_rollback(self):
        command, _ = renderer.build(self.raw)
        program = command.split("\n", 1)[1].rsplit(renderer.MARKER + "\n", 1)[0]
        result = subprocess.run([sys.executable, "-I", "-B", "-c", self.synthetic_wrapper(program, True)],
                                capture_output=True, text=True, timeout=10)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["reason"], "IMPORT_ACTION_OUTCOME_UNKNOWN")
        self.assertIsNone(report["importAttempted"])
        self.assertEqual(report["importOutcome"], "UNKNOWN_AFTER_ACTION_INTERRUPTION")
        self.assertNotEqual(result.returncode, 0)


if __name__ == "__main__":
    unittest.main()
