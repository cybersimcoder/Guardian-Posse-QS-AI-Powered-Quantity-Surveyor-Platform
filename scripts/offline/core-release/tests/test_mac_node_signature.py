"""Synthetic fixtures only: no real Mac archive, signature tool or installation."""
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
import re
import stat
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from test_mac_node_archive_inspection import NODE, archive_bytes
import inspect_mac_node_archive as archive
from inspect_mac_node_candidate import identity
import mac_node_signature_tools as tools
import render_mac_node_signature as renderer
import stage_mac_node_signature as stage

PIN = "a" * 64


def tool_result(text="", code=0):
    return {"exitCode": code, "outputBytes": len(text.encode()), "text": text}


@contextmanager
def fixture():
    if os.getuid() == 0:
        raise unittest.SkipTest("Native-success fixtures require a non-root test operator")
    with tempfile.TemporaryDirectory(dir=Path.home()) as folder, ExitStack() as contexts:
        home = Path(folder)
        parent = home / archive.DIRECTORY
        parent.mkdir()
        path = parent / archive.FILENAME
        packed = gzip.compress(archive_bytes())
        path.write_bytes(packed)
        path.chmod(0o600)
        uid = os.getuid()
        native_lstat = Path.lstat
        def mac_root_metadata(item):
            observed = native_lstat(item)
            if item == Path("/"):
                # The cloud sandbox root is 1777, unlike the intended Mac root.
                # Model only that OS boundary; do not relax production guards.
                fields = list(observed)
                fields[0] = stat.S_IFDIR | 0o755
                return os.stat_result(fields)
            return observed
        contexts.enter_context(patch.object(Path, "lstat", mac_root_metadata))
        def metadata(target, requested_uid):
            if target != path:
                raise AssertionError("UNEXPECTED_ARCHIVE_PATH")
            return {p: identity(p.lstat()) for p in (home, parent, path)}
        for target, name, value in (
                (stage.platform, "system", "Darwin"), (stage.platform, "machine", "arm64"),
                (os, "getuid", uid), (os.path, "expanduser", str(home)),
                (archive, "EXPECTED_SIZE", len(packed)),
                (archive, "EXPECTED", hashlib.sha256(packed).hexdigest()),
                (stage, "NODE_SIZE", len(NODE)), (stage, "NODE_HASH", hashlib.sha256(NODE).hexdigest())):
            contexts.enter_context(patch.object(target, name, return_value=value) if name in (
                "system", "machine", "getuid", "expanduser") else patch.object(target, name, value))
        # Check real home ancestry/modes, including its legitimate timestamp changes.
        contexts.enter_context(patch.object(archive, "archive_metadata", side_effect=metadata))
        contexts.enter_context(patch.object(tools, "check_tool"))
        calls = contexts.enter_context(patch.object(tools, "run_codesign", side_effect=[
            tool_result("Identifier=node\nSignature=adhoc\nTeamIdentifier=not set\n"),
            tool_result("valid on disk\n")]))
        yield home, path, calls


