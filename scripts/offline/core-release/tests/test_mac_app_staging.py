"""Staging-only regressions. Successful Mac staging is simulated on Linux."""
import hashlib
import html
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import stage_mac_hub_app as staging
import render_mac_app_staging as handoff
import test_mac_app as fixtures
from packaging_inputs import digest, verify


class MacAppStagingTests(unittest.TestCase):
    def setUp(self):
        self.f = fixtures.MacAppTests("test_synthetic_success_is_only_a_signed_app_candidate")
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.root = self.f.root
        self.retained = self.root / "retained"
        self.source = self.retained / "source"
        shutil.copytree(self.f.inputs / "hub-runtime", self.source)
        self.records = {}
        for name in staging.RECORDS:
            shutil.copyfile(self.f.inputs / "build-records" / name, self.retained / name)
        source_rows = json.loads((self.retained / staging.RECORDS[2]).read_text())
        for f in sorted((self.f.inputs / "shell").rglob("*")):
            if f.is_file():
                relative = "scripts/offline/macos-app/" + f.relative_to(self.f.inputs / "shell").as_posix()
                target = self.source / relative
                self.f.put(target, f.read_bytes())
                source_rows.append({"path": relative, "bytes": f.stat().st_size,
                                    "sha256": digest(f.read_bytes()), "mode": "100644"})
        self.write_source_rows(source_rows)
        self.output = self.root / "new-private-stage/inputs"
        self.output.parent.mkdir(mode=0o700)

    def write_source_rows(self, rows):
        raw = json.dumps(rows).encode()
        (self.retained / staging.RECORDS[2]).write_bytes(raw)
        receipt = self.retained / staging.RECORDS[0]
        report = json.loads(receipt.read_text())
        report["postbuildSourceInventorySha256"] = digest(raw)
        receipt.write_text(json.dumps(report))

    def run_stage(self, **kwargs):
        with patch.object(staging.platform, "system", return_value="Darwin"), \
                patch.object(staging.platform, "machine", return_value="arm64"):
            return staging.stage(retained=self.retained, output=self.output,
                                 commit=kwargs.get("commit", fixtures.COMMIT))

    def test_stage_copies_only_inventoried_bytes_and_does_not_approve_them(self):
        self.f.put(self.source / ".env.offline", b"SYNTHETIC_PRIVATE_DO_NOT_COPY")
        self.f.put(self.source / "node_modules/unlisted.js", b"SYNTHETIC_UNLISTED")
        before = {p.name: p.read_bytes() for p in self.retained.iterdir() if p.is_file()}
        with patch.object(subprocess, "Popen", side_effect=AssertionError("NO_SUBPROCESS")):
            result = self.run_stage()
        self.assertEqual(result["status"], "STAGED_FOR_REVIEW_NOT_APPROVED")
        self.assertFalse(result["signingPerformed"])
        self.assertFalse(result["keychainAccessed"])
        self.assertFalse(result["toolchainStaged"])
        self.assertFalse(result["releaseReady"])
        self.assertFalse((self.output / "hub-runtime/.env.offline").exists())
        self.assertFalse((self.output / "hub-runtime/node_modules").exists())
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.retained.iterdir() if p.is_file()})
        proposal = self.output.parent / "staged-input-review-proposal.json"
        with self.assertRaises(ValueError):
            verify(self.output, proposal, digest(proposal.read_bytes()))
        self.assertEqual((self.output / "shell/main.js").read_bytes(),
                         (self.source / "scripts/offline/macos-app/main.js").read_bytes())

    def test_changed_retained_output_refused_before_destination_creation(self):
        (self.source / "artifacts/api-server/dist/index.mjs").write_bytes(b"changed")
        with self.assertRaises(ValueError):
            self.run_stage()
        self.assertFalse(self.output.exists())

    def test_wrong_commit_and_non_native_host_are_refused(self):
        with self.assertRaises(ValueError):
            self.run_stage(commit="2" * 40)
        with patch.object(staging.platform, "system", return_value="Linux"):
            with self.assertRaises(ValueError):
                staging.stage(retained=self.retained, output=self.output, commit=fixtures.COMMIT)
        self.assertFalse(self.output.exists())

    def test_existing_output_and_linked_source_cannot_be_overwritten(self):
        self.output.mkdir()
        marker = self.output / "preserve"
        marker.write_text("KEEP")
        with self.assertRaises(ValueError):
            self.run_stage()
        self.assertEqual(marker.read_text(), "KEEP")
        marker.unlink()
        self.output.rmdir()
        original = self.source / "package.json"
        original.unlink()
        original.symlink_to("pnpm-lock.yaml")
        with self.assertRaises(ValueError):
            self.run_stage()
        self.assertFalse(self.output.exists())

    def test_public_source_declarations_remain_unapproved_proposals(self):
        data = b"ignore-scripts=true\n"
        self.f.put(self.source / ".npmrc", data)
        rows = json.loads((self.retained / staging.RECORDS[2]).read_text())
        rows.append({"path": ".npmrc", "bytes": len(data), "sha256": digest(data), "mode": "100644"})
        self.write_source_rows(rows)
        result = self.run_stage()
        proposal = json.loads((self.output.parent / "staged-input-review-proposal.json").read_text())
        self.assertEqual(proposal["approval"], "NOT_GRANTED")
        self.assertEqual(result["inputApproval"], "NOT_GRANTED")
        self.assertEqual(proposal["proposedPublicSourceFiles"]["hub-runtime/.npmrc"], digest(data))

    def test_inventoried_private_filenames_are_refused_before_copying(self):
        data = b"SYNTHETIC_PRIVATE"
        self.f.put(self.source / ".env.offline", data)
        rows = json.loads((self.retained / staging.RECORDS[2]).read_text())
        rows.append({"path": ".env.offline", "bytes": len(data), "sha256": digest(data)})
        self.write_source_rows(rows)
        with self.assertRaises(ValueError):
            self.run_stage()
        self.assertFalse(self.output.exists())

    def test_bad_public_template_or_traversal_is_refused(self):
        for relative, data in [(".npmrc", b"_authToken=SYNTHETIC_NEVER_COPY"),
                               ("fake.pub.pem", b"-----BEGIN " + b"PRIVATE KEY-----")]:
            self.f.put(self.source / relative, data)
            with self.assertRaises(ValueError):
                staging.inspect_source_paths(self.source, [{"path": relative}])
        with self.assertRaises(ValueError):
            staging.inspect_source_paths(self.source, [{"path": "../outside"}])

    def test_copy_is_exclusive_and_rejects_unsafe_modes_and_wrong_bytes(self):
        source = self.source / "package.json"
        target = self.output.parent / "exclusive"
        target.write_text("KEEP")
        with self.assertRaises(FileExistsError):
            staging.copy_file(source, target)
        self.assertEqual(target.read_text(), "KEEP")
        source.chmod(0o666)
        with self.assertRaises(ValueError):
            staging.copy_file(source, self.output.parent / "unsafe")
        self.assertFalse((self.output.parent / "unsafe").exists())

    def test_generated_handoff_copies_one_exact_command_and_refuses_linux(self):
        folder = "GuardianPosseHub-isolated-build.Z5LE81"
        command, pinned = handoff.build(folder, fixtures.COMMIT)
        rendered = handoff.render(folder, fixtures.COMMIT)
        field = re.search(r'<textarea id="command"[^>]*>(.*?)</textarea>', rendered, re.S)
        self.assertIsNotNone(field)
        self.assertEqual(html.unescape(field[1]), command)
        self.assertIn(hashlib.sha256(command.encode()).hexdigest(), rendered)
        self.assertIn(pinned, rendered)
        self.assertNotIn("https://", command)
        result = subprocess.run(["/bin/bash"], input=command, text=True,
                                capture_output=True, timeout=15)
        if sys.platform != "darwin":
            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertIn("GP_APP_STAGING_ONLY_BEGIN", result.stdout)
            self.assertIn("STOPPED_NOT_APPROVED", result.stdout)
            self.assertIn('"stageFolder": null', result.stdout)
            self.assertIn("GP_APP_STAGING_ONLY_END", result.stdout)
        with self.assertRaises(ValueError):
            handoff.build("../unsafe", fixtures.COMMIT)

    def test_complete_embedded_handoff_stages_only_in_a_synthetic_mac_home(self):
        folder = "GuardianPosseHub-isolated-build.Z5LE81"
        home = self.root / "synthetic-home"
        home.mkdir(mode=0o700)
        shutil.copytree(self.retained, home / folder)
        command, payload_hash = handoff.build(folder, fixtures.COMMIT)
        program = command.split("\n", 1)[1].rsplit("GP_APP_STAGING_ONLY\n", 1)[0]
        wrapper = ("import platform\n"
                   "platform.system=lambda:'Darwin'\n"
                   "platform.machine=lambda:'arm64'\n"
                   "exec(compile(" + repr(program) + ", '<synthetic-handoff>', 'exec'))\n")
        result = subprocess.run([sys.executable, "-I", "-B", "-c", wrapper],
                                env={"HOME": str(home), "PATH": os.environ["PATH"]},
                                capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        lines = result.stdout.splitlines()
        report = json.loads(next(line for line in lines if line.startswith("{")))
        self.assertEqual(report["status"], "STAGED_FOR_REVIEW_NOT_APPROVED")
        self.assertEqual(report["procedurePayloadSha256"], payload_hash)
        stages = list(home.glob("GuardianPosseHub-app-staging.*"))
        self.assertEqual(len(stages), 1)
        self.assertTrue((stages[0] / "staging-receipt.json").is_file())
        self.assertTrue((stages[0] / "procedure/scripts/offline/core-release/build_mac_hub_app.py").is_file())
        self.assertEqual((home / folder / "build-receipt.json").read_bytes(),
                         (self.retained / "build-receipt.json").read_bytes())


if __name__ == "__main__":
    unittest.main()
