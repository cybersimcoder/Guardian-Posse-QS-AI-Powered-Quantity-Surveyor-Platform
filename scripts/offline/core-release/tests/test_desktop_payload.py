"""Synthetic file fixtures only: no installer, native signer, or app execution."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
from desktop_payload import AGENT_DIR, inventory, validate_agent, verify
from prepare_jacob_desktop import prepare
from build_windows_jacob import build, configuration
from finalize_jacob_mac import finalize


class DesktopPayloadTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="jacob-desktop-fixture-")
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.root = self.base / "runtime"
        subprocess.run(["node", str(HERE / "tests/fixtures/unified-jacob.cjs"), str(self.root)], check=True)

    def pin(self, root, name):
        file = self.base / name
        raw = (json.dumps({"schema": "gp.jacob.desktop-inputs.v1", "files": inventory(root)}, indent=2) + "\n").encode()
        file.write_bytes(raw)
        return str(file), hashlib.sha256(raw).hexdigest()

    def test_native_payload_is_required_and_cannot_be_replaced_by_a_website_link(self):
        self.assertEqual(validate_agent(self.root)["nativeAcceptance"], "NOT_VERIFIED")
        shutil.rmtree(self.root / AGENT_DIR)
        with self.assertRaises((ValueError, FileNotFoundError)):
            validate_agent(self.root)

    def test_portable_inventory_does_not_require_unix_only_open_flags(self):
        base = self.root / AGENT_DIR
        shutil.rmtree(base / "app")
        app = base / "app"
        (app / "resources").mkdir(parents=True)
        (app / "Guardian Posse LSOA.exe").write_text("SYNTHETIC_NOT_EXECUTED")
        (app / "resources/app.asar").write_text("SYNTHETIC")
        record = {"schema": "gp.jacob.native-agent.v1", "platform": "win32", "architecture": "x64",
                  "entry": "Guardian Posse LSOA.exe", "bundleId": "com.guardianposse.lsoa",
                  "version": "0.1.0", "publisherName": "SYNTHETIC", "files": inventory(app)}
        (base / "payload.json").write_text(json.dumps(record))
        with mock.patch.object(os, "O_NOFOLLOW", create=True):
            del os.O_NOFOLLOW  # Absent on Windows, not merely zero.
            from jacob_runtime import validate_unified
            manifest, pin = self.pin(self.root, "portable-input.json")
            verify(self.root, manifest, pin)
            self.assertEqual(validate_agent(self.root, "win32")["architecture"], "x64")
            self.assertEqual(validate_unified(self.root, dependencies=True, platform="win32")["nativeAcceptance"], "NOT_VERIFIED")
            with self.assertRaises(ValueError):
                validate_unified(self.root, dependencies=True, platform="darwin")
            configuration(Path("project"), Path("runtime"), Path("tools"), Path("output"),
                          "Example Approved CN", "https://eus.codesigning.azure.net", "approved-account",
                          "approved-profile", "43.8.1", inventory(self.root))

    def test_input_links_and_private_data_are_not_approved_as_code(self):
        with self.assertRaises(ValueError):
            inventory(self.root.parent / "runtime" / "..")
        file = self.root / "copy"
        original = self.root / "original"
        original.write_text("retained")
        os.link(original, file)
        with self.assertRaises(ValueError):
            inventory(self.root)

    def test_wrong_platform_escaping_links_and_private_keys_refused(self):
        with self.assertRaises(ValueError):
            validate_agent(self.root, "win32")
        (self.root / "credential.pem").write_text("DO_NOT_PACKAGE")
        with self.assertRaisesRegex(ValueError, "private/state"):
            inventory(self.root)
        (self.root / "credential.pem").unlink()
        (self.root / "escape").symlink_to(self.base)
        with self.assertRaisesRegex(ValueError, "escaping"):
            inventory(self.root)

    def test_independently_pinned_inventory_rejects_mutation_and_self_inventory(self):
        manifest, pin = self.pin(self.root, "input.json")
        verify(self.root, manifest, pin)
        with self.assertRaises(ValueError):
            verify(self.root, manifest, "0" * 64)
        (self.root / "unapproved").write_text("new")
        with self.assertRaises(ValueError):
            verify(self.root, manifest, pin)

    def test_complete_staging_preserves_inputs_and_never_qualifies_itself(self):
        agent = self.base / "agent"
        shutil.move(self.root / AGENT_DIR / "app", agent)
        shutil.rmtree(self.root / AGENT_DIR)
        for relative in ("artifacts/api-server/dist/index.mjs", "lib/nucleus-sdk/dist/index.js", "scripts/offline/start.sh"):
            file = self.root / relative
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text("SYNTHETIC_NOT_EXECUTED")
        runtime_manifest, runtime_pin = self.pin(self.root, "runtime.json")
        agent_manifest, agent_pin = self.pin(agent, "agent.json")
        args = dict(runtime=self.root, runtime_manifest=runtime_manifest, runtime_pin=runtime_pin,
                    agent=agent, agent_manifest=agent_manifest, agent_pin=agent_pin,
                    output=self.base / "candidate", platform="darwin", commit="a" * 40)
        report = prepare(**args)
        self.assertFalse(report["releaseReady"])
        self.assertFalse(report["signed"])
        self.assertEqual(report["nativeAcceptance"], "NOT_VERIFIED")
        validate_agent(self.base / "candidate/hub-runtime", "darwin")
        verify(self.root, runtime_manifest, runtime_pin)
        verify(agent, agent_manifest, agent_pin)
        with self.assertRaises(ValueError):
            prepare(**args)

    def test_native_commands_refuse_nonapproved_hosts_before_reading_inputs(self):
        with self.assertRaises(ValueError):
            build(argparse.Namespace(approve_signing_network=False))
        with self.assertRaises(ValueError):
            finalize(argparse.Namespace(approve_notarization_network=False))

    def test_azure_configuration_is_for_full_app_and_no_unsigned_fallback(self):
        c = configuration(Path("project"), Path("runtime"), Path("tools"), Path("output"),
                          "Example Approved CN", "https://eus.codesigning.azure.net", "approved-account",
                          "approved-profile", "43.8.1",
                          [{"path": "desktop/agent.exe", "type": "file"}])
        self.assertTrue(c["forceCodeSigning"])
        self.assertEqual(c["publish"], [])
        self.assertEqual(c["extraResources"][0]["to"], "app")
        self.assertEqual(c["win"]["azureSignOptions"]["ExcludeAzureCliCredential"], "false")
        self.assertEqual(c["nsis"]["shortcutName"], "Jacob")
        with self.assertRaises(ValueError):
            configuration(Path("."), Path("."), Path("."), Path("."),
                          "CN", "https://attacker.example", "account", "profile", "43.8.1",
                          [{"path": "desktop/agent.exe", "type": "file"}])

    def test_nsis_architecture_exception_is_not_used_for_application_executables(self):
        source = (HERE / "build_windows_jacob.py").read_text()
        script = (HERE.parent / "macos-app/verify-windows-signatures.ps1").read_text()
        self.assertEqual(source.count('"-NsisInstaller"'), 1)
        self.assertIn('"-MainExecutable", installers[0].name, "-NsisInstaller"', source)
        self.assertIn("$MainExecutable -cne 'Jacob-1.1.0-win-x64.exe'", script)
        self.assertIn("$machine -ne 34404", script)
        self.assertIn("$NsisInstaller -and $machine -eq 332", script)
