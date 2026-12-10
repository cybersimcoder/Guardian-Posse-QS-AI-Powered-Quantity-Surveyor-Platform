import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import pty
import shutil
from types import SimpleNamespace
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "owner_stage", Path(__file__).with_name("stage-pi2-owner.py"))
stage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stage)
TICKET = "12345678-1234-1234-1234-123456789abc." + "a" * 43
OTHER_TICKET = "87654321-1234-1234-1234-123456789abc." + "b" * 43
IDENTITY = {"publicKeyPem": "PUBLIC_TEST_FIXTURE",
            "publicKeyFingerprintSha256": "a" * 64}
SERVICES = {
    stage.UNITS[0]: {"ActiveState": "inactive", "SubState": "dead", "MainPID": "0"},
    stage.UNITS[1]: {"ActiveState": "active", "SubState": "running", "MainPID": "1485"},
    stage.UNITS[2]: {"ActiveState": "active", "SubState": "running", "MainPID": "1483"},
}


class StageTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.root = Path(self.directory.name) / "isolated-owner-stage"
        self.output = io.StringIO()
        self.stack = contextlib.ExitStack()
        self.addCleanup(self.directory.cleanup)
        self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(stage, "ROOT", self.root))

    def environment(self):
        real_fstat = os.fstat
        def owned(fd):
            info = real_fstat(fd)
            return SimpleNamespace(st_uid=0, st_mode=info.st_mode, st_size=info.st_size)
        def directory(path):
            path.mkdir(mode=0o700, exist_ok=True)
        for target, value in [
            (stage.os, ("geteuid", 0)),
            (stage.platform, ("system", "Linux")),
            (stage.platform, ("machine", "aarch64")),
        ]:
            self.stack.enter_context(patch.object(target, value[0], return_value=value[1]))
        self.stack.enter_context(patch.object(stage.os, "fstat", side_effect=owned))
        self.stack.enter_context(patch.object(stage, "private_dir", side_effect=directory))
        self.stack.enter_context(patch.object(stage, "require_terminal"))
        self.services = self.stack.enter_context(
            patch.object(stage, "service_snapshot", return_value=SERVICES))
        self.identity = self.stack.enter_context(
            patch.object(stage, "public_identity", return_value=IDENTITY))
        self.prompt = self.stack.enter_context(
            patch.object(stage.getpass, "getpass", return_value=TICKET))
        self.enroll = self.stack.enter_context(patch.object(stage, "enroll"))
        self.stack.enter_context(contextlib.redirect_stdout(self.output))

    def test_default_is_read_only_without_service_or_network_actions(self):
        with patch.object(stage, "service_snapshot") as services, \
             patch.object(stage, "public_identity") as identity, \
             patch.object(stage, "enroll") as enroll:
            result = stage.execute()
        self.assertEqual(result["status"], "READ_ONLY_NO_ACTION")
        self.assertFalse(self.root.exists())
        services.assert_not_called()
        identity.assert_not_called()
        enroll.assert_not_called()

    def test_new_stage_is_isolated_and_enrolls_only_new_identity(self):
        self.environment()
        report = stage.execute(stage_requested=True)
        self.assertEqual(report["status"], "ENROLLED_AWAITING_READBACK")
        self.assertRegex(report["nodeId"], r"^pi2-pentesting-owner-[a-f0-9]{12}$")
        self.assertNotEqual(report["nodeId"], "pi2-pentesting")
        self.assertFalse(report["senderStarted"])
        self.assertFalse(report["activePentestReady"])
        self.assertEqual(report["ownerBindingReceiverReadback"], "PENDING")
        self.assertTrue(report["serviceSnapshotUnchanged"])
        directory = Path(report["stageDirectory"])
        self.assertEqual(json.loads((directory / "agent.json").read_text())["enrolled"], True)
        self.assertNotIn(TICKET, self.output.getvalue())
        self.assertNotIn(TICKET, "".join(p.read_text() for p in self.root.rglob("*.json")))
        self.assertEqual(self.enroll.call_count, 1)

    def test_repeat_stage_does_not_generate_key_or_reenroll(self):
        self.environment()
        first = stage.execute(stage_requested=True)
        self.identity.reset_mock()
        self.enroll.reset_mock()
        again = stage.execute(stage_requested=True)
        self.assertEqual(again["status"], "STAGE_ALREADY_EXISTS_NO_ACTION")
        self.assertEqual(first["stageDirectory"], again["stageDirectory"])
        self.identity.assert_not_called()
        self.enroll.assert_not_called()

    def test_unknown_network_outcome_retains_stage_and_same_key(self):
        self.environment()
        self.enroll.side_effect = TimeoutError()
        report = stage.execute(stage_requested=True)
        self.assertEqual(report["status"], "STAGE_RETAINED_REVIEW_REQUIRED")
        metadata = json.loads((Path(report["stageDirectory"]) / "stage.json").read_text())
        self.assertEqual(metadata["phase"], "ENROLLMENT_OUTCOME_PENDING")
        self.assertEqual(metadata["ticketId"], TICKET.split(".")[0])
        self.assertNotIn(TICKET, json.dumps(metadata))
        self.enroll.side_effect = None
        resumed = stage.execute(resume=True)
        self.assertEqual(resumed["status"], "ENROLLED_AWAITING_READBACK")
        self.assertEqual(self.identity.call_args.args[1], False)

    def test_resume_rejects_different_ticket_before_posting(self):
        self.environment()
        self.enroll.side_effect = TimeoutError()
        stage.execute(stage_requested=True)
        self.enroll.reset_mock()
        self.prompt.return_value = OTHER_TICKET
        report = stage.execute(resume=True)
        self.assertEqual(report["status"], "STAGE_RETAINED_REVIEW_REQUIRED")
        self.assertIn("original ticket ID", report["reason"])
        self.enroll.assert_not_called()

    def test_confirmed_resume_does_not_prompt_or_post_again(self):
        self.environment()
        stage.execute(stage_requested=True)
        self.enroll.reset_mock()
        self.prompt.reset_mock()
        report = stage.execute(resume=True)
        self.assertEqual(report["status"], "ENROLLED_AWAITING_READBACK")
        self.enroll.assert_not_called()
        self.prompt.assert_not_called()

    def test_missing_retained_directory_is_never_recreated(self):
        self.environment()
        report = stage.execute(stage_requested=True)
        directory = Path(report["stageDirectory"])
        (directory / "data").rmdir()
        for item in directory.iterdir():
            item.unlink()
        directory.rmdir()
        self.identity.reset_mock()
        with self.assertRaises(ValueError):
            stage.execute(stage_requested=True)
        self.assertFalse(directory.exists())
        self.identity.assert_not_called()

    def test_changed_public_fingerprint_blocks_resume(self):
        self.environment()
        stage.execute(stage_requested=True)
        self.enroll.reset_mock()
        self.identity.return_value = {**IDENTITY, "publicKeyFingerprintSha256": "b" * 64}
        report = stage.execute(resume=True)
        self.assertEqual(report["status"], "STAGE_RETAINED_REVIEW_REQUIRED")
        self.enroll.assert_not_called()

    def test_no_terminal_blocks_before_any_directory_or_key(self):
        self.environment()
        with patch.object(stage, "require_terminal", side_effect=OSError()):
            with self.assertRaises(OSError):
                stage.execute(stage_requested=True)
        self.assertFalse(self.root.exists())
        self.identity.assert_not_called()
        self.enroll.assert_not_called()

    def test_wrong_host_is_rejected_before_services_or_writes(self):
        with patch.object(stage.os, "geteuid", return_value=0), \
             patch.object(stage.platform, "system", return_value="Darwin"), \
             patch.object(stage, "service_snapshot") as services:
            with self.assertRaises(ValueError):
                stage.execute(stage_requested=True)
            services.assert_not_called()
        self.assertFalse(self.root.exists())

    def test_running_pentest_service_blocks_key_creation(self):
        self.environment()
        self.services.return_value = {**SERVICES, stage.UNITS[0]:
            {"ActiveState": "active", "SubState": "running", "MainPID": "123"}}
        with self.assertRaises(ValueError):
            stage.execute(stage_requested=True)
        self.identity.assert_not_called()
        self.enroll.assert_not_called()

    def test_resume_never_adopts_legacy_node_id(self):
        self.environment()
        first = stage.execute(stage_requested=True)
        path = Path(first["stageDirectory"]) / "stage.json"
        value = json.loads(path.read_text())
        value["nodeId"] = "pi2-pentesting"
        value["keyId"] = "pi2-pentesting-ed25519"
        path.write_text(json.dumps(value))
        self.enroll.reset_mock()
        with self.assertRaises(ValueError):
            stage.execute(resume=True)
        self.enroll.assert_not_called()

    def test_real_private_directory_rejects_symlink(self):
        target = Path(self.directory.name) / "target"
        target.mkdir()
        self.root.symlink_to(target)
        with self.assertRaises(ValueError):
            stage.private_dir(self.root)

    def test_ticket_id_is_public_uuid_only_and_invalid_values_not_reflected(self):
        self.assertEqual(stage.ticket_id(TICKET), TICKET.split(".")[0])
        with self.assertRaises(ValueError) as error:
            stage.ticket_id("sensitive-bad-input")
        self.assertNotIn("sensitive-bad-input", str(error.exception))

    def test_real_terminal_guard_works_with_nonseekable_pty(self):
        master, slave = pty.openpty()
        try:
            copied = os.dup(slave)
            with patch.object(stage.os, "open", return_value=copied):
                stage.require_terminal()
            with self.assertRaises(OSError):
                os.fstat(copied)
        finally:
            os.close(master)
            os.close(slave)

    def test_enrollment_uses_exact_https_endpoint_no_proxy_or_redirect(self):
        record = {"nodeId": "pi2-pentesting-owner-" + "1" * 12, "apiBaseUrl": stage.API}
        record["keyId"] = record["nodeId"] + "-ed25519"
        payload = {"key": {**record, "algorithm": "Ed25519", "status": "active"}}
        class Response(io.BytesIO):
            status = 201
        response = Response(json.dumps(payload).encode())
        with patch.object(stage.ssl, "create_default_context"), \
             patch.object(stage.urllib.request, "HTTPSHandler"), \
             patch.object(stage.urllib.request, "build_opener") as factory:
            factory.return_value.open.return_value = response
            stage.enroll(record, IDENTITY, TICKET)
        handlers = factory.call_args.args
        self.assertEqual(handlers[0].proxies, {})
        self.assertIsInstance(handlers[1], stage.NoRedirect)
        self.assertIsNone(handlers[1].redirect_request(None))
        request = factory.return_value.open.call_args.args[0]
        self.assertEqual(request.full_url, "https://guardianposse.com/api/telemetry/pi2/enroll")
        self.assertEqual(request.get_method(), "POST")
        self.assertNotIn(TICKET, request.full_url)
        self.assertNotIn(TICKET, request.data.decode())
        self.assertEqual(json.loads(request.data)["publicKeyPem"], IDENTITY["publicKeyPem"])

    def test_enrollment_rejects_mismatched_receiver_identity(self):
        record = {"nodeId": "pi2-pentesting-owner-" + "1" * 12,
                  "keyId": "pi2-pentesting-owner-" + "1" * 12 + "-ed25519"}
        class Response(io.BytesIO):
            status = 201
        response = Response(json.dumps({"key": {"nodeId": "wrong"}}).encode())
        with patch.object(stage.ssl, "create_default_context"), \
             patch.object(stage.urllib.request, "HTTPSHandler"), \
             patch.object(stage.urllib.request, "build_opener") as factory:
            factory.return_value.open.return_value = response
            with self.assertRaises(ValueError):
                stage.enroll(record, IDENTITY, TICKET)

    def test_new_stage_pins_primary_cloud_destination(self):
        self.environment()
        report = stage.execute(stage_requested=True)
        directory = Path(report["stageDirectory"])
        self.assertEqual(json.loads((directory / "stage.json").read_text())["apiBaseUrl"], stage.API)
        self.assertEqual(json.loads((directory / "agent.json").read_text())["apiBaseUrl"], stage.API)

    def test_old_stage_timeout_resume_preserves_legacy_origin_and_identity(self):
        self.environment()
        self.enroll.side_effect = TimeoutError()
        report = stage.execute(stage_requested=True)
        directory = Path(report["stageDirectory"])
        record = json.loads((directory / "stage.json").read_text())
        record.pop("apiBaseUrl")
        (directory / "stage.json").write_text(json.dumps(record))
        config = json.loads((directory / "agent.json").read_text())
        config["apiBaseUrl"] = stage.LEGACY_API
        (directory / "agent.json").write_text(json.dumps(config))
        self.enroll.side_effect = None
        result = stage.execute(resume=True)
        self.assertEqual(result["status"], "ENROLLED_AWAITING_READBACK")
        self.assertEqual(json.loads((directory / "agent.json").read_text())["apiBaseUrl"], stage.LEGACY_API)
        self.assertEqual(self.enroll.call_args.args[0]["apiBaseUrl"], stage.LEGACY_API)
        self.assertFalse(self.identity.call_args.args[1])

    def test_staged_origin_cannot_be_silently_changed_or_used_as_an_arbitrary_upstream(self):
        for record, config in [
            ({"apiBaseUrl": stage.API}, {"apiBaseUrl": stage.LEGACY_API}),
            ({}, {"apiBaseUrl": "https://untrusted.example"}),
            ({"apiBaseUrl": stage.API + "/api-server"}, None),
        ]:
            with self.assertRaises(ValueError):
                stage.stage_api(record, config)

    def test_real_node_generates_ed25519_fixture_without_outputting_private_key(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Workspace Node unavailable")
        directory = Path(self.directory.name) / "crypto-fixture"
        (directory / "data").mkdir(parents=True)
        real_run = stage.subprocess.run
        def local_node(arguments, **kwargs):
            return real_run([node, *arguments[1:]], **kwargs)
        with patch.object(stage.subprocess, "run", side_effect=local_node):
            public = stage.public_identity(directory, True)
        self.assertTrue(public["publicKeyPem"].startswith("-----BEGIN PUBLIC KEY-----"))
        self.assertRegex(public["publicKeyFingerprintSha256"], r"^[a-f0-9]{64}$")
        private_path = directory / "data/identity-ed25519.pem"
        self.assertEqual(private_path.stat().st_mode & 0o777, 0o600)
        self.assertNotIn("PRIVATE", json.dumps(public))


if __name__ == "__main__":
    unittest.main()
