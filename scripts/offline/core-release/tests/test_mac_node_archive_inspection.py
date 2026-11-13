"""Synthetic tar/gzip tests only; no vendor archive, native runtime or network."""
import ast
import base64
import gzip
import hashlib
import html
import io
import json
from contextlib import redirect_stdout
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import tarfile
import tempfile
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import inspect_mac_node_archive as inspect
import render_mac_node_archive_inspection as renderer

NODE = struct.pack("<8I", 0xFEEDFACF, 0x0100000C, 0, 2, 0, 0, 0, 0)


def archive_bytes(extra=(), node=NODE, fmt=tarfile.USTAR_FORMAT):
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode="w", format=fmt) as archive:
        root = tarfile.TarInfo(inspect.ROOT)
        root.type = tarfile.DIRTYPE
        archive.addfile(root)
        info = tarfile.TarInfo(inspect.ROOT + "/bin/node")
        info.size, info.mode = len(node), 0o755
        archive.addfile(info, io.BytesIO(node))
        for member, data in extra:
            archive.addfile(member, io.BytesIO(data))
    return stream.getvalue()


def entry(name, kind=tarfile.REGTYPE, data=b"", target=""):
    value = tarfile.TarInfo(name)
    value.type, value.size, value.linkname = kind, len(data), target
    return value, data


