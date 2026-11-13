"""Synthetic literal-import scans never execute the API or prove runtime closure."""
import hashlib
import html
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import scan_mac_api_imports as scanner
import review_mac_api_imports as imports
import render_retained_mac_dependencies as handoff
import test_retained_mac_dependencies as fixtures
from packaging_inputs import digest


class LiteralCandidateTests(unittest.TestCase):
    def test_import_forms_and_lazy_imports_are_detected(self):
        source = """import fs from "node:fs"; import "setup";
        export {a} from "./chunk-A.mjs"; export * from "lib/subpath";
        const lazy=()=>import("sharp"), x=require("optional");
        __require2("another");"""
        found, _ = scanner.literal_candidates(source)
        for item in (("import-statement", "node:fs"), ("import-statement", "setup"),
                     ("export-from", "./chunk-A.mjs"), ("export-from", "lib/subpath"),
                     ("dynamic-import", "sharp"), ("require-candidate", "optional"),
                     ("require-candidate", "another")):
            self.assertIn(item, found)

    def test_comments_strings_regex_and_opaque_templates_are_not_proof(self):
        source = """// import "NEVER_COMMENT";
        /* require("NEVER_COMMENT") */
        const s='import "NEVER_STRING"';
        const r=/import "NEVER_REGEX"/;
        const t=`${import("HIDDEN_TEMPLATE")}`;
        import("visible");"""
        found, gaps = scanner.literal_candidates(source)
        self.assertEqual(found, {("dynamic-import", "visible")})
        self.assertEqual(gaps["opaqueTemplates"], 1)
        self.assertGreater(gaps["slashHeuristicSites"], 0)

    def test_nonliteral_and_escaped_loader_arguments_are_review_gaps(self):
        found, gaps = scanner.literal_candidates(
            r'import(prefix + name); require("x"+suffix); import("escaped\x2fpkg");')
        self.assertFalse(found)
        self.assertEqual(gaps["nonliteralOrUnsupportedLoaderCalls"], 3)

    def test_no_external_target_or_unsafe_specifier_is_returned(self):
        base = scanner.PREFIX + "index.mjs"
        self.assertEqual(scanner.classify("@scope/package/sub", base, set()),
                         ("external-package-candidate", "@scope/package"))
        self.assertEqual(scanner.classify("fs/promises", base, set())[0], "builtin-candidate")
        self.assertEqual(scanner.classify("https://private.example/token", base, set()), ("withheld", None))
        self.assertEqual(scanner.classify("../outside.mjs", base, set()),
                         ("relative-outside-api-output-not-read", None))
        self.assertEqual(scanner.classify("./chunk-A.mjs", base, {scanner.PREFIX + "chunk-A.mjs"})[0],
                         "relative-in-inventory")


