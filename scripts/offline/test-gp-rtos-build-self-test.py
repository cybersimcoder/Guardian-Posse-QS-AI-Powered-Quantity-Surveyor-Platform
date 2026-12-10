#!/usr/bin/env python3
"""Real disposable Python processes only; never compile or execute a native worker."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

HELPER = Path(__file__).with_name("gp-rtos-build-self-test.py")
SPEC = importlib.util.spec_from_file_location("self_test", HELPER)
runner = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(runner)
PIN = "a" * 40
VALID = json.dumps(runner.EXPECTED_RESULT)


class SelfTestSupervisionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Reap fixture grandchildren here on Linux instead of leaving zombies to
        # the sandbox's PID 1. This is test isolation, not a macOS runtime feature.
        if sys.platform.startswith("linux"):
            import ctypes
            if ctypes.CDLL(None).prctl(36, 1, 0, 0, 0) != 0:
                raise RuntimeError("fixture subreaper unavailable")

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.root.chmod(0o700)
        self.binary = self.root / "fixture.py"
        self.evidence = self.root / "evidence"
        self.addCleanup(self.reap_fixtures)

    def reap_fixtures(self):
        for name in ("descendant.pid", "escaped.pid", "worker.pid"):
            path = self.evidence / name
            if path.exists():
                try:
                    os.kill(int(path.read_text()), signal.SIGKILL)
                except ProcessLookupError:
                    pass
        until = time.monotonic() + 1
        while time.monotonic() < until:
            try:
                pid, _ = os.waitpid(-1, os.WNOHANG)
                if not pid:
                    time.sleep(0.01)
                else:
                    continue
            except ChildProcessError:
                break

    def fixture(self, code):
        self.binary.write_text(
            "#!" + sys.executable + "\nimport os,sys,time,signal,json\n"
            "from pathlib import Path\n" + code + "\n")
        self.binary.chmod(0o700)

    def run_fixture(self, code, **options):
        self.fixture(code)
        before = self.binary.read_bytes()
        report = runner.supervise(
            self.binary, self.evidence, PIN,
            timeout_seconds=options.pop("timeout_seconds", 1.5),
            grace_seconds=0.1, kill_wait_seconds=0.6, **options,
        )
        self.assertEqual(self.binary.read_bytes(), before)
        self.assertEqual(json.loads((self.evidence / "result.json").read_text()), report)
        for name in ("stdout", "stderr"):
            raw = (self.evidence / (name + ".bin")).read_bytes()
            self.assertEqual(hashlib.sha256(raw).hexdigest(), report[name + "Sha256"])
            self.assertEqual(len(raw), report[name + "Bytes"])
            self.assertLessEqual(len(raw), runner.OUTPUT_LIMIT)
        return report

    def test_valid_result_retains_exact_private_snapshot_and_raw_output(self):
        report = self.run_fixture("print(" + repr(VALID) + ")\nprint('diagnostic', file=sys.stderr)")
        self.assertTrue(report["passed"], report)
        self.assertTrue(report["terminationVerified"])
        self.assertEqual(report["reason"], "self_test_passed")
        self.assertEqual(report["sourceCommit"], PIN)
        self.assertEqual(report["readiness"], "NOT_READY")
        self.assertEqual((self.evidence / "stdout.bin").read_bytes(), (VALID + "\n").encode())
        self.assertEqual((self.evidence / "worker.snapshot").read_bytes(), self.binary.read_bytes())
        self.assertEqual(report["unsignedBinarySha256"], hashlib.sha256(self.binary.read_bytes()).hexdigest())
        for path in self.evidence.iterdir():
            expected = 0o700 if path.name == "worker.snapshot" else 0o600
            self.assertEqual(path.stat().st_mode & 0o777, expected)
        self.assertEqual(self.evidence.stat().st_mode & 0o777, 0o700)

    def test_strict_schema_rejects_promoted_scope_extra_fields_duplicate_keys_and_numeric_bools(self):
        values = []
        for key, value in [("readiness", "READY"), ("governedActions", True),
                           ("governedActions", 0), ("targetRtosReady", 0),
                           ("hubAdapter", "connected")]:
            modified = dict(runner.EXPECTED_RESULT)
            modified[key] = value
            values.append(json.dumps(modified).encode())
        values.extend([
            (VALID[:-1] + ',"extra":true}').encode(),
            (VALID[:-1] + ',"readiness":"NOT_READY"}').encode(),
            (VALID + "\n" + VALID).encode(), b"\xff", b"[]", b"null",
            b"", (VALID + " garbage").encode(),
            b"[" * 2000 + b"]" * 2000,
            b" " * (runner.OUTPUT_LIMIT + 1),
        ])
        for key in runner.EXPECTED_RESULT:
            modified = dict(runner.EXPECTED_RESULT)
            del modified[key]
            values.append(json.dumps(modified).encode())
        for raw in values:
            with self.subTest(raw=raw):
                with self.assertRaises((ValueError, UnicodeError)):
                    runner.parse_result(raw)

    def test_nonzero_exit_cannot_pass_even_with_valid_result(self):
        report = self.run_fixture("print(" + repr(VALID) + ")\nsys.exit(7)")
        self.assertFalse(report["passed"])
        self.assertEqual(report["reason"], "self_test_nonzero_exit")
        self.assertEqual(report["exitCode"], 7)

    def test_invalid_result_is_retained_and_rejected(self):
        report = self.run_fixture("print('NOT_READY is not a valid result')")
        self.assertEqual(report["reason"], "self_test_result_invalid")
        self.assertFalse(report["passed"])

    def test_deeply_nested_result_retains_terminal_rejection(self):
        raw = "[" * 2000 + "]" * 2000
        report = self.run_fixture("print(" + repr(raw) + ")")
        self.assertFalse(report["passed"])
        self.assertEqual(report["reason"], "self_test_result_invalid")
        self.assertEqual((self.evidence / "stdout.bin").read_bytes(), (raw + "\n").encode())

    def test_empty_output_with_zero_exit_is_not_success(self):
        report = self.run_fixture("sys.exit(0)")
        self.assertFalse(report["passed"])
        self.assertEqual(report["exitCode"], 0)
        self.assertEqual(report["reason"], "self_test_result_invalid")

    def test_public_evidence_parent_blocks_before_execution(self):
        self.fixture("raise RuntimeError('must not execute')")
        self.root.chmod(0o755)
        with self.assertRaisesRegex(ValueError, "private_canonical"):
            runner.supervise(self.binary, self.evidence, PIN)
        self.assertFalse(self.evidence.exists())

    def test_timeout_escalates_ignored_term_and_retains_partial_output(self):
        started = time.monotonic()
        report = self.run_fixture(
            "signal.signal(signal.SIGTERM, signal.SIG_IGN)\n"
            "print('before-timeout', flush=True)\ntime.sleep(60)",
            timeout_seconds=0.4,
        )
        self.assertLess(time.monotonic() - started, 3)
        self.assertEqual(report["reason"], "self_test_timeout")
        self.assertTrue(report["killEscalated"])
        self.assertTrue(report["terminationVerified"])
        self.assertIn(b"before-timeout", (self.evidence / "stdout.bin").read_bytes())

    def test_closed_pipes_do_not_mean_a_live_worker_completed(self):
        report = self.run_fixture(
            "os.close(1)\nos.close(2)\ntime.sleep(60)", timeout_seconds=0.3)
        self.assertEqual(report["reason"], "self_test_timeout")
        self.assertTrue(report["terminationVerified"])

    def test_hang_stops_with_term_without_unnecessary_kill(self):
        started = time.monotonic()
        report = self.run_fixture(
            "print('waiting', flush=True)\ntime.sleep(60)", timeout_seconds=0.4)
        self.assertLess(time.monotonic() - started, 3)
        self.assertFalse(report["passed"])
        self.assertEqual(report["reason"], "self_test_timeout")
        self.assertTrue(report["terminationVerified"])
        self.assertFalse(report["killEscalated"])
        self.assertEqual(report["exitCode"], -signal.SIGTERM)

    def test_hung_leader_and_stubborn_descendant_both_stop(self):
        report = self.run_fixture(
            "signal.signal(signal.SIGTERM, signal.SIG_IGN)\n"
            "Path('worker.pid').write_text(str(os.getpid()))\n"
            "child=os.fork()\n"
            "if child == 0:\n time.sleep(60)\n"
            "else:\n"
            " Path('descendant.pid').write_text(str(child))\n time.sleep(60)",
            timeout_seconds=0.4)
        self.assertFalse(report["passed"])
        self.assertEqual(report["reason"], "self_test_timeout")
        self.assertTrue(report["killEscalated"])
        self.assertTrue(report["terminationVerified"])
        # Independently observe the real group before fixture cleanup can hide
        # an orphan. A terminated zombie is not a running worker.
        group = int((self.evidence / "worker.pid").read_text())
        self.assertFalse(runner.live_members(runner.group_members(group)))

    def test_output_flood_is_bounded_and_fails(self):
        report = self.run_fixture(
            "while True:\n os.write(1, b'x'*4096)\n os.write(2, b'y'*4096)")
        self.assertFalse(report["passed"])
        self.assertEqual(report["reason"], "self_test_output_limit")
        self.assertTrue(report["outputTruncated"])
        self.assertTrue(report["terminationVerified"])

    def test_surviving_group_descendant_is_killed_not_accepted(self):
        report = self.run_fixture(
            "child=os.fork()\n"
            "if child == 0:\n"
            " signal.signal(signal.SIGTERM, signal.SIG_IGN)\n time.sleep(60)\n"
            "else:\n"
            " Path('descendant.pid').write_text(str(child))\n"
            " print(" + repr(VALID) + ", flush=True)\n time.sleep(0.1)\n os._exit(0)")
        self.assertFalse(report["passed"])
        self.assertEqual(report["reason"], "descendants_survived_leader")
        self.assertTrue(report["killEscalated"])
        self.assertTrue(report["terminationVerified"])

    def test_escaped_pipe_writer_remains_explicitly_unverified(self):
        report = self.run_fixture(
            "child=os.fork()\n"
            "if child == 0:\n"
            " os.setsid()\n Path('escaped.pid').write_text(str(os.getpid()))\n time.sleep(60)\n"
            "else:\n"
            " print(" + repr(VALID) + ", flush=True)\n time.sleep(0.1)\n os._exit(0)")
        self.assertFalse(report["passed"])
        self.assertEqual(report["reason"], "process_termination_unknown")
        self.assertFalse(report["terminationVerified"])

    def test_unobservable_group_cannot_claim_verified_stop(self):
        def unavailable(_pgid):
            raise OSError("synthetic observation failure")
        report = self.run_fixture("time.sleep(60)", observe=unavailable)
        self.assertFalse(report["passed"])
        self.assertFalse(report["terminationVerified"])
        self.assertEqual(report["reason"], "process_termination_unknown")

    def test_unconfirmed_stop_stays_unknown_even_after_kill(self):
        def still_live(pgid):
            # Synthetic stale/uncertain observation, not a real unkillable
            # process. Real group signals must still stop the disposable child.
            return [{"pid": pgid, "state": "S"}]
        started = time.monotonic()
        report = self.run_fixture("time.sleep(60)", observe=still_live,
                                  timeout_seconds=0.3)
        self.assertLess(time.monotonic() - started, 3)
        self.assertTrue(report["killEscalated"])
        self.assertFalse(report["passed"])
        self.assertFalse(report["terminationVerified"])
        self.assertEqual(report["reason"], "process_termination_unknown")
        self.assertEqual(report["groupState"], "live_or_unobservable")

    def test_cleanup_error_after_reap_never_signals_reusable_group(self):
        original_wait = runner.subprocess.Popen.wait
        original_killpg = os.killpg
        reaped = []
        unsafe_signals = []

        def wait_then_fail(child, *args, **kwargs):
            original_wait(child, *args, **kwargs)
            reaped.append(child.pid)
            raise OSError("synthetic cleanup failure after successful reap")

        def checked_killpg(pgid, sig):
            if pgid in reaped:
                unsafe_signals.append((pgid, sig))
                # Never send a potentially unsafe signal, even in this fixture.
                return
            return original_killpg(pgid, sig)

        with patch.object(runner.subprocess.Popen, "wait", wait_then_fail), \
                patch.object(runner.os, "killpg", checked_killpg):
            # Inject observation independently: ps also uses Popen.wait().
            report = self.run_fixture(
                "print(" + repr(VALID) + ")",
                observe=lambda pgid: (
                    [] if (self.evidence / "stdout.bin").stat().st_size
                    else [{"pid": pgid, "state": "S"}]))
        self.assertTrue(reaped)
        self.assertEqual(unsafe_signals, [])
        self.assertFalse(report["passed"])
        self.assertFalse(report["terminationVerified"])
        self.assertEqual(report["reason"], "process_termination_unknown")

    def test_changed_snapshot_cannot_pass(self):
        report = self.run_fixture(
            "with open(__file__, 'a') as f: f.write('\\n# changed\\n')\n"
            "print(" + repr(VALID) + ")")
        self.assertFalse(report["passed"])
        self.assertEqual(report["reason"], "snapshot_changed")

    def test_existing_evidence_and_symlinks_are_never_adopted(self):
        self.fixture("raise RuntimeError('must not execute')")
        self.evidence.mkdir(mode=0o700)
        marker = self.evidence / "preserved"
        marker.write_text("original")
        with self.assertRaises(FileExistsError):
            runner.supervise(self.binary, self.evidence, PIN)
        self.assertEqual(marker.read_text(), "original")
        other = self.root / "redirected"
        other.symlink_to(self.evidence)
        with self.assertRaises(FileExistsError):
            runner.supervise(self.binary, other, PIN)
        self.binary.unlink()
        self.binary.symlink_to(marker)
        with self.assertRaises(ValueError):
            runner.supervise(self.binary, self.root / "new-evidence", PIN)

    def test_evidence_write_failure_cannot_return_success(self):
        self.fixture("print(" + repr(VALID) + ")")
        original = runner.exclusive_file
        def reject_result(path, data, mode=0o600):
            if path.name == "result.json":
                raise OSError("synthetic full disk")
            return original(path, data, mode)
        with patch.object(runner, "exclusive_file", reject_result):
            with self.assertRaises(OSError):
                runner.supervise(self.binary, self.evidence, PIN)
        self.assertFalse((self.evidence / "result.json").exists())
        self.assertEqual((self.evidence / "stdout.bin").read_bytes(), (VALID + "\n").encode())

    def test_sigterm_to_supervisor_records_interruption_and_stops_worker(self):
        self.assert_supervisor_interruption(signal.SIGTERM)

    def test_sigint_to_supervisor_records_interruption_and_stops_worker(self):
        self.assert_supervisor_interruption(signal.SIGINT)

    def assert_supervisor_interruption(self, sig):
        self.fixture(
            "Path('worker.pid').write_text(str(os.getpid()))\n"
            "signal.signal(signal.SIGTERM, signal.SIG_IGN)\ntime.sleep(60)")
        process = subprocess.Popen(
            [sys.executable, "-I", "-S", "-B", str(HELPER), "--binary", str(self.binary),
             "--evidence", str(self.evidence), "--source-commit", PIN],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        try:
            until = time.monotonic() + 5
            while not (self.evidence / "worker.pid").exists() and time.monotonic() < until:
                time.sleep(0.01)
            self.assertTrue((self.evidence / "worker.pid").exists())
            process.send_signal(sig)
            output, errors = process.communicate(timeout=5)
            self.assertEqual(process.returncode, 2, errors)
            summary = json.loads(output)
            self.assertEqual(summary["reason"], "supervisor_interrupted")
            self.assertTrue(summary["terminationVerified"])
            group = int((self.evidence / "worker.pid").read_text())
            self.assertFalse(runner.live_members(runner.group_members(group)))
        finally:
            if process.poll() is None:
                process.kill()
                process.communicate(timeout=2)


if __name__ == "__main__":
    unittest.main()