class StageTests(unittest.TestCase):
    def test_success_creates_only_private_data_and_unsigned_receipt(self):
        with fixture() as (home, path, calls):
            before = path.read_bytes()
            result = stage.stage_and_inspect(PIN)
            self.assertEqual(result["status"], "NODE_STAGED_AS_DATA_SIGNATURE_CHECKED_NOT_EXECUTION_QUALIFIED")
            self.assertEqual(calls.call_count, 2)
            output = home / result["stageDirectory"][2:]
            self.assertEqual(set(p.name for p in output.iterdir()), {"node", "inspection-receipt.json"})
            self.assertEqual(stat.S_IMODE(output.stat().st_mode), 0o700)
            self.assertEqual(stat.S_IMODE((output / "node").stat().st_mode), 0o600)
            self.assertEqual((output / "node").read_bytes(), NODE)
            self.assertEqual(path.read_bytes(), before)
            self.assertEqual(set(p.name for p in home.iterdir()), {archive.DIRECTORY, output.name})
            receipt = output / "inspection-receipt.json"
            self.assertEqual(stat.S_IMODE(receipt.stat().st_mode), 0o600)
            self.assertEqual(hashlib.sha256(receipt.read_bytes()).hexdigest(), result["evidenceReceiptSha256"])
            saved = json.loads(receipt.read_text())
            self.assertTrue(saved["evidenceReceiptWritten"])
            self.assertEqual(saved["reviewProcedurePayloadSha256"], PIN)
            self.assertEqual(saved["appleSignature"]["signatureKind"], "AD_HOC")
            for key in ("nodeExecuted", "parserExecuted", "executableBitsActivated",
                        "candidateApprovedForExecution", "releaseReady", "signingPerformed"):
                self.assertFalse(saved[key])

    def test_wrong_host_pin_or_selftest_refused_before_stage_creation(self):
        with patch.object(stage.platform, "system", return_value="Linux"), patch.object(
                tempfile, "mkdtemp") as created, patch.object(os, "open") as opened:
            self.assertEqual(stage.stage_and_inspect(PIN)["reason"], "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
            created.assert_not_called()
            opened.assert_not_called()
        with fixture() as (home, _, calls):
            self.assertEqual(stage.stage_and_inspect("bad")["reason"], "INVALID_HANDOFF_PAYLOAD_PIN")
            with patch.object(archive, "guard_selftest", side_effect=archive.Refusal("SELFTEST_REFUSAL")):
                self.assertEqual(stage.stage_and_inspect(PIN)["reason"], "SELFTEST_REFUSAL")
            self.assertEqual(list(home.iterdir()), [home / archive.DIRECTORY])
            calls.assert_not_called()

    def test_bad_archive_or_node_pin_never_creates_stage(self):
        with fixture() as (home, path, calls):
            with patch.object(stage, "NODE_HASH", "0" * 64):
                self.assertEqual(stage.stage_and_inspect(PIN)["reason"], "PINNED_NODE_MEMBER_MISMATCH")
            path.write_bytes(path.read_bytes() + b"changed")
            self.assertEqual(stage.stage_and_inspect(PIN)["status"], "STOPPED_NODE_ONLY_STAGING")
            self.assertEqual(list(home.iterdir()), [home / archive.DIRECTORY])
            calls.assert_not_called()

    def test_archive_change_during_second_scan_preserves_failed_stage_and_skips_tool(self):
        with fixture() as (home, path, calls):
            original = archive.scan_tar
            def changed(source, deadline, node_sink=None):
                result = original(source, deadline, node_sink)
                if node_sink is not None:
                    data = bytearray(path.read_bytes())
                    data[-1] ^= 1
                    path.write_bytes(data)
                return result
            with patch.object(archive, "scan_tar", side_effect=changed):
                result = stage.stage_and_inspect(PIN)
            self.assertEqual(result["status"], "STOPPED_NODE_ONLY_STAGING")
            self.assertEqual(result["reason"], "ARCHIVE_HASH_OR_SIZE_MISMATCH")
            self.assertTrue((home / result["stageDirectory"][2:] / "node").exists())
            self.assertTrue(result["evidenceReceiptWritten"])
            calls.assert_not_called()

    def test_short_or_oversized_stage_writes_refused(self):
        with patch.object(stage, "NODE_SIZE", 2):
            writer = stage.PinnedNodeWriter(io.BytesIO())
            with self.assertRaisesRegex(archive.Refusal, "WRITE_BOUND"):
                writer.write(b"123")
        class Short:
            def write(self, data):
                return 0
        with self.assertRaisesRegex(archive.Refusal, "SHORT_NODE_STAGE_WRITE"):
            stage.PinnedNodeWriter(Short()).write(b"x")

    def test_tool_failure_invalid_signature_and_post_tool_change_stop(self):
        with fixture() as (home, _, _), patch.object(
                stage, "inspect_signature", side_effect=tools.ToolRefusal("CODESIGN_TIMEOUT")):
            result = stage.stage_and_inspect(PIN)
            self.assertEqual(result["reason"], "CODESIGN_TIMEOUT")
            self.assertTrue(result["evidenceReceiptWritten"])
        with fixture(), patch.object(stage, "inspect_signature", return_value={
                "strictVerificationPassed": False, "reason": "APPLE_SIGNATURE_STRICT_VERIFICATION_FAILED"}):
            self.assertEqual(stage.stage_and_inspect(PIN)["reason"],
                             "APPLE_SIGNATURE_STRICT_VERIFICATION_FAILED")
        with fixture():
            def corrupt(target, directory):
                target.write_bytes(b"X" * len(NODE))
                return {"strictVerificationPassed": True}
            with patch.object(stage, "inspect_signature", side_effect=corrupt):
                result = stage.stage_and_inspect(PIN)
                self.assertEqual(result["reason"], "STAGED_NODE_HASH_MISMATCH")
                self.assertEqual(result["status"], "STOPPED_NODE_ONLY_STAGING")

    def test_receipt_failure_and_no_overwrite_are_explicit(self):
        with fixture() as (home, _, _), patch.object(stage, "save_receipt",
                side_effect=OSError("SENSITIVE PATH MUST NOT APPEAR")):
            result = stage.stage_and_inspect(PIN)
            self.assertEqual(result["phase"], "EVIDENCE_RECEIPT")
            self.assertFalse(result["evidenceReceiptWritten"])
            self.assertNotIn("SENSITIVE", json.dumps(result))
            self.assertEqual(result["status"], "STOPPED_NODE_ONLY_STAGING")
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder)
            receipt = output / "inspection-receipt.json"
            receipt.write_text("preserve")
            with self.assertRaises(FileExistsError):
                stage.save_receipt(output, {})
            self.assertEqual(receipt.read_text(), "preserve")

    def test_stage_replacement_and_executable_bits_refused(self):
        with fixture() as (home, _, _):
            def replace_stage(target, directory):
                target.chmod(0o700)
                return {"strictVerificationPassed": True}
            with patch.object(stage, "inspect_signature", side_effect=replace_stage):
                result = stage.stage_and_inspect(PIN)
            self.assertEqual(result["reason"], "UNSAFE_STAGED_NODE_METADATA")
            self.assertEqual(result["status"], "STOPPED_NODE_ONLY_STAGING")

    def test_unexpected_stage_files_and_receipt_symlinks_refused(self):
        with fixture():
            def extra(target, directory):
                (directory / "extra").write_text("unexpected")
                return {"strictVerificationPassed": True}
            with patch.object(stage, "inspect_signature", side_effect=extra):
                result = stage.stage_and_inspect(PIN)
            self.assertEqual(result["reason"], "UNEXPECTED_STAGE_CONTENTS")
        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder)
            outside = directory / "outside"
            outside.write_text("preserve")
            (directory / "inspection-receipt.json").symlink_to(outside)
            with self.assertRaises(FileExistsError):
                stage.save_receipt(directory, {})
            self.assertEqual(outside.read_text(), "preserve")

    def test_unsafe_home_and_linked_staged_files_are_refused(self):
        with fixture() as (home, _, calls):
            home.chmod(0o777)
            try:
                self.assertEqual(stage.stage_and_inspect(PIN)["reason"], "UNSAFE_STAGE_HOME_ANCESTRY")
                calls.assert_not_called()
            finally:
                home.chmod(0o700)
        with fixture() as (home, _, _):
            target = home / "linked-node"
            original = home / "original"
            original.write_bytes(NODE)
            original.chmod(0o600)
            target.symlink_to(original)
            with self.assertRaisesRegex(archive.Refusal, "UNSAFE_STAGED_NODE_METADATA"):
                stage.check_staged(target, os.getuid(), float("inf"))
            target.unlink()
            os.link(original, target)
            with self.assertRaisesRegex(archive.Refusal, "UNSAFE_STAGED_NODE_METADATA"):
                stage.check_staged(target, os.getuid(), float("inf"))

    def test_stage_creation_rebaseline_never_ignores_input_changes(self):
        with fixture() as (home, path, _):
            before = archive.archive_metadata(path, os.getuid())
            altered = dict(before)
            values = list(altered[path])
            values[1] += 1
            altered[path] = tuple(values)
            with patch.object(archive, "archive_metadata", return_value=altered):
                with self.assertRaisesRegex(archive.Refusal, "ARCHIVE_ANCESTRY_CHANGED"):
                    stage.archive_after_stage_creation(path, os.getuid(), home, before)
            altered = dict(before)
            values = list(altered[home])
            values[5] ^= 0o020
            altered[home] = tuple(values)
            with patch.object(archive, "archive_metadata", return_value=altered):
                with self.assertRaisesRegex(archive.Refusal, "ARCHIVE_ANCESTRY_CHANGED"):
                    stage.archive_after_stage_creation(path, os.getuid(), home, before)


