import contextlib
import importlib.util
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "observation", Path(__file__).with_name("observe-pi2-readiness.py"))
observer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(observer)
STOPPED = {
    "ActiveState": "inactive", "SubState": "dead", "MainPID": "0",
    "NRestarts": "0", "KillMode": "control-group", "ControlGroup": "",
    "ExecStart": "{ path=/usr/bin/node ; argv[]=/usr/bin/node /opt/gp-pentest-pi/agent.js ; ignore_errors=no ; }",
}
ACTIVE = {**STOPPED, "ActiveState": "active", "SubState": "running",
          "MainPID": "123", "ControlGroup": "/system.slice/gp-pentest-pi.service"}


class ObservationTests(unittest.TestCase):
    def exercise(self, *, restart=False, captured=False, interrupted=False,
                 start_failure=False, lingering=False, failed_arm=False,
                 changed_files=False, failed_stop=False):
        calls = []
        clock = [0]
        active = [False]
        samples = [0]
        def command(*args):
            calls.append(args)
            if args[0] == "/usr/bin/systemd-run" and failed_arm:
                raise RuntimeError("timer response lost")
            if args[1:3] == ("start", observer.UNIT):
                active[0] = True
                if start_failure:
                    raise RuntimeError("start failure")
            if args[1:3] == ("stop", observer.UNIT):
                if failed_stop:
                    raise RuntimeError("stop response unavailable")
                active[0] = False
            return ""
        def current():
            if active[0]:
                samples[0] += 1
                return {**ACTIVE, "NRestarts": "1" if restart and samples[0] > 1 else "0"}
            return dict(STOPPED)
        def sleep(seconds):
            if interrupted:
                raise InterruptedError()
            clock[0] += seconds
        with patch.object(observer.os, "geteuid", return_value=0), \
             patch.object(observer.platform, "system", return_value="Linux"), \
             patch.object(observer.platform, "machine", return_value="aarch64"), \
             patch.object(observer, "unified_cgroups", return_value=True), \
             patch.object(observer, "source_pin"), \
             patch.object(observer, "state", side_effect=current), \
             patch.object(observer, "snapshot",
                          side_effect=lambda: {"changed": (1, 2)} if changed_files and active[0] else {}), \
             patch.object(observer, "capture_processes",
                          side_effect=lambda: captured and active[0]), \
             patch.object(observer, "group_empty", return_value=not lingering), \
             patch.object(observer, "run", side_effect=command), \
             patch.object(observer.time, "monotonic", side_effect=lambda: clock[0]), \
             patch.object(observer.time, "sleep", side_effect=sleep), \
             contextlib.redirect_stdout(io.StringIO()) as output:
            status = observer.observe()
        report = json.loads(output.getvalue()[output.getvalue().index("{"):])
        return status, report, calls

    def test_full_run_arms_watchdog_before_start_and_disarms_after_stop(self):
        code, report, calls = self.exercise()
        self.assertEqual(code, 0)
        self.assertGreaterEqual(report["observedSeconds"], 300)
        self.assertLessEqual(report["observedSeconds"], 360)
        self.assertTrue(report["serviceStopped"])
        self.assertTrue(report["observedProcessGroupEmpty"])
        self.assertEqual(calls[0][0], "/usr/bin/systemd-run")
        unit_stop = next(i for i, c in enumerate(calls) if c[1:3] == ("stop", observer.UNIT))
        timer_stop = next(i for i, c in enumerate(calls) if c[1] == "stop" and c[2].endswith(".timer"))
        self.assertLess(unit_stop, timer_stop)
        self.assertFalse(report["activePentestReady"])

    def test_restart_blocks_and_stops_only_target_service(self):
        code, report, calls = self.exercise(restart=True)
        self.assertEqual(code, 1)
        self.assertTrue(report["serviceStopped"])
        self.assertIn("restarted", report["reason"])
        self.assertTrue(all(c[2] == observer.UNIT or c[2].endswith(".timer")
                            for c in calls if c[1] in ("stop", "start")))

    def test_capture_observation_stops_target(self):
        code, report, _ = self.exercise(captured=True)
        self.assertEqual(code, 1)
        self.assertIn("Capture", report["reason"])
        self.assertTrue(report["serviceStopped"])

    def test_console_interruption_still_stops(self):
        code, report, _ = self.exercise(interrupted=True)
        self.assertEqual(code, 1)
        self.assertTrue(report["serviceStopped"])

    def test_failed_start_still_requests_stop(self):
        code, report, calls = self.exercise(start_failure=True)
        self.assertEqual(code, 1)
        self.assertIn(("/usr/bin/systemctl", "stop", observer.UNIT), calls)
        self.assertTrue(report["serviceStopped"])

    def test_lingering_group_keeps_independent_watchdog(self):
        code, report, calls = self.exercise(lingering=True)
        self.assertEqual(code, 1)
        self.assertEqual(report["status"], "STOP_UNVERIFIED_KEEP_WATCHDOG_ARMED")
        self.assertFalse(any(c[1] == "stop" and c[2].endswith(".timer") for c in calls))

    def test_uncertain_timer_registration_never_starts_agent(self):
        code, report, calls = self.exercise(failed_arm=True)
        self.assertEqual(code, 1)
        self.assertFalse(any(c[1:3] == ("start", observer.UNIT) for c in calls))
        self.assertTrue(any(c[1] == "stop" and c[2].endswith(".timer") for c in calls))

    def test_wrong_host_does_not_read_source_or_run_commands(self):
        with patch.object(observer.os, "geteuid", return_value=0), \
             patch.object(observer.platform, "system", return_value="Darwin"), \
             patch.object(observer, "source_pin") as pin, \
             patch.object(observer, "run") as run:
            with self.assertRaises(ValueError):
                observer.observe()
            pin.assert_not_called()
            run.assert_not_called()

    def test_absent_or_unsafe_group_is_never_claimed_empty(self):
        for group in (None, "", "relative", "/system.slice/../other"):
            self.assertFalse(observer.group_empty(group))

    def test_metadata_change_stops_only_target_without_reading_contents(self):
        code, report, _ = self.exercise(changed_files=True)
        self.assertEqual(code, 1)
        self.assertTrue(report["serviceStopped"])
        self.assertIn("metadata change", report["reason"])

    def test_failed_stop_keeps_watchdog_and_never_reports_success(self):
        code, report, calls = self.exercise(failed_stop=True)
        self.assertEqual(code, 1)
        self.assertFalse(report["serviceStopped"])
        self.assertEqual(report["status"], "STOP_UNVERIFIED_KEEP_WATCHDOG_ARMED")
        self.assertFalse(any(c[1] == "stop" and c[2].endswith(".timer") for c in calls))

    def test_changed_source_blocks_before_service_or_timer_commands(self):
        with patch.object(observer.os, "geteuid", return_value=0), \
             patch.object(observer.platform, "system", return_value="Linux"), \
             patch.object(observer.platform, "machine", return_value="aarch64"), \
             patch.object(observer, "unified_cgroups", return_value=True), \
             patch.object(observer, "source_pin", side_effect=ValueError("pin mismatch")), \
             patch.object(observer, "run") as run:
            with self.assertRaises(ValueError):
                observer.observe()
            run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
