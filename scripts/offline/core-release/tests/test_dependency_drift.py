import hashlib
import importlib.util
import json
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("drift", HERE / "inspect_dependency_drift.py")
M = importlib.util.module_from_spec(spec)
spec.loader.exec_module(M)


class DriftTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name).resolve()
        self.post, self.artifacts = [], []
        self.stopped = {"sourceCommit": "a" * 40, "reason": "STAGED_SOURCE_DRIFT"}
        self.put(M.OUTPUT + "/dependency-bundle-receipt.json", self.stopped)
        self.source("package.json", b'{"private":true}\n')
        self.source("artifacts/api-server/dist/index.mjs", b"throw Error('NEVER_EXECUTE');", compiled=True)
        self.addCleanup(patch.stopall)
        patch.object(M, "STOP_OBSERVATION", M.semantic(self.stopped)).start()
        patch.object(M, "BUILD_PIN", "").start()
        self.finalize()

    def put(self, name, raw, mode=0o644):
        p = self.home / name
        p.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        raw = json.dumps(raw).encode() if not isinstance(raw, bytes) else raw
        p.write_bytes(raw)
        p.chmod(mode)
        return hashlib.sha256(raw).hexdigest()

    def source(self, name, raw, compiled=False):
        pin = self.put(M.BUILD + "/source/" + name, raw)
        self.put(M.OUTPUT + "/work/source/" + name, raw)
        row = {"path": name, "bytes": len(raw), "sha256": pin}
        if not compiled:
            row["mode"] = "100644"
        (self.artifacts if compiled else self.post).append(row)

    def finalize(self):
        post = self.put(M.BUILD + "/postbuild-source-inventory.json", self.post)
        artifacts = self.put(M.BUILD + "/build-artifact-inventory.json", self.artifacts)
        M.BUILD_PIN = self.put(M.BUILD + "/build-receipt.json", {
            "sourceCommit": self.stopped["sourceCommit"], "postbuildSourceInventorySha256": post,
            "artifactInventorySha256": artifacts, "artifactCount": len(self.artifacts)})

    def inspect(self):
        return M.inspect(self.home, native_check=False)

    def snapshot(self):
        return {str(p.relative_to(self.home)): (p.read_bytes(), p.stat().st_mtime_ns, p.stat().st_mode)
                for p in self.home.rglob("*") if stat.S_ISREG(p.lstat().st_mode)}

    def test_matching_files_do_not_qualify_candidate_or_write_outputs(self):
        before = self.snapshot()
        result = self.inspect()
        self.assertEqual(result["status"], "READ_ONLY_COMPARISON_COMPLETED_NO_PREPARATION_RETRY")
        self.assertEqual(result["comparedFiles"], 2)
        self.assertEqual(result["workingCopyDriftCount"], 0)
        self.assertFalse(result["releaseReady"])
        self.assertTrue(result["retainedSourceAndArtifactsMatchedInventories"])
        self.assertFalse(any(result["thisInspection"].values()))
        self.assertEqual(before, self.snapshot())

    def test_byte_and_compiled_mode_changes_are_reported_without_repair(self):
        self.put(M.OUTPUT + "/work/source/package.json", b"CHANGED_PRIVATE_CONTENT")
        (self.home / M.OUTPUT / "work/source/artifacts/api-server/dist/index.mjs").chmod(0o755)
        before = self.snapshot()
        result = self.inspect()
        self.assertEqual(result["workingCopyDriftCount"], 2)
        self.assertEqual(result["retainedInputDriftCount"], 0)
        fields = {row["path"]: row["differenceFields"] for row in result["differences"]}
        self.assertIn("sha256", fields["package.json"])
        self.assertEqual(fields["artifacts/api-server/dist/index.mjs"], ["executable"])
        self.assertNotIn("CHANGED_PRIVATE_CONTENT", json.dumps(result))
        self.assertIn("NOT_RECORDED", result["compiledModeBasis"])
        self.assertEqual(before, self.snapshot())

    def test_retained_drift_is_distinct_from_working_drift_and_not_double_counted(self):
        self.put(M.BUILD + "/source/package.json", b"MODIFIED")
        self.put(M.OUTPUT + "/work/source/package.json", b"MODIFIED")
        result = self.inspect()
        self.assertEqual(result["retainedInputDriftCount"], 1)
        self.assertEqual(result["workingCopyDriftCount"], 1)
        self.assertFalse(result["retainedSourceAndArtifactsMatchedInventories"])
        self.assertFalse(result["differencesTruncated"])

    def test_changed_stopped_receipt_refuses(self):
        self.put(M.OUTPUT + "/dependency-bundle-receipt.json", {"reason": "DIFFERENT"})
        self.assertEqual(self.inspect()["reason"], "STOPPED_RECEIPT_OBSERVATION_MISMATCH")

    def test_changed_build_receipt_refuses(self):
        self.put(M.BUILD + "/build-receipt.json", {"sourceCommit": "b" * 40})
        self.assertEqual(self.inspect()["reason"], "RECEIPT_OR_INVENTORY_HASH_MISMATCH")

    def test_does_not_follow_a_working_copy_directory_link(self):
        original = self.home / M.OUTPUT / "work/source/artifacts"
        original.rename(original.with_name("preserved-artifacts"))
        original.symlink_to(self.home / M.BUILD / "source/artifacts", target_is_directory=True)
        result = self.inspect()
        self.assertEqual(result["reason"], "UNSAFE_PARENT_DIRECTORY")

    def test_approved_inventory_link_is_hashed_without_following_target(self):
        target = "../DO_NOT_FOLLOW"
        for root in (M.BUILD + "/source", M.OUTPUT + "/work/source"):
            (self.home / root / "reference-link").symlink_to(target)
        self.post.append({"path": "reference-link", "mode": "120000", "bytes": len(target),
                          "sha256": hashlib.sha256(target.encode()).hexdigest()})
        self.finalize()
        self.assertEqual(self.inspect()["workingCopyDriftCount"], 0)

    def test_difference_results_are_bounded_without_skipping_comparison(self):
        for index in range(41):
            name = f"source-{index}.txt"
            self.source(name, b"ORIGINAL")
            self.put(M.OUTPUT + "/work/source/" + name, b"CHANGED")
        self.finalize()
        result = self.inspect()
        self.assertEqual(result["workingCopyDriftCount"], 41)
        self.assertEqual(result["comparedFiles"], 43)
        self.assertEqual(len(result["differences"]), 40)
        self.assertTrue(result["differencesTruncated"])
