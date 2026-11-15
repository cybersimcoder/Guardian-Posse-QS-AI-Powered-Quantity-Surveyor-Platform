#!/usr/bin/env python3
"""Exercise the exact short operator paste without invoking any cloud command."""
import io
from pathlib import Path
import subprocess
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
launcher = (HERE / "run-pilot-stage-from-cloudshell.sh").read_text()
body = launcher.split("<<'PY'\n", 1)[1].rsplit("\nPY", 1)[0]


class LauncherTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name)
        self.helper = self.home / "stage-pilot-release.py"
        self.source = (HERE / "stage-pilot-release.py").read_bytes()

    def run_launcher(self):
        with patch.object(Path, "home", return_value=self.home), redirect_stdout(io.StringIO()):
            exec(compile(body, "operator-paste", "exec"), {"__name__": "__main__"})

    def test_exact_verified_bytes_are_streamed_to_the_correct_target(self):
        self.helper.write_bytes(self.source)
        with patch.object(subprocess, "run") as run:
            self.run_launcher()
        run.assert_called_once()
        args, kwargs = run.call_args
        self.assertEqual(args[0], [
            "gcloud", "compute", "ssh", "gp-cloud-pilot-1",
            "--project=creatorvault-467515", "--zone=us-central1-a",
            "--tunnel-through-iap",
            '--command=sudo -n /usr/bin/python3 -I - "$HOME/gp-cloud-signed-candidate.zip"'])
        self.assertEqual(kwargs, {"input": self.source, "check": True})

    def test_missing_helper_never_invokes_gcloud(self):
        with patch.object(subprocess, "run") as run:
            with self.assertRaisesRegex(SystemExit, "upload stage-pilot-release.py"):
                self.run_launcher()
            run.assert_not_called()

    def test_truncated_helper_never_invokes_gcloud(self):
        self.helper.write_bytes(self.source[:100])
        with patch.object(subprocess, "run") as run:
            with self.assertRaisesRegex(SystemExit, "helper checksum mismatch"):
                self.run_launcher()
            run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
