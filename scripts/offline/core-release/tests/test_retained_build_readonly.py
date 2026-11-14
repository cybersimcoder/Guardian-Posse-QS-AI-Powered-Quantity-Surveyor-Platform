import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location(
    "retained_build", Path(__file__).resolve().parents[1] / "inspect_retained_build.py")
M = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(M)
RENDER_SPEC = importlib.util.spec_from_file_location(
    "retained_build_renderer", Path(__file__).resolve().parents[1] / "render_retained_build_readonly.py")
RENDER = importlib.util.module_from_spec(RENDER_SPEC)
RENDER_SPEC.loader.exec_module(RENDER)
PIN = "a" * 40
NAME = "GuardianPosseHub-isolated-build.fixture"


class ReadOnlyBuildTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name).resolve()
        self.stage = self.home / NAME
        self.stage.mkdir(mode=0o700)
        self.source = self.stage / "source"
        self.source.mkdir(mode=0o700)
        self.original = []
        for name, raw in {
            "package.json": b'{"name":"workspace"}',
            "artifacts/api-server/package.json": b'{"name":"@workspace/api-server"}',
            "pnpm-lock.yaml": b"lockfileVersion: '9.0'\n",
            "pnpm-workspace.yaml": b"packages: ['artifacts/*']\n",
        }.items():
            self.original.append(self.source_file(name, raw))
        self.artifacts = [self.source_file("artifacts/api-server/dist/index.mjs",
                                           b'throw Error("MUST NEVER EXECUTE");\n')]
        self.receipt = {
            "schema": "gp.mac-hub.isolated-build.v1",
            "status": "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
            "sourceCommit": PIN, "platform": "darwin", "architecture": "arm64",
            "originalSourceReverification": "PASS", "installHooks": "DISABLED",
            "productionReady": False, "node": "26.10.0", "pnpm": "10.26.1",
            "requiredPnpm": "10.26.1", "artifactCount": 1,
            "steps": [{"id": "build", "status": "PASS"}],
            "targets": [{"id": "api-server", "status": "COMPILED_NOT_ACCEPTED"}],
            "sourceInventorySha256": self.record("source-inventory.json", self.original),
            "postbuildSourceInventorySha256": self.record("postbuild-source-inventory.json", self.original),
            "artifactInventorySha256": self.record("build-artifact-inventory.json", self.artifacts),
        }
        self.pin = self.record("build-receipt.json", self.receipt)

    def tearDown(self):
        self.tmp.cleanup()

    def source_file(self, name, raw):
        p = self.source / name
        p.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        p.write_bytes(raw)
        p.chmod(0o600)
        return {"path": name, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}

    def record(self, name, value):
        p = self.stage / name
        raw = (json.dumps(value) + "\n").encode()
        p.write_bytes(raw)
        p.chmod(0o600)
        return hashlib.sha256(raw).hexdigest()

    def run_review(self, **kwargs):
        return M.inspect(self.home, NAME, self.pin, PIN, native_check=False, **kwargs)

    def test_valid_readonly_review_does_not_execute_or_modify(self):
        before = {str(p.relative_to(self.home)): hashlib.sha256(p.read_bytes()).hexdigest()
                  for p in self.home.rglob("*") if p.is_file()}
        result = self.run_review()
        self.assertEqual(result["status"], "INVENTORIED_COMPILED_BYTES_MATCH_NOT_QUALIFIED")
        self.assertEqual(result["artifactCountVerified"], 1)
        self.assertIn("BUILD_NODE_DIFFERS_FROM_QUALIFIED_PREPARATION_RUNTIME",
                      result["compatibilityReviewItems"])
        self.assertIn("SOURCE_POLICY_COMPATIBILITY_REVIEW_REQUIRED",
                      result["compatibilityReviewItems"])
        self.assertFalse(result["releaseReady"])
        after = {str(p.relative_to(self.home)): hashlib.sha256(p.read_bytes()).hexdigest()
                 for p in self.home.rglob("*") if p.is_file()}
        self.assertEqual(before, after)

    def test_artifact_tamper(self):
        (self.source / self.artifacts[0]["path"]).write_bytes(b"changed")
        self.assertEqual(self.run_review()["reason"], "INPUT_HASH_MISMATCH")

    def test_receipt_tamper(self):
        self.record("build-receipt.json", {**self.receipt, "node": "22.23.5"})
        self.assertEqual(self.run_review()["reason"], "INPUT_HASH_MISMATCH")

    def test_source_metadata_tamper(self):
        (self.source / "package.json").write_bytes(b"{}")
        self.assertEqual(self.run_review()["reason"], "INPUT_HASH_MISMATCH")

    def test_inventory_tamper(self):
        self.record("build-artifact-inventory.json", [])
        self.assertEqual(self.run_review()["reason"], "INPUT_HASH_MISMATCH")

    def test_linked_artifact(self):
        p = self.source / self.artifacts[0]["path"]
        p.unlink()
        p.symlink_to(self.source / "package.json")
        self.assertEqual(self.run_review()["reason"], "UNSAFE_INPUT_FILE")

    def test_linked_parent(self):
        p = self.source / "artifacts/api-server/dist"
        moved = self.source / "other"
        p.rename(moved)
        p.symlink_to(moved, target_is_directory=True)
        self.assertEqual(self.run_review()["reason"], "UNSAFE_INPUT_DIRECTORY")

    def test_unsafe_path(self):
        for name in ("../outside", "/absolute", "a//b", "a/./b", "a\\b"):
            with self.subTest(name=name):
                with self.assertRaises(M.Refusal):
                    M.relative(name)

    def test_wrong_source_pin(self):
        result = M.inspect(self.home, NAME, self.pin, "b" * 40, native_check=False)
        self.assertEqual(result["reason"], "COMPLETED_PINNED_BUILD_REQUIRED")

    def test_incomplete_build(self):
        self.receipt["status"] = "NATIVE_BUILD_FAILED"
        self.pin = self.record("build-receipt.json", self.receipt)
        self.assertEqual(self.run_review()["reason"], "COMPLETED_PINNED_BUILD_REQUIRED")

    def test_duplicate_inventory_row(self):
        self.receipt["artifactInventorySha256"] = self.record(
            "build-artifact-inventory.json", self.artifacts * 2)
        self.pin = self.record("build-receipt.json", self.receipt)
        self.assertEqual(self.run_review()["reason"], "INVALID_INVENTORY_ROW")

    def test_failed_recorded_step(self):
        self.receipt["steps"][0]["status"] = "FAIL"
        self.pin = self.record("build-receipt.json", self.receipt)
        self.assertEqual(self.run_review()["reason"], "ALL_RECORDED_BUILD_STEPS_MUST_PASS")

    def test_refuses_group_writable_build(self):
        self.stage.chmod(0o770)
        self.assertEqual(self.run_review()["reason"], "UNSAFE_INPUT_DIRECTORY")

    def test_failed_target(self):
        self.receipt["targets"][0]["status"] = "FAILED"
        self.pin = self.record("build-receipt.json", self.receipt)
        self.assertEqual(self.run_review()["reason"], "ALL_RECORDED_TARGETS_MUST_BE_COMPILED")

    def test_current_source_metadata_does_not_approve_node(self):
        row = self.source_file("package.json",
            b'{"name":"workspace","packageManager":"pnpm@10.26.1","engines":{"node":"22.x"}}')
        self.original = [row if r["path"] == "package.json" else r for r in self.original]
        self.receipt["sourceInventorySha256"] = self.record("source-inventory.json", self.original)
        self.receipt["postbuildSourceInventorySha256"] = self.record(
            "postbuild-source-inventory.json", self.original)
        self.pin = self.record("build-receipt.json", self.receipt)
        self.assertEqual(self.run_review()["compatibilityReviewItems"],
                         ["BUILD_NODE_DIFFERS_FROM_QUALIFIED_PREPARATION_RUNTIME"])

    def test_rendered_handoff_binds_exact_inspector_and_external_pins(self):
        import base64
        import gzip
        text = RENDER.command(NAME, self.pin, PIN)
        encoded = re.search(r"base64\.b64decode\('([^']+)'", text)[1]
        raw = gzip.decompress(base64.b64decode(encoded, validate=True))
        self.assertEqual(raw, Path(M.__file__).read_bytes())
        self.assertIn(self.pin, text)
        self.assertIn(PIN, text)
        self.assertIn("/usr/bin/python3 -I -B", text)
        compile(raw, "<handoff>", "exec")
        page = RENDER.render(NAME, self.pin, PIN)
        self.assertIn("Copy command", page)
        self.assertIn("clipboard.writeText", page)
        self.assertNotIn("<script src=", page)

    def test_renderer_refuses_unsafe_parameters(self):
        for args in (("../escape", self.pin, PIN), (NAME, "", PIN), (NAME, self.pin, "main")):
            with self.assertRaises(ValueError):
                RENDER.command(*args)

    @unittest.skipUnless(os.uname().sysname == "Linux", "Linux native-refusal check")
    def test_embedded_inspector_refuses_linux_without_build_access(self):
        text = RENDER.command(NAME, self.pin, PIN)
        payload = text.split("<<'PY'\n", 1)[1].rsplit("\nPY", 1)[0]
        result = subprocess.run(
            [__import__("sys").executable, "-I", "-B", "-"],
            input=payload, text=True, capture_output=True, timeout=15, check=True)
        self.assertIn('"reason": "NON_ROOT_ARM64_MAC_REQUIRED"', result.stdout)
        self.assertNotIn('"artifactCountVerified"', result.stdout)


if __name__ == "__main__":
    unittest.main()
