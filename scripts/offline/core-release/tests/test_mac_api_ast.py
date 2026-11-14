"""Execute the pinned parser on Linux fixtures; native acceptance remains simulated."""
import hashlib
import html
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import mac_api_ast_tools as tools
import review_mac_api_ast as ast_review
import render_retained_mac_dependencies as handoff
import test_mac_api_imports as fixtures

WORKSPACE = Path(__file__).resolve().parents[4]
# The exact distribution is already in the lock. Support both pnpm layouts;
# tools.assets still verifies version, complete source hash and license hash.
# An explicit test-only location permits a clean source checkout to use that
# same verified third-party distribution without importing any project output.
PARSER_ROOT = (Path(os.environ["GP_TEST_ACORN_ROOT"])
               if "GP_TEST_ACORN_ROOT" in os.environ else next(
                   (p for p in (
                       WORKSPACE / "node_modules/.pnpm/acorn@8.16.0/node_modules/acorn",
                       WORKSPACE / "node_modules/acorn")
                    if p.is_dir()),
                   WORKSPACE / "node_modules/.pnpm/acorn@8.16.0/node_modules/acorn"))
NIX_NODES = sorted(Path("/nix/store").glob("*-nodejs-22.*/bin/node"))
NODE = (NIX_NODES[0] if NIX_NODES else Path(shutil.which("node"))).resolve()
ASSETS = tools.assets(PARSER_ROOT)
PLATFORM = "darwin" if sys.platform == "darwin" else "linux"
ARCH = "arm64" if platform.machine() in ("arm64", "aarch64") else "x64"


def actual_parser(files, assets=None):
    assets = assets or ASSETS
    request = {"parserSource": assets["parserSource"], "parserSha256": assets["parserSha256"],
               "parserVersion": assets["parserVersion"], "requiredPlatform": PLATFORM,
               "requiredArchitecture": ARCH, "files": [
                   {"path": path, "code": text, "sha256": hashlib.sha256(text.encode()).hexdigest()}
                   for path, text in files]}
    return ast_review.run_parser(NODE, assets["driverSource"], request)


class ActualParserTests(unittest.TestCase):
    def test_actual_pinned_parser_handles_template_expressions_regex_and_escapes(self):
        code = r"""import fs from "node:fs";
        const regex=/[`"'\/]/;
        const text=`outer ${`inner ${import("inside-template")}`}`;
        import("escaped\x2fpkg");
        const neverRun=()=>{throw Error("API_EXECUTION_IS_FORBIDDEN")};
        process.exit(99);"""
        result = actual_parser([("artifacts/api-server/dist/index.mjs", code)])
        self.assertEqual(result["files"][0]["status"], "AST_PARSED")
        found = {item["specifier"] for item in result["files"][0]["imports"]}
        self.assertEqual(found, {"node:fs", "inside-template", "escaped/pkg"})
        self.assertGreater(result["files"][0]["regexLiteralsParsed"], 0)

    def test_actual_parser_separates_loader_calls_and_never_echoes_source_errors(self):
        code = """export {x} from "exported"; export * from "another";
        import("literal"); import(variable); require("optional");
        require(variable); require.resolve("resolve-only");"""
        result = actual_parser([
            ("artifacts/api-server/dist/index.mjs", code),
            ("artifacts/api-server/dist/bad.mjs", "const = 'PRIVATE_ERROR_SENTINEL';")])
        first, bad = result["files"]
        self.assertEqual(first["status"], "AST_PARSED")
        self.assertEqual(first["unresolved"]["nonliteralDynamicImports"], 1)
        self.assertEqual(first["unresolved"]["nonliteralRequireCalls"], 1)
        self.assertEqual(first["unresolved"]["requireResolveCalls"], 1)
        self.assertEqual(bad["status"], "PARSE_FAILED")
        self.assertNotIn("PRIVATE_ERROR_SENTINEL", json.dumps(result))

    def test_actual_parser_pin_and_required_runtime_must_match(self):
        bad = dict(ASSETS, parserSha256="0" * 64)
        with self.assertRaises(ValueError):
            actual_parser([("artifacts/api-server/dist/index.mjs", "")], bad)


