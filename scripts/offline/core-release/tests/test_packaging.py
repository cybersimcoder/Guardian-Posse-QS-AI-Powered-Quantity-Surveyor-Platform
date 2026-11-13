"""Source regressions only. Fake Apple outputs do not qualify macOS media."""
import os
import json
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
from packaging_inputs import digest, inventory, verify, write_json
import build_mac_hub_pkg as mac
import build_pi_fleet_kit as pi


class PackagingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="gp-packaging-test-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.inputs = self.root / "inputs"
        self.inputs.mkdir()
        self.manifest = self.root / "inputs.json"
        self.apple_policy = self.root / "approved-apple-policy.json"
        self.apple_policy.write_text(json.dumps({
            "schema": "gp.mac-release.apple-policy.v1", "teamId": "SYNTH12345",
            "applicationCertificateSha1": "a" * 40,
            "installerCertificateSha256": "b" * 64, "bundleId": "com.guardianposse.hub"}))
        self.apple_policy_pin = digest(self.apple_policy.read_bytes())
        native = patch.object(mac, "native_run", side_effect=self.fake_apple)
        native.start()
        self.addCleanup(native.stop)

    def put(self, path, data=b"fixture", mode=0o644):
        p = self.inputs / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        p.chmod(mode)
        return p

    def pin(self):
        if self.manifest.exists():
            self.manifest.unlink()
        write_json(self.manifest, inventory(self.inputs))
        return digest(self.manifest.read_bytes())

    def pi_inputs(self):
        self.put("pi-fleet-agent.mjs", b'console.log("synthetic fixture");\n')
        self.put("install-pi-fleet-agent.sh", b'#!/bin/bash\nprintf "FIXTURE_INSTALLER_ONLY\\n"\n')
        return self.pin()

    def mac_inputs(self):
        app = self.inputs / "app/Guardian Posse Hub.app"
        self.put("app/Guardian Posse Hub.app/Contents/Info.plist",
                 plistlib.dumps({"CFBundleExecutable": "Hub", "CFBundleIdentifier": "com.guardianposse.hub"}))
        self.put("app/Guardian Posse Hub.app/Contents/MacOS/Hub", b"synthetic-native-fixture", 0o755)
        required = ["scripts/offline/install-mac-hub.sh", "scripts/offline/start.sh",
                    "scripts/offline/configure-mac-hub-startup.cjs",
                    "scripts/offline/lib/hub-platform-sources.sh", "package.json", "pnpm-lock.yaml",
                    "artifacts/api-server/dist/index.mjs", "lib/nucleus-sdk/dist/index.js"]
        required += [f"artifacts/{name}/dist/public/index.html" for name in mac.PLATFORMS]
        for item in required:
            self.put("hub-runtime/" + item)
        return app, self.pin()

    def fake_apple(self, args):
        if args[:2] == ["/usr/bin/codesign", "--display"]:
            return ("Identifier=com.guardianposse.hub\nTeamIdentifier=SYNTH12345\n"
                    "Timestamp=Nov 13, 2026 at 10:00:00 AM\n"
                    "CodeDirectory flags=0x10000(runtime)\n")
        if args[0] == "/usr/bin/lipo":
            return "arm64"
        if args[0] == "/usr/bin/pkgbuild":
            root = Path(args[args.index("--root") + 1])
            self.assertTrue((root / "Applications/Guardian Posse Hub.app").is_dir())
            self.assertTrue((root / "Library/Application Support/GuardianPosse/Hub/releases/1.2.3").is_dir())
            scripts = Path(args[args.index("--scripts") + 1])
            self.assertEqual({p.name for p in scripts.iterdir()}, {"preinstall"})
            self.assertNotIn("postinstall", args)
            checked = subprocess.run(["/bin/bash", "-n", scripts / "preinstall"], capture_output=True)
            self.assertEqual(checked.returncode, 0)
            Path(args[-1]).write_bytes(b"SYNTHETIC PKG FIXTURE NOT DISTRIBUTABLE")
        else:
            self.assertEqual(args[:4], ["/usr/bin/codesign", "--verify", "--deep", "--strict"])
        return ""

    def build_mac(self, pin, output=None):
        with patch.object(mac.platform, "system", return_value="Darwin"), \
                patch.object(mac.platform, "machine", return_value="arm64"), \
                patch.object(mac, "run", side_effect=self.fake_apple):
            return mac.build(self.inputs, self.manifest, pin, output or self.root / "out", "1.2.3",
                             self.apple_policy, self.apple_policy_pin)

    def test_inventory_is_exact_and_pinned(self):
        p = self.put("payload")
        pin = self.pin()
        verify(self.inputs, self.manifest, pin)
        p.write_bytes(b"changed")
        with self.assertRaises(ValueError):
            verify(self.inputs, self.manifest, pin)

    def test_inventory_rejects_extra_files_modes_wrong_pin_and_embedded_manifest(self):
        self.put("payload")
        pin = self.pin()
        with self.assertRaises(ValueError):
            verify(self.inputs, self.manifest, "0" * 64)
        self.put("extra")
        with self.assertRaises(ValueError):
            verify(self.inputs, self.manifest, pin)
        (self.inputs / "extra").unlink()
        (self.inputs / "payload").chmod(0o755)
        with self.assertRaises(ValueError):
            verify(self.inputs, self.manifest, pin)
        embedded = self.inputs / "inputs.json"
        embedded.write_bytes(self.manifest.read_bytes())
        with self.assertRaises(ValueError):
            verify(self.inputs, embedded, pin)

    def test_credentials_state_special_files_and_unsafe_modes_are_refused(self):
        for name in [".env.offline", "identity-ed25519.pem", "private.p12", "chain.json", "spool/event"]:
            with self.subTest(name=name):
                p = self.put(name)
                with self.assertRaises(ValueError):
                    inventory(self.inputs)
                shutil.rmtree(self.inputs)
                self.inputs.mkdir()
        p = self.put("unsafe")
        p.chmod(0o666)
        with self.assertRaises(ValueError):
            inventory(self.inputs)
        p.unlink()
        os.mkfifo(self.inputs / "fifo")
        with self.assertRaises(ValueError):
            inventory(self.inputs)

    def test_links_must_stay_inside_payload_and_hardlinks_are_refused(self):
        p = self.put("data")
        (self.inputs / "alias").symlink_to("data")
        self.pin()
        (self.inputs / "alias").unlink()
        (self.inputs / "alias").symlink_to("../outside")
        (self.root / "outside").write_bytes(b"outside")
        with self.assertRaises(ValueError):
            inventory(self.inputs)
        (self.inputs / "alias").unlink()
        os.link(p, self.inputs / "hardlink")
        with self.assertRaises(ValueError):
            inventory(self.inputs)

    def test_pi_kit_is_reproducible_and_honestly_source_only(self):
        pin = self.pi_inputs()
        a = pi.build(self.inputs, self.manifest, pin, self.root / "a")
        b = pi.build(self.inputs, self.manifest, pin, self.root / "b")
        self.assertEqual(a["sha256"], b["sha256"])
        self.assertFalse(a["releaseReady"])
        self.assertEqual(a["nativeValidation"], "not-performed")
        self.assertEqual(a["roles"], ["sovereign", "pentest"])
        with tarfile.open(self.root / "a" / pi.NAME) as tar:
            names = tar.getnames()
            self.assertEqual(set(names), {*pi.FILES, "install.sh", "README.txt", "INPUTS.sha256"})
            for member in tar:
                self.assertTrue(member.isfile())
                self.assertEqual(member.uid, 0)
                self.assertEqual(member.mtime, 0)
            for line in tar.extractfile("INPUTS.sha256").read().decode().splitlines():
                checksum, name = line.split("  ")
                self.assertEqual(checksum, digest(tar.extractfile(name).read()))
            wrapper = tar.extractfile("install.sh").read()
            result = subprocess.run(["/bin/bash", "-n"], input=wrapper, capture_output=True)
            self.assertEqual(result.returncode, 0)

    def test_pi_wrapper_rejects_wrong_arch_before_installer(self):
        self.pi_inputs()
        wrapper = self.root / "install.sh"
        wrapper.write_text(pi.INSTALL)
        tools = self.root / "tools"
        tools.mkdir()
        uname = tools / "uname"
        uname.write_text('#!/bin/bash\ncase "$1" in -s) echo Linux;; -m) echo x86_64;; esac\n')
        uname.chmod(0o755)
        result = subprocess.run(["/bin/bash", wrapper, "--role", "sovereign"],
                                env={"PATH": str(tools)}, capture_output=True, text=True)
        self.assertEqual(result.returncode, 1)
        self.assertIn("ARM64 required", result.stderr)

    def test_pi_wrapper_requires_role_and_verifies_bytes_before_installer(self):
        pin = self.pi_inputs()
        out = self.root / "out"
        pi.build(self.inputs, self.manifest, pin, out)
        unpacked = self.root / "kit"
        unpacked.mkdir()
        with tarfile.open(out / pi.NAME) as tar:
            # Tests know and check every regular entry; no extraction of arbitrary media.
            for member in tar:
                self.assertTrue(member.isfile())
                target = unpacked / member.name
                target.write_bytes(tar.extractfile(member).read())
                target.chmod(member.mode)
        tools = self.root / "tools"
        tools.mkdir()
        for name, script in {
                "uname": 'case "$1" in -s) echo Linux;; -m) echo aarch64;; esac',
                "node": "exit 0", "systemctl": "exit 99", "avahi-daemon": "exit 99",
                "flock": "exit 99", "install": "exit 99"}.items():
            p = tools / name
            p.write_text("#!/bin/bash\n" + script + "\n")
            p.chmod(0o755)
        env = {"PATH": str(tools) + ":/usr/bin:/bin"}
        for args in [[], ["--role", "unknown"], ["--role", "sovereign", "--enable-passive-host-diagnostics"]]:
            result = subprocess.run(["/bin/bash", unpacked / "install.sh", *args],
                                    env=env, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn("FIXTURE_INSTALLER_ONLY", result.stdout)
        # Matching synthetic platform/tools allow only our inert fixture installer.
        result = subprocess.run(["/bin/bash", unpacked / "install.sh", "--role", "pentest"],
                                env=env, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "FIXTURE_INSTALLER_ONLY")
        (unpacked / "pi-fleet-agent.mjs").write_text("tampered")
        result = subprocess.run(["/bin/bash", unpacked / "install.sh", "--role", "sovereign"],
                                env=env, capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn("FIXTURE_INSTALLER_ONLY", result.stdout)

    def test_pi_refuses_overwrite_extras_and_invalid_syntax(self):
        pin = self.pi_inputs()
        out = self.root / "out"
        pi.build(self.inputs, self.manifest, pin, out)
        before = (out / pi.NAME).read_bytes()
        with self.assertRaises(ValueError):
            pi.build(self.inputs, self.manifest, pin, out)
        self.assertEqual(before, (out / pi.NAME).read_bytes())
        self.put("unexpected")
        pin = self.pin()
        with self.assertRaises(ValueError):
            pi.build(self.inputs, self.manifest, pin, self.root / "extra")
        (self.inputs / "unexpected").unlink()
        self.put("pi-fleet-agent.mjs", b"export broken syntax !!!")
        pin = self.pin()
        with self.assertRaises(subprocess.CalledProcessError):
            pi.build(self.inputs, self.manifest, pin, self.root / "invalid")
        self.assertFalse((self.root / "invalid").exists())

    def test_real_maintained_pi_payload_can_be_packaged_without_execution(self):
        repo = HERE.parents[2]
        for name in pi.FILES:
            shutil.copyfile(repo / "scripts/pi-telemetry" / name, self.inputs / name)
        pin = self.pin()
        report = pi.build(self.inputs, self.manifest, pin, self.root / "real-source")
        self.assertEqual(report["status"], "PACKAGED_NOT_RELEASE_ACCEPTED")
        self.assertFalse(report["installed"])

    def test_delivered_cli_entrypoints_inventory_build_and_refuse_wrong_mac_host(self):
        self.pi_inputs()
        self.manifest.unlink()
        env = {**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
        command = [sys.executable, str(HERE / "packaging_inputs.py"), "--inputs",
                   str(self.inputs), "--output", str(self.manifest)]
        result = subprocess.run(command, env=env, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        import json
        observed = json.loads(result.stdout)
        self.assertEqual(observed["status"], "INVENTORIED_NOT_APPROVED")
        args = ["--inputs", str(self.inputs), "--manifest", str(self.manifest),
                "--expected-manifest", observed["sha256"], "--output", str(self.root / "cli-out")]
        built = subprocess.run([sys.executable, str(HERE / "build_pi_fleet_kit.py"), *args],
                               env=env, capture_output=True, text=True)
        self.assertEqual(built.returncode, 0, built.stderr)
        self.assertFalse(json.loads(built.stdout)["releaseReady"])
        if sys.platform != "darwin":
            failed = subprocess.run([sys.executable, str(HERE / "build_mac_hub_pkg.py"),
                                     *args[:-1], str(self.root / "mac-cli-out"), "--version", "1",
                                     "--apple-policy", str(self.apple_policy),
                                     "--expected-apple-policy", self.apple_policy_pin],
                                    env=env, capture_output=True, text=True)
            self.assertNotEqual(failed.returncode, 0)
            self.assertIn("STOP: Mac packaging refused", failed.stderr)
            self.assertFalse((self.root / "mac-cli-out").exists())

    def test_mac_native_success_is_only_a_mocked_candidate_with_no_activation(self):
        _, pin = self.mac_inputs()
        report = self.build_mac(pin)
        self.assertEqual(report["artifact"], mac.NAME)
        self.assertEqual(report["packageSignature"], "unsigned")
        self.assertEqual(report["activation"], "not-performed")
        self.assertFalse(report["releaseReady"])
        self.assertTrue((self.root / "out/packaging-receipt.json").is_file())

    def test_mac_refuses_non_native_host_without_invoking_tools(self):
        with patch.object(mac.platform, "system", return_value="Linux"), patch.object(mac, "run") as tool:
            with self.assertRaises(ValueError):
                mac.build(self.inputs, self.manifest, "0" * 64, self.root / "out", "1")
            tool.assert_not_called()
        self.assertFalse((self.root / "out").exists())

    def test_passive_bundle_import_does_not_require_native_verification_module(self):
        namespace = {"__name__": "passive_packaging_metadata", "__file__": str(HERE / "build_mac_hub_pkg.py")}
        with patch.dict(sys.modules, {"mac_release_signatures": None}), patch.object(
                subprocess, "Popen", side_effect=AssertionError("NO_NATIVE_OPERATION")):
            exec(compile((HERE / "build_mac_hub_pkg.py").read_text(),
                         "<passive-packaging-module>", "exec"), namespace)
        self.assertEqual(namespace["PLATFORMS"], mac.PLATFORMS)

    def test_mac_refuses_missing_runtime_or_multiple_apps(self):
        _, pin = self.mac_inputs()
        (self.inputs / "hub-runtime/artifacts/api-server/dist/index.mjs").unlink()
        pin = self.pin()
        with self.assertRaises(ValueError):
            self.build_mac(pin)
        self.put("hub-runtime/artifacts/api-server/dist/index.mjs")
        (self.inputs / "app/Another.app").mkdir()
        pin = self.pin()
        with self.assertRaises(ValueError):
            self.build_mac(pin)

    def test_mac_refuses_x64_and_failed_signature_and_preserves_output(self):
        _, pin = self.mac_inputs()
        with patch.object(mac.platform, "system", return_value="Darwin"), \
                patch.object(mac.platform, "machine", return_value="arm64"), \
                patch.object(mac, "native_run", side_effect=lambda args: "x86_64" if "lipo" in args[0] else self.fake_apple(args)):
            with self.assertRaises(ValueError):
                mac.build(self.inputs, self.manifest, pin, self.root / "out", "1",
                          self.apple_policy, self.apple_policy_pin)
        with patch.object(mac.platform, "system", return_value="Darwin"), \
                patch.object(mac.platform, "machine", return_value="arm64"), \
                patch.object(mac, "native_run", side_effect=subprocess.CalledProcessError(1, "codesign")):
            with self.assertRaises(subprocess.CalledProcessError):
                mac.build(self.inputs, self.manifest, pin, self.root / "out", "1",
                          self.apple_policy, self.apple_policy_pin)
        self.build_mac(pin)
        with self.assertRaises(ValueError):
            self.build_mac(pin)

    def test_mac_tool_failure_does_not_publish_partial_output(self):
        _, pin = self.mac_inputs()
        def failed(args):
            if args[0] == "/usr/bin/pkgbuild":
                Path(args[-1]).write_bytes(b"partial")
                raise subprocess.CalledProcessError(1, "pkgbuild")
            return self.fake_apple(args)
        with patch.object(mac.platform, "system", return_value="Darwin"), \
                patch.object(mac.platform, "machine", return_value="arm64"), \
                patch.object(mac, "run", side_effect=failed):
            with self.assertRaises(subprocess.CalledProcessError):
                mac.build(self.inputs, self.manifest, pin, self.root / "out", "1",
                          self.apple_policy, self.apple_policy_pin)
        self.assertFalse((self.root / "out").exists())

    def test_mac_refuses_input_changes_during_packaging(self):
        _, pin = self.mac_inputs()
        def changed(args):
            result = self.fake_apple(args)
            if args[0] == "/usr/bin/pkgbuild":
                self.put("hub-runtime/package.json", b"changed")
            return result
        with patch.object(mac.platform, "system", return_value="Darwin"), \
                patch.object(mac.platform, "machine", return_value="arm64"), \
                patch.object(mac, "run", side_effect=changed):
            with self.assertRaises(ValueError):
                mac.build(self.inputs, self.manifest, pin, self.root / "out", "1.2.3",
                          self.apple_policy, self.apple_policy_pin)
        self.assertFalse((self.root / "out").exists())

    def test_preinstall_refuses_other_volume_without_host_changes(self):
        script = mac.preinstall_script("Guardian Posse Hub.app", "1.2.3")
        result = subprocess.run(["/bin/bash", "-s", "--", "pkg", "location", "/Volumes/Other"],
                                input=script, capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("running system volume", result.stderr)

    def test_symlinked_and_overlapping_outputs_are_refused(self):
        pin = self.pi_inputs()
        (self.root / "link").symlink_to(self.root / "elsewhere")
        for out in [self.root / "link", self.inputs / "out"]:
            with self.assertRaises(ValueError):
                pi.build(self.inputs, self.manifest, pin, out)

    def test_public_source_files_require_explicit_path_and_digest_review(self):
        p = self.put("trust/test.pub.pem",
                     b"-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=\n-----END PUBLIC KEY-----\n")
        allowed = {"trust/test.pub.pem": digest(p.read_bytes())}
        with self.assertRaises(ValueError):
            inventory(self.inputs)
        observed = inventory(self.inputs, allowed)
        write_json(self.manifest, observed)
        pin = digest(self.manifest.read_bytes())
        self.assertEqual(verify(self.inputs, self.manifest, pin), observed)
        p.write_bytes(p.read_bytes().replace(b"AAAA", b"BBBB", 1))
        with self.assertRaises(ValueError):
            inventory(self.inputs, allowed)

    def test_public_declarations_do_not_admit_private_keys_or_operational_env(self):
        for name, data in [
                ("identity.pem", b"private"), ("private.key", b"private"),
                (".env.offline", b"TOKEN=private"),
                ("fake.pub.pem", b"-----BEGIN " + b"PRIVATE KEY-----\nAAAA\n-----END " + b"PRIVATE KEY-----"),
                (".npmrc", b"//registry.npmjs.org/:_authToken=private\n")]:
            self.put(name, data)
            with self.assertRaises(ValueError):
                inventory(self.inputs, {name: digest(data)})
            (self.inputs / name).unlink()

    def test_reviewed_templates_and_noncredential_npm_config_are_byte_bound(self):
        public = {}
        for name, data in [(".npmrc", b"ignore-scripts=true\n"),
                           ("deploy/.env.example", b"PORT=8080\n")]:
            self.put(name, data)
            public[name] = digest(data)
        observed = inventory(self.inputs, public)
        self.assertEqual(observed["reviewedPublicSourceFiles"], public)
        with self.assertRaises(ValueError):
            inventory(self.inputs, {**public, "missing.pub.pem": "0" * 64})
        with self.assertRaises(ValueError):
            inventory(self.inputs, {"../outside": "0" * 64})

    def test_mac_packaging_preserves_individually_reviewed_source_config(self):
        self.mac_inputs()
        p = self.put("hub-runtime/.npmrc", b"ignore-scripts=true\n")
        allowed = {"hub-runtime/.npmrc": digest(p.read_bytes())}
        self.manifest.unlink()
        write_json(self.manifest, inventory(self.inputs, allowed))
        pin = digest(self.manifest.read_bytes())
        report = self.build_mac(pin)
        self.assertEqual(report["packageSignature"], "unsigned")


if __name__ == "__main__":
    unittest.main()
