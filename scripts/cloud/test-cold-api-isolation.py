#!/usr/bin/env python3
import os
import importlib.util
from pathlib import Path
import subprocess
import sys
import unittest

HERE = Path(__file__).resolve().parent
MODULE = HERE / "qualify-cold-api.py"
LOAD = ("import importlib.util; s=importlib.util.spec_from_file_location('fixture'," +
        repr(str(MODULE)) + "); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); ")


class ProjectReadbackTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location("cold_api_contract", MODULE)
        cls.fixture = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.fixture)

    def test_verified_login_does_not_excuse_protected_route_rejection(self):
        for status in (401, 403, 500, 502):
            with self.subTest(status=status), self.assertRaisesRegex(
                    AssertionError, "successful platform session check does not qualify"):
                self.fixture.require_project_readback(status, {"error": "fixture"}, "viewer")

    def test_empty_verified_list_is_valid_without_assuming_project_counts(self):
        self.fixture.require_project_readback(200, [], "viewer")

    def test_success_status_with_error_envelope_is_rejected(self):
        with self.assertRaisesRegex(AssertionError, "invalid list"):
            self.fixture.require_project_readback(200, {"error": "fixture"}, "superAdmin")

    def test_error_does_not_reproduce_response_content(self):
        with self.assertRaises(AssertionError) as error:
            self.fixture.require_project_readback(401, {"error": "private-fixture-content"}, "viewer")
        self.assertNotIn("private-fixture-content", str(error.exception))


class NetworkIsolationTests(unittest.TestCase):
    def test_kernel_namespace_has_only_private_loopback_routes(self):
        fd = os.open("/proc/self/ns/net", os.O_RDONLY)
        try:
            result = subprocess.run(["unshare", "-Urn", "--", sys.executable, "-c",
                                     LOAD + f"m.configure_private_loopback({fd}); print('ISOLATION_PASSED')"],
                                    capture_output=True, text=True, timeout=15, pass_fds=(fd,))
        finally:
            os.close(fd)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "ISOLATION_PASSED")

    def test_host_namespace_is_rejected_before_interface_changes(self):
        fd = os.open("/proc/self/ns/net", os.O_RDONLY)
        try:
            result = subprocess.run([sys.executable, "-c", LOAD + f"m.configure_private_loopback({fd})"],
                                    capture_output=True, text=True, timeout=10, pass_fds=(fd,))
        finally:
            os.close(fd)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("AssertionError", result.stderr)

    def test_direct_invocation_without_disposable_authority_is_denied(self):
        result = subprocess.run([sys.executable, str(MODULE), "/nonexistent", "0" * 64],
                                env={"PATH": os.environ["PATH"]},
                                capture_output=True, text=True, timeout=10)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("disposable fixture only", result.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
