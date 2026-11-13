"""Private Node qualification: real I/O/parser tests plus injected native fixtures."""
from contextlib import ExitStack, contextmanager
import hashlib
import html
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from test_mac_node_qualification import fixture
import review_mac_node_qualification as prior
import mac_node_readonly_inputs as inputs
import mac_node_execution_tools as tools
import mac_api_ast_tools as ast_tools
import qualify_mac_build_node as qualification
import render_mac_build_node as renderer

PIN = "b" * 64
ROOT = Path(__file__).resolve().parents[4]
PARSER_ROOT = ROOT / "node_modules/.pnpm/acorn@8.16.0/node_modules/acorn"
NIX_NODES = sorted(Path("/nix/store").glob("*-nodejs-22.*/bin/node"))
NODE = str(NIX_NODES[0]) if NIX_NODES else shutil.which("node")


@contextmanager
def qualified_fixture():
    with fixture() as (home, node, receipt, _), ExitStack() as contexts:
        for key in ("NODE_HASH", "NODE_SIZE", "RECEIPT_HASH"):
            contexts.enter_context(patch.object(qualification, key, getattr(prior, key)))
        contexts.enter_context(patch.object(ast_tools, "validate_assets"))
        contexts.enter_context(patch.object(qualification, "parse_compatibility", return_value={
            "minimumMacOS": [11, 0, 0], "allDeclaredLibrariesUseAppleSystemPrefixes": True,
            "declaredRpaths": []}))
        signature = contexts.enter_context(patch.object(
            qualification, "inspect_signature", return_value={
                "displayExitCode": 0, "strictVerificationPassed": True,
                "signatureKind": "IDENTITY_BEARING_NOT_PUBLISHER_APPROVED",
                "teamIdentifier": "OBSERVATION_ONLY_NOT_AN_EXPECTED_PIN"}))
        version = contexts.enter_context(patch.object(
            qualification, "run_bounded", return_value=b"v22.23.5\n"))
        asset = {"driverSource": "TRUSTED_DRIVER_FIXTURE", "parserSource": "FIXTURE",
                 "parserSha256": "b" * 64, "parserVersion": "8.16.0"}
        request = qualification.synthetic_request(asset)
        parsed = {"schema": "gp.mac-hub.ast-parser-result.v1", "nodeVersion": "22.23.5",
                  "platform": "darwin", "architecture": "arm64", "parserVersion": "8.16.0",
                  "files": [{**request["files"][0], "status": "AST_PARSED",
                             "imports": [
                                 {"kind": "import-statement", "specifier": "node:fs", "builtin": True},
                                 {"kind": "dynamic-import", "specifier": "fixture-pkg", "builtin": False}],
                             "templateExpressionsParsed": 1, "regexLiteralsParsed": 1}]}
        parser = contexts.enter_context(patch.object(qualification, "parse", return_value=parsed))
        api = contexts.enter_context(patch("review_mac_api_ast.inspect", return_value={
            "runtime": {"nodeVersion": "22.23.5"}, "parseFailedFileCount": 0,
            "runtimeDependencyClosure": "NOT_ESTABLISHED"}))
        yield home, node, receipt, asset, signature, version, parser, api


