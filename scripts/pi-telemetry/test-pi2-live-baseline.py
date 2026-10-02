"""Isolated fixtures only: these tests never contact a target."""
import datetime as dt
import importlib.util
import pathlib
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "baseline", pathlib.Path(__file__).with_name("pi2-live-baseline.py"),
)
baseline = importlib.util.module_from_spec(spec)
spec.loader.exec_module(baseline)


class BaselineTests(unittest.TestCase):
    def test_window_boundaries(self):
        self.assertEqual(baseline.remaining(baseline.START), 3600)
        for moment in (baseline.START - dt.timedelta(seconds=1), baseline.END):
            with self.assertRaises(RuntimeError):
                baseline.remaining(moment)

    def test_expired_window_sends_nothing(self):
        with patch.object(baseline, "utc_now", return_value=baseline.END), \
             patch.object(baseline, "check_origin") as origin, \
             patch.object(baseline, "probe") as probe:
            with self.assertRaises(RuntimeError):
                baseline.run()
            origin.assert_not_called()
            probe.assert_not_called()

    def test_wrong_origin_sends_nothing(self):
        with patch.object(baseline, "utc_now", return_value=baseline.START), \
             patch.object(baseline, "check_origin", side_effect=RuntimeError("wrong Pi2")), \
             patch.object(baseline, "probe") as probe:
            with self.assertRaises(RuntimeError):
                baseline.run()
            probe.assert_not_called()

    def test_missing_ip_command_sends_nothing(self):
        with patch.object(baseline, "utc_now", return_value=baseline.START), \
             patch.object(baseline.sys, "platform", "linux"), \
             patch.object(baseline.subprocess, "run", side_effect=FileNotFoundError()), \
             patch.object(baseline, "probe") as probe:
            with self.assertRaises(FileNotFoundError):
                baseline.run()
            probe.assert_not_called()

    def test_actual_address_check_rejects_other_host(self):
        with patch.object(baseline.sys, "platform", "linux"), \
             patch.object(baseline.subprocess, "run") as inventory:
            inventory.return_value.stdout = '[{"addr_info":[{"local":"127.0.0.1"}]}]'
            with self.assertRaises(RuntimeError):
                baseline.check_origin()

    def test_exact_target_no_redirect_or_auth(self):
        with patch.object(baseline.http.client, "HTTPConnection") as constructor, \
             patch.object(baseline.signal, "setitimer"):
            response = constructor.return_value.getresponse.return_value
            response.status = 200
            response.read.return_value = b'{"status":"ok"}'
            result = baseline.probe(2)
            constructor.assert_called_once_with(
                "192.168.68.54", 8080, timeout=2, source_address=("192.168.68.62", 0),
            )
            constructor.return_value.request.assert_called_once_with(
                "GET", "/health", headers={"Accept": "application/json"},
            )
            constructor.return_value.close.assert_called_once()
            self.assertTrue(result["jsonObjectReturned"])

    def test_size_cap(self):
        with patch.object(baseline.http.client, "HTTPConnection") as constructor, \
             patch.object(baseline.signal, "setitimer"):
            constructor.return_value.getresponse.return_value.read.return_value = \
                b"x" * (baseline.MAX_BYTES + 1)
            with self.assertRaises(RuntimeError):
                baseline.probe(2)
            constructor.return_value.close.assert_called_once()

    def test_failure_stops_without_retry(self):
        with patch.object(baseline, "utc_now", return_value=baseline.START), \
             patch.object(baseline, "check_origin"), \
             patch.object(baseline.signal, "signal"), \
             patch.object(baseline, "probe", side_effect=TimeoutError()) as probe, \
             patch.object(baseline, "emit") as emit:
            self.assertEqual(baseline.run(), 1)
            probe.assert_called_once()
            self.assertEqual(emit.call_args.args[0], "PROBE_FAILED")

    def test_http_redirect_is_not_followed(self):
        with patch.object(baseline, "utc_now", return_value=baseline.START), \
             patch.object(baseline, "check_origin"), \
             patch.object(baseline.signal, "signal"), \
             patch.object(baseline, "probe", return_value={
                 "httpStatus": 302, "jsonObjectReturned": False,
             }) as probe, patch.object(baseline, "emit") as emit:
            self.assertEqual(baseline.run(), 1)
            probe.assert_called_once()
            self.assertEqual(emit.call_args.args[0], "BASELINE_PAUSED")

    def test_only_three_samples_and_no_defense_claim(self):
        with patch.object(baseline, "utc_now", return_value=baseline.START), \
             patch.object(baseline, "check_origin"), \
             patch.object(baseline.signal, "signal"), \
             patch.object(baseline.time, "sleep"), \
             patch.object(baseline, "probe", return_value={
                 "httpStatus": 200, "jsonObjectReturned": True,
             }) as probe, patch.object(baseline, "emit") as emit:
            self.assertEqual(baseline.run(), 0)
            self.assertEqual(probe.call_count, 3)
            self.assertEqual(emit.call_args.kwargs["outcome"], "HTTP_ONLY_NOT_DEFENSE_PROOF")

    def test_clock_rollback_does_not_extend_monotonic_budget(self):
        with patch.object(baseline, "utc_now", return_value=baseline.START), \
             patch.object(baseline, "check_origin"), \
             patch.object(baseline.signal, "signal"), \
             patch.object(baseline.time, "monotonic", side_effect=[0, 3601]), \
             patch.object(baseline, "probe") as probe, patch.object(baseline, "emit"):
            with self.assertRaises(RuntimeError):
                baseline.run()
            probe.assert_not_called()


if __name__ == "__main__":
    unittest.main()