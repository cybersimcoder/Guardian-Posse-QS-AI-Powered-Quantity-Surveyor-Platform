#!/usr/bin/env python3
"""Local download fixtures. Never uses a real grant or contacts storage."""
import importlib.util
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import hashlib

spec = importlib.util.spec_from_file_location("fetch_handoff", Path(__file__).with_name("fetch-private-handoff.py"))
fetch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fetch)


class Response(io.BytesIO):
    status = 200


class FetchTests(unittest.TestCase):
    def exercise(self, incoming=b"signed fixture", existing=None):
        admitted = b"signed fixture"
        with tempfile.TemporaryDirectory() as temporary:
            home = Path(temporary)
            if existing is not None:
                (home / fetch.NAME).write_bytes(existing)
            with patch.object(fetch.Path, "home", return_value=home), \
                 patch.object(fetch.sys, "argv", ["helper.py"]), \
                 patch.object(fetch, "SIZE", len(admitted)), \
                 patch.object(fetch, "SHA256", hashlib.sha256(admitted).hexdigest()), \
                 patch.object(fetch.urllib.request, "build_opener") as opener, \
                 patch("sys.stdout", new_callable=io.StringIO):
                opener.return_value.open.return_value = Response(incoming)
                if incoming != admitted or (existing is not None and existing != admitted):
                    with self.assertRaises(RuntimeError):
                        fetch.main()
                    if existing is not None:
                        self.assertEqual((home / fetch.NAME).read_bytes(), existing)
                    else:
                        self.assertFalse((home / fetch.NAME).exists())
                else:
                    fetch.main()
                    self.assertEqual((home / fetch.NAME).read_bytes(), admitted)
                    if existing is not None:
                        opener.return_value.open.assert_not_called()
                self.assertFalse(list(home.glob(".gp-private-download-*")))

    def test_exact_download_is_atomically_published(self):
        self.exercise()

    def test_exact_existing_download_is_reused(self):
        self.exercise(existing=b"signed fixture")

    def test_different_existing_file_is_never_overwritten(self):
        self.exercise(existing=b"preserve this file")

    def test_same_size_corruption_is_not_published(self):
        self.exercise(incoming=b"corruptfixture")

    def test_oversized_download_is_not_published(self):
        self.exercise(incoming=b"too much data" * 20)

    def test_truncated_download_is_not_published(self):
        self.exercise(incoming=b"short")

    def test_redirects_are_rejected(self):
        with self.assertRaisesRegex(RuntimeError, "redirect refused"):
            fetch.NoRedirect().redirect_request(None)


if __name__ == "__main__":
    unittest.main()
