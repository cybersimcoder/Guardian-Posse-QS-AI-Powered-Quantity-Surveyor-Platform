#!/usr/bin/env python3
"""Static frontend comparison fixtures; never load signed application code."""
import importlib.util
import io
import json
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("comparison", HERE / "compare-pilot-auth-frontends.py")
comparison = importlib.util.module_from_spec(spec)
spec.loader.exec_module(comparison)


class StaticComparisonTests(unittest.TestCase):
    def test_static_markers_do_not_claim_signin_or_authorization(self):
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / "fixture.tar.gz"
            payload = (b'"/platform-setup" "/platform-login" "platform/login" '
                       b'"/api/__clerk" "clerk" "const file = require("never-execute")"')
            with tarfile.open(archive_path, "w:gz") as archive:
                info = tarfile.TarInfo("./assets/index.js")
                info.size = len(payload)
                archive.addfile(info, io.BytesIO(payload))
            report = comparison.scan_frontend(archive_path)
        assert report["codeFilesScanned"] == 1
        assert report["staticMarkerPresence"]["localSetupPage"] is True
        assert report["staticMarkerPresence"]["clerkProxyReference"] is True
        assert report["browserSignInQualified"] is False
        assert report["serverSideAuthorizationQualified"] is False

    def test_oversized_code_is_rejected_without_reading(self):
        with tempfile.TemporaryDirectory() as directory:
            archive_path = Path(directory) / "fixture.tar.gz"
            with tarfile.open(archive_path, "w:gz") as archive:
                info = tarfile.TarInfo("./assets/oversized.js")
                info.size = 24 * 1024 * 1024 + 1
                archive.addfile(info, io.BytesIO(b"x" * info.size))
            with self.assertRaisesRegex(RuntimeError, "oversized frontend"):
                comparison.scan_frontend(archive_path)

    def test_exact_signed_candidate_reports_no_mode_selected(self):
        report = comparison.compare()
        self.assertEqual(report["status"], "IDENTITY_PATHS_COMPARED_NOT_QUALIFIED")
        self.assertEqual(set(report["frontends"]), set(comparison.FRONTENDS))
        self.assertTrue(report["frontends"]["guardianposse-grid"]["staticMarkerPresence"]["localSetupPage"])
        self.assertTrue(report["frontends"]["guardianposse-grid"]["staticMarkerPresence"]["clerkReference"])
        self.assertFalse(report["local"]["targetModeSelected"])
        self.assertFalse(report["hosted"]["targetModeSelected"])
        self.assertFalse(report["applicationStarted"])
        self.assertFalse(report["credentialsMoved"])
        self.assertTrue(report["activationBlocked"])

    def test_wrong_candidate_is_rejected_before_static_scan(self):
        with patch.object(comparison, "scan_frontend") as scan:
            with self.assertRaisesRegex(RuntimeError, "retained signed candidate"):
                comparison.compare(release=Path("/tmp/unknown"))
            scan.assert_not_called()


if __name__ == "__main__":
    unittest.main()
