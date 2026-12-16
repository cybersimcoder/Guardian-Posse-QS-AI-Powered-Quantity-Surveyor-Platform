"""Synthetic app-only fixtures. No Apple signing or native acceptance occurs."""
import json
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import build_mac_hub_app as app
from build_mac_hub_pkg import PLATFORMS
from mac_app_inputs import SHELL_FILES, file_digest, verify_rows
from packaging_inputs import digest, inventory, write_json
from mac_app_inputs import validate_inputs

COMMIT = "1" * 40
IDENTITY = "a" * 40
TEAM = "ABCDEFGHIJ"


class MacAppTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="gp-app-only-synthetic-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.inputs = self.root / "inputs"
        self.tools = self.root / "tools"
        self.inputs.mkdir(mode=0o700)
        self.tools.mkdir(mode=0o700)
        for name in SHELL_FILES:
            self.put(self.inputs / "shell" / name, b"synthetic shell fixture")
        for name, data in {
            "package.json": b'{"version":"1.0.0","scripts":{"postinstall":"NEVER_RUN"}}',
            "electron-builder.json": b'{"afterSign":"NEVER_RUN","publish":[{"provider":"github"}]}',
            "assets/icon.png": b"synthetic icon",
            "assets/entitlements.mac.plist": plistlib.dumps({}),
        }.items():
            self.put(self.inputs / "shell" / name, data)
        required = ["scripts/offline/install.sh", "scripts/offline/install-mac-hub.sh",
                    "scripts/offline/start.sh", "scripts/offline/mac-owner-access.mjs",
                    "artifacts/api-server/src/lib/macOwnerProtocol.cjs",
                    "scripts/offline/configure-mac-hub-startup.cjs",
                    "scripts/offline/lib/hub-platform-sources.sh", "package.json", "pnpm-lock.yaml",
                    "artifacts/api-server/dist/index.mjs", "lib/nucleus-sdk/dist/index.js"]
        required += [f"artifacts/{name}/dist/public/index.html" for name in PLATFORMS]
        rows = []
        for relative in required:
            p = self.put(self.inputs / "hub-runtime" / relative, b"synthetic retained build bytes")
            size, hashed = file_digest(p)
            rows.append({"path": relative, "bytes": size, "sha256": hashed})
        records = self.inputs / "build-records"
        records.mkdir()
        raw = json.dumps(rows).encode()
        self.put(records / "build-artifact-inventory.json", raw)
        self.put(records / "postbuild-source-inventory.json", raw)
        self.put(records / "build-receipt.json", json.dumps({
            "schema": "gp.mac-hub.isolated-build.v1",
            "status": "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED", "sourceCommit": COMMIT,
            "platform": "darwin", "architecture": "arm64", "node": "26.10.0",
            "artifactCount": len(rows), "artifactInventorySha256": digest(raw),
            "postbuildSourceInventorySha256": digest(raw),
        }).encode())
        self.put(self.tools / "node", b"synthetic node", 0o755)
        self.put(self.tools / "builder/node_modules/electron-builder/cli.js", b"synthetic CLI")
        self.put(self.tools / "builder/node_modules/electron-builder/package.json", b'{"version":"26.15.3"}')
        self.put(self.tools / "electron/Electron.app/Contents/Info.plist",
                 plistlib.dumps({"CFBundleShortVersionString": "43.8.1"}))
        self.put(self.tools / "electron/Electron.app/Contents/MacOS/Electron", b"synthetic Mach-O", 0o755)
        self.calls = []
        self.public_inputs = {}
        self.kw = {
            "inputs": self.inputs, "manifest": self.root / "inputs.json",
            "tools": self.tools, "tools_manifest": self.root / "tools.json",
            "output": self.root / "out", "commit": COMMIT, "identity": IDENTITY,
            "team": TEAM, "electron_version": "43.8.1", "approve": True,
            "run": self.fake_native,
        }
        self.repin()

    def put(self, p, data, mode=0o644):
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        p.chmod(mode)
        return p

    def repin(self):
        for root, key, pin_key in ((self.inputs, "manifest", "pin"),
                                   (self.tools, "tools_manifest", "tools_pin")):
            f = self.kw[key]
            if f.exists():
                f.unlink()
            write_json(f, inventory(root, self.public_inputs if root == self.inputs else {}))
            self.kw[pin_key] = digest(f.read_bytes())

    def fake_native(self, args, env, cwd, timeout):
        self.calls.append((args, env.copy()))
        if args[0] == "/usr/bin/security":
            return f'  1) {IDENTITY.upper()} "Developer ID Application: Synthetic Fixture ({TEAM})"\n'
        if args[0] == "/usr/bin/lipo":
            return "arm64\n"
        if args[0] == "/usr/bin/codesign":
            if "--display" in args:
                return f"flags=0x10000(runtime)\nTeamIdentifier={TEAM}\nTimestamp=Nov 12, 2026 at 12:00:00\n"
            if "--sign" in args:
                self.assertIn("--force", args)
                self.assertIn("--timestamp", args)
                self.assertIn("--options", args)
                self.assertIn("runtime", args)
                self.assertIn("--entitlements", args)
                self.assertNotIn("--deep", args)
                self.assertEqual(args[args.index("--sign") + 1], IDENTITY.upper())
                return ""
            self.assertIn(IDENTITY, args[args.index("-R") + 1])
            return ""
        if "-p" in args:
            return "arm64:26.10.0\n" if "process.arch" in args[-1] else "26.10.0\n"
        self.assertIn("--dir", args)
        self.assertEqual(args[args.index("--publish") + 1], "never")
        config = json.loads(Path(args[-1]).read_text())
        self.assertFalse(config["mac"]["notarize"])
        ignored = config["mac"]["signIgnore"][0]
        self.assertRegex("/Guardian Posse.app/Contents/Resources/app/desktop/agent.app", ignored)
        self.assertNotRegex("/Guardian Posse.app/Contents/Resources/app.asar", ignored)
        self.assertTrue(config["forceCodeSigning"])
        self.assertEqual(config["mac"]["identity"], IDENTITY.upper())
        self.assertEqual(config["publish"], [])
        self.assertNotIn("afterSign", config)
        self.assertNotIn("GH_TOKEN", env)
        self.assertNotIn("CSC_LINK", env)
        package = json.loads((Path(config["directories"]["app"]) / "package.json").read_text())
        self.assertNotIn("scripts", package)
        self.assertNotIn("dependencies", package)
        candidate = Path(config["directories"]["output"]) / "mac-arm64" / app.APP_NAME
        self.put(candidate / "Contents/Info.plist", plistlib.dumps({"CFBundleExecutable": "Guardian Posse"}))
        self.put(candidate / "Contents/MacOS/Guardian Posse", b"SYNTHETIC NOT DISTRIBUTABLE", 0o755)
        self.assertEqual(len(config["extraResources"]), 1)
        verifier = config["extraResources"][0]
        self.assertEqual(verifier["to"], "jacob-desktop/verify-windows-signatures.ps1")
        target = candidate / "Contents/Resources" / verifier["to"]
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(verifier["from"], target)
        return ""

    def build(self, **changes):
        with patch.object(app.platform, "system", return_value="Darwin"), \
                patch.object(app.platform, "machine", return_value="arm64"), \
                patch.object(app.os, "getuid", return_value=os.getuid() or 1000):
            return app.build(**{**self.kw, **changes})

    def test_synthetic_success_is_only_a_signed_app_candidate(self):
        before = inventory(self.inputs)
        with patch.dict(os.environ, {"GH_TOKEN": "SYNTHETIC_DO_NOT_INHERIT", "CSC_LINK": "NEVER"}):
            report = self.build()
        self.assertEqual(report["status"], "SIGNED_APP_CANDIDATE_NOT_RELEASE_ACCEPTED")
        self.assertFalse(report["releaseReady"])
        self.assertFalse(report["installed"])
        self.assertFalse(report["appExecuted"])
        self.assertEqual(report["packageSigning"], "not-performed")
        self.assertEqual(before, inventory(self.inputs))
        self.assertEqual({p.name for p in self.kw["output"].iterdir()},
                         {app.APP_NAME, "app-inventory.json", "app-build-receipt.json"})
        self.assertFalse(list(self.root.glob(".gp-app-only-*")))

    def test_actual_producer_shaped_frontend_receipt_accepts_independent_native_assembly(self):
        runtime, shell = self.inputs / "hub-runtime", self.inputs / "shell"
        subprocess.run(["node", str(HERE / "tests/fixtures/unified-jacob.cjs"), str(runtime)], check=True)
        self.put(shell / "main.js", b'entryPath: "jacob"')
        self.put(shell / "package.json", b'{"version":"1.1.0"}')
        for name in ("jacob-1024.png", "jacob.icns", "jacob.ico"):
            artwork = b"SYNTHETIC_JACOB_ARTWORK_NOT_DISTRIBUTABLE"
            self.put(runtime / "lib/brand-tokens/assets/jacob" / name, artwork)
            self.put(shell / "assets" / name, artwork)
        records = self.inputs / "build-records"
        rows = json.loads((records / "build-artifact-inventory.json").read_bytes())
        for row in rows:
            size, hashed = file_digest(runtime / row["path"])
            row.update(bytes=size, sha256=hashed)
        raw = json.dumps(rows).encode()
        for name in ("build-artifact-inventory.json", "postbuild-source-inventory.json"):
            (records / name).write_bytes(raw)
        receipt_path = records / "build-receipt.json"
        receipt = json.loads(receipt_path.read_bytes())
        # Evaluate the actual maintained producer's assignment, not a fabricated
        # receipt generated from the consumer's expanded observation.
        script = """
const fs=require('fs'),vm=require('vm'),path=require('path');
const source=fs.readFileSync(process.argv[1],'utf8'),root=process.argv[2];
const c=JSON.parse(fs.readFileSync(path.join(root,'lib/verigate-contract/src/jacob-release.json')));
const d={...c.frontendDelivery,releaseId:c.releaseId,desktopRelease:c.desktopRelease};
const record=JSON.parse(fs.readFileSync(path.join(root,d.output,'jacob-desktop-build.json')));
const start=source.indexOf('report.jacobDelivery = {'),end=source.indexOf(';',start);
if(start<0||end<0)throw Error('Producer contract moved; review this integration fixture');
const sandbox={d,record,report:{}};
vm.runInNewContext(source.slice(start,end+1),sandbox);
process.stdout.write(JSON.stringify(sandbox.report.jacobDelivery));
"""
        receipt["jacobDelivery"] = json.loads(subprocess.check_output(
            ["node", "-e", script, str(HERE.parent / "build-isolated-mac-hub.cjs"), str(runtime)]))
        receipt.update(frontendCount=1, artifactInventorySha256=digest(raw),
                       postbuildSourceInventorySha256=digest(raw))
        receipt_path.write_text(json.dumps(receipt))
        original_receipt = receipt_path.read_bytes()
        self.assertNotIn("nativeAgent", receipt["jacobDelivery"])
        _, _, observed = validate_inputs(self.inputs, COMMIT, dependencies=True)
        self.assertEqual(observed, receipt)
        self.assertEqual(receipt_path.read_bytes(), original_receipt)
        native = runtime / "desktop/jacob-native-agent/app/Guardian Posse LSOA.app/Contents/Resources/app.asar"
        native.write_bytes(b"TAMPERED")
        with self.assertRaisesRegex(ValueError, "native agent bytes"):
            validate_inputs(self.inputs, COMMIT, dependencies=True)
        self.assertEqual(receipt_path.read_bytes(), original_receipt)
        self.assertTrue(all("notarytool" not in a and "productsign" not in a for a, _ in self.calls))

    def test_approval_and_native_host_required_before_any_tool(self):
        with self.assertRaises(ValueError):
            self.build(approve=False)
        with patch.object(app.platform, "system", return_value="Linux"):
            with self.assertRaises(ValueError):
                app.build(**self.kw)
        with patch.object(app.os, "getuid", return_value=0):
            with self.assertRaises(ValueError):
                app.build(**self.kw)
        self.assertEqual(self.calls, [])

    def test_changed_retained_bytes_refused_even_after_new_input_inventory(self):
        (self.inputs / "hub-runtime/artifacts/api-server/dist/index.mjs").write_bytes(b"changed")
        self.repin()
        with self.assertRaisesRegex(ValueError, "retained bytes"):
            self.build()
        self.assertEqual(self.calls, [])

    def test_wrong_receipt_source_status_or_digest_is_refused(self):
        f = self.inputs / "build-records/build-receipt.json"
        original = json.loads(f.read_text())
        for key, value in (("sourceCommit", "2" * 40), ("status", "NATIVE_BUILD_FAILED"),
                           ("artifactInventorySha256", "0" * 64), ("artifactCount", 1),
                           ("architecture", "x64")):
            f.write_text(json.dumps({**original, key: value}))
            self.repin()
            with self.assertRaises(ValueError):
                self.build()
        self.assertEqual(self.calls, [])

    def test_wrong_input_or_tool_inventory_pin_refused(self):
        for key in ("pin", "tools_pin"):
            with self.assertRaises(ValueError):
                self.build(**{key: "0" * 64})
        self.assertEqual(self.calls, [])

    def test_existing_or_overlapping_output_refused_without_tools(self):
        out = self.kw["output"]
        out.mkdir()
        (out / "preserve").write_text("existing")
        for target in (out, self.inputs / "out", self.tools / "out"):
            with self.assertRaises(ValueError):
                self.build(output=target)
        self.assertEqual((out / "preserve").read_text(), "existing")
        self.assertEqual(self.calls, [])

    def test_missing_frontend_refused(self):
        (self.inputs / "hub-runtime/artifacts/guardian-qs/dist/public/index.html").unlink()
        self.repin()
        with self.assertRaises(ValueError):
            self.build()
        self.assertEqual(self.calls, [])

    def test_exact_tool_versions_and_native_architecture_required(self):
        with self.assertRaises(ValueError):
            self.build(electron_version="^43.8.1")
        with self.assertRaises(ValueError):
            self.build(electron_version="38.0.0")
        with self.assertRaises(ValueError):
            self.build(electron_version="43.8.2")
        original = self.kw["run"]
        def wrong_node(args, *rest):
            if "-p" in args:
                return "x64:26.10.0"
            return original(args, *rest)
        with self.assertRaises(ValueError):
            self.build(run=wrong_node)
        self.assertFalse(self.kw["output"].exists())

    def test_identity_team_and_timestamp_are_required(self):
        for team in ("ZZZZZZZZZZ", "bad"):
            with self.assertRaises(ValueError):
                self.build(team=team)
        original = self.kw["run"]
        def no_stamp(args, *rest):
            if "--display" in args:
                return f"flags=0x10000(runtime)\nTeamIdentifier={TEAM}\nTimestamp=none\n"
            return original(args, *rest)
        with self.assertRaises(ValueError):
            self.build(run=no_stamp)
        self.assertFalse(self.kw["output"].exists())

    def test_mixed_arch_app_or_unsigned_app_refused(self):
        original = self.kw["run"]
        def mixed(args, *rest):
            if args[0] == "/usr/bin/lipo" and "built/" in args[-1]:
                return "x86_64 arm64"
            return original(args, *rest)
        with self.assertRaises(ValueError):
            self.build(run=mixed)
        def unsigned(args, *rest):
            if args[0] == "/usr/bin/codesign" and "--verify" in args:
                raise ValueError("synthetic signature failure")
            return original(args, *rest)
        with self.assertRaises(ValueError):
            self.build(run=unsigned)
        self.assertFalse(self.kw["output"].exists())

    def test_embedded_runtime_changes_cannot_pass_signature_alone(self):
        original = self.kw["run"]
        def mutate(args, *rest):
            result = original(args, *rest)
            if args[0] == "/usr/bin/codesign" and "--sign" in args:
                target = Path(args[-1])
                (target / "Contents/Resources/app/package.json").write_text("changed")
            return result
        with self.assertRaisesRegex(ValueError, "embedded runtime"):
            self.build(run=mutate)
        self.assertFalse(self.kw["output"].exists())

    def test_failed_builder_retains_failure_receipt_and_no_output(self):
        original = self.kw["run"]
        def fail(args, *rest):
            if "--dir" in args:
                raise ValueError("synthetic failure")
            return original(args, *rest)
        with self.assertRaises(ValueError):
            self.build(run=fail)
        receipts = list(self.root.glob(".gp-app-only-*/failure-receipt.json"))
        self.assertEqual(len(receipts), 1)
        report = json.loads(receipts[0].read_text())
        self.assertEqual(report["failureStage"], "build_and_sign_app")
        self.assertEqual(report["signing"], "attempted-outcome-unknown")
        self.assertFalse(self.kw["output"].exists())

    def test_inventory_traversal_duplicates_and_symlinks_refused(self):
        runtime = self.inputs / "hub-runtime"
        for rows in ([{"path": "../outside", "bytes": 0, "sha256": "0" * 64}],
                     [{"path": "/etc/passwd", "bytes": 0, "sha256": "0" * 64}]):
            with self.assertRaises(ValueError):
                verify_rows(runtime, json.dumps(rows).encode())
        p = runtime / "package.json"
        size, hashed = file_digest(p)
        row = {"path": "package.json", "bytes": size, "sha256": hashed}
        with self.assertRaisesRegex(ValueError, "duplicate"):
            verify_rows(runtime, json.dumps([row, row]).encode())
        (runtime / "alias").symlink_to("package.json")
        with self.assertRaises(ValueError):
            verify_rows(runtime, json.dumps([{**row, "path": "alias"}]).encode())

    def test_shell_dispatch_is_separate_from_the_legacy_dmg_flow(self):
        script = HERE.parent / "build-macos-app.sh"
        checked = subprocess.run(["/bin/bash", "-n", script], capture_output=True)
        self.assertEqual(checked.returncode, 0)
        result = subprocess.run(["/bin/bash", script, "--app-only", "--help"],
                                env={"PATH": os.environ["PATH"]}, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("--approve-app-signing-and-timestamp-network", result.stdout)
        self.assertNotIn("macOS App Build", result.stdout)
        refused = subprocess.run(["/bin/bash", script, "--unknown"], capture_output=True, text=True)
        self.assertEqual(refused.returncode, 2)
        text = script.read_text()
        self.assertLess(text.index('== "--app-only"'), text.index('BUILD_MARKER="$(mktemp'))

    def test_native_runner_captures_output_and_refuses_failed_process(self):
        env = {"PATH": os.environ["PATH"]}
        result = app.native_run([sys.executable, "-c", "print('synthetic runner fixture')"],
                                env, self.root, timeout=5)
        self.assertEqual(result.strip(), "synthetic runner fixture")
        with self.assertRaises(ValueError):
            app.native_run([sys.executable, "-c", "raise SystemExit(3)"], env, self.root, timeout=5)

    def test_reviewed_public_source_files_survive_inside_signed_candidate(self):
        relative = ".npmrc"
        data = b"ignore-scripts=true\n"
        self.put(self.inputs / "hub-runtime" / relative, data)
        self.public_inputs["hub-runtime/" + relative] = digest(data)
        records = self.inputs / "build-records"
        rows = json.loads((records / "build-artifact-inventory.json").read_text())
        rows.append({"path": relative, "bytes": len(data), "sha256": digest(data)})
        raw = json.dumps(rows).encode()
        for name in ("build-artifact-inventory.json", "postbuild-source-inventory.json"):
            (records / name).write_bytes(raw)
        f = records / "build-receipt.json"
        receipt = json.loads(f.read_text())
        receipt.update(artifactCount=len(rows), artifactInventorySha256=digest(raw),
                       postbuildSourceInventorySha256=digest(raw))
        f.write_text(json.dumps(receipt))
        self.repin()
        result = self.build()
        self.assertFalse(result["releaseReady"])
        observed = json.loads((self.kw["output"] / "app-inventory.json").read_text())
        self.assertEqual(observed["reviewedPublicSourceFiles"],
                         {"Contents/Resources/app/.npmrc": digest(data)})

    def test_configuration_defers_runtime_copy_until_after_electron_builder(self):
        runtime = self.root / "runtime-with-nm"
        (runtime / "node_modules" / ".pnpm").mkdir(parents=True)
        cfg = app.configuration(self.inputs / "shell", runtime, self.tools,
                                self.root / "out", "a" * 40, "43.8.1")
        targets = [entry["to"] for entry in cfg["extraResources"]]
        self.assertEqual(targets, ["jacob-desktop/verify-windows-signatures.ps1"])


if __name__ == "__main__":
    unittest.main()
