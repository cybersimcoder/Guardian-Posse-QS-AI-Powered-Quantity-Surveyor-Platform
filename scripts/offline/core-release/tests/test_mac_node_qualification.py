"""Synthetic metadata/receipt tests; no real staged Node or native tool execution."""
import ast
import base64
from contextlib import contextmanager, ExitStack, redirect_stdout
import gzip
import hashlib
import html
import io
import json
import os
from pathlib import Path
import plistlib
import re
import struct
import subprocess
import sys
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from test_mac_node_signature import fixture as native_fixture
import mac_node_compatibility as compatibility
import mac_node_readonly_inputs as inputs
import render_mac_node_qualification as renderer
import review_mac_node_qualification as review

PIN = "b" * 64
SOURCE_REVIEW = json.loads(renderer.SOURCE_REVIEW.read_text())


def binary(commands=None, file_type=2):
    if commands is None:
        commands = [struct.pack("<6I", 0x32, 24, 1, 11 << 16, 13 << 16, 0)]
    payload = b"".join(commands)
    return struct.pack("<8I", 0xFEEDFACF, 0x0100000C, 0, file_type,
                       len(commands), len(payload), 0, 0) + payload


def receipt_for(node):
    return {
        "schema": "gp.mac-hub.node-only-signature-inspection.v1",
        "status": "NODE_STAGED_AS_DATA_SIGNATURE_CHECKED_NOT_EXECUTION_QUALIFIED",
        "phase": "OBSERVATION_FINISHED", "stageDirectory": "~/" + review.DIRECTORY,
        "reviewProcedurePayloadSha256": review.PRIOR_PAYLOAD,
        "observedArchiveSha256": review.ARCHIVE_HASH,
        "stageCreated": True, "nodeFileComplete": True, "evidenceReceiptWritten": True,
        "nodeExecuted": False, "parserExecuted": False, "executableBitsActivated": False,
        "candidateApprovedForExecution": False, "releaseReady": False, "signingPerformed": False,
        "stagedNode": {"size": len(node), "sha256": hashlib.sha256(node).hexdigest(),
                       "mode": "0600", "executeBitsPresent": False},
        "appleSignature": {"strictVerificationPassed": True, "verifyExitCode": 0,
                           "teamIdentifier": "OBSERVED_NOT_AN_EXPECTED_PIN",
                           "authorities": ["Observed authority only"]},
    }


@contextmanager
def fixture(node=None, os_version="26.3", receipt_value=None):
    node = binary() if node is None else node
    with native_fixture() as (home, _, _), ExitStack() as contexts:
        stage = home / review.DIRECTORY
        stage.mkdir(mode=0o700)
        target = stage / "node"
        target.write_bytes(node)
        target.chmod(0o600)
        receipt = stage / "inspection-receipt.json"
        content = receipt_for(node) if receipt_value is None else receipt_value
        receipt.write_text(json.dumps(content, sort_keys=True) + "\n")
        receipt.chmod(0o600)
        os_file = home / "system-version-fixture.plist"
        os_file.write_bytes(plistlib.dumps({"ProductVersion": os_version}))
        for module, name, value in (
                (review, "NODE_HASH", hashlib.sha256(node).hexdigest()),
                (review, "NODE_SIZE", len(node)),
                (review, "RECEIPT_HASH", hashlib.sha256(receipt.read_bytes()).hexdigest()),
                (inputs, "SYSTEM_VERSION", os_file), (inputs, "SYSTEM_VERSION_OWNER", os.getuid())):
            contexts.enter_context(patch.object(module, name, value))
        yield home, target, receipt, os_file


