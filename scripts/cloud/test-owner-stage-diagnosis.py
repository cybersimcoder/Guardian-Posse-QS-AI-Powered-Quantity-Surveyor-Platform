#!/usr/bin/env python3
import importlib.util
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "owner_stage_diagnosis", Path(__file__).with_name("diagnose-owner-stage.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class OwnerStageDiagnosisTests(unittest.TestCase):
    def test_error_classification_does_not_echo_messages(self):
        value = 'relation "private_customer" does not exist; password=NEVER_DISPLAY'
        self.assertEqual(module.error_category(value), "missing_database_object")
        self.assertEqual(module.error_category("NEVER_DISPLAY"), "unclassified")
        self.assertEqual(module.error_category({"token": "NEVER_DISPLAY"}), "unspecified")

    def test_only_reviewed_loopback_endpoints_are_allowed(self):
        for port, route in ((80, module.ROUTES[0]), (3100, "/api/platform/login")):
            with self.assertRaises(ValueError):
                module.public_probe(port, route)

    def test_redirects_are_not_followed(self):
        self.assertIsNone(module.NoRedirect().redirect_request(
            None, None, 302, "", {}, "https://outside.invalid/?secret=hidden"))

    def test_catalog_transaction_is_readonly_and_output_is_allowlisted(self):
        payload = {
            "relations": {name: True for name in module.RELATIONS},
            "selectPrivileges": {name: True for name in module.RELATIONS},
            "serviceRelations": {name: True for name in module.SERVICE_RELATIONS},
            "runtimeCanCreateSchema": False,
            "private": "NEVER_DISPLAY",
        }
        payload["relations"]["private_email"] = "NEVER_DISPLAY"
        with patch.object(module, "run_readonly", return_value=(
                {"exitCode": 0}, json.dumps(payload).encode())) as execute:
            report = module.catalog_check()
        command = execute.call_args.args[0]
        self.assertIn("BEGIN READ ONLY;", command[-1])
        self.assertIn("SET LOCAL statement_timeout", command[-1])
        self.assertNotIn("NEVER_DISPLAY", json.dumps(report))
        self.assertFalse(report["runtimeCanCreateSchema"])
        self.assertTrue(report["serviceRelations"]["kev_catalog"])

    def test_catalog_failures_do_not_become_empty_success(self):
        with patch.object(module, "run_readonly", return_value=({"exitCode": 2}, b"")):
            self.assertEqual(module.catalog_check(), {"exitCode": 2})
        with patch.object(module, "run_readonly", return_value=({"exitCode": 0}, b"invalid")):
            self.assertTrue(module.catalog_check()["catalogResponseInvalid"])

    def test_service_properties_do_not_read_environment(self):
        with patch.object(module, "run_readonly", return_value=(
            {"exitCode": 0}, b"ActiveState=active\nEnvironment=NEVER_DISPLAY\n"
        )) as execute:
            report = module.service_check(module.UNITS[0])
        self.assertNotIn("NEVER_DISPLAY", json.dumps(report))
        self.assertNotIn("--property=Environment", execute.call_args.args[0])
        self.assertEqual(report["ActiveState"], "active")

    def test_foreign_host_refused_before_any_probe(self):
        with patch.object(module.os, "geteuid", return_value=0), \
             patch.object(module.socket, "gethostname", return_value="another-host"), \
             patch.object(module, "catalog_check") as catalog:
            with self.assertRaises(SystemExit):
                module.main()
            catalog.assert_not_called()

    def test_nonroot_refused_before_any_probe(self):
        with patch.object(module.os, "geteuid", return_value=1000), \
             patch.object(module, "catalog_check") as catalog:
            with self.assertRaises(SystemExit):
                module.main()
            catalog.assert_not_called()


if __name__ == "__main__":
    unittest.main()
