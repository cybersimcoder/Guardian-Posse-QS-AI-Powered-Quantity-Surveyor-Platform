#!/usr/bin/env python3
"""Exercise the exact Cloud Shell launcher without cloud access."""
from contextlib import redirect_stdout
import io
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
launcher = (HERE / "run-pilot-native-from-cloudshell.sh").read_text()
body = launcher.split("<<'PY'\n", 1)[1].rsplit("\nPY", 1)[0]


class LauncherTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name)
        self.source = (HERE / "check-pilot-native-compatibility.py").read_bytes()
        self.helper = self.home / "check-pilot-native-compatibility.py"

    def launch(self):
        with patch.object(Path, "home", return_value=self.home), redirect_stdout(io.StringIO()) as output:
            exec(compile(body, "native-operator-launcher", "exec"), {})
        return output.getvalue()

    def test_exact_source_and_only_the_approved_target_are_used(self):
        self.helper.write_bytes(self.source)
        with patch.object(subprocess, "run") as run:
            self.launch()
        run.assert_called_once()
        args, kwargs = run.call_args
        self.assertEqual(args[0][:7], [
            "gcloud", "compute", "ssh", "gp-cloud-pilot-1",
            "--project=creatorvault-467515", "--zone=us-central1-a", "--tunnel-through-iap"])
        self.assertEqual(kwargs, {"input": self.source, "check": True, "timeout": 1200})
        words = shlex.split(args[0][7].removeprefix("--command="))
        self.assertEqual(words[:5], ["sudo", "-n", "/usr/bin/python3", "-I", "-c"])
        fixture = b"def run_probe_from_source(source):\n    print(source.hex())\n"
        with patch.object(sys, "stdin", io.TextIOWrapper(io.BytesIO(fixture))), \
                redirect_stdout(io.StringIO()) as output:
            exec(words[5], {})
        self.assertEqual(output.getvalue().strip(), fixture.hex())

    def test_missing_helper_never_contacts_cloud(self):
        with patch.object(subprocess, "run") as run:
            with self.assertRaisesRegex(SystemExit, "no checksum-matching"):
                self.launch()
            run.assert_not_called()

    def test_modified_helper_never_contacts_cloud(self):
        self.helper.write_bytes(self.source + b"# changed\n")
        with patch.object(subprocess, "run") as run:
            with self.assertRaisesRegex(SystemExit, "no checksum-matching"):
                self.launch()
            run.assert_not_called()

    def test_matching_numbered_upload_is_used_instead_of_stale_basename(self):
        self.helper.write_bytes(b"old copy")
        corrected = self.home / "check-pilot-native-compatibility (1).py"
        corrected.write_bytes(self.source)
        with patch.object(subprocess, "run") as run:
            output = self.launch()
        self.assertIn(corrected.name, output)
        self.assertEqual(run.call_args.kwargs["input"], self.source)

    def test_unrelated_matching_bytes_under_another_name_are_not_executed(self):
        (self.home / "unrelated.py").write_bytes(self.source)
        with patch.object(subprocess, "run") as run:
            with self.assertRaises(SystemExit):
                self.launch()
            run.assert_not_called()

    def test_oversized_helper_is_not_read_or_sent(self):
        self.helper.write_bytes(b"x" * 65537)
        with patch.object(subprocess, "run") as run:
            with self.assertRaises(SystemExit):
                self.launch()
            run.assert_not_called()

    def test_remote_failure_is_not_reported_as_success(self):
        self.helper.write_bytes(self.source)
        with patch.object(subprocess, "run", side_effect=subprocess.CalledProcessError(1, "gcloud")):
            with self.assertRaises(subprocess.CalledProcessError):
                self.launch()


if __name__ == "__main__":
    unittest.main()