class MetadataTests(unittest.TestCase):
    def test_modern_and_legacy_minimum_os_metadata(self):
        value = compatibility.parse_compatibility(binary(), len(binary()))
        self.assertEqual(value["minimumMacOS"], [11, 0, 0])
        self.assertEqual(value["minimumVersionSource"], "LC_BUILD_VERSION")
        self.assertEqual(value["sdkVersion"], [13, 0, 0])
        legacy = binary([struct.pack("<4I", 0x24, 16, (10 << 16) | (15 << 8), 11 << 16)])
        self.assertEqual(compatibility.parse_compatibility(legacy, len(legacy))["minimumMacOS"],
                         [10, 15, 0])

    def test_missing_minimum_stays_unknown_and_libraries_are_not_resolved(self):
        node = binary([])
        value = compatibility.parse_compatibility(node, len(node))
        self.assertIsNone(value["minimumMacOS"])
        self.assertEqual(value["dependencyResolutionStatus"], "UNVERIFIED")
        for key in ("libraryTargetsRead", "sharedCacheInspected",
                    "transitiveDependenciesResolved", "dependencyClosureVerified"):
            self.assertFalse(value[key])

    def test_system_library_declarations_are_only_classified_not_opened(self):
        path = b"/usr/lib/libSystem.B.dylib\0"
        size = (24 + len(path) + 7) // 8 * 8
        dylib = struct.pack("<6I", 0xC, size, 24, 0, 0, 0) + path
        dylib += b"\0" * (size - len(dylib))
        node = binary([dylib])
        with patch.object(os, "open", side_effect=AssertionError("NO_LIBRARY_READ")):
            value = compatibility.parse_compatibility(node, len(node))
        self.assertTrue(value["allDeclaredLibrariesUseAppleSystemPrefixes"])
        self.assertEqual(value["declaredLibraryReferences"], [path[:-1].decode()])
        self.assertFalse(value["dependencyClosureVerified"])

    def test_invalid_conflicting_platform_and_tool_list_commands_refused(self):
        command = struct.pack("<6I", 0x32, 24, 1, 11 << 16, 13 << 16, 0)
        for commands in (
                [command, command],
                [struct.pack("<6I", 0x32, 24, 2, 11 << 16, 13 << 16, 0)],
                [struct.pack("<6I", 0x32, 24, 1, 11 << 16, 13 << 16, 100)],
                [struct.pack("<6I", 0x32, 24, 1, 0, 13 << 16, 0)],
                [struct.pack("<2I", 0x32, 8)]):
            node = binary(commands)
            with self.assertRaises(inputs.Refusal):
                compatibility.parse_compatibility(node, len(node))
        wrong_type = binary(file_type=6)
        with self.assertRaises(inputs.Refusal):
            compatibility.parse_compatibility(wrong_type, len(wrong_type))

    def test_host_version_parser_rejects_nonstandard_values(self):
        self.assertEqual(inputs.version_tuple("26.3"), (26, 3, 0))
        for version in ("26.3 beta", "", "0.1", "26.1.2.3", None, 26):
            with self.assertRaises(inputs.Refusal):
                inputs.version_tuple(version)

    def test_build_tool_record_bound_is_checked_with_a_complete_body(self):
        for count in (32, 33):
            command = struct.pack("<6I", 0x32, 24 + count * 8, 1, 11 << 16, 13 << 16, count)
            node = binary([command + b"\0" * (count * 8)])
            if count == 32:
                self.assertEqual(compatibility.parse_compatibility(node, len(node))["minimumMacOS"],
                                 [11, 0, 0])
            else:
                with self.assertRaisesRegex(inputs.Refusal, "BUILD_TOOL_LIST_BOUND"):
                    compatibility.parse_compatibility(node, len(node))


