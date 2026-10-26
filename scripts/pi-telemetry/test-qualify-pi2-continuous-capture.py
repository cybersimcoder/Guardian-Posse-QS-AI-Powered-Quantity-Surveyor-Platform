import hashlib
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location(
    "native_qualifier", Path(__file__).with_name("qualify-pi2-continuous-capture.py"))
qualifier = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qualifier)


class QualificationTests(unittest.TestCase):
    def test_wrong_host_never_queries_or_connects(self):
        with patch.object(qualifier.platform, "machine", return_value="x86_64"), \
                patch.object(qualifier, "local") as local, patch.object(qualifier.socket, "socket") as socket:
            with self.assertRaises(qualifier.CheckError):
                qualifier.qualify()
        local.assert_not_called()
        socket.assert_not_called()

    def test_routed_other_network_is_not_silently_approved(self):
        with patch.object(qualifier.os, "geteuid", return_value=0), \
                patch.object(qualifier.platform, "machine", return_value="aarch64"), \
                patch.object(qualifier, "local", return_value=[
                    {"dev": "wlan1", "prefsrc": "192.168.1.142", "gateway": "192.168.1.1"}]) as local:
            with self.assertRaises(qualifier.CheckError):
                qualifier.qualify()
        self.assertEqual(local.call_count, 1)

    def test_existing_capture_is_not_replaced(self):
        with patch.object(qualifier.os, "geteuid", return_value=0), \
                patch.object(qualifier.platform, "machine", return_value="aarch64"), \
                patch.object(qualifier, "local", side_effect=[
                    [{"dev": "wlan1", "prefsrc": "192.168.1.142"}],
                    {"statusFresh": True, "controller": {"state": "CAPTURING", "captureRunning": True}}]) as local:
            with self.assertRaises(qualifier.CheckError):
                qualifier.qualify()
        self.assertEqual(local.call_count, 2)

    def test_one_bound_connection_no_payload_and_policy_left_on(self):
        policy = {"fixture": "exact-approved-policy"}
        digest = hashlib.sha256(json.dumps(policy, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
        current = {"statusFresh": True, "controller": {
            "state": "CAPTURING", "captureRunning": True, "policySha256": digest}}
        values = [[{"dev": "wlan1", "prefsrc": "192.168.1.142"}],
                  {"statusFresh": True, "controller": {"state": "READY_AWAITING_SCOPE"}},
                  {"status": "POLICY_APPROVED", "policy": policy}, current,
                  {"status": "BOUNDED_NATIVE_CAPTURE_PATH_ACCEPTED"}, current]
        with patch.object(qualifier.os, "geteuid", return_value=0), \
                patch.object(qualifier.platform, "machine", return_value="aarch64"), \
                patch.object(qualifier, "local", side_effect=values) as local, \
                patch.object(qualifier.time, "sleep") as sleep, \
                patch.object(qualifier.socket, "socket") as factory:
            connection = factory.return_value.__enter__.return_value
            connection.connect_ex.return_value = 0
            result = qualifier.qualify()
        connection.bind.assert_called_once_with(("192.168.1.142", 0))
        connection.connect_ex.assert_called_once_with(("192.168.1.165", 8080))
        self.assertFalse(connection.send.called)
        self.assertFalse(connection.recv.called)
        approval = local.call_args_list[2].args[0]
        self.assertNotIn("--connected-subnets", approval)
        self.assertEqual(approval.count("--cidr"), 2)
        self.assertFalse(any("stop" in call.args[0] for call in local.call_args_list))
        sleep.assert_any_call(70)
        self.assertTrue(result["continuousPolicyRetained"])
        self.assertFalse(result["rawPacketUpload"])


if __name__ == "__main__":
    unittest.main()