class ArchiveTests(unittest.TestCase):
    def scan(self, raw):
        return inspect.scan_tar(io.BytesIO(raw), time.monotonic()+30)

    def test_regular_node_inspected_in_memory_without_execution(self):
        with patch.object(tarfile.TarFile, "extract", side_effect=AssertionError("WRITE")), patch.object(
                tarfile.TarFile, "extractall", side_effect=AssertionError("WRITE")), patch.object(
                subprocess, "Popen", side_effect=AssertionError("EXEC")):
            out = self.scan(archive_bytes())
        self.assertEqual(out["node"]["sha256"], hashlib.sha256(NODE).hexdigest())
        self.assertEqual(out["node"]["machO"]["headerKind"], "THIN_ARM64_MACH_O")
        self.assertEqual(out["entryCount"], 2)
        self.assertEqual(out["headerCount"], 2)
        self.assertEqual(out["ordinaryHeaderCount"], 2)
        self.assertEqual(out["metadataHeaderCount"], 0)
        self.assertTrue(out["headerCounterInvariantPassed"])
        self.assertFalse(out["linkGraphResolved"])

    def test_no_tarfile_iteration_or_subclass_callback_is_used(self):
        raw = archive_bytes()
        with patch.object(tarfile, "open", side_effect=AssertionError("NO_DELEGATION")), patch.object(
                tarfile.TarInfo, "fromtarfile", side_effect=AssertionError("NO_CALLBACK")):
            out = self.scan(raw)
        self.assertEqual(out["headerGuardImplementation"], "EXPLICIT_512_BYTE_STREAM_LOOP")
        self.assertEqual(out["headerCount"], out["entryCount"])

    def test_zero_and_inconsistent_guard_counters_refused(self):
        for counters in ({"headers": 0, "ordinary": 2, "metadata": 0},
                         {"headers": 2, "ordinary": 0, "metadata": 0},
                         {"headers": 2, "ordinary": 2, "metadata": 1}):
            with self.assertRaisesRegex(inspect.Refusal, "COUNTER_INCONSISTENCY"):
                inspect.validate_counters(counters, 2)
        original = inspect.explicit_members
        def bypassed(source, counters):
            yield from original(source, counters)
            counters["headers"] = 0
        with patch.object(inspect, "explicit_members", side_effect=bypassed):
            with self.assertRaisesRegex(inspect.Refusal, "COUNTER_INCONSISTENCY"):
                self.scan(archive_bytes())

    def test_guard_selftest_failure_stops_before_opening_saved_archive(self):
        with patch.object(inspect.platform, "system", return_value="Darwin"), patch.object(
                inspect.platform, "machine", return_value="arm64"), patch.object(
                os, "getuid", return_value=123), patch.object(inspect, "guard_selftest",
                side_effect=inspect.Refusal("HEADER_GUARD_SELFTEST_FAILED")), patch.object(os, "open") as opened:
            result = inspect.inspect()
        opened.assert_not_called()
        self.assertEqual(result["phase"], "IN_MEMORY_HEADER_GUARD_SELFTEST")
        self.assertFalse(result["headerGuardSelfTestPassed"])
        self.assertEqual(result["status"], "STOPPED_NODE_ARCHIVE_INSPECTION")

    def test_traversal_absolute_and_outside_paths_refused(self):
        for name in ("/private/secret", "../secret", inspect.ROOT+"/../secret",
                     inspect.ROOT+"//x", "other-root/x", inspect.ROOT+"/a/./x"):
            with self.subTest(name=name), self.assertRaises(inspect.Refusal):
                self.scan(archive_bytes([entry(name)]))

    def test_duplicate_and_case_colliding_paths_refused(self):
        for name in (inspect.ROOT+"/bin/node", inspect.ROOT+"/bin/Node"):
            with self.assertRaisesRegex(inspect.Refusal, "DUPLICATE_OR_CASE"):
                self.scan(archive_bytes([entry(name)]))

    def test_device_fifo_sparse_and_privileged_entries_refused(self):
        for kind in (tarfile.CHRTYPE, tarfile.FIFOTYPE, tarfile.GNUTYPE_SPARSE):
            with self.assertRaises(inspect.Refusal):
                self.scan(archive_bytes([entry(inspect.ROOT+"/device", kind)]))
        member, data = entry(inspect.ROOT+"/privileged")
        member.mode = 0o4755
        with self.assertRaisesRegex(inspect.Refusal, "PRIVILEGED"):
            self.scan(archive_bytes([(member, data)]))

    def test_internal_symlink_observed_but_escaping_link_refused(self):
        out = self.scan(archive_bytes([entry(inspect.ROOT+"/bin/alias",
                                           tarfile.SYMTYPE, target="node")]))
        self.assertEqual(out["linkSample"][0]["lexicalTarget"], inspect.ROOT+"/bin/node")
        for target in ("/opt/homebrew/bin/node", "../../../outside"):
            with self.assertRaises(inspect.Refusal):
                self.scan(archive_bytes([entry(inspect.ROOT+"/bin/alias",
                                              tarfile.SYMTYPE, target=target)]))

    def test_parent_file_conflict_and_nonzero_trailer_refused(self):
        with self.assertRaisesRegex(inspect.Refusal, "PARENT_TYPE"):
            self.scan(archive_bytes([entry(inspect.ROOT+"/bin")]))
        with self.assertRaisesRegex(inspect.Refusal, "NONZERO_DATA"):
            self.scan(archive_bytes()+b"NONZERO")

    def test_header_member_and_expanded_bounds(self):
        for setting, value in (("MAX_HEADERS", 1), ("MAX_MEMBER", 1), ("MAX_EXPANDED", 100)):
            with patch.object(inspect, setting, value), self.assertRaises(inspect.Refusal):
                self.scan(archive_bytes())

    def test_pax_and_gnu_long_names_work_with_bounded_metadata(self):
        name = inspect.ROOT+"/include/"+("a"*110)+".h"
        for fmt in (tarfile.PAX_FORMAT, tarfile.GNU_FORMAT):
            raw = archive_bytes([entry(name)], fmt=fmt)
            observed = self.scan(raw)
            self.assertEqual(observed["entryCount"], 3)
            self.assertEqual(observed["metadataHeaderCount"], 1)
            self.assertEqual(observed["headerCount"], 4)
            with patch.object(inspect, "MAX_METADATA", 8), self.assertRaises(inspect.Refusal):
                self.scan(raw)

    def test_oversized_metadata_refused_before_its_body_is_read(self):
        name = inspect.ROOT+"/include/"+("a"*110)+".h"
        raw = archive_bytes([entry(name)], fmt=tarfile.PAX_FORMAT)
        source = io.BytesIO(raw)
        # root(512), node header(512), node body with padding(512), metadata header(512)
        with patch.object(inspect, "MAX_METADATA", 8):
            with self.assertRaisesRegex(inspect.Refusal, "METADATA_SIZE_BOUND"):
                inspect.scan_tar(source, time.monotonic()+30)
        self.assertEqual(source.tell(), 2048)

    def test_malformed_pax_and_truncated_tar_end_refused(self):
        for data in (b"999 path=a\n", b"0 x=\n", b"12 path=a", b"not-pax"):
            with self.assertRaises(inspect.Refusal):
                inspect.pax_values(data)
        raw = archive_bytes()
        # Only one zero end block after the ordinary members.
        with self.assertRaisesRegex(inspect.Refusal, "TRUNCATED_TAR_STREAM"):
            self.scan(raw[:2048])

    def test_damaged_gzip_and_concatenated_nonzero_members_refused(self):
        packed = gzip.compress(archive_bytes())
        damaged = bytearray(packed)
        damaged[-8] ^= 1
        for data in (packed[:-4], bytes(damaged), packed+gzip.compress(b"NONZERO")):
            with gzip.GzipFile(fileobj=io.BytesIO(data)) as decoded:
                with self.assertRaises((inspect.Refusal, OSError, EOFError)):
                    inspect.scan_tar(decoded, time.monotonic()+30)

    def test_pax_sparse_and_overridden_unsafe_name_refused(self):
        for key, value in (("GNU.sparse.name", "bad"), ("path", "../bad")):
            member, data = entry(inspect.ROOT+"/include/x")
            member.pax_headers = {key: value}
            with self.assertRaises((inspect.Refusal, tarfile.TarError, ValueError)):
                self.scan(archive_bytes([(member, data)], fmt=tarfile.PAX_FORMAT))

    def test_deadline_and_unbounded_reads_refused(self):
        with self.assertRaisesRegex(inspect.Refusal, "DEADLINE"):
            inspect.scan_tar(io.BytesIO(archive_bytes()), 0)
        reader = inspect.LimitedReader(io.BytesIO(b"x"), time.monotonic()+30)
        with self.assertRaises(inspect.Refusal):
            reader.read()

    def test_gzip_scanned_and_bad_compressed_hash_refused(self):
        raw = archive_bytes()
        packed = gzip.compress(raw)
        with gzip.GzipFile(fileobj=io.BytesIO(packed)) as decoded:
            self.assertEqual(inspect.scan_tar(decoded, time.monotonic()+30)["node"]["size"], len(NODE))
        with patch.object(inspect, "EXPECTED_SIZE", len(packed)), patch.object(
                inspect, "EXPECTED", hashlib.sha256(packed).hexdigest()):
            self.assertEqual(inspect.hash_stream(io.BytesIO(packed), time.monotonic()+30),
                             hashlib.sha256(packed).hexdigest())
            with self.assertRaises(inspect.Refusal):
                inspect.hash_stream(io.BytesIO(packed[:-1]), time.monotonic()+30)

    def test_host_refusal_never_opens_archive(self):
        with patch.object(inspect.platform, "system", return_value="Linux"), patch.object(os, "open") as probe:
            result = inspect.inspect()
            probe.assert_not_called()
        self.assertFalse(result["filesExtractedToDisk"])
        self.assertEqual(result["reason"], "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")

    def test_full_saved_archive_inspection_and_final_hash_recheck(self):
        packed = gzip.compress(archive_bytes())
        with tempfile.TemporaryDirectory() as folder:
            home = Path(folder)
            stage = home / inspect.DIRECTORY
            stage.mkdir()
            target = stage / inspect.FILENAME
            target.write_bytes(packed)
            def metadata(path, uid):
                self.assertEqual(path, target)
                return {path: inspect.identity(path.stat())}
            with patch.object(inspect.platform, "system", return_value="Darwin"), patch.object(
                    inspect.platform, "machine", return_value="arm64"), patch.object(
                    os, "getuid", return_value=123), patch.object(Path, "home", return_value=home), patch.object(
                    inspect, "EXPECTED_SIZE", len(packed)), patch.object(
                    inspect, "EXPECTED", hashlib.sha256(packed).hexdigest()), patch.object(
                    inspect, "archive_metadata", side_effect=metadata):
                result = inspect.inspect()
                self.assertEqual(result["status"], "ARCHIVE_INSPECTED_IN_MEMORY_NOT_EXECUTION_QUALIFIED")
                self.assertFalse(result["candidateApprovedForExecution"])
                self.assertFalse(result["filesExtractedToDisk"])
                self.assertFalse(result["networkRequested"])
                self.assertEqual(list(stage.iterdir()), [target])
                original_scan = inspect.scan_tar
                def changed(source, deadline):
                    value = original_scan(source, deadline)
                    changed_data = bytearray(packed)
                    changed_data[-1] ^= 1
                    target.write_bytes(changed_data)
                    return value
                with patch.object(inspect, "scan_tar", side_effect=changed):
                    result = inspect.inspect()
                self.assertEqual(result["status"], "STOPPED_NODE_ARCHIVE_INSPECTION")
                self.assertEqual(result["reason"], "ARCHIVE_HASH_OR_SIZE_MISMATCH")

    def test_delivered_command_payload_and_non_mac_host_refusal(self):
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
        sources = json.loads(gzip.decompress(packed))
        for name in renderer.MODULES:
            self.assertEqual(sources[name], (renderer.HERE/(name+".py")).read_text())
        if sys.platform == "linux":
            run = subprocess.run([sys.executable, "-I", "-B", "-"], input=body,
                                 text=True, capture_output=True, check=True, timeout=10)
            lines = run.stdout.splitlines()
            self.assertEqual(lines[0], renderer.MARKER+"_BEGIN")
            self.assertEqual(lines[-1], renderer.MARKER+"_END")
            self.assertEqual(json.loads(lines[1])["reason"], "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")

    def test_exact_embedded_command_reaches_success_with_mocked_native_inputs(self):
        command, _ = renderer.build()
        body = command.split("\n", 1)[1].rsplit("\n"+renderer.MARKER, 1)[0]
        packed = gzip.compress(archive_bytes())
        previous_profile = sys.getprofile()
        previous_modules = {name: sys.modules.get(name) for name in renderer.MODULES}
        with tempfile.TemporaryDirectory() as folder:
            home = Path(folder)
            stage = home / inspect.DIRECTORY
            stage.mkdir()
            target = stage / inspect.FILENAME
            target.write_bytes(packed)
            # Keep the delivered command and embedded sources byte-for-byte intact.
            # Mock only target OS lookup, fixture pin/size and filesystem ancestry.
            def fixture_inputs(frame, event, arg):
                if (event == "call" and frame.f_code.co_name == "inspect" and
                        frame.f_code.co_filename == "<embedded-inspect_mac_node_archive>"):
                    scope = frame.f_globals
                    scope["EXPECTED_SIZE"] = len(packed)
                    scope["EXPECTED"] = hashlib.sha256(packed).hexdigest()
                    scope["archive_metadata"] = lambda path, uid: {
                        path: inspect.identity(path.stat())}
            output = io.StringIO()
            try:
                with patch.object(inspect.platform, "system", return_value="Darwin"), patch.object(
                        inspect.platform, "machine", return_value="arm64"), patch.object(
                        os, "getuid", return_value=123), patch.object(
                        os.path, "expanduser", return_value=str(home)), patch.object(
                        tarfile, "open", side_effect=AssertionError("NO_TARFILE_ITERATION")), patch.object(
                        subprocess, "Popen", side_effect=AssertionError("NO_EXEC")), redirect_stdout(output):
                    sys.setprofile(fixture_inputs)
                    exec(compile(body, "<exact-delivered-command>", "exec"), {})
            finally:
                sys.setprofile(previous_profile)
                for name, module in previous_modules.items():
                    if module is None:
                        sys.modules.pop(name, None)
                    else:
                        sys.modules[name] = module
            self.assertEqual(list(stage.iterdir()), [target])
        lines = output.getvalue().splitlines()
        self.assertEqual(lines[0], renderer.MARKER+"_BEGIN")
        self.assertEqual(lines[-1], renderer.MARKER+"_END")
        result = json.loads(lines[1])
        self.assertEqual(result["status"], "ARCHIVE_INSPECTED_IN_MEMORY_NOT_EXECUTION_QUALIFIED")
        self.assertEqual(result["schema"], "gp.mac-hub.node-archive-inspection.v2")
        self.assertTrue(result["headerGuardSelfTestPassed"])
        self.assertTrue(result["archive"]["headerCounterInvariantPassed"])
        self.assertEqual(result["archive"]["headerCount"], 2)
        self.assertEqual(result["archive"]["ordinaryHeaderCount"], 2)
        self.assertFalse(result["filesExtractedToDisk"])
        self.assertFalse(result["nodeExecuted"])


if __name__ == "__main__":
    unittest.main()
