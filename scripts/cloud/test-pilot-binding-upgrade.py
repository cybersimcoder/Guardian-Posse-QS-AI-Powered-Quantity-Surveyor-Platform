#!/usr/bin/env python3
"""Exact-byte helper upgrade tests; no cloud commands or helper execution."""
import hashlib
import io
from pathlib import Path
import subprocess
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
launcher = (HERE / "upgrade-pilot-binding-from-cloudshell.sh").read_text()
body = launcher.split("<<'PY'\n", 1)[1].rsplit("\nPY", 1)[0]


class UpgradeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name)
        self.helper = self.home / "bind-pilot-runtime.py"
        self.current = (HERE / "bind-pilot-runtime.py").read_bytes()
        start = self.current.index(b"def private_lock_directory(")
        end = self.current.index(b"def load_archive_verifier():", start)
        self.old = self.current[:start] + self.current[end:]
        self.old = self.old.replace(
            b'    lock_directory = private_lock_directory()\n    fd = os.open(lock_directory / "binding.lock",',
            b'    secure_path(Path("/run/lock"), directory=True)\n    fd = os.open("/run/lock/gp-cloud-runtime-binding.lock",', 1)
        self.assertEqual(hashlib.sha256(self.old).hexdigest(),
                         "92c12b1092d8981230573d41f462514bfeaacb88846b6b387333947288bef1b7")

    def launch(self):
        with patch.object(Path, "home", return_value=self.home), redirect_stdout(io.StringIO()):
            exec(compile(body, "checked-helper-upgrade", "exec"), {})

    def test_exact_old_helper_becomes_exact_current_source_before_remote_delivery(self):
        self.helper.write_bytes(self.old)
        with patch.object(subprocess, "run") as run:
            self.launch()
        self.assertEqual(self.helper.read_bytes(), self.current)
        self.assertEqual(self.helper.stat().st_mode & 0o777, 0o644)
        self.assertEqual(run.call_args.kwargs, {"input": self.current, "check": True, "timeout": 900})
        self.assertIn("--project=creatorvault-467515", run.call_args.args[0])
        self.assertEqual(run.call_args.args[0][3], "gp-cloud-pilot-1")

    def test_already_corrected_helper_is_not_rewritten(self):
        self.helper.write_bytes(self.current)
        before = self.helper.stat()
        with patch.object(subprocess, "run"):
            self.launch()
        self.assertEqual(self.helper.stat().st_ino, before.st_ino)

    def test_unknown_helper_is_not_modified_or_sent(self):
        self.helper.write_bytes(b"unrecognized")
        with patch.object(subprocess, "run") as run:
            with self.assertRaisesRegex(SystemExit, "unknown helper checksum"):
                self.launch()
            run.assert_not_called()
        self.assertEqual(self.helper.read_bytes(), b"unrecognized")

    def test_missing_or_symlink_helper_never_contacts_cloud(self):
        with patch.object(subprocess, "run") as run:
            with self.assertRaisesRegex(SystemExit, "regular"):
                self.launch()
            self.helper.symlink_to(HERE / "bind-pilot-runtime.py")
            with self.assertRaisesRegex(SystemExit, "regular"):
                self.launch()
            run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
