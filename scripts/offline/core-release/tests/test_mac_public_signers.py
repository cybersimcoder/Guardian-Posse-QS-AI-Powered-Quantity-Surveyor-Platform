"""Synthetic public-certificate data; never touches a real Apple Keychain."""
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path
import re
import subprocess
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import inspect_mac_public_signers as inspector
import render_mac_public_signers as renderer

TEAM = "SYNTH12345"
PIN = "f" * 64


def certificate(role):
    der = b"\x30SYNTHETIC NOT AN X509 CERTIFICATE: " + role.encode()
    return ("-----BEGIN CERTIFICATE-----\n" + base64.b64encode(der).decode() +
            "\n-----END CERTIFICATE-----\n")


def fingerprint(role):
    return hashlib.sha1(b"\x30SYNTHETIC NOT AN X509 CERTIFICATE: " + role.encode()).hexdigest()


class PublicSignersTests(unittest.TestCase):
    def setUp(self):
        self.calls = []

    def fake(self, operation, pem=None):
        self.calls.append(operation)
        role = "Application" if operation.startswith("application") else "Installer"
        if operation.endswith("identities"):
            text = f'  1) {fingerprint(role).upper()} "Developer ID {role}: PRIVATE SUBJECT ({TEAM})"\n'
        elif operation.endswith("certificates"):
            text = certificate(role)
        else:
            role = "Application" if b"Application" in base64.b64decode(
                pem.decode().splitlines()[1]) else "Installer"
            text = (f"subject=CN=Developer ID {role}: PRIVATE SUBJECT ({TEAM}),OU={TEAM},O=PRIVATE SUBJECT\n"
                    "notAfter=Jun 22 18:03:30 2028 GMT\n")
        return {"exitCode": 0, "text": text}

    def collect(self, run=None):
        with patch.object(inspector.platform, "system", return_value="Darwin"), \
             patch.object(inspector.platform, "machine", return_value="arm64"), \
             patch.object(inspector.os, "getuid", return_value=501):
            return inspector.collect(PIN, run=run or self.fake, check=lambda: None)

    def test_public_identifiers_and_pairing_never_approve_or_sign(self):
        result = self.collect()
        self.assertEqual(result["status"], "PUBLIC_SIGNER_METADATA_OBSERVED_NOT_APPROVED")
        self.assertEqual(result["applicationCandidates"][0]["certificateSha1"], fingerprint("Application"))
        self.assertEqual(result["installerCandidates"][0]["identityPolicy"], "basic")
        self.assertEqual(len(result["sameTeamPairs"]), 1)
        for key in ("releaseReady", "signerApproved", "privateKeyExported", "signingPerformed",
                    "stageRead", "retainedBuildRead", "baselineRepeated", "nodeExecuted",
                    "keychainUnlocked", "trustChanged", "filesWrittenByThisProcedure",
                    "servicesChanged", "restartPerformed", "rebootPerformed"):
            self.assertFalse(result[key], key)
        self.assertTrue(result["keychainPublicMetadataRead"])
        self.assertNotIn("PRIVATE SUBJECT", json.dumps(result))
        self.assertNotIn("BEGIN CERTIFICATE", json.dumps(result))
        self.assertEqual(self.calls.count("certificate-fields"), 2)

    def test_wrong_host_root_or_pin_stops_before_tool_checks(self):
        for system, machine, uid, pin in (("Linux", "arm64", 501, PIN),
                                         ("Darwin", "x86_64", 501, PIN),
                                         ("Darwin", "arm64", 0, PIN),
                                         ("Darwin", "arm64", 501, "wrong")):
            with patch.object(inspector.platform, "system", return_value=system), \
                 patch.object(inspector.platform, "machine", return_value=machine), \
                 patch.object(inspector.os, "getuid", return_value=uid):
                check, run = unittest.mock.Mock(), unittest.mock.Mock()
                result = inspector.collect(pin, run=run, check=check)
                self.assertEqual(result["status"], "STOPPED_PUBLIC_SIGNER_INSPECTION")
                check.assert_not_called()
                run.assert_not_called()

    def test_missing_certificates_are_observations_not_key_replacement(self):
        def missing(operation, pem=None):
            return {"exitCode": 0 if operation.endswith("identities") else 44, "text": ""}
        result = self.collect(missing)
        self.assertEqual(result["status"], "PUBLIC_SIGNER_METADATA_OBSERVED_NOT_APPROVED")
        self.assertEqual(result["sameTeamPairs"], [])
        self.assertEqual(result["applicationCandidates"], [])
        self.assertFalse(result["keysCreated"])

    def test_lookup_failures_and_missing_listed_certificates_are_explicit(self):
        for code in (1, 44):
            def failed(operation, pem=None):
                return {"exitCode": code, "text": "PRIVATE ERROR"} if operation.endswith(
                    "certificates") else self.fake(operation, pem)
            result = self.collect(failed)
            self.assertEqual(result["status"], "STOPPED_PUBLIC_SIGNER_INSPECTION")
            self.assertNotIn("PRIVATE ERROR", json.dumps(result))
        def bad_identity(operation, pem=None):
            return {"exitCode": 1, "text": "PRIVATE KEYCHAIN PATH"} if operation.endswith(
                "identities") else self.fake(operation, pem)
        result = self.collect(bad_identity)
        self.assertEqual(result["reason"], "PUBLIC_IDENTITY_ENUMERATION_FAILED")
        self.assertNotIn("PRIVATE KEYCHAIN PATH", json.dumps(result))

    def test_installer_different_team_never_becomes_same_team_pair(self):
        def different(operation, pem=None):
            out = self.fake(operation, pem)
            if operation.startswith("installer") or (pem and b"Installer" in base64.b64decode(
                    pem.decode().splitlines()[1])):
                out["text"] = out["text"].replace(TEAM, "OTHER12345")
            return out
        result = self.collect(different)
        self.assertEqual(result["status"], "PUBLIC_SIGNER_METADATA_OBSERVED_NOT_APPROVED")
        self.assertEqual(result["sameTeamPairs"], [])

    def test_conflicting_identity_team_and_certificate_role_stop(self):
        for replacement in (TEAM + ",OU=OTHER12345", "OTHER12345"):
            def conflicting(operation, pem=None):
                out = self.fake(operation, pem)
                if operation == "certificate-fields":
                    out["text"] = out["text"].replace("OU=" + TEAM, "OU=" + replacement)
                return out
            self.assertEqual(self.collect(conflicting)["reason"], "CERTIFICATE_ROLE_OR_TEAM_UNESTABLISHED")
        def wrong_role(operation, pem=None):
            out = self.fake(operation, pem)
            if operation == "certificate-fields":
                out["text"] = out["text"].replace("Developer ID Application:", "Developer ID Installer:")
            return out
        self.assertEqual(self.collect(wrong_role)["status"], "STOPPED_PUBLIC_SIGNER_INSPECTION")

    def test_identity_parser_collapses_identical_duplicates_and_refuses_conflicts(self):
        row = f'1) {"a"*40} "Developer ID Application: Hidden ({TEAM})"\n'
        self.assertEqual(len(inspector.identity_rows(row + row, "Application")), 1)
        with self.assertRaises(inspector.Refusal):
            inspector.identity_rows(row + row.replace(TEAM, "OTHER12345"), "Application")
        with self.assertRaises(inspector.Refusal):
            inspector.identity_rows("".join(row.replace("a"*40, f"{i:040x}") for i in range(13)), "Application")

    def test_escaped_subject_components_cannot_supply_a_fake_team(self):
        result = inspector.certificate_fields(
            f"subject=CN=Developer ID Application: A\\, B ({TEAM}),OU={TEAM},O=Hidden\n"
            "notAfter=Jun 22 18:03:30 2028 GMT\n", "Application")
        self.assertEqual(result[0], TEAM)
        for subject in (
                f"CN=Developer ID Application: A\\,OU={TEAM} ({TEAM}),O=Hidden",
                f"CN=Developer ID Application: A ({TEAM}),OU={TEAM},OU={TEAM}"):
            with self.assertRaises(inspector.Refusal):
                inspector.certificate_fields(
                    "subject=" + subject + "\nnotAfter=Jun 22 18:03:30 2028 GMT\n", "Application")

    def test_certificate_decode_bounds_and_no_private_material(self):
        value = certificate("Application")
        self.assertEqual(len(inspector.public_certificates(value * 2)), 1)
        for invalid in ("-----BEGIN " + "PRIVATE KEY-----\nAAAA\n-----END " + "PRIVATE KEY-----",
                        value + "unexpected trailing bytes", value * 25,
                        "-----BEGIN CERTIFICATE-----\n" + "A"*17000 + "\n-----END CERTIFICATE-----"):
            with self.assertRaises(Exception):
                inspector.public_certificates(invalid)

    def test_public_tool_allowlist_rejects_key_exports_unlocks_and_bad_input_before_spawn(self):
        with patch.object(subprocess, "Popen") as spawn:
            for operation, pem in (("export", None), ("unlock-keychain", None),
                                   ("codesign", None), ("application-identities", b"PEM"),
                                   ("certificate-fields", b"x"*17000)):
                with self.assertRaises(inspector.Refusal):
                    inspector.run_public_tool(operation, pem)
            spawn.assert_not_called()
        for args in inspector.COMMANDS.values():
            self.assertTrue(args[0].startswith("/usr/bin/"))
            self.assertFalse(set(args) & {"export", "unlock-keychain", "--sign", "submit", "-out"})

    def test_real_pipe_runner_handles_bounded_input_output_timeout_and_errors(self):
        original = subprocess.Popen
        def harmless(args, **kwargs):
            self.assertEqual(set(kwargs["env"]), {"PATH", "LC_ALL"})
            return original([sys.executable, "-I", "-B", "-c", source], **kwargs)
        for source, pem, timeout, expected in (
                ("import sys; print(sys.stdin.read()); print('ERR',file=sys.stderr)", b"PUBLIC PEM", 5, "PUBLIC PEM"),
                ("import sys; print('NO');sys.exit(44)", None, 5, 44),
                ("print('X'*270000)", None, 5, "OUTPUT_BOUND"),
                ("import time;time.sleep(10)", None, 0.05, "TIMEOUT")):
            with patch.object(subprocess, "Popen", side_effect=harmless):
                operation = "certificate-fields" if pem else "application-identities"
                if expected in ("OUTPUT_BOUND", "TIMEOUT"):
                    with self.assertRaisesRegex(inspector.Refusal, expected):
                        inspector.run_public_tool(operation, pem, timeout=timeout)
                else:
                    result = inspector.run_public_tool(operation, pem, timeout=timeout)
                    if isinstance(expected, int):
                        self.assertEqual(result["exitCode"], expected)
                    else:
                        self.assertIn(expected, result["text"])
                        self.assertIn("ERR", result["text"])

    def test_system_tool_inspection_refuses_symlink_and_writable_paths(self):
        from types import SimpleNamespace
        import stat
        def info(path):
            return SimpleNamespace(st_uid=0, st_mode=(stat.S_IFREG | 0o755)
                                   if str(path) in ("/usr/bin/security", "/usr/bin/openssl")
                                   else stat.S_IFDIR | 0o755)
        with patch.object(Path, "lstat", autospec=True, side_effect=info):
            inspector.check_tools()
        for bad in (stat.S_IFLNK | 0o755, stat.S_IFREG | 0o777, stat.S_IFREG | 0o4755):
            def unsafe(path):
                result = info(path)
                if str(path) == "/usr/bin/security":
                    result.st_mode = bad
                return result
            with patch.object(Path, "lstat", autospec=True, side_effect=unsafe):
                with self.assertRaises(inspector.Refusal):
                    inspector.check_tools()

    def test_rendered_single_copy_command_contains_exact_verified_payload(self):
        command, pin = renderer.build()
        page = renderer.render()
        field = re.search(r'<textarea id="command"[^>]*>(.*?)</textarea>', page, re.S)
        self.assertEqual(html.unescape(field[1]), command)
        self.assertEqual(page.count('<button '), 1)
        for phrase in ("Separate Mac-side execution approval", "Numbered operator procedure",
                       "Configuration-management evidence checklist", "notAfter", "Keychain public metadata",
                       "telemetry baseline", "codesigning", "basic"):
            # notAfter is represented as a human-readable not-after display.
            self.assertIn(phrase.replace("notAfter", "not-after"), page)
        source = command.split("\n", 1)[1].rsplit(renderer.MARKER + "\n", 1)[0]
        import ast
        tree = ast.parse(source)
        encoded = next(node.value.args[0].value for node in ast.walk(tree)
                       if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and
                       t.id == "packed" for t in node.targets))
        packed = base64.b64decode(encoded)
        self.assertEqual(hashlib.sha256(packed).hexdigest(), pin)
        self.assertEqual(gzip.decompress(packed), renderer.SOURCE.read_bytes())
        self.assertIn(hashlib.sha256(command.encode()).hexdigest(), page)
        if sys.platform != "darwin":
            result = subprocess.run(["/bin/bash"], input=command, capture_output=True, text=True, timeout=10)
            report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
            self.assertEqual(report["reason"], "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
            self.assertFalse(report["keychainPublicMetadataRead"])
            self.assertIn(renderer.MARKER + "_END", result.stdout)

    def test_tampered_delivered_payload_stops_before_keychain_access(self):
        command, pin = renderer.build()
        result = subprocess.run(["/bin/bash"], input=command.replace(pin, "0"*64),
                                capture_output=True, text=True, timeout=10)
        self.assertNotEqual(result.returncode, 0)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["reason"], "EMBEDDED_PUBLIC_SIGNER_PREREQUISITE_FAILED")
        self.assertEqual(report["phase"], "PYTHON_AND_PAYLOAD")

    def test_complete_delivered_command_with_synthetic_mac_and_public_tool_results(self):
        command, _ = renderer.build()
        program = command.split("\n", 1)[1].rsplit(renderer.MARKER + "\n", 1)[0]
        responses = {operation: self.fake(operation) for operation in inspector.COMMANDS
                     if operation != "certificate-fields"}
        for role in ("Application", "Installer"):
            pem = certificate(role).encode()
            responses["certificate-fields:" + pem.decode()] = self.fake("certificate-fields", pem)
        wrapper = (
            "import sys,platform,os,subprocess\n"
            "platform.system=lambda:'Darwin'\nplatform.machine=lambda:'arm64'\nos.getuid=lambda:501\n"
            "def no_native(*a,**kw): raise AssertionError('SYNTHETIC TEST MUST NOT TOUCH KEYCHAIN')\n"
            "subprocess.Popen=no_native\n"
            "responses=" + repr(responses) + "\n"
            "def fake(operation,pem=None):\n"
            " return responses[operation+(':'+pem.decode() if pem else '')]\n"
            "def inject(frame,event,arg):\n"
            " if event=='call' and frame.f_code.co_name=='collect' and frame.f_code.co_filename=='<embedded-inspect_mac_public_signers>':\n"
            "  frame.f_globals['run_public_tool']=fake\n"
            "  frame.f_globals['check_tools']=lambda:None\n"
            " return inject\n"
            "sys.setprofile(inject)\n"
            "exec(compile(" + repr(program) + ",'<synthetic-handoff>','exec'))\n"
        )
        result = subprocess.run([sys.executable, "-I", "-B", "-c", wrapper],
                                capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["status"], "PUBLIC_SIGNER_METADATA_OBSERVED_NOT_APPROVED")
        self.assertEqual(len(report["sameTeamPairs"]), 1)
        self.assertFalse(report["releaseReady"])
        self.assertFalse(report["signerApproved"])
        self.assertNotIn("PRIVATE SUBJECT", result.stdout)
        self.assertIn(renderer.MARKER + "_END", result.stdout)


if __name__ == "__main__":
    unittest.main()
