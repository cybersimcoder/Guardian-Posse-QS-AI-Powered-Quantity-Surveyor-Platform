"""Synthetic filesystem/native-host fixtures; never run a discovered executable."""
from contextlib import ExitStack
import errno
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
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import review_mac_node_prerequisites as review
import render_mac_node_prerequisites as renderer

NODE = "/opt/homebrew/Cellar/node/26.10.0/bin/node"
SECOND = "/usr/local/bin/node"
ARM_HEADER = struct.pack("<II", 0xFEEDFACF, 0x0100000C)


class SyntheticFiles:
    def __init__(self):
        self.rows, self.links, self.opens, self.reads, self.lookups = {}, {}, [], [], []
        for path in ("/", "/opt", "/opt/homebrew", "/opt/homebrew/bin", "/opt/homebrew/Cellar",
                     "/opt/homebrew/Cellar/node", "/opt/homebrew/Cellar/node/26.10.0",
                     "/opt/homebrew/Cellar/node/26.10.0/bin", "/usr", "/usr/local", "/usr/local/bin"):
            self.add(path, stat.S_IFDIR | 0o755)
        self.add(NODE, stat.S_IFREG | 0o755)
        self.add(review.CANDIDATES[0], stat.S_IFLNK | 0o777)
        self.links[review.CANDIDATES[0]] = "../Cellar/node/26.10.0/bin/node"
        self.header = ARM_HEADER

    def add(self, path, mode, uid=1234):
        self.rows[path] = SimpleNamespace(st_mode=mode, st_uid=uid, st_nlink=1,
            st_dev=1, st_ino=len(self.rows) + 1, st_size=8, st_mtime_ns=0)

    def lstat(self, path):
        self.lookups.append(str(path))
        if str(path) not in self.rows:
            raise FileNotFoundError(errno.ENOENT, "SENSITIVE_MESSAGE_NEVER_RETURN")
        return self.rows[str(path)]

    def open(self, path, flags):
        assert not flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND)
        assert flags & os.O_NOFOLLOW and flags & os.O_NONBLOCK
        self.opens.append(str(path))
        return 97

    def read(self, fd, count):
        assert fd == 97 and count == 8
        self.reads.append(count)
        return self.header

    def inspect(self):
        with ExitStack() as stack:
            stack.enter_context(patch.object(review.platform, "system", return_value="Darwin"))
            stack.enter_context(patch.object(review.platform, "machine", return_value="arm64"))
            stack.enter_context(patch.object(os, "getuid", return_value=1234))
            stack.enter_context(patch.object(Path, "lstat", lambda path: self.lstat(path)))
            stack.enter_context(patch.object(os, "readlink", lambda path: self.links[str(path)]))
            stack.enter_context(patch.object(os, "access", return_value=True))
            stack.enter_context(patch.object(os, "open", self.open))
            stack.enter_context(patch.object(os, "fstat", lambda fd: self.rows[self.opens[-1]]))
            stack.enter_context(patch.object(os, "read", self.read))
            stack.enter_context(patch.object(os, "close"))
            stack.enter_context(patch.object(subprocess, "Popen", side_effect=AssertionError("NO_SUBPROCESS")))
            stack.enter_context(patch.object(os, "system", side_effect=AssertionError("NO_SHELL")))
            return review.inspect()


