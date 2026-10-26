import concurrent.futures
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

from binding_fixtures import FixtureSigners
from binding_model import BindingModel, ZERO

NOW = 100000
OWNER = "fixture-owner-a"


class BindingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name) / "binding.sqlite3"
        self.signers = FixtureSigners()
        self.registry = self.signers.registry
        self.model = BindingModel(self.path, self.registry, fixture_only=True)

    def tearDown(self):
        self.model.close()
        self.signers.close()
        self.temp.cleanup()

    def pending(self, owner=OWNER, now=NOW, ttl=120):
        return self.model.issue(owner, now, ttl)

    def active(self):
        c = self.pending()
        self.model.consume(c["bindingId"], self.signers.approvals(c), NOW + 1)
        return c

    def event(self, c, now=NOW + 2, value="a"):
        body = self.model.event_body(c["bindingId"], value * 64, now)
        return self.signers.envelope(body)

    def test_fixture_scope_and_separate_approval_authorities(self):
        with self.assertRaisesRegex(ValueError, "FIXTURE_ONLY"):
            BindingModel(self.path, self.registry)
        for patch in [{"nodeId": "pi1-sovereign"}, {"schema": "gp-observer-pi-trust-v1"},
                      {"owners": {"clerk:real": self.registry["owners"][OWNER]}}]:
            with self.assertRaises(ValueError):
                BindingModel(self.path, {**self.registry, **patch}, fixture_only=True)
        same_role = {**self.registry, "reviewerPublicKeyPem": self.registry["owners"][OWNER]}
        with self.assertRaisesRegex(ValueError, "INDEPENDENT"):
            BindingModel(self.path, same_role, fixture_only=True)

    def test_all_three_proofs_are_required_and_role_separated(self):
        c = self.pending()
        good = self.signers.approvals(c)
        for role in good:
            bad = dict(good)
            del bad[role]
            with self.assertRaisesRegex(ValueError, "APPROVALS_REQUIRED"):
                self.model.consume(c["bindingId"], bad, NOW + 1)
        bad = {**good, "reviewer": good["owner"]}
        with self.assertRaisesRegex(ValueError, "INVALID_APPROVAL"):
            self.model.consume(c["bindingId"], bad, NOW + 1)
        bad = {**good, "owner": self.signers.signature("fixture-owner-b", "owner", c)}
        with self.assertRaisesRegex(ValueError, "INVALID_APPROVAL"):
            self.model.consume(c["bindingId"], bad, NOW + 1)
        bad = {**good, "device": self.signers.signature("fixture-owner-a", "device", c)}
        with self.assertRaisesRegex(ValueError, "INVALID_APPROVAL"):
            self.model.consume(c["bindingId"], bad, NOW + 1)
        self.assertEqual(self.model.challenge(c["bindingId"])[1], "PENDING")

    def test_every_challenge_binding_is_covered_by_signatures(self):
        c = self.pending()
        changes = {"ownerId": "fixture-owner-b", "nodeId": "fixture-other", "keyId": "fixture-other",
                   "spkiSha256": "f" * 64, "deploymentId": "fixture-other", "policyVersion": "fixture-other",
                   "bindingEpoch": 2, "nonce": "f" * 64, "expiresAt": NOW + 299,
                   "bindingId": "fixture-other", "registryHash": "f" * 64, "bindingExpiresAt": NOW + 999}
        for field, value in changes.items():
            with self.subTest(field=field):
                signatures = self.signers.approvals({**c, field: value})
                with self.assertRaisesRegex(ValueError, "INVALID_APPROVAL"):
                    self.model.consume(c["bindingId"], signatures, NOW + 1)

    def test_expired_challenge_cannot_consume_and_clock_cannot_go_back(self):
        c = self.pending(ttl=1)
        with self.assertRaisesRegex(ValueError, "CHALLENGE_EXPIRED"):
            self.model.consume(c["bindingId"], self.signers.approvals(c), NOW + 1)
        with self.assertRaisesRegex(ValueError, "CLOCK_ROLLBACK"):
            self.model.issue(OWNER, NOW - 1)
        self.assertEqual(self.model.challenge(c["bindingId"])[1], "PENDING")

    def test_success_is_synthetic_and_does_not_verify_underlying_receipts(self):
        c = self.active()
        report = self.model.admit(self.event(c), NOW + 2)
        self.assertEqual(report["observationCount"], 1)
        self.assertTrue(report["syntheticOnly"])
        self.assertEqual(report["operationalStatus"], "NOT_QUALIFIED")
        self.assertEqual(report["underlyingReceiptVerification"], "NOT_PERFORMED")
        out = json.dumps(report)
        for excluded in ["BEGIN PUBLIC KEY", '"signature"', '"nonce"', '"activationNonce"', "payload"]:
            self.assertNotIn(excluded, out)

    def test_duplicate_consume_and_exact_head_replay(self):
        c = self.active()
        with self.assertRaisesRegex(ValueError, "CHALLENGE_NOT_PENDING"):
            self.model.consume(c["bindingId"], self.signers.approvals(c), NOW + 1)
        event = self.event(c)
        first = self.model.admit(event, NOW + 2)
        self.assertEqual(self.model.admit(event, NOW + 2), first)
        conflicting = self.signers.envelope({**event["body"], "observedReceiptHash": "b" * 64})
        with self.assertRaisesRegex(ValueError, "REPLAY_CONFLICT"):
            self.model.admit(conflicting, NOW + 2)

    def test_no_event_before_consumption_or_with_guessed_activation_nonce(self):
        c = self.pending()
        with self.assertRaisesRegex(ValueError, "BOUND_OBSERVATION"):
            self.model.event_body(c["bindingId"], "a" * 64, NOW)
        self.model.consume(c["bindingId"], self.signers.approvals(c), NOW + 10)
        before = self.event(c, NOW + 9)
        with self.assertRaisesRegex(ValueError, "EVENT_TIME"):
            self.model.admit(before, NOW + 11)
        guessed = self.event(c, NOW + 11)
        guessed = self.signers.envelope({**guessed["body"], "activationNonce": "0" * 64})
        with self.assertRaisesRegex(ValueError, "EVENT_BINDING"):
            self.model.admit(guessed, NOW + 11)

    def test_version_owner_epoch_node_policy_and_chain_mismatches(self):
        c = self.active()
        good = self.event(c)
        changes = {"ownerId": "fixture-owner-b", "nodeId": "fixture-other",
                   "policyVersion": "fixture-other", "deploymentId": "fixture-other",
                   "sequence": 3, "previousHash": "f" * 64, "spkiSha256": "f" * 64}
        for field, value in [*changes.items(), ("bindingEpoch", 2), ("bindingEpoch", True)]:
            with self.assertRaisesRegex(ValueError, "EVENT_BINDING"):
                self.model.admit(self.signers.envelope({**good["body"], field: value}), NOW + 2)
        for schema in ["gp-observer-pi-verification-batch-v1", "GP-PI-RECEIPT-v1",
                       "gp-observer-pi-metadata-entry-v1"]:
            with self.assertRaisesRegex(ValueError, "LEGACY_OR_REAL"):
                self.model.admit({"body": {**good["body"], "schema": schema}, "signature": good["signature"]}, NOW + 2)

    def test_bad_signatures_stale_and_future_events_do_not_advance(self):
        c = self.active()
        event = self.event(c)
        with self.assertRaisesRegex(ValueError, "EVENT_SIGNATURE"):
            self.model.admit({**event, "signature": "A" * 86 + "=="}, NOW + 2)
        for issued, evaluated in [(NOW, NOW + 2), (NOW + 5, NOW + 2), (NOW + 2, NOW + 303)]:
            with self.assertRaisesRegex(ValueError, "EVENT_TIME"):
                self.model.admit(self.event(c, issued), evaluated)
        self.assertEqual(self.model.report(c["bindingId"])["headHash"], ZERO)

    def test_bounded_authority_and_revocation_end_admission(self):
        c = self.active()
        with self.assertRaisesRegex(ValueError, "BINDING_EXPIRED"):
            self.model.admit(self.event(c, NOW + 600), NOW + 600)
        revocation = self.model.revocation_body(c["bindingId"], NOW + 3)
        proofs = self.signers.approvals(revocation, device=False)
        with self.assertRaisesRegex(ValueError, "APPROVALS"):
            self.model.revoke(c["bindingId"], {"owner": proofs["owner"]}, NOW + 3)
        self.model.revoke(c["bindingId"], proofs, NOW + 3)
        with self.assertRaisesRegex(ValueError, "BINDING_INACTIVE"):
            self.model.admit(self.event(c, NOW + 4), NOW + 4)
        self.assertEqual(self.model.report(c["bindingId"])["bindingStatus"], "REVOKED")

    def test_revoked_pending_challenge_and_old_epoch_cannot_be_reused(self):
        first, old = self.pending(), self.pending("fixture-owner-b")
        revoke = self.model.revocation_body(first["bindingId"], NOW + 1)
        self.model.revoke(first["bindingId"], self.signers.approvals(revoke, device=False), NOW + 1)
        with self.assertRaisesRegex(ValueError, "CHALLENGE_NOT_PENDING"):
            self.model.consume(first["bindingId"], self.signers.approvals(first), NOW + 1)
        current = self.pending(now=NOW + 2)
        self.model.consume(current["bindingId"], self.signers.approvals(current), NOW + 3)
        rev = self.model.revocation_body(current["bindingId"], NOW + 4)
        self.model.revoke(current["bindingId"], self.signers.approvals(rev, device=False), NOW + 4)
        with self.assertRaisesRegex(ValueError, "STALE_BINDING_EPOCH"):
            self.model.consume(old["bindingId"], self.signers.approvals(old), NOW + 5)
        new = self.pending("fixture-owner-b", NOW + 6)
        self.assertEqual(new["bindingEpoch"], 2)

    def test_competing_owners_consume_atomically(self):
        challenges = [self.pending(), self.pending("fixture-owner-b")]
        signatures = [self.signers.approvals(c) for c in challenges]
        def attempt(i):
            model = BindingModel(self.path, self.registry, fixture_only=True)
            try:
                model.consume(challenges[i]["bindingId"], signatures[i], NOW + 1)
                return "CONSUMED"
            except ValueError as error:
                return str(error)
            finally:
                model.close()
        with concurrent.futures.ThreadPoolExecutor(2) as executor:
            outcomes = list(executor.map(attempt, [0, 1]))
        self.assertCountEqual(outcomes, ["CONSUMED", "SOURCE_ALREADY_BOUND"])
        self.assertEqual(self.model.db.execute("SELECT count(*) FROM bindings").fetchone()[0], 1)

    def test_same_challenge_concurrent_consumption_has_one_winner(self):
        challenge = self.pending()
        signatures = self.signers.approvals(challenge)
        def attempt(_):
            model = BindingModel(self.path, self.registry, fixture_only=True)
            try:
                model.consume(challenge["bindingId"], signatures, NOW + 1)
                return "CONSUMED"
            except ValueError as error:
                return str(error)
            finally:
                model.close()
        with concurrent.futures.ThreadPoolExecutor(2) as executor:
            outcomes = list(executor.map(attempt, [0, 1]))
        self.assertCountEqual(outcomes, ["CONSUMED", "CHALLENGE_NOT_PENDING"])

    def test_older_replay_and_observation_clock_rollback_do_not_advance(self):
        c = self.active()
        first = self.event(c, NOW + 2)
        self.model.admit(first, NOW + 2)
        self.model.admit(self.event(c, NOW + 4, "b"), NOW + 4)
        with self.assertRaisesRegex(ValueError, "EVENT_BINDING"):
            self.model.admit(first, NOW + 4)
        with self.assertRaisesRegex(ValueError, "EVENT_TIME_ROLLBACK"):
            self.model.admit(self.event(c, NOW + 3, "c"), NOW + 5)
        self.assertEqual(self.model.report(c["bindingId"])["observationCount"], 2)

    def test_retained_revocation_proof_is_checked_after_restart(self):
        c = self.active()
        rev = self.model.revocation_body(c["bindingId"], NOW + 3)
        self.model.revoke(c["bindingId"], self.signers.approvals(rev, device=False), NOW + 3)
        self.model.close()
        self.model = BindingModel(self.path, self.registry, fixture_only=True)
        self.assertEqual(self.model.report(c["bindingId"])["bindingStatus"], "REVOKED")
        self.model.db.execute("DELETE FROM revocations WHERE id=?", (c["bindingId"],))
        with self.assertRaisesRegex(ValueError, "REVOCATION_INTEGRITY"):
            self.model.report(c["bindingId"])

    def test_sql_failure_rolls_back_binding_and_challenge_consumption(self):
        c = self.pending()
        self.model.db.executescript("""CREATE TEMP TRIGGER fixture_abort BEFORE UPDATE ON challenges
            WHEN NEW.status='CONSUMED' BEGIN SELECT RAISE(ABORT,'fixture failure'); END;""")
        with self.assertRaises(sqlite3.IntegrityError):
            self.model.consume(c["bindingId"], self.signers.approvals(c), NOW + 1)
        self.assertEqual(self.model.challenge(c["bindingId"])[1], "PENDING")
        self.assertEqual(self.model.db.execute("SELECT count(*) FROM bindings").fetchone()[0], 0)
        self.model.db.execute("DROP TRIGGER fixture_abort")
        self.model.consume(c["bindingId"], self.signers.approvals(c), NOW + 1)

    def test_actual_subprocess_death_recovers_without_half_consumption(self):
        c = self.pending()
        source = """
import json,sys,os
from binding_model import BindingModel
r=json.load(sys.stdin)
m=BindingModel(r['path'],r['registry'],fixture_only=True)
m.db.create_function('fixture_die',0,lambda:os._exit(9))
m.db.executescript(\"CREATE TEMP TRIGGER fixture_crash BEFORE UPDATE ON challenges WHEN NEW.status='CONSUMED' BEGIN SELECT fixture_die(); END;\")
m.consume(r['id'],r['proofs'],100001)
"""
        payload = {"path": str(self.path), "registry": self.registry, "id": c["bindingId"],
                   "proofs": self.signers.approvals(c)}
        child = subprocess.run([sys.executable, "-c", source], input=json.dumps(payload), text=True,
                               cwd=Path(__file__).parent, capture_output=True, timeout=10)
        self.assertEqual(child.returncode, 9, child.stderr)
        self.assertEqual(self.model.challenge(c["bindingId"])[1], "PENDING")
        self.assertEqual(self.model.db.execute("SELECT count(*) FROM bindings").fetchone()[0], 0)
        self.model.consume(c["bindingId"], payload["proofs"], NOW + 1)

    def test_restart_registry_pinning_and_retained_event_integrity(self):
        c = self.active()
        event = self.event(c)
        report = self.model.admit(event, NOW + 2)
        self.model.close()
        self.model = BindingModel(self.path, self.registry, fixture_only=True)
        self.assertEqual(self.model.report(c["bindingId"]), report)
        changed = {**self.registry, "policyVersion": "fixture-policy-2"}
        with self.assertRaisesRegex(ValueError, "REGISTRY_CHANGED"):
            BindingModel(self.path, changed, fixture_only=True)
        self.model.db.execute("UPDATE events SET hash=?", ("f" * 64,))
        with self.assertRaisesRegex(ValueError, "EVENT_INTEGRITY"):
            self.model.report(c["bindingId"])

    def test_foreign_state_symlinks_and_unapproved_owner_are_refused(self):
        foreign = Path(self.temp.name) / "foreign.sqlite3"
        sqlite3.connect(foreign).close()
        before = foreign.read_bytes()
        with self.assertRaisesRegex(ValueError, "UNRELATED_STATE"):
            BindingModel(foreign, self.registry, fixture_only=True)
        self.assertEqual(foreign.read_bytes(), before)
        alias = Path(self.temp.name) / "alias.sqlite3"
        alias.symlink_to(self.path)
        with self.assertRaisesRegex(ValueError, "STATE_SYMLINK"):
            BindingModel(alias, self.registry, fixture_only=True)
        with self.assertRaisesRegex(ValueError, "FIXTURE_AUTHORITY"):
            self.pending("fixture-unapproved")

    def test_event_insert_failure_has_no_half_checkpoint(self):
        c = self.active()
        event = self.event(c)
        self.model.db.executescript("""CREATE TEMP TRIGGER fixture_abort BEFORE UPDATE ON bindings
            BEGIN SELECT RAISE(ABORT,'fixture failure'); END;""")
        with self.assertRaises(sqlite3.IntegrityError):
            self.model.admit(event, NOW + 2)
        self.model.db.execute("DROP TRIGGER fixture_abort")
        self.assertEqual(self.model.report(c["bindingId"])["observationCount"], 0)
        self.assertEqual(self.model.db.execute("SELECT count(*) FROM events").fetchone()[0], 0)
        self.model.admit(event, NOW + 2)


if __name__ == "__main__":
    unittest.main()