class SignatureTests(unittest.TestCase):
    def test_absent_invalid_identity_and_adhoc_are_not_publisher_approval(self):
        for shown, checked, kind, passed in (
                (tool_result("/private/user/node: code object is not signed at all", 1), None, "ABSENT", False),
                (tool_result("Identifier=node\nAuthority=Developer ID Application: Example (ABC123)\n"),
                 tool_result("invalid", 1), "IDENTITY_BEARING_NOT_PUBLISHER_APPROVED", False),
                (tool_result("Signature=adhoc\n"), tool_result(), "AD_HOC", True)):
            with patch.object(tools, "check_tool"), patch.object(
                    tools, "run_codesign", side_effect=[shown, checked] if checked else [shown]):
                result = tools.inspect_signature(Path("/stage/node"), Path("/stage"))
                self.assertEqual(result["signatureKind"], kind)
                self.assertEqual(result["strictVerificationPassed"], passed)
                self.assertFalse(result["publisherApproved"])
                self.assertNotIn("/private/user", json.dumps(result))

    def test_unsafe_or_ambiguous_display_not_returned(self):
        result = tools.signature_fields("Executable=/Users/private/node\nIdentifier=bad<script>\n"
                                       "TeamIdentifier=ABC123\nCDHash=" + "f" * 40)
        self.assertNotIn("identifier", result)
        self.assertNotIn("Executable", json.dumps(result))
        with self.assertRaises(tools.ToolRefusal):
            tools.signature_fields("TeamIdentifier=ONE\nTeamIdentifier=TWO\n")

    def test_operation_scope_and_unsafe_system_tool_refused(self):
        with patch.object(subprocess, "Popen") as spawn:
            with self.assertRaisesRegex(tools.ToolRefusal, "OUTSIDE_SCOPE"):
                tools.run_codesign("sign", Path("/stage/node"), Path("/stage"))
            spawn.assert_not_called()
        with tempfile.TemporaryDirectory() as folder, patch.object(tools, "TOOL", Path(folder)):
            with self.assertRaises(tools.ToolRefusal):
                tools.check_tool()

    def test_actual_bounded_pipe_runner_uses_no_shell_and_strips_environment(self):
        real = subprocess.Popen
        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder)
            seen = []
            def harmless(args, **kwargs):
                seen.append((args, kwargs.copy()))
                return real([sys.executable, "-I", "-B", "-c",
                             "import sys; print('Identifier=node', file=sys.stderr)"], **kwargs)
            with patch.object(subprocess, "Popen", side_effect=harmless):
                out = tools.run_codesign("display", directory / "node", directory)
            self.assertEqual(out["exitCode"], 0)
            self.assertIn("Identifier=node", out["text"])
            args, opts = seen[0]
            self.assertEqual(args[:3], ["/usr/bin/codesign", "--display", "--verbose=4"])
            self.assertEqual(set(opts["env"]), {"PATH", "LANG", "LC_ALL", "TMPDIR"})
            self.assertTrue(opts["start_new_session"])
            self.assertNotIn("shell", opts)

    def test_pipe_output_cap_and_timeout_terminate_subprocess_group(self):
        real = subprocess.Popen
        for source, setting, limit, reason in (
                ("print('x' * 8192)", "MAX_OUTPUT", 64, "OUTPUT_BOUND"),
                ("import time; time.sleep(10)", "TOOL_TIMEOUT", 0.05, "TIMEOUT"),
                ("import os,time\nif os.fork()==0: time.sleep(10)",
                 "TOOL_TIMEOUT", 0.1, "TIMEOUT")):
            children = []
            def harmless(args, **kwargs):
                process = real([sys.executable, "-I", "-B", "-c", source], **kwargs)
                children.append(process)
                return process
            with tempfile.TemporaryDirectory() as folder, patch.object(
                    subprocess, "Popen", side_effect=harmless), patch.object(tools, setting, limit):
                directory = Path(folder)
                with self.assertRaisesRegex(tools.ToolRefusal, reason):
                    tools.run_codesign("verify", directory / "node", directory)
                self.assertIsNotNone(children[0].poll())


