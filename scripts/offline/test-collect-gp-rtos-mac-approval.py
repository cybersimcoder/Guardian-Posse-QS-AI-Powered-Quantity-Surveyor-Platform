#!/usr/bin/env python3
"""Collector fixtures only; no real Mac probes, network, builds or credentials."""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("approval", HERE / "collect-gp-rtos-mac-approval.py")
collector = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)
spec = importlib.util.spec_from_file_location("manual", HERE / "build-operator-manual.py")
manual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(manual)


class ApprovalInformationTests(unittest.TestCase):
    def test_unsupported_host_does_not_probe_or_write(self):
        with patch.object(collector.platform, "system", return_value="Linux"), \
             patch.object(collector.subprocess, "run", side_effect=AssertionError("native probe")):
            result = collector.collect()
        self.assertEqual(result["status"], "UNSUPPORTED_HOST_NO_MAC_PROBES")
        self.assertFalse(result["productionReady"])

    def fixture(self, scenario="normal"):
        with tempfile.TemporaryDirectory() as directory:
            home = Path(directory)
            root = home / ("GP-RTOS-Native-Source-Review-" + collector.PIN[:12])
            (root / ".git").mkdir(parents=True)
            for name in [collector.BUILDER, "native/gp-rtos-harness/Makefile",
                         "native/gp-rtos-harness/service/gp_rtos_service.c",
                         "native/vendor/freertos-kernel/tasks.c"]:
                target = root / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text("public source fixture")
            sdk = home / "sdk"
            (sdk / "usr/include").mkdir(parents=True)
            (sdk / "usr/include/string.h").touch()
            compiler = home / "clang"
            compiler.touch()
            parent = home / "Library/Application Support/GuardianPosse/GP_RTOS"
            if scenario in {"private", "unsafe", "occupied", "symlink"}:
                for path in (parent, parent / "builds", parent / "packages"):
                    path.mkdir(parents=True, mode=0o700, exist_ok=True)
                if scenario == "unsafe":
                    (parent / "builds").chmod(0o777)
                if scenario == "occupied":
                    (parent / "builds" / ("candidate-" + collector.PIN[:12])).mkdir()
                if scenario == "symlink":
                    (parent / "builds").rmdir()
                    (parent / "builds").symlink_to(home / "elsewhere")
            if scenario == "source_symlink":
                target = root / collector.BUILDER
                target.unlink()
                target.symlink_to(home / "credential-must-not-open")
            before = sorted(str(p.relative_to(home)) for p in home.rglob("*"))
            calls = []

            def fake_run(args, **kwargs):
                calls.append(args)
                self.assertNotIn("shell", kwargs)
                self.assertEqual(kwargs["timeout"], 15)
                self.assertEqual(kwargs["env"]["GIT_OPTIONAL_LOCKS"], "0")
                if scenario == "timeout":
                    raise subprocess.TimeoutExpired(args, 15)
                if scenario == "failed_probe":
                    return subprocess.CompletedProcess(args, 1, b"do-not-echo-secret")
                if args[0] == "/usr/bin/git":
                    self.assertIn("core.hooksPath=/dev/null", args)
                    self.assertIn("core.fsmonitor=false", args)
                    tail = list(args[args.index(str(root)) + 1:])
                    if tail == ["rev-parse", "--verify", "HEAD"]:
                        text = "0" * 40 if scenario == "wrong_pin" else collector.PIN
                    elif tail == ["rev-parse", "HEAD:native"]:
                        text = collector.NATIVE_TREE
                    elif tail == ["rev-parse", "--show-toplevel"]:
                        text = str(root)
                    elif tail[0] == "status":
                        text = " M private-file-must-not-echo" if scenario == "dirty" else ""
                    elif tail[0] == "ls-files":
                        text = "h hidden" if scenario == "hidden" else "H tracked"
                    else:
                        raise AssertionError("unexpected Git operation")
                elif args[0] == "/usr/bin/xcrun":
                    text = str(sdk if "--show-sdk-path" in args else compiler)
                elif args == ("/usr/bin/sw_vers", "-productVersion"):
                    text = "26.0"
                else:
                    raise AssertionError("unexpected native program")
                if scenario == "oversized":
                    text = "x" * 65537
                return subprocess.CompletedProcess(args, 0, text.encode())

            with patch.object(collector.platform, "system", return_value="Darwin"), \
                 patch.object(collector.platform, "machine", return_value="arm64"), \
                 patch.object(collector.subprocess, "run", side_effect=fake_run):
                result = collector.collect(home)
            self.assertEqual(before, sorted(str(p.relative_to(home)) for p in home.rglob("*")))
            text = json.dumps(result)
            self.assertNotIn("do-not-echo-secret", text)
            self.assertNotIn("private-file-must-not-echo", text)
            self.assertFalse(result["productionReady"])
            self.assertIn("ARCHIVED_FOREIGN_BINARY", result["knownPinnedBuilderIssue"])
            self.assertEqual(result["authority"], "NOT_GRANTED_BY_THIS_REPORT")
            self.assertTrue(all(value is None for value in result["futureReleaseReferencesNotProvided"].values()))
            return result, calls

    def test_missing_directories_are_reported_together_without_creation(self):
        result, calls = self.fixture()
        self.assertEqual([v["status"] for v in result["directories"].values()], ["MISSING"] * 3)
        self.assertEqual(result["source"]["buildInputStatus"], "CLEAN")
        self.assertTrue(result["tools"]["sdkHeaderPresent"])
        self.assertEqual(len(calls), 8)

    def test_healthy_observations_never_grant_approval(self):
        result, _ = self.fixture("private")
        self.assertEqual(result["buildPrerequisiteFindings"], [])
        self.assertEqual(result["status"], "INFORMATION_ONLY_NOT_APPROVAL")
        self.assertEqual(result["tools"]["compilerExecutionTest"], "NOT_PERFORMED")

    def test_failures_stay_visible_without_raw_errors_or_source_execution(self):
        for scenario in ["wrong_pin", "dirty", "hidden", "unsafe", "occupied", "symlink",
                         "source_symlink", "timeout", "failed_probe", "oversized"]:
            with self.subTest(scenario=scenario):
                result, _ = self.fixture(scenario)
                self.assertTrue(result["buildPrerequisiteFindings"])

    def test_exact_export_uses_maintained_bytes_and_executes_via_stdin(self):
        block = manual.approval_export_block()
        content = (HERE / "collect-gp-rtos-mac-approval.py").read_text()
        self.assertIn(content, block)
        self.assertIn(block, manual.assemble())
        self.assertIn("/usr/bin/python3 -I -S -B", block)
        if os.uname().sysname == "Darwin":
            self.skipTest("Do not run the real native collector during fixture tests")
        command = block.removeprefix("```sh\n").removesuffix("```")
        command = command.replace("/usr/bin/python3 -I -S -B", sys.executable + " -I -S -B", 1)
        result = subprocess.run(["/bin/bash"], input=command, capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["status"], "UNSUPPORTED_HOST_NO_MAC_PROBES")


if __name__ == "__main__":
    unittest.main()
