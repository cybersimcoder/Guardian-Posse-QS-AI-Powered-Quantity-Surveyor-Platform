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

    def transported(self, origin=True):
        headers = self.headers(gateway.APPROVED_BROWSER_ORIGIN if origin else None)
        del headers["Authorization"]
        headers[gateway.APP_AUTH_HEADER] = "Bearer synthetic-vm-token"
        headers["Sec-Fetch-Site"] = "same-origin"
        headers["Referer"] = gateway.APPROVED_BROWSER_ORIGIN + "/"
        return headers

    def test_application_transport_restores_api_authorization_only(self):
        for origin in (True, False):
            result = gateway.api_headers(self.transported(origin))
            self.assertEqual(result["Authorization"], "Bearer synthetic-vm-token")
            self.assertNotIn(gateway.APP_AUTH_HEADER, result)
            self.assertNotIn("Cookie", result)

    def test_application_transport_rejects_ambiguous_or_unapproved_requests(self):
        for name, value in (
            ("Authorization", "Bearer conflicting-token"),
            ("Origin", "https://attacker.example"),
            ("Sec-Fetch-Site", "cross-site"),
            (gateway.APP_AUTH_HEADER, "Bearer second-token"),
        ):
            headers = self.transported()
            headers[name] = value
            with self.subTest(name=name), self.assertRaises(ValueError):
                gateway.api_headers(headers)
        headers = self.transported(False)
        del headers["Referer"]
        with self.assertRaises(ValueError):
            gateway.api_headers(headers)

    def test_application_transport_rejects_invalid_and_oversized_values(self):
        for value in ("Basic invalid", "Bearer a b", "Bearer " + "x" * 16385):
            headers = self.transported()
            del headers[gateway.APP_AUTH_HEADER]
            headers[gateway.APP_AUTH_HEADER] = value
            with self.assertRaises(ValueError):
                gateway.api_headers(headers)

    def test_signed_transport_runs_before_application_modules(self):
        raw = b'<!doctype html><html><head><script type="module" src="/app.js"></script></head></html>'
        result = gateway.browser_html(raw)
        self.assertLess(result.index(b"X-GP-Application-Authorization"),
                        result.index(b'type="module"'))
        self.assertIn(gateway.APPROVED_BROWSER_ORIGIN.encode(), result)
        self.assertNotIn(b"__GP_APPROVED_BROWSER_ORIGIN__", result)
        with self.assertRaises(ValueError):
            gateway.browser_html(b"<html>no head</html>")


if __name__ == "__main__":
    unittest.main()
