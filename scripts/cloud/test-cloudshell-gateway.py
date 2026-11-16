import importlib.util
from email.message import Message
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location(
    "gateway", Path(__file__).with_name("cloudshell-gateway-template.py"))
gateway = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gateway)


class PolicyTests(unittest.TestCase):
    def headers(self, origin=None):
        message = Message()
        message["Host"] = "untrusted-forwarded-host.example"
        message["Cookie"] = "synthetic-google-transport-cookie"
        message["Authorization"] = "Bearer synthetic-vm-token"
        if origin is not None:
            message["Origin"] = origin
        return message

    def test_exact_preview_normalizes_origin_not_authority(self):
        headers = self.headers(gateway.APPROVED_BROWSER_ORIGIN)
        headers["Sec-Fetch-Site"] = "same-origin"
        result = gateway.api_headers(headers)
        self.assertNotIn("Origin", result)
        self.assertNotIn("Cookie", result)
        self.assertEqual(result["Authorization"], "Bearer synthetic-vm-token")
        self.assertEqual(result["Host"], "127.0.0.1:3100")

    def test_other_origins_are_not_normalized(self):
        for origin in (
            "https://other.cloudshell.dev",
            gateway.APPROVED_BROWSER_ORIGIN + ".attacker.example",
            gateway.APPROVED_BROWSER_ORIGIN + "/",
            gateway.APPROVED_BROWSER_ORIGIN.replace("https:", "http:"),
            "null",
        ):
            self.assertEqual(gateway.api_headers(self.headers(origin))["Origin"], origin)

    def test_duplicate_and_inconsistent_origins_fail(self):
        headers = self.headers(gateway.APPROVED_BROWSER_ORIGIN)
        headers["Origin"] = gateway.APPROVED_BROWSER_ORIGIN
        with self.assertRaises(ValueError):
            gateway.api_headers(headers)
        headers = self.headers(gateway.APPROVED_BROWSER_ORIGIN)
        headers["Sec-Fetch-Site"] = "cross-site"
        with self.assertRaises(ValueError):
            gateway.api_headers(headers)

    def test_transport_cookie_is_not_an_app_credential(self):
        headers = self.headers(gateway.APPROVED_BROWSER_ORIGIN)
        del headers["Authorization"]
        result = gateway.api_headers(headers)
        self.assertNotIn("Cookie", result)
        self.assertNotIn("Authorization", result)

    def test_unadmitted_template_cannot_start(self):
        with self.assertRaises(SystemExit):
            gateway.main()


if __name__ == "__main__":
    unittest.main()