class PrivateRuntimeTests(unittest.TestCase):
    def execute(self, asset):
        return qualification.qualify(PIN, qualification.POLICY, asset,
                                     renderer.EXPECTED, renderer.FOLDER)

    def test_policy_file_matches_explicit_canonical_policy(self):
        self.assertEqual(json.loads((renderer.HERE / "NODE_BUILD_EXECUTION_POLICY.json").read_text()),
                         qualification.POLICY)

    def test_success_preserves_sources_and_only_activates_private_copy(self):
        with qualified_fixture() as (home, original, receipt, asset, signature, version, parser, api):
            before = original.read_bytes(), receipt.read_bytes()
            result = self.execute(asset)
            self.assertEqual(result.get("phase"), "FINISHED", result)
            self.assertEqual(result["status"], "PRIVATE_NODE_AND_STATIC_API_REVIEW_COMPLETED_CLOSURE_REQUIRED")
            self.assertEqual(before, (original.read_bytes(), receipt.read_bytes()))
            self.assertEqual(original.stat().st_mode & 0o777, 0o600)
            stage = home / result["privateRuntimeFolder"][2:]
            self.assertEqual((stage / "node").stat().st_mode & 0o777, 0o700)
            self.assertEqual((stage / "node").read_bytes(), before[0])
            self.assertEqual(stage.stat().st_mode & 0o777, 0o700)
            retained = json.loads((stage / "qualification-receipt.json").read_bytes())
            self.assertEqual(retained, result)
            self.assertEqual((stage / "qualification-receipt.json").stat().st_mode & 0o777, 0o600)
            self.assertEqual(result["invocationsAttempted"],
                             ["NODE_VERSION", "SYNTHETIC_ACORN_FIXTURE", "RETAINED_API_AST"])
            self.assertFalse(result["releaseReady"])
            self.assertEqual(result["runtimeDependencyClosure"], "NOT_ESTABLISHED")
            self.assertEqual(version.call_count, 1)
            self.assertEqual(parser.call_count, 1)
            self.assertEqual(api.call_count, 1)
            selected = api.call_args.kwargs["node_selector"]()
            self.assertEqual(selected, stage / "node")

    def test_changed_execution_policy_stops_before_creating_or_running(self):
        with qualified_fixture() as (home, _, _, asset, _, version, _, _):
            before = set(home.iterdir())
            result = qualification.qualify(PIN, dict(qualification.POLICY, release="v22.0.0"),
                                            asset, renderer.EXPECTED, renderer.FOLDER)
            self.assertEqual(result["reason"], "UNAPPROVED_NODE_EXECUTION_POLICY")
            self.assertEqual(before, set(home.iterdir()))
            version.assert_not_called()

    def test_bool_policy_field_cannot_be_substituted_with_integer(self):
        with qualified_fixture() as (_, _, _, asset, _, version, _, _):
            result = qualification.qualify(PIN, dict(qualification.POLICY, appleStrictSignatureRequired=1),
                                            asset, renderer.EXPECTED, renderer.FOLDER)
            self.assertEqual(result["reason"], "UNAPPROVED_NODE_EXECUTION_POLICY")
            version.assert_not_called()

    def test_corrupt_original_stops_without_repair_or_execution(self):
        with qualified_fixture() as (home, node, _, asset, _, version, _, _):
            node.write_bytes(b"changed")
            before = set(home.iterdir())
            result = self.execute(asset)
            self.assertTrue(result["status"].startswith("STOPPED"))
            self.assertEqual(before, set(home.iterdir()))
            version.assert_not_called()

    def test_ad_hoc_or_failed_signature_never_activates_copy(self):
        for change in ({"signatureKind": "AD_HOC"}, {"strictVerificationPassed": False}):
            with self.subTest(change=change), qualified_fixture() as (
                    home, _, _, asset, signature, version, _, _):
                signature.return_value = {**signature.return_value, **change}
                result = self.execute(asset)
                stage = home / result["privateRuntimeFolder"][2:]
                self.assertEqual(result["reason"], "FRESH_APPLE_SIGNATURE_REQUIRED")
                self.assertEqual((stage / "node").stat().st_mode & 0o777, 0o600)
                version.assert_not_called()
                self.assertTrue(result["receiptWritten"])

    def test_wrong_version_stops_before_parser(self):
        with qualified_fixture() as (_, _, _, asset, _, version, parser, api):
            version.return_value = b"v22.23.4\n"
            result = self.execute(asset)
            self.assertEqual(result["reason"], "NODE_VERSION_MISMATCH")
            self.assertTrue(result["nodeExecuted"])
            parser.assert_not_called()
            api.assert_not_called()

    def test_uncertain_child_execution_is_not_reported_as_never_executed(self):
        with qualified_fixture() as (_, _, _, asset, _, version, parser, _):
            version.side_effect = inputs.Refusal("NODE_TIMEOUT")
            result = self.execute(asset)
            self.assertTrue(result["nodeExecutionAttempted"])
            self.assertIsNone(result["nodeExecuted"])
            parser.assert_not_called()

    def test_failed_synthetic_fixture_never_reads_retained_api(self):
        with qualified_fixture() as (_, _, _, asset, _, _, parser, api):
            parser.return_value["files"][0]["imports"] = []
            result = self.execute(asset)
            self.assertEqual(result["reason"], "SYNTHETIC_FACT_MISMATCH")
            api.assert_not_called()

    def test_preload_environment_is_not_forwarded(self):
        with patch.dict(os.environ, {"NODE_OPTIONS": "--require=PRIVATE", "DYLD_INSERT_LIBRARIES": "PRIVATE",
                                     "ADMIN_KEY": "PRIVATE"}), patch.object(tools.subprocess, "Popen") as start:
            start.side_effect = RuntimeError("fixture")
            with self.assertRaises(RuntimeError):
                tools.run_bounded(Path("/private/stage/node"), ["--version"])
            environment = start.call_args.kwargs["env"]
            self.assertEqual(set(environment), {"PATH", "LANG", "LC_ALL", "TZ", "HOME", "TMPDIR"})
            self.assertTrue(start.call_args.kwargs["start_new_session"])
            self.assertTrue(start.call_args.kwargs["close_fds"])

    def test_private_copy_drift_is_rejected_by_selector(self):
        with qualified_fixture() as (home, _, _, asset, _, _, _, api):
            self.assertEqual(self.execute(asset)["phase"], "FINISHED")
            selected = api.call_args.kwargs["node_selector"]
            node = selected()
            node.write_bytes(b"changed")
            with self.assertRaises(inputs.Refusal):
                selected()


