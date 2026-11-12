#!/usr/bin/env python3
"""Read-only failure-report fixtures; never inspect or signal a live worker."""
import ast
import contextlib
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]


class FailedBuildEvidenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        manual = (ROOT / "docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md").read_text()
        cls.code = re.search(
            r"```sh\n/usr/bin/python3 -I -S -B <<'GP_RTOS_FAILED_ATTEMPT_READ'\n(.*?)\nGP_RTOS_FAILED_ATTEMPT_READ\n```",
            manual, re.S,
        )[1]
        ast.parse(cls.code)

    def inspect_fixture(self, scenario):
        with tempfile.TemporaryDirectory() as name:
            home = Path(name)
            evidence = home / "Library/Application Support/GuardianPosse/GP_RTOS/builds/cc2ccfaf92db-supervised-01.self-test"
            evidence.mkdir(parents=True)
            stdout = b"x" * 4096
            stderr = b""
            intent = {"sourceCommit": "cc2ccfaf92dbdac5bbeab8ca03c6c30cec03c873", "unsignedBinarySha256": "a" * 64}
            result = dict(intent, reason="process_termination_unknown", passed=False,
                          terminationVerified=False, readiness="NOT_READY")
            for stream, raw in [("stdout", stdout), ("stderr", stderr)]:
                (evidence / (stream + ".bin")).write_bytes(raw)
                result[stream + "Bytes"] = len(raw)
                result[stream + "Sha256"] = hashlib.sha256(raw).hexdigest()
            (evidence / "intent.json").write_text(json.dumps(intent))
            (evidence / "result.json").write_text(json.dumps(result))
            if scenario == "hash_mismatch":
                (evidence / "stdout.bin").write_bytes(b"changed fixture")
            elif scenario == "symlink":
                (evidence / "stderr.bin").unlink()
                (evidence / "stderr.bin").symlink_to(home / "absent")
            elif scenario == "oversized":
                (evidence / "result.json").write_bytes(b"x" * 65537)
            elif scenario == "non_object":
                (evidence / "result.json").write_text("[]")
            elif scenario == "missing":
                (evidence / "result.json").unlink()
            before = {p.name: p.read_bytes() for p in evidence.iterdir() if p.is_file() and not p.is_symlink()}
            capture = io.StringIO()
            error = None
            with patch("pathlib.Path.home", return_value=home), \
                 patch("subprocess.run") as run, patch("subprocess.Popen") as popen, \
                 patch("os.kill") as kill, patch("os.killpg") as killpg, \
                 contextlib.redirect_stdout(capture):
                try:
                    exec(compile(self.code, "<failed-attempt-evidence-read>", "exec"), {})
                except (SystemExit, OSError, ValueError) as exc:
                    error = exc
                run.assert_not_called()
                popen.assert_not_called()
                kill.assert_not_called()
                killpg.assert_not_called()
            after = {p.name: p.read_bytes() for p in evidence.iterdir() if p.is_file() and not p.is_symlink()}
            self.assertEqual(before, after)
            return capture.getvalue(), error

    def test_failed_verdict_preserved_and_hashes_and_preview_scope_explicit(self):
        output, error = self.inspect_fixture("observed")
        self.assertIsNone(error)
        self.assertIn('"terminationVerified": false', output)
        self.assertIn('"passed": false', output)
        self.assertIn('"matchesRecordedSha256": true', output)
        self.assertIn('"previewTruncated": true', output)
        self.assertIn("LIVE_PROCESS_PRESENCE: NOT_CHECKED", output)
        self.assertIn("FAILED_ATTEMPT_EVIDENCE_READ_ONLY_COMPLETE", output)
        self.assertIn("test-gp-rtos-failed-build-evidence.py",
                      (ROOT / "scripts/offline/test-native-capability-source.sh").read_text())

    def test_changed_stream_is_reported_not_repaired_or_called_verified(self):
        output, error = self.inspect_fixture("hash_mismatch")
        self.assertIsNone(error)
        self.assertIn('"matchesRecordedSha256": false', output)
        self.assertIn('"matchesRecordedBytes": false', output)
        self.assertIn('"passed": false', output)

    def test_unreadable_redirected_oversized_or_non_object_reports_never_complete(self):
        for scenario in ["symlink", "oversized", "non_object", "missing"]:
            with self.subTest(scenario=scenario):
                output, error = self.inspect_fixture(scenario)
                self.assertIsNotNone(error)
                self.assertNotIn("FAILED_ATTEMPT_EVIDENCE_READ_ONLY_COMPLETE", output)


if __name__ == "__main__":
    unittest.main()
