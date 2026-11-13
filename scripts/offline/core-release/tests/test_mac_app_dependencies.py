"""Synthetic, read-only dependency layout and local checklist regressions."""
import html
import json
import os
import re
import subprocess
import sys
import unittest
from unittest.mock import patch
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import review_mac_app_dependencies as dependencies
import render_mac_app_review as handoff
import test_mac_app_review as fixtures
from packaging_inputs import inventory


class MacAppDependencyTests(unittest.TestCase):
    def setUp(self):
        self.f = fixtures.MacAppReviewTests(
            "test_readonly_success_never_calls_subprocess_or_writes_files")
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.stage = self.f.stage
        self.expected = dict(self.f.expected)
        self.expected["publicSourceCandidates"] = self.f.run_review()["publicSourceCandidates"]

    def inspect(self):
        with patch.object(fixtures.review.platform, "system", return_value="Darwin"), \
                patch.object(fixtures.review.platform, "machine", return_value="arm64"):
            return dependencies.inspect(self.stage, self.expected)

    def test_inspection_is_readonly_and_never_grants_closure(self):
        before = {p.relative_to(self.stage): p.read_bytes()
                  for p in self.stage.rglob("*") if p.is_file()}
        real_open = os.open

        def no_write(path, flags, *args, **kwargs):
            self.assertFalse(flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC))
            return real_open(path, flags, *args, **kwargs)

        with patch.object(subprocess, "run", side_effect=AssertionError("NO_EXEC")), \
                patch.object(subprocess, "Popen", side_effect=AssertionError("NO_EXEC")), \
                patch.object(os, "open", side_effect=no_write):
            result = self.inspect()
        self.assertEqual(result["status"], "LAYOUT_INSPECTED_CONTENT_REVIEW_AND_CLOSURE_REQUIRED")
        self.assertEqual(result["inputApproval"], "NOT_GRANTED")
        self.assertFalse(result["dependenciesExecuted"])
        self.assertFalse(result["releaseReady"])
        self.assertEqual(result["dependencyLayout"]["locations"][0]["status"], "ABSENT")
        self.assertEqual(before, {p.relative_to(self.stage): p.read_bytes()
                                 for p in self.stage.rglob("*") if p.is_file()})

    def test_directory_with_files_but_no_packages_is_not_a_runtime(self):
        # Pure layout unit fixture: an inventoried native-file directory, not a node_modules install.
        runtime = self.f.root / "layout"
        runtime.mkdir()
        (runtime / "package.json").write_text('{"dependencies":{"example":"1"}}')
        nm = runtime / "artifacts/api-server/node_modules"
        nm.mkdir(parents=True)
        (nm / "helper.bin").write_bytes(b"SYNTHETIC_NATIVE_NOT_EXECUTABLE")
        observed = inventory(runtime)
        rows = [dict(row, path="hub-runtime/" + row["path"]) for row in observed["entries"]]
        result = dependencies.dependency_layout(runtime, rows)
        api = result["locations"][1]
        self.assertEqual(api["status"], "INVENTORIED_DIRECTORY")
        self.assertEqual(api["inventoriedFileCount"], 1)
        self.assertEqual(api["packageManifestFileCount"], 0)
        self.assertEqual(api["topLevelSample"][0]["name"], "helper.bin")
        packages = result["declaredPackageLayout"][0]["packages"]
        self.assertEqual(packages[0]["directLayoutChecks"][0]["status"], "NO_DIRECT_MANIFEST_IN_LAYOUT")

    def test_package_links_are_not_followed_and_manifest_presence_is_not_resolution(self):
        runtime = self.f.root / "layout"
        runtime.mkdir()
        (runtime / "package.json").write_text('{"dependencies":{"linked":"1","present":"1"}}')
        rows = [
            {"path": "hub-runtime/package.json", "type": "file"},
            {"path": "hub-runtime/node_modules/linked", "type": "symlink"},
            {"path": "hub-runtime/node_modules/present/package.json", "type": "file"},
        ]
        packages = dependencies.dependency_layout(runtime, rows)["declaredPackageLayout"][0]["packages"]
        self.assertEqual(packages[0]["directLayoutChecks"][0]["status"], "PACKAGE_LINK_NOT_FOLLOWED")
        self.assertEqual(packages[1]["directLayoutChecks"][0]["status"], "DIRECT_MANIFEST_INVENTORIED_NOT_RESOLVED")

    def test_public_metadata_and_proposal_must_match_exactly(self):
        self.expected["publicSourceCandidates"] = [{
            "path": "hub-runtime/not-in-proposal.pub.pem", "sha256": "a" * 64,
            "contentReview": "REQUIRED_LOCALLY_NOT_APPROVED"}]
        with self.assertRaises(ValueError):
            self.inspect()
        self.expected["proposedPublicFileCount"] = 1
        with self.assertRaises(ValueError):
            self.inspect()
        self.expected["publicSourceCandidates"][0]["path"] = "hub-runtime/../escape"
        with self.assertRaises(ValueError):
            handoff.build(self.expected, True)

    def test_changes_during_layout_inspection_are_refused(self):
        real_layout = dependencies.dependency_layout

        def drift(runtime, entries):
            result = real_layout(runtime, entries)
            (runtime / "package.json").write_text('{"changed":true}')
            return result

        with patch.object(dependencies, "dependency_layout", side_effect=drift):
            with self.assertRaises(ValueError):
                self.inspect()

    def test_checklist_has_no_approval_submission_and_command_is_exact(self):
        command, pin = handoff.build(self.expected, True)
        rendered = handoff.render(self.expected, True)
        field = re.search(r'<textarea id="command"[^>]*>(.*?)</textarea>', rendered, re.S)
        self.assertEqual(html.unescape(field[1]), command)
        self.assertIn(pin, rendered)
        self.assertIn("WI-SIGN-07", rendered)
        self.assertIn("GP_APP_DEPENDENCY_REVIEW_ONLY_BEGIN", rendered)
        self.assertNotIn("GP_APP_STAGE_REVIEW_ONLY_BEGIN", rendered)
        self.assertNotIn("<form", rendered)
        self.assertNotIn("localStorage", rendered)
        self.assertIn("not saved or submitted", rendered)
        self.assertEqual(rendered.count("<button "), 1)

    def test_complete_embedded_command_succeeds_only_as_synthetic_layout_observation(self):
        command, _ = handoff.build(self.expected, True)
        program = command.split("\n", 1)[1].rsplit("GP_APP_DEPENDENCY_REVIEW_ONLY\n", 1)[0]
        wrapper = ("import platform\nplatform.system=lambda:'Darwin'\n"
                   "platform.machine=lambda:'arm64'\nexec(compile(" +
                   repr(program) + ", '<synthetic-layout>', 'exec'))")
        before = {p.relative_to(self.stage): p.read_bytes()
                  for p in self.stage.rglob("*") if p.is_file()}
        result = subprocess.run([sys.executable, "-I", "-B", "-c", wrapper],
                                env={"HOME": str(self.stage.parent), "PATH": os.environ["PATH"]},
                                capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["schema"], "gp.mac-hub.app-dependency-review.v1")
        self.assertEqual(report["status"], "LAYOUT_INSPECTED_CONTENT_REVIEW_AND_CLOSURE_REQUIRED")
        self.assertFalse(report["signingPerformed"])
        self.assertEqual(before, {p.relative_to(self.stage): p.read_bytes()
                                 for p in self.stage.rglob("*") if p.is_file()})
        if sys.platform != "darwin":
            refused = subprocess.run(["/bin/bash"], input=command, text=True,
                                     capture_output=True, timeout=15)
            self.assertEqual(refused.returncode, 1)
            self.assertIn("STOPPED_REVIEW_NOT_APPROVED", refused.stdout)
            self.assertIn("GP_APP_DEPENDENCY_REVIEW_ONLY_END", refused.stdout)


if __name__ == "__main__":
    unittest.main()
