"""Read-only review tests use synthetic Mac stages, not native acceptance."""
import hashlib
import html
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import review_mac_app_stage as review
import render_mac_app_review as handoff
import test_mac_app_staging as fixtures
from packaging_inputs import digest


class MacAppReviewTests(unittest.TestCase):
    def setUp(self):
        self.f = fixtures.MacAppStagingTests(
            "test_stage_copies_only_inventoried_bytes_and_does_not_approve_them")
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.root = self.f.root
        home = self.root / "home"
        home.mkdir(mode=0o700)
        self.stage = home / "GuardianPosseHub-app-staging.synthetic"
        self.stage.mkdir(mode=0o700)
        self.f.output = self.stage / "inputs"
        # Make a valid synthetic manifest and bind it in both historical inventories.
        data = b'{"dependencies":{"example":"1.0.0"},"scripts":{"install":"NEVER_RUN"}}'
        (self.f.source / "package.json").write_bytes(data)
        for name in fixtures.staging.RECORDS[1:]:
            p = self.f.retained / name
            rows = json.loads(p.read_text())
            for row in rows:
                if row["path"] == "package.json":
                    row.update(bytes=len(data), sha256=digest(data))
            p.write_text(json.dumps(rows))
        record = self.f.retained / "build-receipt.json"
        body = json.loads(record.read_text())
        body["artifactInventorySha256"] = digest(
            (self.f.retained / "build-artifact-inventory.json").read_bytes())
        body["postbuildSourceInventorySha256"] = digest(
            (self.f.retained / "postbuild-source-inventory.json").read_bytes())
        record.write_text(json.dumps(body))
        self.expected = self.f.run_stage()
        self.expected["stageFolder"] = "~/" + self.stage.name

    def run_review(self, expected=None):
        with patch.object(review.platform, "system", return_value="Darwin"), \
                patch.object(review.platform, "machine", return_value="arm64"):
            return review.review(self.stage, expected or self.expected)

    def test_readonly_success_never_calls_subprocess_or_writes_files(self):
        before = {p.relative_to(self.stage): (p.read_bytes(), p.stat().st_mode)
                  for p in self.stage.rglob("*") if p.is_file()}
        real_open = os.open

        def readonly_open(path, flags, *args, **kwargs):
            self.assertFalse(flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC))
            return real_open(path, flags, *args, **kwargs)

        with patch.object(subprocess, "run", side_effect=AssertionError("NO_RUN")), \
                patch.object(subprocess, "Popen", side_effect=AssertionError("NO_EXEC")), \
                patch.object(os, "open", side_effect=readonly_open):
            result = self.run_review()
        self.assertEqual(result["status"], "STAGED_BYTES_MATCH_REVIEW_STILL_REQUIRED")
        self.assertEqual(result["inputApproval"], "NOT_GRANTED")
        self.assertEqual(result["dependencyManifestObservations"][0]["declaredCounts"]["dependencies"], 1)
        self.assertEqual(result["dependencyManifestObservations"][0]["adjacentNodeModules"], "ABSENT")
        self.assertEqual(result["dependencyManifestObservations"][1]["status"], "MISSING")
        self.assertFalse(result["releaseReady"])
        after = {p.relative_to(self.stage): (p.read_bytes(), p.stat().st_mode)
                 for p in self.stage.rglob("*") if p.is_file()}
        self.assertEqual(before, after)

    def test_changed_file_or_unlisted_addition_is_refused(self):
        target = self.stage / "inputs/hub-runtime/package.json"
        original = target.read_bytes()
        target.write_bytes(b"changed")
        with self.assertRaises(ValueError):
            self.run_review()
        target.write_bytes(original)
        (self.stage / "inputs/hub-runtime/extra.txt").write_text("unlisted")
        with self.assertRaises(ValueError):
            self.run_review()

    def test_changed_proposal_or_receipt_is_refused(self):
        proposal = self.stage / "staged-input-review-proposal.json"
        data = proposal.read_bytes()
        proposal.write_bytes(data + b"\n")
        with self.assertRaises(ValueError):
            self.run_review()
        proposal.write_bytes(data)
        receipt = self.stage / "staging-receipt.json"
        parsed = json.loads(receipt.read_text())
        parsed["inputApproval"] = "APPROVED"
        receipt.write_text(json.dumps(parsed))
        with self.assertRaises(ValueError):
            self.run_review()

    def test_wrong_pin_host_and_stage_permissions_are_refused(self):
        bad = dict(self.expected, reviewProposalSha256="0" * 64)
        with self.assertRaises(ValueError):
            self.run_review(bad)
        with self.assertRaises(ValueError):
            review.review(self.stage, self.expected)
        self.stage.chmod(0o750)
        with self.assertRaises(ValueError):
            self.run_review()

    def test_linked_stage_is_refused(self):
        alias = self.stage.parent / "alias"
        alias.symlink_to(self.stage, target_is_directory=True)
        with patch.object(review.platform, "system", return_value="Darwin"), \
                patch.object(review.platform, "machine", return_value="arm64"):
            with self.assertRaises(ValueError):
                review.review(alias, self.expected)

    def test_unsafe_expected_path_and_missing_pin_are_refused(self):
        for changes in ({"stageFolder": "~/../escape"}, {"artifactInventorySha256": ""},
                        {"proposedPublicFileCount": True}):
            with self.assertRaises(ValueError):
                handoff.build(dict(self.expected, **changes))

    def test_generated_command_roundtrips_and_refuses_linux(self):
        command, pin = handoff.build(self.expected)
        rendered = handoff.render(self.expected)
        field = re.search(r'<textarea id="command"[^>]*>(.*?)</textarea>', rendered, re.S)
        self.assertEqual(html.unescape(field[1]), command)
        self.assertIn(hashlib.sha256(command.encode()).hexdigest(), rendered)
        self.assertIn(pin, rendered)
        self.assertEqual(rendered.count("<button "), 1)
        self.assertNotIn("https://", command)
        if sys.platform != "darwin":
            result = subprocess.run(["/bin/bash"], input=command, capture_output=True,
                                    text=True, timeout=15)
            self.assertEqual(result.returncode, 1)
            self.assertIn("STOPPED_REVIEW_NOT_APPROVED", result.stdout)
            self.assertIn("GP_APP_STAGE_REVIEW_ONLY_END", result.stdout)

    def test_complete_embedded_command_uses_memory_helpers_and_leaves_stage_unchanged(self):
        # A staged Python file must never be imported or executed.
        (self.stage / "procedure").mkdir()
        (self.stage / "procedure/review_mac_app_stage.py").write_text("raise RuntimeError('NEVER_IMPORT')")
        before = {p.relative_to(self.stage): p.read_bytes()
                  for p in self.stage.rglob("*") if p.is_file()}
        command, _ = handoff.build(self.expected)
        program = command.split("\n", 1)[1].rsplit("GP_APP_STAGE_REVIEW_ONLY\n", 1)[0]
        wrapper = ("import platform\nplatform.system=lambda:'Darwin'\n"
                   "platform.machine=lambda:'arm64'\nexec(compile(" +
                   repr(program) + ", '<synthetic-review>', 'exec'))")
        result = subprocess.run([sys.executable, "-I", "-B", "-c", wrapper],
                                env={"HOME": str(self.stage.parent), "PATH": os.environ["PATH"]},
                                capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["status"], "STAGED_BYTES_MATCH_REVIEW_STILL_REQUIRED")
        self.assertEqual(before, {p.relative_to(self.stage): p.read_bytes()
                                  for p in self.stage.rglob("*") if p.is_file()})


if __name__ == "__main__":
    unittest.main()
