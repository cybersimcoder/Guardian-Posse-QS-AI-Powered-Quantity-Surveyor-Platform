#!/usr/bin/env python3
"""Disposable handoff fixtures: fake Git and builder, no native compilation."""
import ast
import contextlib
import io
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]


class ApprovedBuildHandoffTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        text = (ROOT / "docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md").read_text()
        cls.code = re.search(
            r"```sh\n/usr/bin/python3 -I -S -B <<'GP_RTOS_APPROVED_BUILD_ONCE'\n(.*?)\nGP_RTOS_APPROVED_BUILD_ONCE\n```",
            text, re.S,
        )[1]
        ast.parse(cls.code)
        cls.record = json.loads(
            (ROOT / "docs/offline-edition/GP_RTOS_MAC_SOURCE_TRANSFER_REVIEW.json").read_text()
        )["currentCanonicalCandidate"]
        cls.blobs = {
            "scripts/offline/build-gp-rtos-mac-candidate.sh": cls.record["builderGitBlob"],
            "scripts/offline/gp-rtos-build-self-test.py": cls.record["supervisorGitBlob"],
            "scripts/offline/verify-mac-hub-source-pin.sh": cls.record["sourceVerifierGitBlob"],
            "native/gp-rtos-harness/service/gp_rtos_service.c": cls.record["workerGitBlob"],
        }

    def run_fixture(self, scenario):
        with tempfile.TemporaryDirectory() as name:
            home = Path(name)
            consent = self.record["nativeBuildConsent"]
            source = home / consent["sourceRootUnderHome"]
            output = home / consent["outputUnderHome"]
            evidence = home / consent["evidenceUnderHome"]
            output.parent.mkdir(parents=True)
            for item in self.blobs:
                if scenario == "missing_file" and item.endswith("self-test.py"):
                    continue
                file = source / item
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_text("fixture only; never executed\n")
            if scenario == "output_exists":
                output.mkdir()
                (output / "preserve-me").write_text("retained")
            elif scenario == "evidence_exists":
                evidence.mkdir()
                (evidence / "preserve-me").write_text("retained")
            elif scenario == "evidence_symlink":
                evidence.symlink_to(home / "absent")
            before = {str(p.relative_to(source)): p.read_bytes() for p in source.rglob("*") if p.is_file()}
            calls = []
            original_lstat = Path.lstat

            def fake_lstat(directory, *args, **kwargs):
                actual = original_lstat(directory, *args, **kwargs)
                mode = actual.st_mode
                # Simulate safe Mac ancestors outside the private fixture HOME;
                # the real Linux /tmp is deliberately world-writable.
                if directory != home and home not in directory.parents:
                    return SimpleNamespace(st_mode=stat.S_IFDIR | 0o755, st_uid=0)
                if scenario == "unsafe_parent" and directory == output.parent:
                    mode |= 0o022
                if scenario == "source_symlink" and directory == source:
                    mode = stat.S_IFLNK | 0o777
                return SimpleNamespace(st_mode=mode, st_uid=actual.st_uid)

            def fake_run(argv, **kwargs):
                calls.append(argv)
                self.assertEqual(kwargs["cwd"], "/")
                env = kwargs["env"]
                self.assertEqual(env["GIT_CONFIG_COUNT"], "5")
                self.assertEqual(env["GIT_OPTIONAL_LOCKS"], "0")
                self.assertEqual(env["GIT_CONFIG_VALUE_0"], "/dev/null")
                self.assertNotIn("BASH_ENV", env)
                self.assertNotIn("MAKEFLAGS", env)
                self.assertNotIn("DEVELOPER_DIR", env)
                if argv[0] == "/usr/bin/git":
                    self.assertEqual(kwargs["timeout"], 10)
                    if scenario == "git_failure":
                        raise subprocess.CalledProcessError(1, argv)
                    operation, args = argv[3], argv[4:]
                    if operation == "rev-parse":
                        if args == ["--show-toplevel"]:
                            value = str(source)
                        elif args == ["--verify", "HEAD"]:
                            value = "0" * 40 if scenario == "wrong_pin" else self.record["candidateCommit"]
                        else:
                            value = "0" * 40 if scenario == "wrong_tree" else self.record["nativeTreeSha"]
                    elif operation == "ls-files":
                        value = "h hidden" if scenario == "hidden_index" else "H file"
                    elif operation == "status":
                        value = " M file" if scenario == "dirty" else ""
                    elif operation == "hash-object":
                        value = self.blobs[str(Path(args[-1]).relative_to(source))]
                        if scenario == "wrong_blob":
                            value = "0" * 40
                    else:
                        raise AssertionError("unapproved Git operation " + operation)
                    return SimpleNamespace(stdout=value + ("\n" if value else ""), returncode=0)
                self.assertEqual(
                    argv, ["/bin/bash", str(source / "scripts/offline/build-gp-rtos-mac-candidate.sh"),
                           "--expected-commit", consent["approvedCommit"], "--output", str(output)],
                )
                self.assertNotIn("timeout", kwargs)
                if scenario == "compile_failure":
                    return SimpleNamespace(returncode=2)
                evidence.mkdir()
                (evidence / "result.json").write_text('{"fixture":true,"readiness":"NOT_READY"}')
                if scenario == "self_test_failure":
                    return SimpleNamespace(returncode=2)
                output.mkdir()
                (output / "candidate-manifest.txt").write_text("readiness=NOT_READY\n")
                return SimpleNamespace(returncode=0)

            stdout = io.StringIO()
            error = None
            with patch("platform.system", return_value="Linux" if scenario == "wrong_host" else "Darwin"), \
                 patch("platform.machine", return_value="arm64"), \
                 patch("pathlib.Path.home", return_value=home), \
                 patch("pathlib.Path.lstat", fake_lstat), \
                 patch("subprocess.run", side_effect=fake_run), \
                 contextlib.redirect_stdout(stdout):
                try:
                    exec(compile(self.code, "<approved-build-handoff>", "exec"), {})
                except SystemExit as exc:
                    error = str(exc)
            after = {str(p.relative_to(source)): p.read_bytes() for p in source.rglob("*") if p.is_file()}
            self.assertEqual(before, after)
            builds = [call for call in calls if call[0] == "/bin/bash"]
            self.assertLessEqual(len(builds), 1)
            if scenario == "self_test_failure":
                self.assertTrue((evidence / "result.json").is_file())
                self.assertFalse(output.exists())
            for destination in (output, evidence):
                if (destination / "preserve-me").exists():
                    self.assertEqual((destination / "preserve-me").read_text(), "retained")
            if scenario == "evidence_symlink":
                self.assertTrue(evidence.is_symlink())
            return stdout.getvalue(), error, builds

    def test_exact_approved_builder_invoked_once_after_guards(self):
        output, error, builds = self.run_fixture("success")
        self.assertIsNone(error)
        self.assertEqual(len(builds), 1)
        self.assertIn("APPROVED_NATIVE_BUILD_ONCE_COMPLETED_NOT_READY", output)
        self.assertIn("SIGNING_PACKAGING_SERVICES_ENROLLMENT_INSTALLATION: NOT_PERFORMED", output)
        self.assertIn("test-gp-rtos-approved-build-handoff.py",
                      (ROOT / "scripts/offline/test-native-capability-source.sh").read_text())

    def test_failed_guard_never_invokes_builder_or_claims_completion(self):
        for scenario in ["wrong_host", "wrong_pin", "wrong_tree", "hidden_index", "dirty",
                         "wrong_blob", "missing_file", "git_failure", "unsafe_parent",
                         "source_symlink", "output_exists", "evidence_exists", "evidence_symlink"]:
            with self.subTest(scenario=scenario):
                output, error, builds = self.run_fixture(scenario)
                self.assertIsNotNone(error)
                self.assertIn("do not retry", error)
                self.assertEqual(builds, [])
                self.assertNotIn("APPROVED_NATIVE_BUILD_ONCE_COMPLETED_NOT_READY", output)

    def test_failed_build_preserves_evidence_and_never_retries(self):
        for scenario in ["compile_failure", "self_test_failure"]:
            with self.subTest(scenario=scenario):
                output, error, builds = self.run_fixture(scenario)
                self.assertIn("approved build or bounded self-test failed", error)
                self.assertEqual(len(builds), 1)
                self.assertNotIn("APPROVED_NATIVE_BUILD_ONCE_COMPLETED_NOT_READY", output)


if __name__ == "__main__":
    unittest.main()
