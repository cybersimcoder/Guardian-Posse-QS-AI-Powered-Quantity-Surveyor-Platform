import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("zo_client", ROOT / "artifacts/guardianposse-grid/src/lib/zo-cloud-connect.py")
client = importlib.util.module_from_spec(spec)
spec.loader.exec_module(client)
ID = "109b1b7c-dab9-40e1-abed-000000000001"


class ZoPairingClientTests(unittest.TestCase):
    def setup_pair(self, home):
        calls = []
        def http(path, body=None, token=None):
            calls.append((path, body, token))
            return 201, {"id": ID, "verificationPath": f"/guardianposse-grid/pi-fleet?zoConnection={ID}"}
        result = client.start(Path(home), http)
        return result, calls

    def response(self, token, status=200):
        return status, {"schema": "gp.zo.synthetic-connection-check.v1", "connectionId": ID,
                        "status": "PENDING_APPROVAL" if status == 202 else "AUTHENTICATED_SYNTHETIC_READ",
                        "scope": client.SCOPE, "liveEvidenceAccess": False,
                        "providerIdentityVerified": False, "airGapConnected": False, "productionReady": False}

    def test_secret_generated_locally_only_hash_sent_no_secret_in_output(self):
        with tempfile.TemporaryDirectory() as home:
            result, calls = self.setup_pair(home)
            state = Path(result["privateStateFile"])
            private = json.loads(state.read_text())
            self.assertEqual(state.stat().st_mode & 0o077, 0)
            self.assertEqual(state.parent.stat().st_mode & 0o077, 0)
            self.assertEqual(set(calls[0][1]), {"secretSha256"})
            self.assertNotIn(private["secret"], json.dumps(calls))
            self.assertNotIn(private["secret"], json.dumps(result))
            def http(path, body=None, token=None):
                self.assertEqual(token, f"gpzc_{ID}.{private['secret']}")
                return self.response(token)
            checked = client.check(state, http)
            self.assertEqual(checked["status"], "AUTHENTICATED_SYNTHETIC_READ")
            self.assertNotIn(private["secret"], json.dumps(checked))

    def test_pending_expired_and_revoked_are_not_success(self):
        with tempfile.TemporaryDirectory() as home:
            result, _ = self.setup_pair(home)
            self.assertEqual(client.check(result["privateStateFile"], lambda *a, **kw: self.response(None, 202))["status"], "PENDING_APPROVAL")
            self.assertEqual(client.check(result["privateStateFile"], lambda *a, **kw: (401, {}))["status"], "EXPIRED_REVOKED_OR_INVALID")

    def test_wrong_origin_claim_or_privilege_response_is_refused(self):
        with tempfile.TemporaryDirectory() as home:
            result, _ = self.setup_pair(home)
            state = Path(result["privateStateFile"])
            data = json.loads(state.read_text())
            data["cloudBase"] = "https://elsewhere.example"
            state.write_text(json.dumps(data))
            with self.assertRaises(ValueError):
                client.check(state, lambda *a, **kw: self.fail("must not send credential"))
        with tempfile.TemporaryDirectory() as home:
            result, _ = self.setup_pair(home)
            def http(*a, **kw):
                status, response = self.response(None)
                response["liveEvidenceAccess"] = True
                return status, response
            with self.assertRaises(ValueError):
                client.check(result["privateStateFile"], http)

    def test_symlinks_insecure_permissions_and_overwrite_are_refused(self):
        with tempfile.TemporaryDirectory() as home:
            result, _ = self.setup_pair(home)
            state = Path(result["privateStateFile"])
            link = Path(home) / "link"
            link.symlink_to(state)
            with self.assertRaises(OSError):
                client.check(link)
            os.chmod(state, 0o644)
            with self.assertRaises(ValueError):
                client.check(state)
            before = state.read_bytes()
            with self.assertRaises(FileExistsError):
                self.setup_pair(home)
            self.assertEqual(before, state.read_bytes())


if __name__ == "__main__":
    unittest.main()
