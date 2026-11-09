#!/usr/bin/env python3
"""Exercise the delivered tool check with fake queries, never a Mac build."""
import ast
import contextlib
import io
from pathlib import Path
import re
import stat
from types import SimpleNamespace
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]


class ToolUsabilityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        text = (ROOT / "docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md").read_text()
        cls.code = re.search(
            r"```sh\n/usr/bin/python3 -I -S -B <<'GP_RTOS_TOOL_USABILITY'\n(.*?)\nGP_RTOS_TOOL_USABILITY\n```",
            text, re.S,
        )[1]
        ast.parse(cls.code)
        if "test-gp-rtos-tool-usability.py" not in (ROOT / "scripts/offline/test-native-capability-source.sh").read_text():
            raise AssertionError("tool-usability fixtures must remain in the native source gate")

    def run_check(self, scenario):
        calls = []
        def fake_run(argv, **kwargs):
            calls.append(argv)
            self.assertEqual(kwargs["cwd"], "/")
            self.assertEqual(kwargs["timeout"], 10)
            self.assertEqual(set(kwargs["env"]), {"HOME", "PATH", "LC_ALL"})
            if argv[-1] == "--show-sdk-path":
                if scenario == "sdk_failure":
                    return SimpleNamespace(returncode=1, stdout="", stderr="fixture SDK lookup failure")
                return SimpleNamespace(returncode=0, stdout="/fixture-sdk\n", stderr="")
            if scenario == "timeout" and argv[0] == "/usr/bin/make":
                import subprocess
                raise subprocess.TimeoutExpired(argv, 10)
            return SimpleNamespace(returncode=0, stdout="fixture version\n", stderr="")
        def fake_stat(directory):
            mode = stat.S_IFDIR | 0o755
            if directory.name == "builds":
                if scenario == "symlink":
                    mode = stat.S_IFLNK | 0o777
                elif scenario == "writable":
                    mode = stat.S_IFDIR | 0o777
                elif scenario == "missing":
                    raise FileNotFoundError()
            return SimpleNamespace(st_mode=mode, st_uid=0, st_gid=0)
        out = io.StringIO()
        with patch("platform.system", return_value="Darwin"), \
             patch("platform.machine", return_value="arm64"), \
             patch("pathlib.Path.home", return_value=Path("/Users/fixture")), \
             patch("subprocess.run", side_effect=fake_run), \
             patch("pathlib.Path.is_file", return_value=scenario != "no_header"), \
             patch("pathlib.Path.lstat", fake_stat), \
             patch("os.access", return_value=scenario != "no_access"), \
             contextlib.redirect_stdout(out):
            error = None
            try:
                exec(compile(self.code, "<delivered-tool-check>", "exec"), {})
            except SystemExit as exc:
                error = str(exc)
        self.assertEqual(len(calls), 3)
        self.assertEqual(calls[-1], ["/usr/bin/make", "--version"])
        self.assertEqual(calls[1], ["/usr/bin/xcrun", "--sdk", "macosx", "clang", "--version"])
        return out.getvalue(), error

    def test_only_explicit_version_and_sdk_queries_can_complete(self):
        output, error = self.run_check("observed")
        self.assertIsNone(error)
        self.assertIn("TOOL_USABILITY_OBSERVED_NOT_BUILD_APPROVAL", output)
        self.assertIn("COMPILATION_WORKER_SIGNING_ENROLLMENT_INSTALLATION: NOT_PERFORMED", output)
        self.assertNotIn("build-gp-rtos-mac-candidate.sh", self.code)
        self.assertNotIn("gp-rtos-build-self-test.py", self.code)

    def test_missing_sdk_timeout_permissions_and_missing_parent_never_pass(self):
        for scenario in ["sdk_failure", "no_header", "timeout", "symlink", "writable", "missing", "no_access"]:
            with self.subTest(scenario=scenario):
                output, error = self.run_check(scenario)
                self.assertEqual(error, "TOOL_USABILITY_CHECK_INCOMPLETE_PRESERVE_WITHOUT_REPAIR")
                self.assertNotIn("TOOL_USABILITY_OBSERVED_NOT_BUILD_APPROVAL", output)

    def test_wrong_host_stops_before_any_query(self):
        with patch("platform.system", return_value="Linux"), patch("subprocess.run") as run:
            with self.assertRaisesRegex(SystemExit, "intended ARM64 macOS"):
                exec(compile(self.code, "<delivered-tool-check>", "exec"), {})
            run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
