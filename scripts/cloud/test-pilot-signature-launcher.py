#!/usr/bin/env python3
"""Exact Cloud Shell launcher tests; never invoke gcloud."""
import io
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
launcher = (HERE / "run-pilot-signature-install-from-cloudshell.sh").read_text()
body = launcher.split("<<'PY'\n", 1)[1].rsplit("\nPY", 1)[0]


class LauncherTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name)
        self.source = (HERE / "verify-pilot-release.py").read_bytes()
        self.helper = self.home / "verify-pilot-release.py"

    def launch(self):
        with patch.object(Path, "home", return_value=self.home), redirect_stdout(io.StringIO()):
            exec(compile(body, "signature-operator-launcher", "exec"), {})

    def test_exact_source_goes_only_to_approved_vm_with_checked_execution(self):
        self.helper.write_bytes(self.source)
        with patch.object(subprocess, "run") as run:
            self.launch()
        run.assert_called_once()
        args, kwargs = run.call_args
        self.assertEqual(args[0][:7], [
            "gcloud", "compute", "ssh", "gp-cloud-pilot-1",
            "--project=creatorvault-467515", "--zone=us-central1-a",
            "--tunnel-through-iap"])
        command = args[0][7].removeprefix("--command=")
        words = shlex.split(command)
        self.assertEqual(words[:5], ["sudo", "-n", "/usr/bin/python3", "-I", "-c"])
        self.assertEqual(kwargs, {"input": self.source, "check": True, "timeout": 180})
        # Execute the exact bootstrap with harmless fixture code to confirm it
        # passes the very same bytes to installation, without a remote temp file.
        fixture = b'def install_from_source(source):\n    print(source.hex())\n'
        with patch.object(sys, "stdin", io.TextIOWrapper(io.BytesIO(fixture))), \
                redirect_stdout(io.StringIO()) as output:
            exec(words[5], {})
        self.assertEqual(output.getvalue().strip(), fixture.hex())

    def test_missing_helper_never_contacts_cloud(self):
        with patch.object(subprocess, "run") as run:
            with self.assertRaisesRegex(SystemExit, "upload verify-pilot-release.py"):
                self.launch()
            run.assert_not_called()

    def test_changed_helper_never_contacts_cloud(self):
        self.helper.write_bytes(self.source + b"# altered\n")
        with patch.object(subprocess, "run") as run:
            with self.assertRaisesRegex(SystemExit, "checksum mismatch"):
                self.launch()
            run.assert_not_called()

    def test_remote_failure_is_not_reported_as_success(self):
        self.helper.write_bytes(self.source)
        with patch.object(subprocess, "run", side_effect=subprocess.CalledProcessError(1, "gcloud")):
            with self.assertRaises(subprocess.CalledProcessError):
                self.launch()


if __name__ == "__main__":
    unittest.main()
