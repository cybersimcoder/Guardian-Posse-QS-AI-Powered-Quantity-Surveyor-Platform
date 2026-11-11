import importlib.util
import os
from pathlib import Path
import stat
import sys
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "repair", Path(__file__).with_name("apply-pi2-readiness.py"))
repair = importlib.util.module_from_spec(spec)
spec.loader.exec_module(repair)


class ReadinessRepairTests(unittest.TestCase):
    def test_wrong_host_is_denied_before_service_or_file_access(self):
        argv = ["repair", "--candidate", "never-read.js", "--expected-sha256", "a" * 64]
        with patch.object(sys, "argv", argv), \
             patch.object(repair.platform, "system", return_value="Darwin"), \
             patch.object(repair, "assert_stopped") as stopped, \
             patch.object(repair, "read_regular") as read:
            with self.assertRaises(ValueError):
                repair.main()
            stopped.assert_not_called()
            read.assert_not_called()

    def test_regular_file_only(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "source").write_bytes(b"source")
            (root / "link").symlink_to(root / "source")
            with self.assertRaises(OSError):
                repair.read_regular(root / "link")
            self.assertEqual(repair.read_regular(root / "source")[0], b"source")
            with self.assertRaises(ValueError):
                repair.read_regular(root)

    def test_digest_denies_before_execution(self):
        with patch.object(repair, "checked") as run:
            with self.assertRaises(ValueError):
                repair.validate_candidate(b"source", "a" * 64)
            run.assert_not_called()

    def test_stopped_and_exact_entrypoint_required(self):
        good = ("ActiveState=inactive\nSubState=dead\nMainPID=0\n"
                "ExecStart={ path=/usr/bin/node ; argv[]=/usr/bin/node "
                "/opt/gp-pentest-pi/agent.js ; ignore_errors=no ; }\n")
        with patch.object(repair, "checked", return_value=good.encode()):
            repair.assert_stopped()
        for bad in (
            good.replace("MainPID=0", "MainPID=123"),
            good.replace("ActiveState=inactive", "ActiveState=active"),
            good.replace("SubState=dead", "SubState=failed"),
            good.replace("argv[]=/usr/bin/node ", "argv[]=/usr/bin/node --require unexpected "),
            good.replace("/opt/gp-pentest-pi/agent.js", "/opt/other/agent.js"),
            good.replace("path=/usr/bin/node", "path=/usr/local/bin/node"),
        ):
            with self.subTest(bad=bad), patch.object(repair, "checked", return_value=bad.encode()):
                with self.assertRaises(ValueError):
                    repair.assert_stopped()

    def test_atomic_replacement_retains_backup_mode_and_no_service_calls(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            target = root / "agent.js"
            target.write_bytes(b"old")
            target.chmod(0o640)
            original, info = repair.read_regular(target)
            with patch.object(repair, "checked") as run:
                backup = repair.install_bytes(b"new", original, info, target, root)
            self.assertEqual(target.read_bytes(), b"new")
            self.assertEqual(Path(backup).read_bytes(), b"old")
            self.assertEqual(stat.S_IMODE(Path(backup).stat().st_mode), 0o600)
            self.assertEqual(stat.S_IMODE(Path(backup).parent.stat().st_mode), 0o700)
            self.assertEqual(stat.S_IMODE(target.stat().st_mode), 0o640)
            self.assertEqual(target.stat().st_uid, os.getuid())
            self.assertEqual(run.call_count, 1)
            self.assertEqual(run.call_args.args[0][0], "/usr/bin/node")

    def test_failed_syntax_check_keeps_original_and_backup(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            target = root / "agent.js"
            target.write_bytes(b"old")
            original, info = repair.read_regular(target)
            with patch.object(repair, "checked", side_effect=RuntimeError("failed")):
                with self.assertRaises(RuntimeError):
                    repair.install_bytes(b"new", original, info, target, root)
            self.assertEqual(target.read_bytes(), b"old")
            self.assertEqual(list(root.glob(".gp-readiness-*")), [])
            self.assertEqual(len(list(root.glob("gp-pi2-readiness-*/agent.js.before"))), 1)

    def test_concurrent_change_is_not_overwritten(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            target = root / "agent.js"
            target.write_bytes(b"old")
            original, info = repair.read_regular(target)
            def changed(*args, **kwargs):
                target.write_bytes(b"changed")
            with patch.object(repair, "checked", side_effect=changed):
                with self.assertRaises(ValueError):
                    repair.install_bytes(b"new", original, info, target, root)
            self.assertEqual(target.read_bytes(), b"changed")

    def test_subprocess_diagnostics_are_not_forwarded(self):
        class Failure:
            returncode = 1
            stdout = b"PRIVATE"
            stderr = b"PRIVATE"
        with patch.object(repair.subprocess, "run", return_value=Failure()):
            with self.assertRaises(RuntimeError) as caught:
                repair.checked(["fixture"])
        self.assertNotIn("PRIVATE", str(caught.exception))


if __name__ == "__main__":
    unittest.main()