class PrerequisiteTests(unittest.TestCase):
    def test_native_header_observation_never_launches_node_or_reads_more_than_eight_bytes(self):
        fs = SyntheticFiles()
        report = fs.inspect()
        self.assertEqual(report["status"], "NODE_PREREQUISITES_OBSERVED_NOT_EXECUTED")
        self.assertTrue(report["selectedMetadataAndHeaderCompatible"])
        self.assertEqual(report["firstPresentLocation"], review.CANDIDATES[0])
        self.assertEqual(fs.reads, [8])
        self.assertEqual(fs.opens, [NODE])
        self.assertFalse(report["nodeExecuted"])
        self.assertFalse(report["parserExecuted"])
        self.assertFalse(report["retainedBuildRead"])
        self.assertFalse(report["originalFailureExplained"])
        self.assertFalse(report["releaseReady"])
        self.assertNotIn("SENSITIVE_MESSAGE", json.dumps(report))

    def test_missing_and_dangling_locations_do_not_trigger_search_or_install(self):
        fs = SyntheticFiles()
        del fs.rows[NODE]
        report = fs.inspect()
        self.assertEqual(report["selectorPrediction"], "NEITHER_STANDARD_TARGET_PRESENT")
        self.assertEqual(fs.opens, [])
        self.assertTrue(all(review.allowed(Path(path)) for path in fs.lookups))

    def test_outside_link_is_withheld_before_outside_metadata_or_header_read(self):
        fs = SyntheticFiles()
        fs.links[review.CANDIDATES[0]] = "/Users/PRIVATE_PERSON/.ssh/PRIVATE_FILE"
        report = fs.inspect()
        self.assertIsNone(report["selectedMetadataAndHeaderCompatible"])
        self.assertEqual(report["selectorPrediction"], "UNKNOWN_FIRST_LOCATION_OBSERVATION_INCOMPLETE")
        self.assertNotIn("PRIVATE_PERSON", json.dumps(report))
        self.assertFalse(any(path.startswith("/Users") for path in fs.lookups))
        self.assertEqual(fs.opens, [])

    def test_unsafe_first_target_does_not_predict_fallthrough_to_second(self):
        fs = SyntheticFiles()
        fs.rows[NODE].st_mode |= 0o020
        fs.add(SECOND, stat.S_IFREG | 0o755)
        report = fs.inspect()
        self.assertFalse(report["selectedMetadataAndHeaderCompatible"])
        self.assertTrue(report["locations"][1]["metadataAndHeaderCompatibleWithSelector"])
        self.assertEqual(fs.opens, [SECOND])

    def test_unsafe_ancestor_or_owner_is_reported_without_reading_header(self):
        for kind in ("ancestor", "owner", "directory"):
            fs = SyntheticFiles()
            if kind == "ancestor":
                fs.rows["/opt/homebrew/Cellar"].st_mode |= 0o002
            elif kind == "owner":
                fs.rows[NODE].st_uid = 7777
            else:
                fs.rows[NODE].st_mode = stat.S_IFDIR | 0o755
            with self.subTest(kind=kind):
                report = fs.inspect()
                self.assertFalse(report["selectedMetadataAndHeaderCompatible"])
                self.assertEqual(fs.opens, [])

    def test_headers_are_classified_not_echoed_and_hardlinks_remain_explicit(self):
        for header, kind in ((b"\xca\xfe\xba\xbe0000", "FAT_OR_UNIVERSAL_MACH_O"),
                             (struct.pack("<II", 0xFEEDFACF, 0x01000007), "THIN_X86_64_MACH_O"),
                             (b"SECRET!!", "OTHER_NOT_REPORTED"), (b"12", "SHORT_HEADER")):
            fs = SyntheticFiles()
            fs.header = header
            report = fs.inspect()
            self.assertEqual(report["locations"][0]["headerKind"], kind)
            self.assertFalse(report["selectedMetadataAndHeaderCompatible"])
            self.assertNotIn("SECRET!!", json.dumps(report))
        fs = SyntheticFiles()
        fs.rows[NODE].st_nlink = 2
        report = fs.inspect()
        self.assertTrue(report["selectedMetadataAndHeaderCompatible"])
        self.assertFalse(report["selectedSingleLinkRequirementForLaterHash"])

    def test_symlink_loop_stops_at_explicit_bound_without_content_reads(self):
        fs = SyntheticFiles()
        fs.links[review.CANDIDATES[0]] = "node"
        report = fs.inspect()
        self.assertEqual(report["locations"][0]["reason"], "SYMLINK_BOUND")
        self.assertEqual(len(report["locations"][0]["links"]), 16)
        self.assertEqual(fs.opens, [])

    def test_no_automatic_fallback_or_raw_exception_from_access_denial(self):
        fs = SyntheticFiles()
        def denied(path, flags):
            raise PermissionError(errno.EACCES, "RAW_PRIVATE_MESSAGE")
        fs.open = denied
        report = fs.inspect()
        row = report["locations"][0]
        self.assertEqual(row["reason"], "ACCESS_DENIED")
        self.assertEqual(row["phase"], "EIGHT_BYTE_HEADER")
        self.assertIsNone(report["selectedMetadataAndHeaderCompatible"])
        self.assertNotIn("RAW_PRIVATE_MESSAGE", json.dumps(report))

    def test_header_race_is_not_promoted_to_compatibility(self):
        fs = SyntheticFiles()
        original_read = fs.read
        def changed(fd, count):
            value = original_read(fd, count)
            # Replace the stat object, as an fstat snapshot itself is immutable.
            fs.rows[NODE] = SimpleNamespace(**vars(fs.rows[NODE]), placeholder=None)
            fs.rows[NODE].st_mtime_ns = 1
            return value
        fs.read = changed
        report = fs.inspect()
        self.assertEqual(report["locations"][0]["reason"], "EXECUTABLE_CHANGED_DURING_HEADER_READ")
        self.assertIsNone(report["selectedMetadataAndHeaderCompatible"])

    def test_exact_handoff_roundtrip_and_host_refusal(self):
        command, pin = renderer.build()
        document = renderer.render()
        field = re.search(r'<textarea id="command"[^>]*>(.*?)</textarea>', document, re.S)
        self.assertEqual(html.unescape(field[1]), command)
        self.assertIn(hashlib.sha256(command.encode()).hexdigest(), document)
        self.assertIn(pin, document)
        self.assertEqual(document.count("<button "), 1)
        self.assertLess(max(map(len, command.splitlines())), 512)
        if sys.platform != "darwin":
            result = subprocess.run(["/bin/bash"], input=command, text=True,
                                    capture_output=True, timeout=10)
            self.assertEqual(result.returncode, 1)
            self.assertIn("STOPPED_NODE_PREREQUISITE_OBSERVATION", result.stdout)
            self.assertIn(renderer.MARKER + "_END", result.stdout)

    def test_complete_embedded_handoff_reports_synthetic_missing_locations_without_execution(self):
        command, _ = renderer.build()
        program = command.split("\n", 1)[1].rsplit(renderer.MARKER + "\n", 1)[0]
        wrapper = (
            "import platform,os\nfrom pathlib import Path\n"
            "platform.system=lambda:'Darwin'\nplatform.machine=lambda:'arm64'\nos.getuid=lambda:1234\n"
            "def absent(path):\n    raise FileNotFoundError(2,'DO_NOT_ECHO')\n"
            "Path.lstat=absent\n"
            "exec(compile(" + repr(program) + ",'<synthetic-node-metadata>','exec'))")
        result = subprocess.run([sys.executable, "-I", "-B", "-"], input=wrapper,
                                capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["selectorPrediction"], "NEITHER_STANDARD_TARGET_PRESENT")
        self.assertFalse(report["nodeExecuted"])
        self.assertFalse(report["retainedBuildRead"])
        self.assertNotIn("DO_NOT_ECHO", result.stdout)


if __name__ == "__main__":
    unittest.main()