class ProcessBoundTests(unittest.TestCase):
    def python(self, code, **kwargs):
        return tools.run_bounded(Path(sys.executable), ["-I", "-B", "-c", code], **kwargs)

    def test_actual_process_input_output_and_no_inherited_options(self):
        self.assertEqual(self.python("import sys;sys.stdout.buffer.write(sys.stdin.buffer.read())",
                                     data=b"bounded fixture\n"), b"bounded fixture\n")

    def test_actual_stdout_and_stderr_bounds(self):
        for stream in ("stdout", "stderr"):
            with self.subTest(stream=stream), patch.object(tools, "MAX_OUTPUT", 64), \
                    patch.object(tools, "MAX_ERROR", 64):
                with self.assertRaisesRegex(inputs.Refusal, "NODE_OUTPUT_BOUND"):
                    self.python(f"import sys;sys.{stream}.write('x'*4096)")

    def test_actual_timeout_terminates_group(self):
        with self.assertRaisesRegex(inputs.Refusal, "NODE_TIMEOUT"):
            self.python("import time;time.sleep(30)", timeout=0.1)

    def test_exited_leader_with_inherited_descendant_pipe_is_bounded(self):
        with self.assertRaisesRegex(inputs.Refusal, "NODE_TIMEOUT"):
            self.python("import os,time\nif os.fork()==0: time.sleep(30)\nelse: os._exit(0)",
                        timeout=0.15)

    def test_nonzero_exit_is_refused_without_echoing_child_output(self):
        with self.assertRaisesRegex(inputs.Refusal, "^NODE_INVOCATION_FAILED$"):
            self.python("print('PRIVATE_SOURCE_SENTINEL');raise SystemExit(7)")

    def test_input_bound_precedes_child_creation(self):
        with patch.object(tools, "MAX_INPUT", 4), patch.object(tools.subprocess, "Popen") as child:
            with self.assertRaisesRegex(inputs.Refusal, "NODE_INPUT_BOUND"):
                self.python("", data=b"12345")
            child.assert_not_called()


@unittest.skipUnless(PARSER_ROOT.is_dir() and NODE, "pinned existing Acorn and Node required")
class DeliveryTests(unittest.TestCase):
    def test_actual_parser_passes_synthetic_fixture_without_evaluating_throw(self):
        asset = ast_tools.assets(PARSER_ROOT)
        request = qualification.synthetic_request(asset)
        # Only the native-platform expectation is adapted for this Linux parser test.
        request["requiredPlatform"], request["requiredArchitecture"] = sys.platform, "x64"
        result = tools.parse(Path(NODE), asset["driverSource"], request)
        self.assertEqual(result["files"][0]["status"], "AST_PARSED")
        result["platform"], result["architecture"], result["nodeVersion"] = "darwin", "arm64", "22.23.5"
        qualification.check_synthetic(result, request)

    def test_delivered_command_refuses_linux_before_any_native_execution(self):
        asset = ast_tools.assets(PARSER_ROOT)
        command, pin = renderer.build(asset)
        self.assertEqual((command, pin), renderer.build(asset))
        body = command.split("\n", 1)[1].rsplit(renderer.MARKER, 1)[0]
        result = subprocess.run([sys.executable, "-I", "-B", "-"], input=body.encode(),
                                capture_output=True, timeout=20)
        self.assertNotEqual(result.returncode, 0)
        lines = result.stdout.decode().splitlines()
        value = json.loads(lines[1])
        self.assertEqual(value["reason"], "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
        self.assertFalse(value["nodeExecutionAttempted"])

    def test_html_carries_complete_command_and_license(self):
        asset = ast_tools.assets(PARSER_ROOT)
        document = renderer.render(asset)
        command = html.unescape(re.search(r'<textarea[^>]*>(.*?)</textarea>', document, re.S)[1])
        self.assertEqual(command, renderer.build(asset)[0])
        self.assertIn(html.escape(asset["license"]), document)
        for phrase in ("WI-SIGN-24", "remains unresolved", "not a production installer",
                       "do not delete", "complete dependency closure"):
            self.assertIn(phrase, document)

    def test_corrupt_parser_or_license_refused(self):
        asset = ast_tools.assets(PARSER_ROOT)
        for field in ("parserSource", "license"):
            with self.subTest(field=field), self.assertRaises(ValueError):
                renderer.build({**asset, field: "changed"})


if __name__ == "__main__":
    unittest.main()