class MacApiImportTests(unittest.TestCase):
    def setUp(self):
        self.f = fixtures.RetainedDependencyTests(
            "test_metadata_availability_is_not_closure_or_approval_and_never_writes")
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.root, self.expected = self.f.root, dict(self.f.expected)
        files = {
            scanner.ENTRYPOINTS[0]: b'import "node:http"; import("./chunk-A.mjs");',
            scanner.ENTRYPOINTS[1]: b'import "worker-external";',
            scanner.PREFIX + "chunk-A.mjs": b'import sharp from "sharp"; require(name);',
        }
        for relative, data in files.items():
            self.f.put("source/" + relative, data)
        body = json.loads((self.root / "build-receipt.json").read_text())
        union = set()
        for name, field in (
                ("build-artifact-inventory.json", "artifactInventorySha256"),
                ("postbuild-source-inventory.json", "postbuildSourceInventorySha256")):
            record = self.root / name
            rows = {row["path"]: row for row in json.loads(record.read_text())}
            for relative, data in files.items():
                rows[relative] = {"path": relative, "bytes": len(data), "sha256": digest(data)}
            union.update(rows)
            raw = json.dumps(list(rows.values())).encode()
            record.write_bytes(raw)
            body[field] = digest(raw)
            self.expected[field] = digest(raw)
            if name == "build-artifact-inventory.json":
                body["artifactCount"] = len(rows)
                self.expected["artifactCount"] = len(rows)
        self.expected["copiedInventoriedFileCount"] = len(union)
        raw = json.dumps(body).encode()
        (self.root / "build-receipt.json").write_bytes(raw)
        self.expected["retainedBuildReceiptSha256"] = digest(raw)

    def inspect(self):
        with patch.object(imports.platform, "system", return_value="Darwin"), \
                patch.object(imports.platform, "machine", return_value="arm64"):
            return imports.inspect(self.root, self.expected, fixtures.FOLDER)

    def test_every_inventoried_worker_and_lazy_chunk_is_scanned_without_execution(self):
        before = self.f.snapshot()
        real_open = os.open

        def readonly(path, flags, *args, **kwargs):
            self.assertFalse(flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC))
            return real_open(path, flags, *args, **kwargs)

        with patch.object(os, "open", side_effect=readonly), \
                patch.object(subprocess, "run", side_effect=AssertionError("NO_EXEC")), \
                patch.object(subprocess, "Popen", side_effect=AssertionError("NO_EXEC")):
            result = self.inspect()
        self.assertEqual(result["scannedCodeFileCount"], 3)
        self.assertEqual({p["package"] for p in result["externalPackageCandidates"]},
                         {"sharp", "worker-external"})
        self.assertFalse(result["completeImportGraph"])
        self.assertFalse(result["releaseReady"])
        self.assertEqual(result["runtimeDependencyClosure"], "NOT_ESTABLISHED")
        self.assertEqual(before, self.f.snapshot())

    def test_missing_worker_and_changed_lazy_chunk_are_refused(self):
        worker = self.root / "source" / scanner.ENTRYPOINTS[1]
        data = worker.read_bytes()
        worker.unlink()
        with self.assertRaises(ValueError):
            self.inspect()
        worker.write_bytes(data)
        (self.root / "source" / scanner.PREFIX / "chunk-A.mjs").write_bytes(b"changed")
        with self.assertRaises(ValueError):
            self.inspect()

    def test_generated_handoff_roundtrips_and_states_lexical_limitations(self):
        command, pin = handoff.build(self.expected, fixtures.FOLDER, True)
        document = handoff.render(self.expected, fixtures.FOLDER, True)
        field = re.search(r'<textarea id="command"[^>]*>(.*?)</textarea>', document, re.S)
        self.assertEqual(html.unescape(field[1]), command)
        self.assertIn(hashlib.sha256(command.encode()).hexdigest(), document)
        self.assertIn(pin, document)
        self.assertIn("WI-SIGN-09", document)
        self.assertIn("not a JavaScript syntax parser", document)
        self.assertIn("GP_RETAINED_API_IMPORTS_READ_ONLY_BEGIN", document)
        self.assertEqual(document.count("<button "), 1)
        if sys.platform != "darwin":
            result = subprocess.run(["/bin/bash"], input=command, text=True,
                                    capture_output=True, timeout=15)
            self.assertEqual(result.returncode, 1)
            self.assertIn("GP_RETAINED_API_IMPORTS_READ_ONLY_END", result.stdout)

    def test_complete_embedded_command_is_only_a_synthetic_candidate_report(self):
        before = self.f.snapshot()
        command, _ = handoff.build(self.expected, fixtures.FOLDER, True)
        program = command.split("\n", 1)[1].rsplit("GP_RETAINED_API_IMPORTS_READ_ONLY\n", 1)[0]
        wrapper = ("import platform\nplatform.system=lambda:'Darwin'\n"
                   "platform.machine=lambda:'arm64'\nexec(compile(" +
                   repr(program) + ", '<synthetic-import-review>', 'exec'))")
        result = subprocess.run([sys.executable, "-I", "-B", "-c", wrapper],
                                env={"HOME": str(self.f.home), "PATH": os.environ["PATH"]},
                                capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["status"], "STATIC_IMPORT_CANDIDATES_REVIEW_REQUIRED")
        self.assertFalse(report["packagesExecuted"])
        self.assertEqual(before, self.f.snapshot())


if __name__ == "__main__":
    unittest.main()
