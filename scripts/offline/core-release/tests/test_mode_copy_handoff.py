import hashlib
import importlib.util
import json
from pathlib import Path
import stat
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, HERE / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


M = load("mode_copy_handoff", "mode_copy_preparation_handoff.py")
sys.path.insert(0, str(HERE))
try:
    R = load("mode_copy_renderer", "render_mode_copy_review.py")
    from preparation_fixture_payload import fixture_payload
finally:
    sys.path.pop(0)


class ModeCopyHandoffTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name).resolve()
        # Exercise copy-mode runner behavior with synthetic preceding metadata,
        # not a newly self-approved copy of a consumed historical package.
        previous_payload = patch.object(R.render_dependency_preparation, "payload",
                                        side_effect=fixture_payload)
        previous_payload.start()
        self.addCleanup(previous_payload.stop)
        self.payload = R.payload(True)
        from render_stage_plan import payload
        for name, value in payload(False)["files"].items():
            self.put(M.STAGE + "/procedure/" + name, value["text"].encode())
        self.payload["pins"]["precedingPlanReceipt"] = self.put(
            M.STAGE + "/stage-and-plan-receipt.json", b'{"attemptClaimed":true}')
        self.payload["pins"]["stoppedReceipt"] = self.put(
            M.STOPPED + "/dependency-bundle-receipt.json", json.dumps({
                "reason": "STAGED_SOURCE_DRIFT", "sourceCommit": self.payload["pins"]["sourceCommit"]
            }).encode())
        self.payload["pins"]["buildReceipt"] = self.put(
            "GuardianPosseHub-isolated-build.v8Lsk5/build-receipt.json", b"{}")
        self.payload["pins"]["node"] = self.put(M.RUNTIME + "/node", b"NEVER_EXECUTE_FIXTURE")
        self.payload["pins"]["nodeReceipt"] = self.put(M.RUNTIME + "/qualification-receipt.json", b"{}")
        self.calls = []
        p = patch.object(M.os, "statvfs", return_value=SimpleNamespace(f_bavail=30 * 1024**3, f_frsize=1))
        p.start()
        self.addCleanup(p.stop)

    def put(self, name, raw):
        file = self.home / name
        file.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        file.write_bytes(raw)
        file.chmod(0o600)
        return hashlib.sha256(raw).hexdigest()

    def old_snapshot(self):
        return {str(p.relative_to(self.home)): (p.read_bytes(), p.stat().st_mode, p.stat().st_mtime_ns)
                for p in self.home.rglob("*") if stat.S_ISREG(p.lstat().st_mode)
                and p.relative_to(self.home).parts[0] != M.ATTEMPT}

    def simulate(self, argv, env):
        self.calls.append((argv, env))
        return {"status": "MODE_AWARE_DEPENDENCY_CANDIDATE_NOT_QUALIFIED",
                "releaseReady": False, "originalRetainedInputsReverification": "PASS",
                "applicationExecuted": False, "packageManagerExecutionAttempted": True}

    def call(self, runner=None):
        return M.prepare(self.home, self.payload, native_check=False, run=runner or self.simulate)

    def test_locked_review_refuses_before_any_input_reads_or_writes(self):
        self.payload["authority"] = "NOT_GRANTED"
        with patch.object(Path, "lstat", side_effect=AssertionError("input touched")):
            result = self.call()
        self.assertEqual(result["reason"], "MODE_COPY_CONNECTED_PREPARATION_NOT_APPROVED")
        self.assertFalse(result["attemptClaimed"])
        self.assertFalse((self.home / M.ATTEMPT).exists())
        self.assertEqual(self.calls, [])

    def test_native_gate_does_not_treat_policy_as_execution_consent(self):
        with patch.object(M.platform, "system", return_value="Linux"):
            result = M.prepare(self.home, self.payload)
        self.assertEqual(result["reason"], "NON_ROOT_ARM64_MAC_REQUIRED")
        self.assertFalse((self.home / M.ATTEMPT).exists())

    def test_fixture_claims_once_copies_exact_procedure_and_preserves_all_old_inputs(self):
        before = self.old_snapshot()
        result = self.call()
        self.assertEqual(result["status"], "MODE_COPY_DEPENDENCY_CANDIDATE_CREATED_NOT_QUALIFIED")
        self.assertTrue(result["attemptClaimed"])
        self.assertFalse(result["releaseReady"])
        self.assertEqual(len(self.calls), 1)
        argv, env = self.calls[0]
        self.assertTrue(argv[4].endswith("/run-compiled-cli-preparation.mjs"))
        self.assertIn("--materialize", argv)
        self.assertIn("--fetch", argv)
        self.assertEqual(argv[argv.index("--output") + 1], str(self.home / M.ATTEMPT / "candidate"))
        self.assertEqual(argv[argv.index("--pnpm-root") + 1], str(self.home / M.STAGE / "pnpm"))
        self.assertEqual(argv[argv.index("--stopped-receipt") + 1],
                         str(self.home / M.STOPPED / "dependency-bundle-receipt.json"))
        self.assertNotIn("NODE_OPTIONS", env)
        self.assertNotIn("npm_config_registry", env)
        self.assertEqual(env["GIT_OPTIONAL_LOCKS"], "0")
        self.assertEqual(len(result["procedureFiles"]), 13)
        for name, pin in result["procedureFiles"].items():
            file = self.home / M.ATTEMPT / "procedure" / name
            self.assertEqual(hashlib.sha256(file.read_bytes()).hexdigest(), pin)
            self.assertEqual(file.stat().st_mode & 0o777, 0o600)
        self.assertEqual(before, self.old_snapshot())
        again = self.call()
        self.assertEqual(again["reason"], "ATTEMPT_OCCUPIED_PRESERVE_AND_STOP")
        self.assertEqual(len(self.calls), 1)

    def test_occupied_claim_is_never_reset_or_renamed(self):
        self.put(M.ATTEMPT + "/keep", b"PRESERVE")
        self.assertEqual(self.call()["reason"], "ATTEMPT_OCCUPIED_PRESERVE_AND_STOP")
        self.assertEqual((self.home / M.ATTEMPT / "keep").read_bytes(), b"PRESERVE")
        self.assertEqual(self.calls, [])

    def test_twenty_gib_guard_refuses_before_claim(self):
        with patch.object(M.os, "statvfs", return_value=SimpleNamespace(f_bavail=19 * 1024**3, f_frsize=1)):
            result = self.call()
        self.assertEqual(result["reason"], "TWENTY_GIB_FREE_SPACE_REQUIRED")
        self.assertFalse((self.home / M.ATTEMPT).exists())

    def test_changed_historical_procedure_refuses_before_claim(self):
        name = next(iter(self.payload["historicalFiles"]))
        self.put(M.STAGE + "/procedure/" + name, b"CHANGED")
        self.assertEqual(self.call()["reason"], "INPUT_HASH_MISMATCH")
        self.assertFalse((self.home / M.ATTEMPT).exists())

    def test_changed_stopped_receipt_refuses_before_claim(self):
        self.put(M.STOPPED + "/dependency-bundle-receipt.json", b"CHANGED")
        self.assertEqual(self.call()["reason"], "INPUT_HASH_MISMATCH")
        self.assertEqual(self.calls, [])

    def test_linked_input_is_not_followed(self):
        file = self.home / M.RUNTIME / "qualification-receipt.json"
        file.unlink()
        file.symlink_to(self.home / M.STAGE / "stage-and-plan-receipt.json")
        self.assertEqual(self.call()["reason"], "UNSAFE_INPUT_FILE")
        self.assertEqual(self.calls, [])

    def test_changed_embedded_new_procedure_refuses_before_claim(self):
        name = next(iter(self.payload["newFiles"]))
        self.payload["newFiles"][name]["text"] += "\nCHANGED"
        self.assertEqual(self.call()["reason"], "NEW_PROCEDURE_BYTES_MISMATCH")
        self.assertFalse((self.home / M.ATTEMPT).exists())

    def test_producer_failure_preserves_claim_without_retry(self):
        def fail(argv, env):
            self.calls.append((argv, env))
            self.put(M.ATTEMPT + "/partial", b"KEEP")
            raise M.Refusal("PRODUCER_REFUSED_PRESERVE_OUTPUT")
        result = self.call(fail)
        self.assertEqual(result["reason"], "PRODUCER_REFUSED_PRESERVE_OUTPUT")
        self.assertTrue(result["attemptClaimed"])
        self.assertIsNone(result["packageManagerExecutionAttempted"])
        self.assertEqual((self.home / M.ATTEMPT / "partial").read_bytes(), b"KEEP")
        self.assertEqual(len(self.calls), 1)

    def test_unverified_or_ready_result_is_not_accepted(self):
        def wrong(argv, env):
            result = self.simulate(argv, env)
            result["releaseReady"] = True
            return result
        self.assertEqual(self.call(wrong)["reason"], "UNEXPECTED_RESULT_PRESERVE_OUTPUT")
        self.assertTrue((self.home / M.ATTEMPT).exists())

    def test_fixture_renderer_is_locked_and_only_authority_changes_when_enabled(self):
        a, b = R.payload(False), R.payload(True)
        self.assertEqual(a.pop("authority"), "NOT_GRANTED")
        self.assertEqual(b.pop("authority"), "APPROVED_SINGLE_MODE_COPY_CONNECTED_PREPARATION")
        self.assertEqual(a, b)
        self.assertIn('type="button" disabled', R.render(False))
        self.assertIn("REVIEW ONLY — DO NOT RUN", R.render(False))
        self.assertLess(max(map(len, R.command(False).splitlines())), 256)


class HistoricalModeRendererTests(unittest.TestCase):
    def test_changed_procedure_cannot_reissue_a_mode_copy_grant(self):
        for approved in (False, True):
            with self.subTest(approved=approved):
                with self.assertRaisesRegex(ValueError, "Previously staged procedure package changed"):
                    R.payload(approved)
