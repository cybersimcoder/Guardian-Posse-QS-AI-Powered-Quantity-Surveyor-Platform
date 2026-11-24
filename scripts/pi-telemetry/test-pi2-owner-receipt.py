import contextlib
import copy
import importlib.util
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "owner_receipt", Path(__file__).with_name("check-pi2-owner-receipt.py"))
check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check)
stage = check.stage
NODE = "pi2-pentesting-owner-" + "1" * 12
FINGERPRINT = "a" * 64
SERVICES = {
    stage.UNITS[0]: {"ActiveState": "inactive", "SubState": "dead", "MainPID": "0"},
    stage.UNITS[1]: {"ActiveState": "active", "SubState": "running", "MainPID": "1485"},
    stage.UNITS[2]: {"ActiveState": "active", "SubState": "running", "MainPID": "1483"},
}


class ReceiptTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.stack = contextlib.ExitStack()
        self.addCleanup(self.stack.close)
        self.root = Path(self.temporary.name) / "root"
        self.directory = self.root / "candidate-test"
        (self.directory / "data").mkdir(parents=True)
        self.stack.enter_context(patch.object(stage, "ROOT", self.root))

    def write(self, name, value):
        (self.directory / name).write_text(json.dumps(value))

    def environment(self):
        (self.root / "lock").touch(mode=0o600)
        (self.root / "current.json").write_text(json.dumps({"directory": str(self.directory)}))
        self.write("stage.json", {"phase": "ENROLLED_AWAITING_READBACK", "nodeId": NODE,
                                 "keyId": NODE + "-ed25519", "publicKeyFingerprintSha256": FINGERPRINT})
        self.write("agent.json", {"apiBaseUrl": stage.API, "nodeId": NODE,
                                 "keyId": NODE + "-ed25519", "role": "pentest", "enrolled": True})
        self.stack.enter_context(patch.object(check.os, "geteuid", return_value=0))
        self.stack.enter_context(patch.object(check.platform, "system", return_value="Linux"))
        self.stack.enter_context(patch.object(check.platform, "machine", return_value="aarch64"))
        original_fstat = os.fstat
        def owned(fd):
            value = original_fstat(fd)
            return SimpleNamespace(st_uid=0, st_mode=value.st_mode, st_size=value.st_size)
        self.stack.enter_context(patch.object(check.os, "fstat", side_effect=owned))
        self.stack.enter_context(patch.object(stage, "private_dir"))
        self.stack.enter_context(patch.object(check, "protected_existing_directory"))
        self.stack.enter_context(patch.object(stage, "read_json",
                                            side_effect=lambda path: json.loads(path.read_text())))
        self.services = self.stack.enter_context(
            patch.object(stage, "service_snapshot", return_value=SERVICES))
        def crypto(directory, fingerprint, receipt, mode):
            result = copy.deepcopy(receipt)
            if mode == "sign":
                result["signature"] = check.base64.b64encode(b"x" * 64).decode()
            return {"receipt": result, "receiptHash": check.receipt_hash(result)}
        self.crypto = self.stack.enter_context(patch.object(check, "crypto_operation", side_effect=crypto))
        def receiver(wire, api=stage.API):
            # Network attempt occurs only after exact bytes + pending intent are fsynced.
            journal = json.loads((self.directory / "one-shot-receipt.json").read_text())
            self.assertEqual(journal["phase"], "POST_OUTCOME_PENDING")
            self.assertEqual(journal["receiptBytes"], wire)
            receipt = json.loads(wire)
            return {"ok": True, "receipt": {"accepted": True, "nodeId": receipt["nodeId"],
                    "epochSeq": 1, "verification": {"status": "verified", "method": "Ed25519",
                    "keyId": receipt["keyId"], "receiptHash": check.receipt_hash(receipt),
                    "verifiedAt": "2026-10-20T21:20:00.000Z"}}}
        self.send = self.stack.enter_context(patch.object(check, "send_receipt", side_effect=receiver))

    def run_check(self, **kwargs):
        return check.execute(send=True, node=NODE, fingerprint=FINGERPRINT, **kwargs)

    def test_default_is_read_only(self):
        with patch.object(stage, "service_snapshot") as services, \
                patch.object(check, "crypto_operation") as crypto, \
                patch.object(check, "send_receipt") as sender:
            self.assertEqual(check.execute(), {"status": "READ_ONLY_NO_ACTION"})
            services.assert_not_called()
            crypto.assert_not_called()
            sender.assert_not_called()

    def test_inspection_never_reads_key_signs_posts_or_writes(self):
        self.environment()
        before = {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()}
        with patch.object(stage, "write_json") as writes, \
                patch.object(stage, "public_identity") as identity, \
                patch.object(stage, "resolve_stage") as resolving:
            result = check.execute(inspect=True, node=NODE, fingerprint=FINGERPRINT)
        self.assertEqual(result["status"], "INSPECTION_PASSED")
        self.assertEqual(result["failedChecks"], [])
        self.assertFalse(result["receiptJournalPresent"])
        self.assertFalse(result["signingAttempted"])
        writes.assert_not_called()
        identity.assert_not_called()
        resolving.assert_not_called()
        stage.private_dir.assert_not_called()
        self.crypto.assert_not_called()
        self.send.assert_not_called()
        self.assertEqual({p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()}, before)

    def test_inspection_names_config_mismatch_without_echoing_values(self):
        self.environment()
        path = self.directory / "agent.json"
        config = json.loads(path.read_text())
        config["apiBaseUrl"] = "sensitive-untrusted-value"
        config["role"] = "not-pentest"
        path.write_text(json.dumps(config))
        result = check.execute(inspect=True, node=NODE, fingerprint=FINGERPRINT)
        self.assertEqual(result["status"], "INSPECTION_FAILED")
        self.assertEqual(result["failedChecks"], ["configApiMatches", "configRolePentest"])
        self.assertNotIn("sensitive-untrusted-value", json.dumps(result))
        self.crypto.assert_not_called()
        self.send.assert_not_called()

    def test_inspection_reports_exact_metadata_failure_step_safely(self):
        self.environment()
        stage.read_json.side_effect = ValueError("sensitive-decoder-diagnostic")
        result = check.execute(inspect=True, node=NODE, fingerprint=FINGERPRINT)
        self.assertEqual(result["status"], "INSPECTION_BLOCKED")
        self.assertEqual(result["failedStep"], "stage_marker_and_directories")
        self.assertNotIn("sensitive-decoder", json.dumps(result))
        self.crypto.assert_not_called()
        self.send.assert_not_called()

    def test_inspection_does_not_create_a_missing_staging_root(self):
        self.environment()
        absent = self.root / "not-present"
        with patch.object(stage, "ROOT", absent):
            result = check.execute(inspect=True, node=NODE, fingerprint=FINGERPRINT)
        self.assertEqual(result["status"], "INSPECTION_BLOCKED")
        self.assertEqual(result["failedStep"], "staging_root")
        self.assertFalse(absent.exists())
        self.crypto.assert_not_called()
        self.send.assert_not_called()

    def test_one_metadata_receipt_and_no_existing_stage_file_changes(self):
        self.environment()
        originals = {p: p.read_bytes() for p in self.directory.glob("*.json")}
        result = self.run_check()
        self.assertEqual(result["status"], "ACKNOWLEDGED_AWAITING_READBACK")
        self.assertTrue(result["serviceSnapshotUnchanged"])
        self.assertFalse(result["senderServiceStarted"])
        self.assertFalse(result["activePentestReady"])
        self.assertEqual(self.send.call_count, 1)
        receipt = json.loads(self.send.call_args.args[0])
        self.assertEqual(receipt["payload"], check.PAYLOAD)
        self.assertEqual(receipt["prevReceiptHash"], "GENESIS")
        self.assertEqual(receipt["epochSeq"], 1)
        for path, content in originals.items():
            self.assertEqual(path.read_bytes(), content)

    def test_repeat_acknowledged_check_does_not_sign_or_post(self):
        self.environment()
        self.run_check()
        self.crypto.reset_mock()
        self.send.reset_mock()
        result = self.run_check()
        self.assertEqual(result["status"], "ALREADY_ACKNOWLEDGED_NO_POST")
        self.assertEqual(self.crypto.call_args.args[-1], "verify")
        self.send.assert_not_called()

    def test_timeout_requires_explicit_retry_of_exact_bytes(self):
        self.environment()
        receiver = self.send.side_effect
        self.send.side_effect = TimeoutError("arbitrary private peer text")
        result = self.run_check()
        self.assertEqual(result["status"], "RETAINED_RECEIPT_REVIEW_REQUIRED")
        self.assertEqual(result["reason"], "TimeoutError")
        original = self.send.call_args.args[0]
        self.send.reset_mock()
        self.send.side_effect = receiver
        self.assertEqual(self.run_check()["status"], "RETAINED_RECEIPT_REVIEW_REQUIRED")
        self.send.assert_not_called()
        self.crypto.reset_mock()
        recovered = check.execute(retry=True, node=NODE, fingerprint=FINGERPRINT)
        self.assertEqual(recovered["status"], "ACKNOWLEDGED_AWAITING_READBACK")
        self.assertEqual(self.send.call_args.args[0], original)
        self.assertEqual(self.crypto.call_args.args[-1], "verify")

    def test_retry_cannot_create_a_new_receipt(self):
        self.environment()
        result = check.execute(retry=True, node=NODE, fingerprint=FINGERPRINT)
        self.assertEqual(result["status"], "BLOCKED_RETAIN_FILES")
        self.crypto.assert_not_called()
        self.send.assert_not_called()

    def test_wrong_node_or_fingerprint_blocks_before_signing(self):
        self.environment()
        with self.assertRaises(ValueError):
            check.execute(send=True, node=NODE, fingerprint="b" * 64)
        with self.assertRaises(ValueError):
            check.execute(send=True, node="pi2-pentesting", fingerprint=FINGERPRINT)
        self.crypto.assert_not_called()
        self.send.assert_not_called()

    def test_pentest_service_must_stay_stopped(self):
        self.environment()
        self.services.return_value = {**SERVICES, stage.UNITS[0]:
                                     {"ActiveState": "active", "SubState": "running", "MainPID": "123"}}
        with self.assertRaises(ValueError):
            self.run_check()
        self.crypto.assert_not_called()
        self.send.assert_not_called()

    def test_wrong_host_blocks_before_services(self):
        self.environment()
        with patch.object(check.platform, "machine", return_value="x86_64"):
            with self.assertRaises(ValueError):
                self.run_check()
        self.services.assert_not_called()
        self.crypto.assert_not_called()

    def test_changed_service_snapshot_is_not_success(self):
        self.environment()
        changed = copy.deepcopy(SERVICES)
        changed[stage.UNITS[1]]["MainPID"] = "999"
        self.services.side_effect = [SERVICES, changed]
        self.assertEqual(self.run_check()["status"], "SERVICE_STATE_CHANGED_REVIEW_REQUIRED")

    def test_mismatched_confirmation_retains_original_receipt(self):
        self.environment()
        self.send.side_effect = lambda wire, api: {"ok": True, "receipt": {"accepted": True}}
        result = self.run_check()
        self.assertEqual(result["status"], "RETAINED_RECEIPT_REVIEW_REQUIRED")
        journal = json.loads((self.directory / "one-shot-receipt.json").read_text())
        self.assertEqual(journal["phase"], "POST_OUTCOME_PENDING")
        self.assertNotIn("ack", journal)

    def test_confirmation_binds_each_identity_and_verification_field(self):
        receipt = {"nodeId": NODE, "keyId": NODE + "-ed25519"}
        digest = "c" * 64
        original = {"ok": True, "receipt": {"accepted": True, "nodeId": NODE,
                    "epochSeq": 1, "verification": {"status": "verified", "method": "Ed25519",
                    "keyId": receipt["keyId"], "receiptHash": digest,
                    "verifiedAt": "2026-10-20T21:20:00.000Z"}}}
        cases = [
            ((), "ok", False), (("receipt",), "accepted", False),
            (("receipt",), "nodeId", "pi2-pentesting"), (("receipt",), "epochSeq", 2),
            (("receipt",), "epochSeq", True),
            (("receipt", "verification"), "status", "legacy"),
            (("receipt", "verification"), "method", "unknown"),
            (("receipt", "verification"), "keyId", "wrong"),
            (("receipt", "verification"), "receiptHash", "d" * 64),
            (("receipt", "verification"), "verifiedAt", "invalid"),
        ]
        for path, key, value in cases:
            with self.subTest(field=path + (key,), value=value):
                changed = copy.deepcopy(original)
                target = changed
                for part in path:
                    target = target[part]
                target[key] = value
                with self.assertRaises(ValueError):
                    check.confirm_response(changed, receipt, digest)

    def test_tampered_payload_is_not_posted(self):
        self.environment()
        self.run_check()
        path = self.directory / "one-shot-receipt.json"
        journal = json.loads(path.read_text())
        receipt = json.loads(journal["receiptBytes"])
        receipt["payload"]["scanRequested"] = True
        journal["receiptBytes"] = check.canonical(receipt) + "\n"
        path.write_text(json.dumps(journal))
        self.send.reset_mock()
        self.assertEqual(self.run_check()["status"], "BLOCKED_RETAIN_FILES")
        self.send.assert_not_called()

    def test_symlinked_journal_is_not_followed(self):
        self.environment()
        target = self.root / "unrelated"
        target.write_text("unchanged")
        (self.directory / "one-shot-receipt.json").symlink_to(target)
        self.assertEqual(self.run_check()["status"], "BLOCKED_RETAIN_FILES")
        self.assertEqual(target.read_text(), "unchanged")
        self.crypto.assert_not_called()
        self.send.assert_not_called()

    def test_http_contract_disables_proxy_redirect_and_sends_no_credentials(self):
        class Response(io.BytesIO):
            status = 200
        with patch.object(check.ssl, "create_default_context") as tls, \
                patch.object(check.urllib.request, "HTTPSHandler"), \
                patch.object(check.urllib.request, "build_opener") as factory:
            factory.return_value.open.return_value = Response(b'{"ok":true}')
            check.send_receipt('{"metadata":"fixture"}\n')
        self.assertEqual(tls.call_args.kwargs["cafile"], "/etc/ssl/certs/ca-certificates.crt")
        self.assertEqual(factory.call_args.args[0].proxies, {})
        self.assertIsNone(factory.call_args.args[1].redirect_request(None))
        request = factory.return_value.open.call_args.args[0]
        self.assertEqual(request.full_url, "https://guardianposse.com/api/telemetry/ingest")
        self.assertEqual(request.data, b'{"metadata":"fixture"}\n')
        self.assertIsNone(request.get_header("Authorization"))
        self.assertEqual(factory.return_value.open.call_args.kwargs["timeout"], 15)

    def test_retained_legacy_stage_readback_and_exact_retry_keep_legacy_destination(self):
        self.environment()
        config = json.loads((self.directory / "agent.json").read_text())
        config["apiBaseUrl"] = stage.LEGACY_API
        self.write("agent.json", config)
        self.assertEqual(check.execute(inspect=True, node=NODE, fingerprint=FINGERPRINT)["status"], "INSPECTION_PASSED")
        receiver = self.send.side_effect
        self.send.side_effect = TimeoutError()
        self.run_check()
        original = self.send.call_args.args[0]
        self.send.side_effect = receiver
        result = check.execute(retry=True, node=NODE, fingerprint=FINGERPRINT)
        self.assertEqual(result["status"], "ACKNOWLEDGED_AWAITING_READBACK")
        self.assertEqual(self.send.call_args.args, (original, stage.LEGACY_API))

    def test_real_crypto_matches_actual_receiver_verifier(self):
        node, pnpm = shutil.which("node"), shutil.which("pnpm")
        if not node or not pnpm:
            self.skipTest("Workspace Node/pnpm unavailable")
        real_run = subprocess.run
        generated = real_run([node, "--input-type=module", "-", str(self.directory), "fresh"],
                             input=stage.NODE_PROGRAM, capture_output=True, text=True, timeout=15)
        self.assertEqual(generated.returncode, 0)
        identity = json.loads(generated.stdout)
        unsigned = {"formatVersion": 1, "nodeId": NODE, "keyId": NODE + "-ed25519",
                    "algorithm": "Ed25519", "epochSeq": 1, "issuedAt": "2026-10-20T21:20:00.000Z",
                    "prevReceiptHash": "GENESIS", "payload": dict(check.PAYLOAD),
                    "role": check.PAYLOAD["role"], "label": check.PAYLOAD["label"]}
        def fixture_node(arguments, **kwargs):
            # Only fixture UID checking differs; native code always requires root ownership.
            program = kwargs["input"].replace("s.uid !== 0", "s.uid !== process.getuid()")
            return real_run([node, *arguments[1:]], **{**kwargs, "input": program})
        with patch.object(check.subprocess, "run", side_effect=fixture_node):
            signed = check.crypto_operation(self.directory, identity["publicKeyFingerprintSha256"],
                                            unsigned, "sign")
            check.validate_receipt(signed["receipt"], NODE)
            verified = check.crypto_operation(self.directory, identity["publicKeyFingerprintSha256"],
                                              signed["receipt"], "verify")
            self.assertEqual(verified, signed)
            with self.assertRaises(RuntimeError):
                check.crypto_operation(self.directory, "b" * 64, signed["receipt"], "verify")
            tampered = copy.deepcopy(signed["receipt"])
            tampered["signature"] = check.base64.b64encode(b"\0" * 64).decode()
            with self.assertRaises(RuntimeError):
                check.crypto_operation(self.directory, identity["publicKeyFingerprintSha256"],
                                       tampered, "verify")
        script = (
            "import {verifySignedTelemetryReceipt} from './src/services/pi-telemetry-evidence.ts';"
            "import fs from 'node:fs';"
            "const x=JSON.parse(fs.readFileSync(0,'utf8'));"
            "console.log(JSON.stringify(verifySignedTelemetryReceipt(x.receipt,x.publicKeyPem)));")
        result = real_run([pnpm, "--filter", "@workspace/api-server", "exec", "tsx", "--eval", script],
                          input=json.dumps({**signed, "publicKeyPem": identity["publicKeyPem"]}),
                          text=True, capture_output=True, timeout=45)
        self.assertEqual(result.returncode, 0)
        receiver = json.loads(result.stdout)
        self.assertTrue(receiver["ok"])
        self.assertEqual(receiver["receiptHash"], signed["receiptHash"])
        self.assertNotIn("PRIVATE", json.dumps(signed))
        self.assertEqual((self.directory / "data/identity-ed25519.pem").stat().st_mode & 0o777, 0o600)

    def test_packaged_console_loads_exact_sources_and_defaults_read_only(self):
        spec = importlib.util.spec_from_file_location(
            "builder", Path(__file__).with_name("build-pi2-receipt-console.py"))
        builder = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(builder)
        block = builder.build(NODE, FINGERPRINT)
        self.assertLess(max(map(len, block.splitlines())), 300)
        source = block.split("\n", 1)[1].rsplit("\nGP_OWNER_RECEIPT\n", 1)[0]
        namespace = {"__name__": "packaged_fixture"}
        with patch.dict(check.sys.modules):
            exec(compile(source, "packaged-fixture", "exec"), namespace)
            self.assertEqual(namespace["execute"](), {"status": "READ_ONLY_NO_ACTION"})
        self.assertIn("--expected-fingerprint " + FINGERPRINT, block.splitlines()[0])
        inspection = builder.build(NODE, FINGERPRINT, inspect=True)
        self.assertIn(" --inspect ", inspection.splitlines()[0])
        self.assertNotIn(" --send ", inspection.splitlines()[0])
        with self.assertRaises(ValueError):
            builder.build("pi2-pentesting", FINGERPRINT)


if __name__ == "__main__":
    unittest.main()
