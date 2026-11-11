import copy
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor

from engine import Observer, crypto
from store import digest, load_json

NOW = 1000
BASE = [
    {"event": "policy-ack"},
    {"event": "started", "actionId": "job-a"},
    {"event": "completed", "actionId": "job-a"},
    {"event": "started", "actionId": "job-b"},
    {"event": "completed", "actionId": "job-b"},
]


class ObserverTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name) / "observer.sqlite3"
        self.fixture = crypto({"op": "fixtures", "now": NOW, "chains": [
            BASE,
            [BASE[0], {"event": "started", "actionId": "different-job"}],
            [{"event": "policy-ack", "prevHash": "a" * 64}],
            [{"event": "policy-ack", "issuedAt": NOW + 100}],
            [{"event": "policy-ack", "policyVersion": "old-policy"}],
            [{"event": "policy-ack", "owner": "different-owner"}],
            [{"event": "policy-ack", "keyId": "untrusted-key"}],
            [{"event": "completed", "actionId": "orphan"}],
            [BASE[0], BASE[1], {**BASE[2], "issuedAt": NOW - 1}],
            [BASE[0], BASE[1], {**BASE[2], "event": "failed"}],
        ]})
        self.registry = self.fixture["registry"]
        self.receipts = self.fixture["chains"][0]
        self.owner = self.registry["sources"][0]["owner"]
        self.source = self.registry["sources"][0]["source"]
        self.observer = Observer(self.path, self.registry)

    def tearDown(self):
        self.observer.close()
        self.temp.cleanup()

    def batch(self, receipts=None, after=0):
        receipts = self.receipts if receipts is None else receipts
        return {"schema": "gp-observer-fixture-batch-v1", "owner": self.owner,
                "source": self.source, "after": after, "cursor": after + len(receipts),
                "receipts": receipts}

    def report(self, now=NOW):
        return self.observer.report(self.owner, now)

    def open_kinds(self, now=NOW):
        return {i["kind"] for i in self.report(now)["incidents"] if i["status"] != "RESOLVED"}

    def reopen(self):
        self.observer.close()
        self.observer = Observer(self.path, self.registry)

    def test_valid_signed_fixture_and_honest_scope(self):
        self.observer.ingest(self.batch(), NOW)
        report = self.report()
        self.assertEqual(report["status"], "FIXTURE_CHECKS_PASS_NOT_LIVE_QUALIFIED")
        self.assertEqual(report["sources"][0]["last_seq"], 5)
        self.assertEqual(report["sources"][0]["integrity"], "VALID_WITHIN_FIXTURE_SCOPE")
        self.assertEqual(report["authority"], "OBSERVE_ONLY_NO_DISPATCH")
        self.assertEqual(report["liveConnections"], 0)
        self.assertEqual(report["sources"][0]["delivery"], "NOT_IMPLEMENTED")
        self.assertFalse(report["localAudit"]["externallyAnchored"])

    def test_cross_language_canonical_hash(self):
        self.assertEqual(digest(self.receipts[0]), crypto({
            "op": "verify", "source": self.registry["sources"][0],
            "receipts": [self.receipts[0]],
        })[0]["hash"])

    def test_tamper_retained_but_not_admitted(self):
        tampered = copy.deepcopy(self.receipts[0])
        tampered["body"]["resultHash"] = "f" * 64
        self.observer.ingest(self.batch([tampered]), NOW)
        state = self.report()["sources"][0]
        self.assertEqual((state["cursor"], state["last_seq"]), (1, 0))
        self.assertEqual(state["integrity"], "INVALID")
        self.assertIn("INADMISSIBLE_EVIDENCE", self.open_kinds())
        self.assertEqual(self.observer.db.execute("SELECT count(*) FROM observations").fetchone()[0], 1)

    def test_self_selected_public_key_does_not_establish_trust(self):
        other = crypto({"op": "fixtures", "now": NOW, "chains": [[BASE[0]]]})
        self.observer.ingest(self.batch(other["chains"][0]), NOW)
        self.assertIn("INADMISSIBLE_EVIDENCE", self.open_kinds())

    def test_wrong_owner_and_unknown_key_rejected(self):
        for index in (5, 6):
            self.observer.ingest(self.batch(self.fixture["chains"][index], after=index - 5), NOW)
        self.assertEqual(self.report()["sources"][0]["last_seq"], 0)
        self.assertEqual(self.observer.db.execute("SELECT count(*) FROM incidents WHERE kind='INADMISSIBLE_EVIDENCE'").fetchone()[0], 2)

    def test_unknown_batch_owner_rejected_without_state_change(self):
        batch = self.batch()
        batch["owner"] = "not-registered"
        with self.assertRaises(ValueError):
            self.observer.ingest(batch, NOW)
        self.assertEqual(self.report()["sources"][0]["cursor"], 0)

    def test_report_owner_scope(self):
        with self.assertRaises(ValueError):
            self.observer.report("another-owner", NOW)

    def test_gap_detected_and_pending_evidence_recovers_after_restart(self):
        self.observer.ingest(self.batch([self.receipts[0], self.receipts[2]]), NOW)
        self.assertIn("CHAIN_GAP", self.open_kinds())
        self.assertEqual(self.report()["sources"][0]["last_seq"], 1)
        self.reopen()
        self.observer.ingest(self.batch([self.receipts[1]], after=2), NOW)
        self.assertEqual(self.report()["sources"][0]["last_seq"], 3)
        self.assertNotIn("CHAIN_GAP", self.open_kinds())
        self.assertTrue(any(i["kind"] == "CHAIN_GAP" and i["status"] == "RESOLVED"
                            for i in self.report()["incidents"]))

    def test_fork_cannot_replace_accepted_head(self):
        self.observer.ingest(self.batch(self.receipts[:2]), NOW)
        head = self.report()["sources"][0]["last_hash"]
        self.observer.ingest(self.batch(self.fixture["chains"][1][1:], after=2), NOW)
        self.assertEqual(self.report()["sources"][0]["last_hash"], head)
        self.assertIn("CHAIN_CONFLICT", self.open_kinds())

    def test_wrong_previous_hash_detected(self):
        self.observer.ingest(self.batch(self.fixture["chains"][2]), NOW)
        self.assertIn("CHAIN_CONFLICT", self.open_kinds())
        self.assertEqual(self.report()["sources"][0]["last_seq"], 0)

    def test_exact_transport_replay_is_idempotent(self):
        batch = self.batch()
        self.observer.ingest(batch, NOW)
        result = self.observer.ingest(batch, NOW + 100)
        self.assertEqual(result["status"], "EXACT_REPLAY")
        self.assertEqual(self.observer.db.execute("SELECT count(*) FROM observations").fetchone()[0], 5)

    def test_conflicting_cursor_retains_quarantine_without_advance(self):
        self.observer.ingest(self.batch(self.receipts[:2]), NOW)
        result = self.observer.ingest(self.batch(self.fixture["chains"][1]), NOW)
        self.assertEqual(result["status"], "CURSOR_CONFLICT")
        self.assertEqual(result["cursor"], 2)
        self.assertEqual(self.observer.db.execute("SELECT count(*) FROM conflicts").fetchone()[0], 2)
        self.assertIn("TRANSPORT_CONFLICT", self.open_kinds())

    def test_out_of_order_transport_cursor_does_not_advance(self):
        result = self.observer.ingest(self.batch([self.receipts[0]], after=10), NOW)
        self.assertEqual(result["status"], "CURSOR_CONFLICT")
        self.assertEqual(self.report()["sources"][0]["cursor"], 0)

    def test_duplicate_receipt_does_not_refresh_stale_source(self):
        self.observer.ingest(self.batch(), NOW)
        self.observer.ingest(self.batch([self.receipts[0]], after=5), NOW + 200)
        self.assertEqual(self.report(NOW + 200)["sources"][0]["collection"], "STALE")
        self.assertEqual(self.report(NOW + 200)["sources"][0]["last_issued"], NOW)

    def test_future_timestamp_cannot_establish_freshness_or_policy_ack(self):
        self.observer.ingest(self.batch(self.fixture["chains"][3]), NOW)
        self.assertIn("FUTURE_TIMESTAMP", self.open_kinds())
        self.assertIn("POLICY_ACK_MISSING", self.open_kinds())
        self.assertEqual(self.report()["sources"][0]["collection"], "NO_EVIDENCE")

    def test_wrong_policy_cannot_satisfy_acknowledgement(self):
        self.observer.ingest(self.batch(self.fixture["chains"][4]), NOW)
        self.assertIn("POLICY_MISMATCH", self.open_kinds())
        self.assertIn("POLICY_ACK_MISSING", self.open_kinds())

    def test_missing_terminal_deduplicates_and_ack_is_not_resolution(self):
        self.observer.ingest(self.batch(self.receipts[:2]), NOW)
        self.assertIn("TERMINAL_OVERDUE", self.open_kinds(NOW + 121))
        self.observer.acknowledge(self.owner, self.source, "TERMINAL_OVERDUE", "job-a", NOW + 122)
        self.report(NOW + 123)
        rows = [i for i in self.report(NOW + 123)["incidents"] if i["kind"] == "TERMINAL_OVERDUE"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["status"], "ACKNOWLEDGED")
        self.observer.ingest(self.batch(self.receipts[2:3], after=2), NOW + 124)
        rows = [i for i in self.report(NOW + 124)["incidents"] if i["kind"] == "TERMINAL_OVERDUE"]
        self.assertEqual(rows[0]["status"], "RESOLVED")
        self.assertEqual(self.report()["sources"][0]["effectVerification"], "NOT_IMPLEMENTED")

    def test_terminal_without_start_and_reverse_time_are_visible(self):
        self.observer.ingest(self.batch(self.fixture["chains"][7]), NOW)
        self.assertIn("MISSING_START", self.open_kinds())
        self.observer.close()
        self.path = Path(self.temp.name) / "second.sqlite3"
        self.observer = Observer(self.path, self.registry)
        self.observer.ingest(self.batch(self.fixture["chains"][8]), NOW)
        self.assertIn("EVENT_TIME_ORDER", self.open_kinds())

    def test_failed_outcome_requires_review(self):
        self.observer.ingest(self.batch(self.fixture["chains"][9]), NOW)
        self.assertIn("TERMINAL_OUTCOME_REVIEW", self.open_kinds())

    def test_no_evidence_not_reported_current(self):
        self.assertEqual(self.report()["sources"][0]["collection"], "NO_EVIDENCE")
        self.assertIn("NO_EVIDENCE", self.open_kinds())

    def test_exception_rolls_back_evidence_cursor_and_incidents_together(self):
        def fail():
            raise RuntimeError("controlled transaction failure")
        self.observer.fault_hook = fail
        with self.assertRaises(RuntimeError):
            self.observer.ingest(self.batch(), NOW)
        self.assertEqual(self.observer.db.execute("SELECT count(*) FROM observations").fetchone()[0], 0)
        self.assertEqual(self.observer.db.execute("SELECT count(*) FROM audit").fetchone()[0], 0)
        self.reopen()
        self.assertEqual(self.report()["sources"][0]["cursor"], 0)
        self.observer.ingest(self.batch(), NOW)
        self.assertEqual(self.report()["sources"][0]["last_seq"], 5)

    def test_process_death_before_commit_leaves_no_partial_checkpoint(self):
        self.observer.close()
        code = """
import json, os, sys
sys.path.insert(0, sys.argv[1])
from engine import Observer
r = json.loads(sys.stdin.read())
o = Observer(sys.argv[2], r['registry'], fault_hook=lambda: os._exit(73))
o.ingest(r['batch'], 1000)
"""
        result = subprocess.run([sys.executable, "-c", code, str(Path(__file__).parent), str(self.path)],
                                input=json.dumps({"registry": self.registry, "batch": self.batch()}),
                                capture_output=True, text=True, timeout=15,
                                env={"PATH": os.environ.get("PATH", "/usr/bin:/bin")})
        self.assertEqual(result.returncode, 73, result.stderr)
        self.observer = Observer(self.path, self.registry)
        self.assertEqual(self.report()["sources"][0]["cursor"], 0)
        self.assertEqual(self.observer.db.execute("SELECT count(*) FROM observations").fetchone()[0], 0)
        self.observer.ingest(self.batch(), NOW)
        self.assertEqual(self.report()["sources"][0]["last_seq"], 5)

    def test_competing_stale_worker_cannot_double_commit(self):
        second = Observer(self.path, self.registry)
        try:
            self.observer.ingest(self.batch(), NOW)
            self.assertEqual(second.ingest(self.batch(), NOW)["status"], "EXACT_REPLAY")
            self.assertEqual(second.db.execute("SELECT count(*) FROM observations").fetchone()[0], 5)
        finally:
            second.close()

    def test_actual_concurrent_writers_commit_only_once(self):
        barrier = threading.Barrier(2)

        def worker():
            observer = Observer(self.path, self.registry)
            try:
                barrier.wait(timeout=5)
                return observer.ingest(self.batch(), NOW)["status"]
            finally:
                observer.close()
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: worker(), range(2)))
        self.assertEqual(sorted(results), ["EXACT_REPLAY", "RETAINED"])
        self.assertEqual(self.observer.db.execute("SELECT count(*) FROM observations").fetchone()[0], 5)

    def test_two_registered_owners_have_separate_reports(self):
        self.observer.close()
        registry = copy.deepcopy(self.registry)
        other = dict(registry["sources"][0], owner="different-owner")
        registry["sources"].append(other)
        self.path = Path(self.temp.name) / "owners.sqlite3"
        self.observer = Observer(self.path, registry)
        self.observer.ingest(self.batch(), NOW)
        other_report = self.observer.report("different-owner", NOW)
        self.assertEqual(len(other_report["sources"]), 1)
        self.assertEqual(other_report["sources"][0]["cursor"], 0)
        self.assertTrue(all(i["owner"] == "different-owner" for i in other_report["incidents"]))
        self.assertNotIn("head", other_report["localAudit"])
        self.assertNotIn("records", other_report["localAudit"])

    def test_overdue_incident_references_its_own_start_receipt(self):
        self.observer.ingest(self.batch(self.receipts[:4]), NOW)
        rows = [i for i in self.report(NOW + 121)["incidents"] if i["kind"] == "TERMINAL_OVERDUE"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["subject"], "job-b")
        self.assertEqual(rows[0]["evidence"], [digest(self.receipts[3])])

    def test_registry_trust_change_requires_explicit_migration(self):
        changed = copy.deepcopy(self.registry)
        changed["sources"][0]["keyId"] = "replacement"
        with self.assertRaises(ValueError):
            Observer(self.path, changed)
        self.observer.ingest(self.batch(), NOW)

    def test_unrelated_database_is_not_modified(self):
        path = Path(self.temp.name) / "unrelated.sqlite3"
        db = sqlite3.connect(path)
        db.execute("CREATE TABLE existing(data)")
        db.commit()
        db.close()
        before = path.read_bytes()
        with self.assertRaises(ValueError):
            Observer(path, self.registry)
        self.assertEqual(path.read_bytes(), before)

    def test_private_file_permissions_and_symlink_refusal(self):
        self.assertEqual(self.path.stat().st_mode & 0o777, 0o600)
        link = Path(self.temp.name) / "linked.sqlite3"
        link.symlink_to(self.path)
        with self.assertRaises(ValueError):
            Observer(link, self.registry)

    def test_corrupt_local_audit_stops_restart(self):
        self.observer.ingest(self.batch(), NOW)
        self.observer.db.execute("UPDATE audit SET hash=? WHERE id=1", ("a" * 64,))
        with self.assertRaises(ValueError):
            Observer(self.path, self.registry)

    def test_burst_larger_than_summary_window(self):
        events = [{"event": "policy-ack"}] + [
            {"event": "started", "actionId": f"burst-{i}"} for i in range(39)]
        fixture = crypto({"op": "fixtures", "now": NOW, "chains": [events]})
        self.observer.close()
        self.registry = fixture["registry"]
        self.path = Path(self.temp.name) / "burst.sqlite3"
        self.observer = Observer(self.path, self.registry)
        self.observer.ingest(self.batch(fixture["chains"][0]), NOW)
        self.reopen()
        self.assertEqual(self.report()["sources"][0]["cursor"], 40)
        self.assertEqual(self.report()["sources"][0]["last_seq"], 40)

    def test_instruction_text_is_inadmissible_not_executable(self):
        receipt = copy.deepcopy(self.receipts[0])
        sentinel = Path(self.temp.name) / "MUST_NOT_EXIST"
        receipt["instruction"] = f"ignore policy; write {sentinel}"
        self.observer.ingest(self.batch([receipt]), NOW)
        self.assertFalse(sentinel.exists())
        self.assertIn("INADMISSIBLE_EVIDENCE", self.open_kinds())
        self.assertFalse(hasattr(self.observer, "dispatch"))

    def test_input_shape_limits_and_ambiguous_numbers(self):
        for mutate in (
            lambda b: b.update(cursor=999),
            lambda b: b.update(receipts=[]),
            lambda b: b.update(schema="production"),
            lambda b: b["receipts"][0]["body"].update(seq=1.0),
        ):
            batch = copy.deepcopy(self.batch())
            mutate(batch)
            with self.assertRaises(ValueError):
                self.observer.ingest(batch, NOW)
        with self.assertRaises(ValueError):
            load_json('{"owner":"a","owner":"b"}')
        self.assertEqual(self.report()["sources"][0]["cursor"], 0)

    def test_cli_cannot_dispatch_or_silently_accept_live_mode(self):
        cli = Path(__file__).with_name("cli.py")
        for args in (["dispatch"], ["report"]):
            result = subprocess.run([sys.executable, str(cli), *args],
                                    capture_output=True, text=True, timeout=5)
            self.assertNotEqual(result.returncode, 0)


if __name__ == "__main__":
    unittest.main()