class MacApiAstTests(unittest.TestCase):
    def setUp(self):
        self.f = fixtures.MacApiImportTests(
            "test_every_inventoried_worker_and_lazy_chunk_is_scanned_without_execution")
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.root, self.expected = self.f.root, self.f.expected

    def run_synthetic_native(self, node, driver, request):
        # Only platform evidence is synthetic. The exact parser/driver actually
        # parse these fixture bytes on the test host; no API execution occurs.
        request = dict(request, requiredPlatform=PLATFORM, requiredArchitecture=ARCH)
        result = ast_review.run_parser(node, driver, request)
        result.update(platform="darwin", architecture="arm64")
        return result

    def inspect(self, run=None):
        with patch.object(fixtures.imports.platform, "system", return_value="Darwin"), \
                patch.object(fixtures.imports.platform, "machine", return_value="arm64"), \
                patch.object(ast_review, "select_node", return_value=NODE):
            return ast_review.inspect(self.root, self.expected, fixtures.fixtures.FOLDER,
                                      ASSETS, run=run or self.run_synthetic_native)

    def test_real_parser_with_synthetic_native_evidence_preserves_retained_bytes(self):
        before = self.f.f.snapshot()
        result = self.inspect()
        self.assertEqual(result["status"], "AST_PARSED_STATIC_IMPORTS_RUNTIME_CLOSURE_REQUIRED")
        self.assertEqual(result["parsedFileCount"], 3)
        self.assertTrue(result["allInventoriedCodeParsed"])
        self.assertFalse(result["completeImportGraph"])
        self.assertFalse(result["releaseReady"])
        self.assertTrue(result["parserExecuted"])
        self.assertFalse(result["applicationCodeExecuted"])
        self.assertEqual(before, self.f.f.snapshot())

    def test_partial_parse_failures_never_claim_complete_parsing(self):
        def partial(node, driver, request):
            result = self.run_synthetic_native(node, driver, request)
            first = result["files"][0]
            result["files"][0] = {"path": first["path"], "sha256": first["sha256"],
                                  "status": "PARSE_FAILED", "failure": {"position": 0}}
            return result
        result = self.inspect(partial)
        self.assertEqual(result["status"], "AST_REVIEW_COMPLETED_WITH_PARSE_FAILURES")
        self.assertEqual(result["parseFailedFileCount"], 1)
        self.assertFalse(result["allInventoriedCodeParsed"])

    def test_coverage_mismatch_and_parser_pin_are_refused(self):
        def missing(node, driver, request):
            result = self.run_synthetic_native(node, driver, request)
            result["files"].pop()
            return result
        with self.assertRaises(ValueError):
            self.inspect(missing)
        with patch.object(fixtures.imports.platform, "system", return_value="Darwin"):
            with self.assertRaises(ValueError):
                ast_review.inspect(self.root, self.expected, fixtures.fixtures.FOLDER,
                                   dict(ASSETS, parserSha256="0" * 64))

    def test_handoff_has_exact_parser_license_execution_disclosure_and_one_command(self):
        command, pin = handoff.build(self.expected, fixtures.fixtures.FOLDER, parser_assets=ASSETS)
        document = handoff.render(self.expected, fixtures.fixtures.FOLDER, parser_assets=ASSETS)
        field = re.search(r'<textarea id="command"[^>]*>(.*?)</textarea>', document, re.S)
        self.assertEqual(html.unescape(field[1]), command)
        self.assertIn(pin, document)
        self.assertIn(tools.SOURCE_SHA256, document)
        self.assertIn("MIT License", document)
        self.assertIn("DOES execute", document)
        self.assertNotIn("No package code, Node, pnpm or build command is executed.", document)
        self.assertEqual(document.count("<button "), 1)
        self.assertIn("GP_RETAINED_API_AST_REVIEW_BEGIN", document)
        compile(command.split("\n", 1)[1].rsplit("GP_RETAINED_API_AST_REVIEW\n", 1)[0],
                "<ast-handoff>", "exec")
        if sys.platform != "darwin":
            result = subprocess.run(["/bin/bash"], input=command, text=True,
                                    capture_output=True, timeout=15)
            self.assertEqual(result.returncode, 1)
            self.assertIn("GP_RETAINED_API_AST_REVIEW_END", result.stdout)

    def test_complete_embedded_handoff_uses_real_parser_with_synthetic_native_evidence(self):
        before = self.f.f.snapshot()
        command, _ = handoff.build(self.expected, fixtures.fixtures.FOLDER, parser_assets=ASSETS)
        program = command.split("\n", 1)[1].rsplit("GP_RETAINED_API_AST_REVIEW\n", 1)[0]
        # Test-only override: use installed Linux Node, retaining actual parser
        # execution but explicitly replacing native runtime evidence.
        injection = (
            '    astmod = sys.modules["review_mac_api_ast"]\n'
            f'    astmod.select_node = lambda: Path({str(NODE)!r})\n'
            '    actual_run = astmod.run_parser\n'
            '    actual_inspect = astmod.inspect\n'
            '    def synthetic_run(node, driver, request):\n'
            f'        request.update(requiredPlatform={PLATFORM!r}, requiredArchitecture={ARCH!r})\n'
            '        result = actual_run(node, driver, request)\n'
            '        result.update(platform="darwin", architecture="arm64")\n'
            '        return result\n'
            '    astmod.inspect = lambda root, expected, folder, assets: actual_inspect(root, expected, folder, assets, run=synthetic_run)\n'
        )
        needle = "    result = sys.modules['review_mac_api_ast']"
        self.assertIn(needle, program)
        program = program.replace(needle, injection + needle, 1)
        wrapper = ("import platform\nplatform.system=lambda:'Darwin'\n"
                   "platform.machine=lambda:'arm64'\nexec(compile(" +
                   repr(program) + ", '<synthetic-embedded-ast>', 'exec'))")
        # Large embedded parser travels over stdin, not an OS-sized argv string.
        result = subprocess.run([sys.executable, "-I", "-B", "-"],
                                input=wrapper, env={"HOME": str(self.f.f.home), "PATH": os.environ["PATH"]},
                                capture_output=True, text=True, timeout=40)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["status"], "AST_PARSED_STATIC_IMPORTS_RUNTIME_CLOSURE_REQUIRED")
        self.assertFalse(report["applicationCodeExecuted"])
        self.assertEqual(before, self.f.f.snapshot())

    def test_subprocess_uses_scrubbed_environment_and_no_shell(self):
        class Child:
            pid = 123456
            returncode = 0
            def communicate(self, data, timeout):
                self.data = data
                assert timeout == 240
                return b'{"ok":true}', b""
            def wait(self, timeout):
                return 0
        child = Child()
        with patch.object(subprocess, "Popen", return_value=child) as popen, \
                patch.object(os, "killpg") as kill:
            self.assertEqual(ast_review.run_parser(NODE, "driver", {}), {"ok": True})
        args, kwargs = popen.call_args
        self.assertIn("--no-addons", args[0])
        self.assertNotIn("shell", kwargs)
        self.assertNotIn("NODE_OPTIONS", kwargs["env"])
        self.assertNotIn("HOME", kwargs["env"])
        self.assertEqual(kwargs["cwd"], "/")
        self.assertTrue(kwargs["start_new_session"])
        kill.assert_called_once()


if __name__ == "__main__":
    unittest.main()
