import hashlib
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, HERE / filename)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


M = load("preparation_handoff", "prepare_dependencies_handoff.py")
sys.path.insert(0, str(HERE))
try:
    R = load("preparation_renderer", "render_dependency_preparation.py")
    from preparation_fixture_payload import fixture_payload
finally:
    sys.path.pop(0)
STAGE = "GuardianPosse-release-input-plan.ccbab141b6e1"
OUTPUT = "GuardianPosse-production-dependencies.ccbab141b6e1"


class PreparationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name).resolve()
        # Only the runner/UI fixtures use synthetic metadata. The production
        # renderer's fixed historical hash is exercised separately below.
        renderer_payload = patch.object(R, "payload", side_effect=fixture_payload)
        renderer_payload.start()
        self.addCleanup(renderer_payload.stop)
        self.payload = fixture_payload(True)
        previous = R.render_stage_plan.payload(False)
        for name, value in previous["files"].items():
            self.put(STAGE + "/procedure/" + name, value["text"].encode())
        observed = {"status": "PRIVATE_TOOL_STAGED_AND_READ_ONLY_PLAN_COMPLETED_NOT_QUALIFIED",
                    "attemptClaimed": True}
        self.put(STAGE + "/stage-and-plan-receipt.json", json.dumps(observed).encode())
        self.payload["precedingPlanObservationSha256"] = hashlib.sha256(
            json.dumps(observed, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
        runtime = "GuardianPosse-Node-build-runtime.6xeq0wn6"
        self.payload["pins"]["node"] = self.put(runtime + "/node", b"NEVER EXECUTE FIXTURE")
        self.payload["pins"]["nodeReceipt"] = self.put(runtime + "/qualification-receipt.json", b"{}")
        self.calls = []
        self.space = patch.object(M.os, "statvfs", return_value=SimpleNamespace(
            f_bavail=20 * 1024**3, f_frsize=1))
        self.space.start()
        self.addCleanup(self.space.stop)

    def put(self, name, raw):
        p = self.home / name
        p.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        p.write_bytes(raw)
        p.chmod(0o600)
        return hashlib.sha256(raw).hexdigest()

    def simulate(self, argv, env):
        self.calls.append((argv, env))
        return {"status": "PRODUCTION_DEPENDENCIES_STAGED_NOT_QUALIFIED",
                "payloadExecuted": False, "releaseReady": False, "pnpmExecutionAttempted": True}

    def review(self, runner=None):
        return M.prepare(self.home, self.payload, native_check=False, run=runner or self.simulate)

    def test_unapproved_command_refuses_before_reading_inputs(self):
        self.payload["authority"] = "NOT_GRANTED"
        with patch.object(Path, "lstat", side_effect=AssertionError("input touched")):
            report = self.review()
        self.assertEqual(report["reason"], "CONNECTED_DEPENDENCY_PREPARATION_NOT_APPROVED")
        self.assertEqual(self.calls, [])

    def test_approved_fixture_uses_exact_producer_fetch_output_and_no_global_configuration(self):
        before = {str(p.relative_to(self.home)): p.read_bytes()
                  for p in self.home.rglob("*") if p.is_file()}
        report = self.review()
        self.assertEqual(report["status"], "DEPENDENCY_CANDIDATE_CREATED_NOT_QUALIFIED")
        self.assertFalse(report["releaseReady"])
        self.assertFalse(report["applicationExecuted"])
        self.assertEqual(len(self.calls), 1)
        argv, env = self.calls[0]
        self.assertIn("--materialize", argv)
        self.assertIn("--fetch", argv)
        self.assertNotIn("--plan", argv)
        self.assertEqual(argv[argv.index("--output") + 1], str(self.home / OUTPUT))
        self.assertEqual(argv[argv.index("--pnpm-root") + 1], str(self.home / STAGE / "pnpm"))
        self.assertNotIn("NODE_OPTIONS", env)
        self.assertNotIn("npm_config_registry", env)
        self.assertEqual(env["GIT_OPTIONAL_LOCKS"], "0")
        self.assertEqual(before, {str(p.relative_to(self.home)): p.read_bytes()
                                  for p in self.home.rglob("*") if p.is_file()})

    def test_changed_preceding_observation_refuses(self):
        self.put(STAGE + "/stage-and-plan-receipt.json", b'{"attemptClaimed":false}')
        self.assertEqual(self.review()["reason"], "PRECEDING_PLAN_OBSERVATION_MISMATCH")
        self.assertEqual(self.calls, [])

    def test_modified_procedure_refuses(self):
        name = next(iter(self.payload["procedureFiles"]))
        self.put(STAGE + "/procedure/" + name, b"changed")
        self.assertEqual(self.review()["reason"], "INPUT_HASH_MISMATCH")
        self.assertEqual(self.calls, [])

    def test_linked_procedure_is_not_followed(self):
        name = next(iter(self.payload["procedureFiles"]))
        p = self.home / STAGE / "procedure" / name
        p.unlink()
        p.symlink_to(self.home / STAGE / "stage-and-plan-receipt.json")
        self.assertEqual(self.review()["reason"], "UNSAFE_INPUT_FILE")
        self.assertEqual(self.calls, [])

    def test_occupied_output_is_preserved(self):
        self.put(OUTPUT + "/keep", b"KEEP")
        self.assertEqual(self.review()["reason"], "OUTPUT_OCCUPIED_PRESERVE_AND_STOP")
        self.assertEqual((self.home / OUTPUT / "keep").read_bytes(), b"KEEP")
        self.assertEqual(self.calls, [])

    def test_insufficient_space_refuses_before_execution(self):
        with patch.object(M.os, "statvfs", return_value=SimpleNamespace(f_bavail=1, f_frsize=1)):
            self.assertEqual(self.review()["reason"], "TEN_GIB_FREE_SPACE_REQUIRED")
        self.assertEqual(self.calls, [])
        self.assertFalse((self.home / OUTPUT).exists())

    def test_failure_preserves_candidate_without_automatic_retry(self):
        def fail(argv, env):
            self.calls.append((argv, env))
            self.put(OUTPUT + "/partial", b"KEEP")
            raise M.Refusal("PRODUCER_REFUSED_PRESERVE_OUTPUT")
        report = self.review(fail)
        self.assertEqual(report["reason"], "PRODUCER_REFUSED_PRESERVE_OUTPUT")
        self.assertEqual(len(self.calls), 1)
        self.assertEqual((self.home / OUTPUT / "partial").read_bytes(), b"KEEP")
        self.assertIsNone(report["packageManagerExecutionAttempted"])

    def test_synthetic_payload_authority_and_renderer_locked_ui(self):
        before, after = R.payload(False), R.payload(True)
        self.assertEqual(before.pop("authority"), "NOT_GRANTED")
        self.assertEqual(after.pop("authority"), "APPROVED_SINGLE_CONNECTED_DEPENDENCY_PREPARATION")
        self.assertEqual(before, after)
        self.assertEqual(len(before["procedureFiles"]), 9)
        self.assertLess(max(map(len, R.command(False).splitlines())), 256)
        self.assertIn("EXECUTION LOCKED", R.render(False))
        self.assertIn('type="button" disabled', R.render(False))
        self.assertNotIn('type="button" disabled', R.render(True))


class HistoricalRendererTests(unittest.TestCase):
    def test_current_source_cannot_reissue_the_historical_grant(self):
        for approved in (False, True):
            with self.subTest(approved=approved):
                with self.assertRaisesRegex(ValueError, "Previously staged procedure package changed"):
                    R.payload(approved)
