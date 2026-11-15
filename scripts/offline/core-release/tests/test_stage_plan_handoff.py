import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import tempfile
import unittest

HERE = Path(__file__).resolve().parents[1]


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, HERE / filename)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


M = load("stage_plan", "stage_plan_handoff.py")
R = load("render_stage_plan", "render_stage_plan.py")
ATTEMPT = "GuardianPosse-release-input-plan.ccbab141b6e1"


class HandoffTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name).resolve()
        self.payload = R.payload(True)
        self.node = "GuardianPosse-Node-build-runtime.6xeq0wn6"
        self.build = "GuardianPosseHub-isolated-build.v8Lsk5"
        self.source = "GuardianPosseHub-twelve-ccbab141b6e1-review"
        self.payload["pins"]["node"] = self.put(self.node + "/node", b"DO NOT EXECUTE")
        self.payload["pins"]["nodeReceipt"] = self.put(
            self.node + "/qualification-receipt.json", b"{}")
        self.payload["pins"]["buildReceipt"] = self.put(self.build + "/build-receipt.json", b"{}")
        for name in self.payload["pins"]["sourceFiles"]:
            self.payload["pins"]["sourceFiles"][name] = self.put(self.source + "/" + name, b"fixture")
        self.calls = []

    def tearDown(self):
        self.tmp.cleanup()

    def put(self, name, raw):
        p = self.home / name
        p.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        p.write_bytes(raw)
        p.chmod(0o600)
        return hashlib.sha256(raw).hexdigest()

    def simulate(self, argv, env, stage, label):
        self.calls.append((argv, env, stage, label))
        if label == "tool-stage":
            return {"status": "REVIEWED_VENDOR_TOOL_STAGED_NOT_NATIVE_QUALIFIED", "toolExecuted": False}
        return {"status": "DEPENDENCY_PLAN_NOT_EXECUTED", "releaseReady": False,
                "workspacePolicy": {"approvalRequired": False}}

    def review(self, runner=None):
        return M.execute(self.home, self.payload, native_check=False, run=runner or self.simulate)

    def test_review_is_locked_before_reads_writes_and_processes(self):
        self.payload["authority"] = "NOT_GRANTED"
        result = self.review()
        self.assertEqual(result["reason"], "EXACT_OPERATION_APPROVAL_NOT_GRANTED")
        self.assertFalse((self.home / ATTEMPT).exists())
        self.assertEqual(self.calls, [])

    def test_fixture_attempt_stages_procedure_then_calls_only_tool_copy_and_plan(self):
        original = (self.home / self.node / "node").read_bytes()
        result = self.review()
        self.assertEqual(result["status"], "PRIVATE_TOOL_STAGED_AND_READ_ONLY_PLAN_COMPLETED_NOT_QUALIFIED")
        self.assertFalse(result["packageManagerExecuted"])
        self.assertFalse(result["releaseReady"])
        self.assertEqual(len(self.calls), 2)
        first, second = self.calls
        self.assertTrue(first[0][4].endswith("/stage-pnpm-build-tool.mjs"))
        self.assertIn("--stage", first[0])
        self.assertTrue(second[0][4].endswith("/materialize-production-dependencies.mjs"))
        self.assertIn("--plan", second[0])
        self.assertNotIn("--materialize", second[0])
        self.assertNotIn("--fetch", second[0])
        self.assertNotIn("NODE_OPTIONS", first[1])
        self.assertEqual(first[1]["GIT_OPTIONAL_LOCKS"], "0")
        self.assertEqual((self.home / self.node / "node").read_bytes(), original)
        self.assertEqual((self.home / ATTEMPT).stat().st_mode & 0o777, 0o700)
        self.assertTrue((self.home / ATTEMPT / "stage-and-plan-receipt.json").exists())
        for name, value in self.payload["files"].items():
            p = self.home / ATTEMPT / "procedure" / name
            self.assertEqual(hashlib.sha256(p.read_bytes()).hexdigest(), value["sha256"])
            self.assertEqual(p.stat().st_mode & 0o777, 0o600)

    def test_fixed_attempt_cannot_repeat_or_overwrite_receipt(self):
        self.review()
        p = self.home / ATTEMPT / "stage-and-plan-receipt.json"
        before = p.read_bytes()
        result = self.review()
        self.assertEqual(result["reason"], "ATTEMPT_FOLDER_OCCUPIED_PRESERVE_AND_STOP")
        self.assertEqual(p.read_bytes(), before)
        self.assertEqual(len(self.calls), 2)

    def test_changed_binary_stops_before_claim(self):
        self.put(self.node + "/node", b"changed")
        self.assertEqual(self.review()["reason"], "INPUT_HASH_MISMATCH")
        self.assertFalse((self.home / ATTEMPT).exists())

    def test_changed_build_receipt_stops_before_claim(self):
        self.put(self.build + "/build-receipt.json", b"changed")
        self.assertEqual(self.review()["reason"], "INPUT_HASH_MISMATCH")
        self.assertEqual(self.calls, [])

    def test_changed_source_metadata_stops_before_claim(self):
        self.put(self.source + "/package.json", b"changed")
        self.assertEqual(self.review()["reason"], "INPUT_HASH_MISMATCH")
        self.assertEqual(self.calls, [])

    def test_hash_pinned_node_receipt_above_old_128k_limit_is_accepted(self):
        raw = json.dumps({"review": "x" * (192 * 1024)}).encode()
        self.payload["pins"]["nodeReceipt"] = self.put(
            self.node + "/qualification-receipt.json", raw)
        result = self.review()
        self.assertEqual(result["status"], "PRIVATE_TOOL_STAGED_AND_READ_ONLY_PLAN_COMPLETED_NOT_QUALIFIED")
        self.assertNotIn("inputCheck", result)
        self.assertEqual(len(self.calls), 2)

    def test_receipt_cap_matches_maintained_producer_contract(self):
        source = (HERE / "production-dependency-inputs.mjs").read_text()
        cap = re.search(r"export function json\(file, pin, maximum = (\d+) \* 1024 \*\* 2\)", source)
        self.assertIsNotNone(cap)
        self.assertEqual(M.RECEIPT_LIMIT, int(cap[1]) * 1024**2)
        self.assertEqual(M.NODE_LIMIT, 128 * 1024**2)
        self.assertEqual(M.SOURCE_METADATA_LIMIT, 16 * 1024**2)

    def test_hash_pinned_build_receipt_above_old_2m_limit_is_accepted(self):
        raw = json.dumps({"changes": "x" * (3 * 1024**2)}).encode()
        self.payload["pins"]["buildReceipt"] = self.put(
            self.build + "/build-receipt.json", raw)
        self.assertEqual(self.review()["status"],
                         "PRIVATE_TOOL_STAGED_AND_READ_ONLY_PLAN_COMPLETED_NOT_QUALIFIED")

    def test_large_receipt_still_requires_original_hash(self):
        self.put(self.node + "/qualification-receipt.json", b"x" * (192 * 1024))
        result = self.review()
        self.assertEqual(result["reason"], "INPUT_HASH_MISMATCH")
        self.assertEqual(result["inputCheck"]["role"], "NODE_QUALIFICATION_RECEIPT")
        self.assertFalse(result["attemptClaimed"])
        self.assertFalse((self.home / ATTEMPT).exists())
        self.assertEqual(self.calls, [])

    def test_receipt_above_shared_cap_reports_role_and_sizes_before_claim(self):
        p = self.home / self.node / "qualification-receipt.json"
        with p.open("r+b") as f:
            f.truncate(M.RECEIPT_LIMIT + 1)
        result = self.review()
        self.assertEqual(result["reason"], "INPUT_SIZE_LIMIT")
        self.assertEqual(result["inputCheck"], {
            "role": "NODE_QUALIFICATION_RECEIPT",
            "observedBytes": M.RECEIPT_LIMIT + 1, "maximumBytes": M.RECEIPT_LIMIT})
        self.assertFalse(result["attemptClaimed"])
        self.assertFalse((self.home / ATTEMPT).exists())
        self.assertEqual(self.calls, [])

    def test_source_metadata_limit_is_unchanged_and_labeled(self):
        p = self.home / self.source / "package.json"
        with p.open("r+b") as f:
            f.truncate(M.SOURCE_METADATA_LIMIT + 1)
        result = self.review()
        self.assertEqual(result["reason"], "INPUT_SIZE_LIMIT")
        self.assertEqual(result["inputCheck"]["role"], "SOURCE_METADATA:package.json")
        self.assertEqual(result["inputCheck"]["maximumBytes"], 16 * 1024**2)
        self.assertFalse(result["attemptClaimed"])
        self.assertEqual(self.calls, [])

    def test_failed_tool_stage_keeps_attempt_and_never_runs_dependency_plan(self):
        def fail(*args):
            self.calls.append(args)
            raise M.Refusal("PLAN_PROCESS_REFUSED")
        result = self.review(fail)
        self.assertEqual(result["reason"], "PLAN_PROCESS_REFUSED")
        self.assertEqual(len(self.calls), 1)
        self.assertTrue((self.home / ATTEMPT / "stage-and-plan-receipt.json").exists())

    def test_modified_embedded_procedure_refuses_and_preserves_claim(self):
        name = next(iter(self.payload["files"]))
        self.payload["files"][name]["text"] += "\n"
        result = self.review()
        self.assertEqual(result["reason"], "PROCEDURE_HASH_MISMATCH")
        self.assertTrue(result["attemptClaimed"])
        self.assertEqual(self.calls, [])

    def test_approved_and_review_packages_differ_only_in_authority(self):
        before, after = R.payload(False), R.payload(True)
        self.assertEqual(before.pop("authority"), "NOT_GRANTED")
        self.assertEqual(after.pop("authority"), "APPROVED_SINGLE_TOOL_STAGE_AND_READ_ONLY_PLAN")
        self.assertEqual(before, after)
        self.assertEqual(len(after["files"]), 9)
        self.assertIn("EXECUTION LOCKED", R.render(False))
        self.assertLess(max(map(len, R.command(False).splitlines())), 256)
