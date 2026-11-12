#!/usr/bin/env python3
"""Diagnostic regressions with disposable Python children, never native workers."""
import contextlib
import errno
import importlib.util
import io
import json
import os
from pathlib import Path
import selectors
import signal
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

HELPER = Path(__file__).with_name("gp-rtos-build-self-test.py")
SPEC = importlib.util.spec_from_file_location("diagnostic_self_test", HELPER)
runner = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(runner)
PIN = "a" * 40
PRIVATE_MESSAGE = "DO_NOT_RETAIN_PRIVATE_ARGUMENTS_OR_PATHS"


class BuildDiagnosticTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name).resolve()
        self.root.chmod(0o700)
        self.binary = self.root / "fixture.py"
        self.binary.write_text(
            "#!" + sys.executable + "\nprint(" + repr(json.dumps(runner.EXPECTED_RESULT)) + ")\n")
        self.binary.chmod(0o700)
        self.evidence = self.root / "evidence"
        self.children = []

    def tearDown(self):
        try:
            for child in self.children:
                if child.poll() is None:
                    child.kill()
                child.wait(timeout=2)
        finally:
            self.temp.cleanup()

    def run_worker(self, configure_child=None, **options):
        original_popen = subprocess.Popen
        def spawn(*args, **kwargs):
            child = original_popen(*args, **kwargs)
            self.children.append(child)
            if configure_child and str(args[0][0]).endswith("worker.snapshot"):
                configure_child(child)
            return child
        with patch.object(runner.subprocess, "Popen", side_effect=spawn):
            report = runner.supervise(
                self.binary, self.evidence, PIN, timeout_seconds=1.5,
                grace_seconds=0.05, kill_wait_seconds=0.2, **options,
            )
        self.assertEqual(json.loads((self.evidence / "result.json").read_text()), report)
        self.assertNotIn(PRIVATE_MESSAGE, json.dumps(report))
        return report

    def assert_failed(self, report):
        self.assertFalse(report["passed"])
        self.assertEqual(report["readiness"], "NOT_READY")

    def test_valid_result_keeps_original_acceptance_and_historical_identity_scope(self):
        report = self.run_worker()
        self.assertTrue(report["passed"], report)
        self.assertTrue(report["terminationVerified"])
        diagnostics = report["diagnostics"]
        self.assertEqual(diagnostics["workerPid"], diagnostics["expectedOwnedPgid"])
        self.assertGreater(diagnostics["workerPid"], 0)
        self.assertEqual(diagnostics["identityScope"], "historical-child-only-not-current-process-authority")
        self.assertEqual(diagnostics["supervisionOutcomeBeforeCleanup"], "worker_exited")
        self.assertEqual(diagnostics["reasonBeforeFinalGate"], "worker_exited")
        for key in ["supervisionFailure", "cleanupFailure", "fallbackFailure", "cleanupWaitFailure"]:
            self.assertIsNone(diagnostics[key])
        before = {p.name: p.read_bytes() for p in self.evidence.iterdir()}
        with self.assertRaises(FileExistsError):
            runner.supervise(self.binary, self.evidence, PIN)
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.evidence.iterdir()})

    def test_signal_permission_error_is_retained_without_message_or_acceptance(self):
        original = os.killpg
        def deny_term(pgid, sig):
            if sig == signal.SIGTERM:
                raise PermissionError(errno.EPERM, PRIVATE_MESSAGE)
            return original(pgid, sig)
        with patch.object(runner.os, "killpg", side_effect=deny_term):
            report = self.run_worker()
        self.assert_failed(report)
        self.assertEqual(report["reason"], "process_termination_unknown")
        self.assertFalse(report["terminationVerified"])
        detail = report["diagnostics"]["cleanupFailure"]
        self.assertEqual((detail["stage"], detail["exceptionType"], detail["errno"]),
                         ("signal_term", "PermissionError", errno.EPERM))
        self.assertEqual(report["diagnostics"]["supervisionOutcomeBeforeCleanup"], "worker_exited")

    def test_original_and_fallback_signal_errors_are_retained_separately(self):
        with patch.object(runner.os, "killpg", side_effect=PermissionError(errno.EPERM, PRIVATE_MESSAGE)):
            report = self.run_worker()
        self.assert_failed(report)
        self.assertEqual(report["groupState"], "cleanup_failed")
        diagnostics = report["diagnostics"]
        self.assertEqual(diagnostics["cleanupFailure"]["stage"], "signal_term")
        self.assertEqual(diagnostics["fallbackFailure"]["stage"], "signal_kill_fallback")
        self.assertIsNone(report["exitCode"])

    def test_spawn_error_retains_errno_without_inventing_a_child_identity(self):
        with patch.object(runner.subprocess, "Popen", side_effect=OSError(errno.ENOEXEC, PRIVATE_MESSAGE)):
            report = runner.supervise(self.binary, self.evidence, PIN)
        self.assert_failed(report)
        diagnostics = report["diagnostics"]
        self.assertEqual(diagnostics["supervisionFailure"]["stage"], "spawn_worker")
        self.assertEqual(diagnostics["supervisionFailure"]["errno"], errno.ENOEXEC)
        self.assertIsNone(diagnostics["workerPid"])
        self.assertIsNone(diagnostics["expectedOwnedPgid"])
        self.assertEqual(diagnostics["supervisionOutcomeBeforeCleanup"], "spawn_or_observation_failed")
        self.assertNotIn(PRIVATE_MESSAGE, json.dumps(report))

    def test_observation_error_preserves_initial_outcome_and_ps_exit_code(self):
        count = [0]
        def observe(pgid):
            count[0] += 1
            if count[0] == 1:
                raise subprocess.CalledProcessError(9, PRIVATE_MESSAGE, output=PRIVATE_MESSAGE)
            return runner.group_members(pgid)
        report = self.run_worker(observe=observe)
        self.assert_failed(report)
        diagnostics = report["diagnostics"]
        self.assertEqual(diagnostics["supervisionFailure"]["stage"], "observe_owned_group")
        self.assertEqual(diagnostics["supervisionFailure"]["returnCode"], 9)
        self.assertEqual(diagnostics["supervisionOutcomeBeforeCleanup"], "spawn_or_observation_failed")

    def test_repeated_cleanup_observation_errors_use_fixed_size_first_last_metadata(self):
        count = [0]
        def observe(_pgid):
            count[0] += 1
            if count[0] == 1:
                return []
            raise OSError(errno.EIO, PRIVATE_MESSAGE)
        report = self.run_worker(observe=observe)
        self.assert_failed(report)
        errors = report["diagnostics"]["cleanupObservationFailures"]
        self.assertGreater(errors["count"], 1)
        self.assertEqual(set(errors), {"count", "first", "last"})
        self.assertEqual(errors["first"]["errno"], errno.EIO)
        self.assertEqual(errors["last"]["stage"], "observe_cleanup_group")
        self.assertLess(len(json.dumps(report["diagnostics"])), 2048)

    def test_cleanup_pipe_error_is_distinguished_from_signal_and_wait_errors(self):
        actual_selector = selectors.DefaultSelector()
        state = {"cleanup": False, "raised": False}
        class FaultingSelector:
            def __getattr__(self, name):
                return getattr(actual_selector, name)
            def select(self, timeout):
                if state["cleanup"] and not state["raised"]:
                    state["raised"] = True
                    raise OSError(errno.EIO, PRIVATE_MESSAGE)
                return actual_selector.select(timeout)
        original = os.killpg
        def mark_cleanup(pgid, sig):
            state["cleanup"] = True
            return original(pgid, sig)
        with patch.object(runner.selectors, "DefaultSelector", return_value=FaultingSelector()), \
             patch.object(runner.os, "killpg", side_effect=mark_cleanup):
            report = self.run_worker()
        self.assert_failed(report)
        detail = report["diagnostics"]["cleanupFailure"]
        self.assertEqual((detail["stage"], detail["errno"]), ("drain_cleanup_output", errno.EIO))

    def test_direct_child_wait_timeout_retains_budget_without_command_arguments(self):
        def configure(child):
            original_wait = child.wait
            count = [0]
            def wait(*args, **kwargs):
                count[0] += 1
                if count[0] == 1:
                    raise subprocess.TimeoutExpired(PRIVATE_MESSAGE, 0.2)
                return original_wait(*args, **kwargs)
            child.wait = wait
        report = self.run_worker(configure_child=configure)
        self.assert_failed(report)
        detail = report["diagnostics"]["cleanupFailure"]
        self.assertEqual(detail["stage"], "wait_direct_child")
        self.assertEqual(detail["exceptionType"], "TimeoutExpired")
        self.assertEqual(detail["timeoutSeconds"], 0.2)
        self.assertFalse(report["terminationVerified"])

    def test_diagnostic_projection_has_fixed_fields_and_never_retains_subprocess_payloads(self):
        error = subprocess.CalledProcessError(
            3, PRIVATE_MESSAGE, output=PRIVATE_MESSAGE * 1000, stderr=PRIVATE_MESSAGE)
        detail = runner.failure_diagnostic("observe_owned_group", error)
        self.assertEqual(set(detail), {"stage", "exceptionType", "errno", "returnCode", "timeoutSeconds"})
        self.assertEqual(detail["returnCode"], 3)
        self.assertNotIn(PRIVATE_MESSAGE, json.dumps(detail))
        self.assertLess(len(json.dumps(detail)), 256)
        long_error = type("X" * 100, (RuntimeError,), {})(PRIVATE_MESSAGE)
        bounded = runner.failure_diagnostic("y" * 10000, long_error)
        self.assertEqual(len(bounded["stage"]), 64)
        self.assertEqual(len(bounded["exceptionType"]), 64)

    def test_cli_failure_summary_exposes_diagnostics_but_remains_nonzero_and_not_ready(self):
        original = os.killpg
        def deny_term(pgid, sig):
            if sig == signal.SIGTERM:
                raise PermissionError(errno.EPERM, PRIVATE_MESSAGE)
            return original(pgid, sig)
        with patch.object(runner.os, "killpg", side_effect=deny_term):
            report = self.run_worker()
        capture = io.StringIO()
        with patch.object(runner, "supervise", return_value=report), \
             patch.object(sys, "argv", [
                 str(HELPER), "--binary", str(self.binary),
                 "--evidence", str(self.evidence), "--source-commit", PIN,
             ]), contextlib.redirect_stdout(capture):
            status = runner.main()
        summary = json.loads(capture.getvalue())
        self.assertEqual(status, 2)
        self.assertFalse(summary["passed"])
        self.assertFalse(summary["terminationVerified"])
        self.assertEqual(summary["readiness"], "NOT_READY")
        self.assertEqual(summary["diagnostics"], report["diagnostics"])
        self.assertNotIn(PRIVATE_MESSAGE, capture.getvalue())


if __name__ == "__main__":
    unittest.main()
