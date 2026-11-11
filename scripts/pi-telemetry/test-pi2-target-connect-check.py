import errno
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "connect_check", Path(__file__).with_name("pi2-target-connect-check.py"))
check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check)


class ConnectTests(unittest.TestCase):
    def environment(self):
        self.addCleanup(patch.stopall)
        patch.object(check.sys, "platform", "linux").start()
        patch.object(check.platform, "machine", return_value="aarch64").start()
        patch.object(check.time, "sleep").start()
        return patch.object(check.socket, "socket").start()

    def test_only_authorized_host_and_fixed_ports(self):
        factory = self.environment()
        connection = factory.return_value.__enter__.return_value
        connection.connect_ex.return_value = 0
        result = check.check("192.168.1.165", progress=False)
        self.assertEqual(result["status"], "CONNECT_TEST_COMPLETE")
        self.assertEqual(connection.connect_ex.call_args_list,
                         [unittest.mock.call(("192.168.1.165", p)) for p in check.PORTS])
        self.assertEqual(result["openPorts"], list(check.PORTS))
        self.assertEqual(result["untestedPorts"], [])
        self.assertLessEqual(max(c.args[0] for c in connection.settimeout.call_args_list), 1.5)
        self.assertFalse(connection.send.called)
        self.assertFalse(connection.recv.called)

    def test_no_ranges_domains_public_or_loopback_targets(self):
        factory = self.environment()
        for target in ("192.168.1.0/24", "example.com", "8.8.8.8", "127.0.0.1", "255.255.255.255"):
            with self.subTest(target=target), self.assertRaises(ValueError):
                check.check(target, progress=False)
        factory.assert_not_called()

    def test_wrong_host_sends_nothing(self):
        factory = self.environment()
        with patch.object(check.platform, "machine", return_value="x86_64"):
            with self.assertRaises(ValueError):
                check.check("192.168.1.165", progress=False)
        factory.assert_not_called()

    def test_unreachable_target_stops_without_retry(self):
        factory = self.environment()
        factory.return_value.__enter__.return_value.connect_ex.return_value = errno.EHOSTUNREACH
        result = check.check("192.168.1.165", progress=False)
        self.assertEqual(result["status"], "TARGET_UNREACHABLE_STOPPED")
        self.assertEqual(len(result["ports"]), 1)
        self.assertEqual(len(result["untestedPorts"]), len(check.PORTS) - 1)

    def test_refused_is_not_called_a_vulnerability_or_open(self):
        factory = self.environment()
        factory.return_value.__enter__.return_value.connect_ex.return_value = errno.ECONNREFUSED
        result = check.check("192.168.1.165", progress=False)
        self.assertEqual(result["openPorts"], [])
        self.assertTrue(all(p["state"] == "refused" for p in result["ports"]))

    def test_monotonic_budget_sends_nothing_after_expiry(self):
        factory = self.environment()
        with patch.object(check.time, "monotonic", side_effect=[0, 61, 61]):
            result = check.check("192.168.1.165", progress=False)
        self.assertEqual(result["status"], "TIME_BUDGET_REACHED")
        factory.assert_not_called()


if __name__ == "__main__":
    unittest.main()