class ReviewTests(unittest.TestCase):
    def test_success_read_only_exact_scope_and_no_authority(self):
        with fixture() as (_, target, receipt, os_file):
            paths = (target, receipt, os_file)
            before = {path: path.read_bytes() for path in paths}
            native_open = os.open
            opened = []
            def only_reads(path, flags, *args, **kwargs):
                self.assertFalse(flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND))
                self.assertIn(Path(path), paths)
                opened.append(Path(path))
                return native_open(path, flags, *args, **kwargs)
            with patch.object(os, "open", side_effect=only_reads), patch.object(
                    subprocess, "Popen", side_effect=AssertionError("NO_SUBPROCESS")), patch.object(
                    Path, "iterdir", side_effect=AssertionError("NO_DISCOVERY")):
                result = review.review(PIN, SOURCE_REVIEW)
            self.assertEqual(result["status"], "READ_ONLY_REVIEW_FINISHED_WITH_UNRESOLVED_GATES")
            self.assertEqual(result["minimumOSVersionGate"]["status"], "MET")
            self.assertEqual(result["publisherIdentity"]["status"], "UNRESOLVED")
            self.assertEqual(result["priorStrictSignatureCheck"]["source"], "PINNED_WI_SIGN_17_RECEIPT")
            self.assertTrue(result["inputRechecksPassed"])
            self.assertEqual(opened.count(target), 2)
            self.assertEqual(opened.count(receipt), 2)
            self.assertEqual(opened.count(os_file), 1)
            self.assertEqual(before, {path: path.read_bytes() for path in paths})
            for key in ("nodeExecuted", "parserExecuted", "subprocessInvoked", "signatureToolInvoked",
                        "filesWrittenByThisProcedure", "archiveRead", "stageCreated",
                        "candidateApprovedForExecution", "releaseReady"):
                self.assertFalse(result[key])

    def test_os_below_minimum_is_adverse_and_missing_minimum_is_unresolved(self):
        with fixture(os_version="10.15"):
            result = review.review(PIN, SOURCE_REVIEW)
            self.assertEqual(result["minimumOSVersionGate"]["status"], "NOT_MET")
            self.assertFalse(result["minimumOSVersionGate"]["hostMeetsDeclaredMinimum"])
            self.assertFalse(result["candidateApprovedForExecution"])
        with fixture(node=binary([])):
            self.assertEqual(review.review(PIN, SOURCE_REVIEW)["minimumOSVersionGate"]["status"], "UNRESOLVED")

    def test_bad_host_and_unreviewed_publisher_policy_stop_before_inputs(self):
        with patch.object(review.platform, "system", return_value="Linux"), patch.object(os, "open") as opened:
            self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
            opened.assert_not_called()
        with fixture(), patch.object(os, "open") as opened:
            source = dict(SOURCE_REVIEW, expectedPublisherIdentityPinned=True, status="APPROVED")
            self.assertEqual(review.review(PIN, source)["reason"], "UNREVIEWED_PUBLISHER_POLICY_CHANGE")
            opened.assert_not_called()

    def test_receipt_checksum_is_required_before_json_parsing(self):
        with fixture() as (_, _, receipt, _):
            receipt.write_text("{UNTRUSTED MALFORMED JSON")
            with patch.object(review, "validate_receipt", side_effect=AssertionError("MUST_NOT_PARSE")):
                self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "READ_ONLY_INPUT_HASH_MISMATCH")

    def test_receipt_authority_bindings_and_duplicate_keys_refused(self):
        with fixture() as (_, target, _, _):
            base = receipt_for(target.read_bytes())
            for key, bad in (("nodeExecuted", True), ("releaseReady", True),
                             ("stageDirectory", "~/different"), ("reviewProcedurePayloadSha256", "0" * 64)):
                with self.assertRaises(inputs.Refusal):
                    review.validate_receipt(json.dumps(dict(base, **{key: bad})))
        with self.assertRaises(inputs.Refusal):
            review.validate_receipt('{"schema":"one","schema":"two"}')

    def test_changed_node_receipt_and_os_metadata_refuse_success(self):
        with fixture() as (_, target, _, _):
            target.write_bytes(b"X" * target.stat().st_size)
            self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "READ_ONLY_INPUT_HASH_MISMATCH")
        with fixture() as (_, target, _, _):
            original = inputs.read_system_version
            def changed(deadline):
                result = original(deadline)
                target.write_bytes(b"X" * target.stat().st_size)
                return result
            with patch.object(inputs, "read_system_version", side_effect=changed):
                self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "READ_ONLY_INPUT_HASH_MISMATCH")
        with fixture() as (_, _, _, os_file):
            original = inputs.read_system_version
            def changed(deadline):
                result = original(deadline)
                os_file.write_bytes(plistlib.dumps({"ProductVersion": "27.0"}))
                return result
            with patch.object(inputs, "read_system_version", side_effect=changed):
                self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "HOST_OS_METADATA_CHANGED")
        with fixture() as (_, _, receipt, os_file):
            original = inputs.read_system_version
            def changed(deadline):
                result = original(deadline)
                receipt.write_bytes(receipt.read_bytes() + b"\n")
                return result
            with patch.object(inputs, "read_system_version", side_effect=changed):
                self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "READ_ONLY_INPUT_HASH_MISMATCH")

    def test_symlink_hardlink_and_executable_inputs_refused_without_repair(self):
        with fixture() as (_, target, _, _):
            target.chmod(0o700)
            self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "UNSAFE_INPUT_MODE")
            self.assertEqual(target.stat().st_mode & 0o777, 0o700)
        with fixture() as (home, target, _, _):
            saved = home / "preserve-node"
            target.rename(saved)
            target.symlink_to(saved)
            self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "UNSAFE_READ_ONLY_INPUT")
        with fixture() as (home, target, _, _):
            os.link(target, home / "other-link")
            self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "UNSAFE_READ_ONLY_INPUT")

    def test_input_bounds_deadline_and_malformed_os_metadata(self):
        with fixture() as (_, _, receipt, os_file):
            with patch.object(review, "RECEIPT_HASH", None):
                receipt.write_bytes(b"x" * (64 * 1024 + 1))
                self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "UNSAFE_READ_ONLY_INPUT")
        with fixture() as (_, _, _, os_file):
            os_file.write_bytes(b"not a plist")
            self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "INVALID_HOST_OS_METADATA")
            with self.assertRaisesRegex(inputs.Refusal, "DEADLINE"):
                inputs.read_system_version(0)

    def test_prefix_capture_is_bounded_but_entire_file_is_hashed(self):
        with fixture() as (_, target, _, _):
            data, details, _ = inputs.read_regular(
                target, uid=os.getuid(), mode=0o600, limit=review.NODE_SIZE,
                owners={0, os.getuid()}, deadline=time.monotonic() + 5,
                pin=review.NODE_HASH, capture_limit=8, stage=target.parent)
            self.assertEqual(len(data), 8)
            self.assertEqual(details["size"], review.NODE_SIZE)
            self.assertEqual(details["sha256"], hashlib.sha256(target.read_bytes()).hexdigest())

    def test_changed_stage_mode_or_wrong_os_owner_is_not_repaired(self):
        with fixture() as (_, target, _, _):
            target.parent.chmod(0o755)
            self.assertEqual(review.review(PIN, SOURCE_REVIEW)["reason"], "UNSAFE_EXISTING_STAGE")
            self.assertEqual(target.parent.stat().st_mode & 0o777, 0o755)
        with fixture(), patch.object(inputs, "SYSTEM_VERSION_OWNER", os.getuid() + 1):
            self.assertEqual(review.review(PIN, SOURCE_REVIEW)["status"], "STOPPED_NODE_READ_ONLY_REVIEW")


