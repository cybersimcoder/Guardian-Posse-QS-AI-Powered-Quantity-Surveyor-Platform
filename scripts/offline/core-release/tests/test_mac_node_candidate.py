"""Synthetic byte fixtures only. No native Node or system tools are executed."""
import ast
import base64
from contextlib import ExitStack
import gzip
import hashlib
import html
import json
import os
from pathlib import Path
import re
import stat
import struct
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import inspect_mac_node_candidate as inspector
import render_mac_node_candidate as renderer


def image(commands=b"", count=0):
    return struct.pack("<8I", 0xFEEDFACF, 0x0100000C, 0, 2,
                       count, len(commands), 0, 0) + commands


def dylib(name):
    value = name + b"\0"
    size = (24 + len(value) + 7) // 8 * 8
    return struct.pack("<6I", 0xC, size, 24, 0, 0, 0) + value.ljust(size - 24, b"\0")


class CandidateTests(unittest.TestCase):
    def test_native_header_and_declared_library_only(self):
        data = image(dylib(b"/opt/homebrew/opt/icu4c/lib/libicu.dylib"), 1)
        out = inspector.macho(data, len(data))
        self.assertEqual(out["headerKind"], "THIN_ARM64_MACH_O")
        self.assertEqual(len(out["declaredLibraryReferences"]), 1)
        self.assertFalse(out["signatureVerified"])
        self.assertFalse(out["libraryTargetsRead"])

    def test_other_header_does_not_claim_native(self):
        data = struct.pack("<8I", 0xFEEDFACF, 0x01000007, 0, 2, 0, 0, 0, 0)
        self.assertFalse(inspector.macho(data, len(data))["loadCommandsParsed"])

    def test_malformed_command_and_string_bounds(self):
        cases = [image(struct.pack("<II", 0xC, 0), 1),
                 image(struct.pack("<II", 0xC, 400), 1),
                 image(struct.pack("<6I", 0xC, 24, 500, 0, 0, 0), 1),
                 image(struct.pack("<6I", 0xC, 32, 24, 0, 0, 0) + b"x"*8, 1),
                 image(b"\0"*8, 0)]
        for value in cases:
            with self.subTest(value=value):
                with self.assertRaises(inspector.Refusal):
                    inspector.macho(value, len(value))

    def test_command_count_bound(self):
        value = bytearray(image())
        struct.pack_into("<I", value, 16, 4097)
        with self.assertRaisesRegex(inspector.Refusal, "COMMAND_BOUND"):
            inspector.macho(bytes(value), len(value))

    def test_signature_presence_is_not_verification(self):
        data = image(struct.pack("<4I", 0x1D, 16, 0, 0), 1)
        result = inspector.macho(data, len(data))
        self.assertEqual(result["codeSignatureCommandCount"], 1)
        self.assertFalse(result["signatureVerified"])
        data = image(struct.pack("<4I", 0x1D, 16, 1000, 20), 1)
        with self.assertRaises(inspector.Refusal):
            inspector.macho(data, len(data))

    def test_private_and_nonstandard_references_withheld(self):
        for name in (b"/Users/private/SECRET", b"/opt/homebrew/../SECRET", b"\xff"):
            self.assertEqual(inspector.safe_reference(name), "WITHHELD_NONSTANDARD_REFERENCE")

    def test_exact_scope_checked_before_metadata(self):
        with patch.object(Path, "lstat") as probe:
            with self.assertRaisesRegex(inspector.Refusal, "OUTSIDE_EXACT_SCOPE"):
                inspector.read_exact_candidate(Path("/private/no"), 100, 123, time.monotonic()+30)
            probe.assert_not_called()

    def test_known_writable_cellar_is_reported_not_repaired(self):
        from types import SimpleNamespace
        def info(p):
            mode = stat.S_IFREG | 0o555 if p == inspector.NODE else stat.S_IFDIR | (
                0o775 if str(p) == "/opt/homebrew/Cellar" else 0o755)
            return SimpleNamespace(st_dev=1, st_ino=1, st_size=32, st_mtime_ns=0,
                                   st_ctime_ns=0, st_mode=mode, st_uid=123,
                                   st_gid=123, st_nlink=1)
        with patch.object(Path, "lstat", info):
            rows, _ = inspector.ancestry(inspector.NODE, 123)
            self.assertEqual(sum(r["groupOrWorldWritable"] for r in rows), 1)
        for bad_mode in (stat.S_IFLNK | 0o777, stat.S_IFDIR | 0o777):
            def bad(p):
                value = info(p)
                if str(p) == "/opt/homebrew/Cellar":
                    value.st_mode = bad_mode
                return value
            with patch.object(Path, "lstat", bad):
                with self.assertRaises(inspector.Refusal):
                    inspector.ancestry(inspector.NODE, 123)

    def test_real_fixture_hash_size_deadline_and_hardlink_refusals(self):
        with tempfile.TemporaryDirectory() as folder:
            node = Path(folder) / "node"
            node.write_bytes(image())
            observed = {node: inspector.identity(node.lstat())}
            with patch.object(inspector, "NODE", node), patch.object(
                    inspector, "ancestry", return_value=([], observed)):
                raw, report, _ = inspector.read_exact_candidate(node, 100, os.getuid(), time.monotonic()+30)
                self.assertEqual(report["sha256"], hashlib.sha256(raw).hexdigest())
                for limit, deadline in ((1, time.monotonic()+30), (100, 0)):
                    with self.assertRaises(inspector.Refusal):
                        inspector.read_exact_candidate(node, limit, os.getuid(), deadline)
                os.link(node, Path(folder) / "alias")
                observed[node] = inspector.identity(node.lstat())
                with self.assertRaises(inspector.Refusal):
                    inspector.read_exact_candidate(node, 100, os.getuid(), time.monotonic()+30)

    def test_full_inspection_sanitizes_receipt_and_never_executes(self):
        binary = image()
        snapshots = {inspector.NODE: (1,)}
        def read(path, *args):
            raw = binary if path == inspector.NODE else json.dumps({
                "poured_from_bottle": True, "built_as_bottle": "SECRET",
                "secret": "NEVER_RETURN"}).encode()
            return raw, {"bytesRead": len(raw), "sha256": hashlib.sha256(raw).hexdigest(),
                         "ancestry": []}, snapshots
        with ExitStack() as stack:
            stack.enter_context(patch.object(inspector.platform, "system", return_value="Darwin"))
            stack.enter_context(patch.object(inspector.platform, "machine", return_value="arm64"))
            stack.enter_context(patch.object(os, "getuid", return_value=123))
            stack.enter_context(patch.object(inspector, "read_exact_candidate", side_effect=read))
            ancestry = stack.enter_context(patch.object(inspector, "ancestry", return_value=([], snapshots)))
            spawn = stack.enter_context(patch.object(subprocess, "Popen", side_effect=AssertionError("EXEC")))
            out = inspector.inspect()
            self.assertEqual(out["status"], "CANDIDATE_BYTES_OBSERVED_NOT_QUALIFIED")
            self.assertNotIn("SECRET", json.dumps(out))
            self.assertNotIn("NEVER_RETURN", json.dumps(out))
            self.assertFalse(out["candidateApproved"])
            spawn.assert_not_called()
            ancestry.return_value = ([], {})
            self.assertEqual(inspector.inspect()["reason"], "BINARY_ANCESTRY_CHANGED")

    def test_host_refusal_is_sanitized(self):
        with patch.object(inspector.platform, "system", return_value="Linux"):
            result = inspector.inspect()
            self.assertEqual(result["phase"], "HOST")
            self.assertFalse(result["nodeExecuted"])

    def test_delivered_command_payload_pins_and_python_syntax(self):
        document = renderer.render()
        command = html.unescape(re.search(r"<textarea[^>]*>(.*?)</textarea>", document, re.S)[1])
        expected, pin = renderer.build()
        self.assertEqual(command, expected)
        self.assertIn(hashlib.sha256(command.encode()).hexdigest(), document)
        body = command.split("\n", 1)[1].rsplit("\n"+renderer.MARKER, 1)[0]
        tree = ast.parse(body)
        payload = next(n.args[0] for n in ast.walk(tree) if isinstance(n, ast.Call)
                       and isinstance(n.func, ast.Attribute) and n.func.attr == "b64decode")
        packed = base64.b64decode(ast.literal_eval(payload), validate=True)
        self.assertEqual(hashlib.sha256(packed).hexdigest(), pin)
        self.assertEqual(gzip.decompress(packed), (renderer.HERE / "inspect_mac_node_candidate.py").read_bytes())
        self.assertEqual(document.count("<button "), 1)
        self.assertNotIn("subprocess", gzip.decompress(packed).decode())


if __name__ == "__main__":
    unittest.main()
