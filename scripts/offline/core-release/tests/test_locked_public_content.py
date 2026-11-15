import base64
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from review_locked_public_content import source_integrity, verify_archive, scan_archive, registry_url


def archive(name="fixture", version="1.0.0", filename="package/file.txt", body=b"plain fixture"):
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode="w:gz") as tar:
        for path, data in [
            ("package/package.json", json.dumps({"name": name, "version": version}).encode()),
            (filename, body),
        ]:
            row = tarfile.TarInfo(path)
            row.size = len(data)
            tar.addfile(row, io.BytesIO(data))
    return stream.getvalue()


class LockedPublicContentTests(unittest.TestCase):
    def test_exact_source_integrity_not_a_snapshot_membership_guess(self):
        sri = "sha512-" + base64.b64encode(bytes(64)).decode()
        lock = f"lockfileVersion: '9.0'\npackages:\n  'fixture@1.0.0':\n    resolution: {{integrity: {sri}}}\nsnapshots:\n  fixture@2.0.0: {{}}\n"
        self.assertEqual(source_integrity(lock.encode(), "fixture", "1.0.0"), sri)
        with self.assertRaises(ValueError):
            source_integrity(lock.encode(), "fixture", "2.0.0")

    def test_verifies_archive_integrity_and_identity(self):
        raw = archive()
        sri = "sha512-" + base64.b64encode(hashlib.sha512(raw).digest()).decode()
        verify_archive(raw, sri)
        self.assertEqual(scan_archive(raw, "fixture", "1.0.0")["name"], "fixture")
        with self.assertRaises(ValueError):
            verify_archive(raw + b"changed", sri)
        with self.assertRaises(ValueError):
            scan_archive(raw, "other", "1.0.0")

    def test_refuses_traversal_and_non_registry_urls(self):
        with self.assertRaises(ValueError):
            scan_archive(archive(filename="package/../escape"), "fixture", "1.0.0")
        for url in ["http://registry.npmjs.org/pkg", "https://other.invalid/pkg",
                    "https://user@registry.npmjs.org/pkg"]:
            with self.assertRaises(ValueError):
                registry_url(url)

    def test_marker_review_returns_hashes_not_material_or_admission(self):
        # Delimiter-only synthetic fixture; never create private key material.
        raw = archive(body=b"parser marker: " + b"-----BEGIN " + b"PRIVATE KEY-----")
        rows = scan_archive(raw, "fixture", "1.0.0")["markerFiles"]
        self.assertEqual(rows[0]["classification"], "PUBLIC_MARKER_LITERAL")
        self.assertIn("DENIED", rows[0]["deliveryDisposition"])
        self.assertNotIn("parser marker", json.dumps(rows))


if __name__ == "__main__":
    unittest.main()
