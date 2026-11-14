"""Offline synthetic downloads only; never acquire or execute a vendor runtime."""
import ast
import base64
from contextlib import ExitStack
import gzip
import hashlib
import html
import io
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import acquire_mac_node_archive as acquire
import render_mac_node_acquisition as renderer

DATA = b"synthetic archive bytes; not an actual archive"


class Response(io.BytesIO):
    def __init__(self, data=DATA, length=None, url=acquire.URL, status=200, encoding="identity"):
        super().__init__(data)
        self.headers = {"Content-Length": str(len(data)) if length is None else length,
                        "Content-Encoding": encoding}
        self.status, self.url = status, url

    def geturl(self):
        return self.url


class AcquisitionTests(unittest.TestCase):
    def run_download(self, folder, response=None):
        result = {}
        acquire.download(Path(folder), result, fetch=lambda: response or Response())
        return result

    def test_success_rechecks_saved_bytes_and_does_not_extract(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(
                acquire, "EXPECTED", hashlib.sha256(DATA).hexdigest()):
            result = self.run_download(folder)
            self.assertTrue(result["archiveSha256Matched"])
            self.assertTrue(result["savedBytesRechecked"])
            target = Path(folder) / acquire.ARCHIVE
            self.assertEqual(target.read_bytes(), DATA)
            self.assertEqual(stat.S_IMODE(target.stat().st_mode), 0o600)
            self.assertEqual(list(Path(folder).iterdir()), [target])

    def test_wrong_hash_retains_partial_and_never_promotes(self):
        with tempfile.TemporaryDirectory() as folder:
            with self.assertRaisesRegex(acquire.Refusal, "SHA256_MISMATCH"):
                self.run_download(folder)
            self.assertTrue((Path(folder) / (acquire.ARCHIVE+".partial")).exists())
            self.assertFalse((Path(folder) / acquire.ARCHIVE).exists())

    def test_headers_and_origin_refused_before_file_write(self):
        for options in ({"length":""}, {"length":"999999999999"}, {"length":"-1"},
                        {"url":"https://unexpected.invalid/"}, {"status":206}, {"encoding":"gzip"}):
            with self.subTest(options=options), tempfile.TemporaryDirectory() as folder:
                with self.assertRaises(acquire.Refusal):
                    self.run_download(folder, Response(**options))
                self.assertEqual(list(Path(folder).iterdir()), [])

    def test_short_and_overlong_transfer_remain_failures(self):
        for length in (str(len(DATA)+1), str(len(DATA)-1)):
            with tempfile.TemporaryDirectory() as folder:
                with self.assertRaises(acquire.Refusal):
                    self.run_download(folder, Response(length=length))
                self.assertFalse((Path(folder) / acquire.ARCHIVE).exists())

    def test_existing_partial_and_destination_are_never_overwritten(self):
        for filename in (acquire.ARCHIVE, acquire.ARCHIVE+".partial"):
            with tempfile.TemporaryDirectory() as folder, patch.object(
                    acquire, "EXPECTED", hashlib.sha256(DATA).hexdigest()):
                sentinel = Path(folder) / filename
                sentinel.write_bytes(b"KEEP")
                with self.assertRaises((acquire.Refusal, FileExistsError)):
                    self.run_download(folder)
                self.assertEqual(sentinel.read_bytes(), b"KEEP")

    def test_deadline_stops_without_retry(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(
                acquire.time, "monotonic", side_effect=[0, 181]):
            with self.assertRaisesRegex(acquire.Refusal, "DOWNLOAD_DEADLINE"):
                self.run_download(folder)

    def test_redirect_handler_never_follows(self):
        with self.assertRaisesRegex(acquire.Refusal, "REDIRECT_REFUSED"):
            acquire.NoRedirect().redirect_request(None, None, 302, "", {}, "https://other.invalid/")

    def test_https_does_not_inherit_proxies_or_enable_key_logging(self):
        with patch.object(acquire.urllib.request, "build_opener") as opener:
            acquire.open_archive()
            handlers = opener.call_args.args
            self.assertEqual(handlers[0].proxies, {})
            self.assertIsInstance(handlers[1], acquire.NoRedirect)
            self.assertIsNone(handlers[2]._context.keylog_filename)
            self.assertEqual(opener.return_value.open.call_args.kwargs["timeout"], 20)

    def test_home_ancestry_refuses_links_writable_and_unexpected_owner(self):
        from types import SimpleNamespace
        for mode, uid in ((stat.S_IFDIR | 0o775, 123),
                          (stat.S_IFLNK | 0o777, 123),
                          (stat.S_IFDIR | 0o755, 999)):
            with patch.object(Path, "lstat", return_value=SimpleNamespace(st_mode=mode, st_uid=uid)):
                with self.assertRaises(acquire.Refusal):
                    acquire.check_home(Path("/Users/operator"), 123)

    def test_host_refusal_does_not_create_or_download(self):
        with patch.object(acquire.platform, "system", return_value="Linux"), patch.object(
                acquire, "private_stage") as stage, patch.object(acquire, "download") as download:
            out = acquire.inspect()
            self.assertEqual(out["reason"], "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
            self.assertFalse(out["networkRequested"])
            stage.assert_not_called()
            download.assert_not_called()

    def test_receipts_on_success_and_failure_are_private_and_sanitized(self):
        for failure in (False, True):
            with tempfile.TemporaryDirectory() as folder, ExitStack() as stack:
                stage = Path(folder)
                stack.enter_context(patch.object(acquire.platform, "system", return_value="Darwin"))
                stack.enter_context(patch.object(acquire.platform, "machine", return_value="arm64"))
                # Do not alter getuid: receipt ownership must reflect the actual fixture process.
                if os.getuid() == 0:
                    continue
                stack.enter_context(patch.object(acquire, "private_stage", return_value=stage))
                def download(where, result):
                    if failure:
                        raise RuntimeError("PRIVATE_CONNECTION_STRING")
                    result["archiveSha256Matched"] = True
                stack.enter_context(patch.object(acquire, "download", side_effect=download))
                spawn = stack.enter_context(patch.object(subprocess, "Popen", side_effect=AssertionError("NO_EXEC")))
                out = acquire.inspect()
                receipt = stage / "acquisition-receipt.json"
                self.assertEqual(json.loads(receipt.read_text()), out)
                self.assertEqual(stat.S_IMODE(receipt.stat().st_mode), 0o600)
                self.assertNotIn("PRIVATE_CONNECTION_STRING", json.dumps(out))
                self.assertFalse(out["publisherSignatureReverifiedOnMac"])
                self.assertFalse(out["archiveExtracted"])
                self.assertFalse(out["nodeExecuted"])
                spawn.assert_not_called()

    def test_expected_digest_matches_retained_signature_verified_manifest(self):
        root = Path(__file__).resolve().parents[4]
        path = root / "generated-artifacts/mac-app-review/node-v22.23.5-source-evidence/verified-SHASUMS256.txt"
        # Evidence is deliberately excluded from source exports. Native release review
        # must retain it separately; source-only CI checks the independently pinned literal.
        if path.exists():
            entries = [line.split()[0] for line in path.read_text().splitlines()
                       if line.endswith("  "+acquire.ARCHIVE)]
            self.assertEqual(entries, [acquire.EXPECTED])
        self.assertEqual(acquire.EXPECTED, "e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d")

    def test_delivered_payload_command_and_host_refusal(self):
        document = renderer.render()
        command = html.unescape(re.search(r"<textarea[^>]*>(.*?)</textarea>", document, re.S)[1])
        expected, pin = renderer.build()
        self.assertEqual(command, expected)
        self.assertEqual(document.count("<button "), 1)
        self.assertIn(hashlib.sha256(command.encode()).hexdigest(), document)
        body = command.split("\n", 1)[1].rsplit("\n"+renderer.MARKER, 1)[0]
        tree = ast.parse(body)
        literal = next(n.args[0] for n in ast.walk(tree) if isinstance(n, ast.Call)
                       and isinstance(n.func, ast.Attribute) and n.func.attr == "b64decode")
        packed = base64.b64decode(ast.literal_eval(literal), validate=True)
        self.assertEqual(hashlib.sha256(packed).hexdigest(), pin)
        source = gzip.decompress(packed)
        self.assertEqual(source, (renderer.HERE/"acquire_mac_node_archive.py").read_bytes())
        for forbidden in ("import subprocess", "import tarfile", "import zipfile", "os.system", "chmod("):
            self.assertNotIn(forbidden, source.decode())
        if sys.platform == "linux":
            run = subprocess.run([sys.executable, "-I", "-B", "-"], input=body,
                                 capture_output=True, text=True, check=True, timeout=10)
            lines = run.stdout.splitlines()
            self.assertEqual(lines[0], renderer.MARKER+"_BEGIN")
            result = json.loads(lines[1])
            self.assertEqual(result["reason"], "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
            self.assertFalse(result["networkRequested"])
            self.assertEqual(lines[-1], renderer.MARKER+"_END")


if __name__ == "__main__":
    unittest.main()