class DeliveryTests(unittest.TestCase):
    def test_payload_sources_markers_and_preparation_warning(self):
        page = renderer.render()
        command = html.unescape(re.search(r"<textarea[^>]*>(.*?)</textarea>", page, re.S)[1])
        expected, pin = renderer.build()
        self.assertEqual(command, expected)
        self.assertIn(pin, page)
        self.assertIn(hashlib.sha256(command.encode()).hexdigest(), page)
        self.assertEqual(page.count("<button "), 1)
        self.assertIn("Separate Mac-side execution approval required", page)
        self.assertIn("not read-only", page)
        body = command.split("\n", 1)[1].rsplit("\n" + renderer.MARKER, 1)[0]
        tree = ast.parse(body)
        encoded = next(n.args[0] for n in ast.walk(tree) if isinstance(n, ast.Call) and
                       isinstance(n.func, ast.Attribute) and n.func.attr == "b64decode")
        packed = base64.b64decode(ast.literal_eval(encoded), validate=True)
        self.assertEqual(hashlib.sha256(packed).hexdigest(), pin)
        sources = json.loads(gzip.decompress(packed))
        self.assertEqual(set(sources), set(renderer.MODULES))
        for name, source in sources.items():
            self.assertEqual(source, (renderer.HERE / (name + ".py")).read_text())

    def test_exact_delivered_loader_native_success_and_receipt_with_mocked_mac_inputs(self):
        command, pin = renderer.build()
        body = command.split("\n", 1)[1].rsplit("\n" + renderer.MARKER, 1)[0]
        previous_profile = sys.getprofile()
        previous_modules = {name: sys.modules.get(name) for name in renderer.MODULES}
        with fixture() as (home, path, _):
            packed = path.read_bytes()
            def mocked_inputs(frame, event, arg):
                if event != "call":
                    return
                if frame.f_code.co_filename == "<embedded-stage_mac_node_signature>" and frame.f_code.co_name == "stage_and_inspect":
                    scope = frame.f_globals
                    scope["NODE_SIZE"], scope["NODE_HASH"] = len(NODE), hashlib.sha256(NODE).hexdigest()
                    module = scope["archive"]
                    module.EXPECTED_SIZE, module.EXPECTED = len(packed), hashlib.sha256(packed).hexdigest()
                    module.archive_metadata = lambda target, uid: {
                        p: identity(p.lstat()) for p in (home, path.parent, path)}
                    native = sys.modules["mac_node_signature_tools"]
                    native.check_tool = lambda: None
                    native.run_codesign = lambda operation, target, directory: tool_result("Signature=adhoc\n")
            output = io.StringIO()
            try:
                with redirect_stdout(output), patch.object(subprocess, "Popen",
                        side_effect=AssertionError("NO_NATIVE_EXECUTION_IN_FIXTURE")):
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
            self.assertEqual(result["status"], "NODE_STAGED_AS_DATA_SIGNATURE_CHECKED_NOT_EXECUTION_QUALIFIED")
            self.assertEqual(result["reviewProcedurePayloadSha256"], pin)
            self.assertTrue(result["evidenceReceiptWritten"])
            self.assertFalse(result["nodeExecuted"])
            self.assertEqual(json.loads((home / result["stageDirectory"][2:] /
                             "inspection-receipt.json").read_text())["reviewProcedurePayloadSha256"], pin)

    def test_non_mac_delivered_command_stops_without_native_commands(self):
        if sys.platform != "linux":
            self.skipTest("Linux-only unsupported-host check")
        command, _ = renderer.build()
        body = command.split("\n", 1)[1].rsplit("\n" + renderer.MARKER, 1)[0]
        run = subprocess.run([sys.executable, "-I", "-B", "-"], input=body, text=True,
                             capture_output=True, check=True, timeout=10)
        lines = run.stdout.splitlines()
        self.assertEqual(len(lines), 3)
        self.assertEqual(json.loads(lines[1])["reason"], "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")


if __name__ == "__main__":
    unittest.main()