class DeliveryTests(unittest.TestCase):
    def test_html_one_copy_pins_embedded_sources_and_public_review(self):
        page = renderer.render()
        command, pin = renderer.build()
        self.assertEqual(html.unescape(re.search(r"<textarea[^>]*>(.*?)</textarea>", page, re.S)[1]), command)
        self.assertEqual(page.count("<button "), 1)
        self.assertIn("Separate Mac-side execution approval required", page)
        self.assertIn(hashlib.sha256(command.encode()).hexdigest(), page)
        body = command.split("\n", 1)[1].rsplit("\n" + renderer.MARKER, 1)[0]
        tree = ast.parse(body)
        literal = next(n.args[0] for n in ast.walk(tree) if isinstance(n, ast.Call) and
                       isinstance(n.func, ast.Attribute) and n.func.attr == "b64decode")
        packed = base64.b64decode(ast.literal_eval(literal), validate=True)
        self.assertEqual(hashlib.sha256(packed).hexdigest(), pin)
        payload = json.loads(gzip.decompress(packed))
        self.assertEqual(payload["sourceReview"], SOURCE_REVIEW)
        for name, source in payload["modules"].items():
            self.assertEqual(source, (renderer.HERE / (name + ".py")).read_text())

    def test_exact_delivered_loader_success_through_normal_home_lookup(self):
        command, pin = renderer.build()
        body = command.split("\n", 1)[1].rsplit("\n" + renderer.MARKER, 1)[0]
        previous_profile = sys.getprofile()
        previous_modules = {name: sys.modules.get(name) for name in renderer.MODULES}
        with fixture() as (_, target, receipt, os_file):
            node_hash, node_size = hashlib.sha256(target.read_bytes()).hexdigest(), target.stat().st_size
            receipt_hash = hashlib.sha256(receipt.read_bytes()).hexdigest()
            def mocked_inputs(frame, event, arg):
                if (event == "call" and frame.f_code.co_name == "review" and
                        frame.f_code.co_filename == "<embedded-review_mac_node_qualification>"):
                    scope = frame.f_globals
                    scope["NODE_SIZE"], scope["NODE_HASH"], scope["RECEIPT_HASH"] = node_size, node_hash, receipt_hash
                    scope["inputs"].SYSTEM_VERSION = os_file
                    scope["inputs"].SYSTEM_VERSION_OWNER = os.getuid()
            output = io.StringIO()
            try:
                with redirect_stdout(output), patch.object(
                        subprocess, "Popen", side_effect=AssertionError("NO_EXEC")):
                    sys.setprofile(mocked_inputs)
                    exec(compile(body, "<exact-delivered-command>", "exec"), {})
            finally:
                sys.setprofile(previous_profile)
                for name, value in previous_modules.items():
                    if value is None:
                        sys.modules.pop(name, None)
                    else:
                        sys.modules[name] = value
            lines = output.getvalue().splitlines()
            self.assertEqual(lines[0], renderer.MARKER + "_BEGIN")
            self.assertEqual(lines[-1], renderer.MARKER + "_END")
            result = json.loads(lines[1])
            self.assertEqual(result["status"], "READ_ONLY_REVIEW_FINISHED_WITH_UNRESOLVED_GATES")
            self.assertEqual(result["reviewProcedurePayloadSha256"], pin)
            self.assertTrue(result["inputRechecksPassed"])
            self.assertFalse(result["publisherIdentity"]["publisherApproved"])

    def test_non_mac_command_stops_with_marked_json(self):
        if sys.platform != "linux":
            self.skipTest("Linux-only unsupported-host test")
        command, _ = renderer.build()
        body = command.split("\n", 1)[1].rsplit("\n" + renderer.MARKER, 1)[0]
        result = subprocess.run([sys.executable, "-I", "-B", "-"], input=body, text=True,
                                capture_output=True, check=True, timeout=10)
        lines = result.stdout.splitlines()
        self.assertEqual(len(lines), 3)
        self.assertEqual(json.loads(lines[1])["reason"], "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")

    def test_tampered_payload_pin_stops_before_module_loading(self):
        command, pin = renderer.build()
        body = command.split("\n", 1)[1].rsplit("\n" + renderer.MARKER, 1)[0]
        body = body.replace(repr(pin), repr("0" * 64), 1)
        output = io.StringIO()
        with redirect_stdout(output), patch.object(os, "open", side_effect=AssertionError("NO_INPUT_READ")):
            with self.assertRaises(SystemExit):
                exec(compile(body, "<tampered-command>", "exec"), {})
        lines = output.getvalue().splitlines()
        result = json.loads(lines[1])
        self.assertEqual(result["phase"], "PYTHON_AND_PAYLOAD")
        self.assertEqual(result["reason"], "EMBEDDED_REVIEW_PREREQUISITE_FAILED")
        self.assertEqual(lines[-1], renderer.MARKER + "_END")


if __name__ == "__main__":
    unittest.main()
