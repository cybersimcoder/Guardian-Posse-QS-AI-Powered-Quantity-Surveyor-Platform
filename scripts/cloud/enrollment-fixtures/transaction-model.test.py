#!/usr/bin/env python3
"""Private Unix-socket PostgreSQL fixture. Never accepts a database URL."""
import concurrent.futures
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[3]
BIN = ROOT / "generated-artifacts/catalog-qualification/runtime/bin"
SQL = Path(__file__).with_name("transaction-model.sql")
HASH = "1" * 64
ACK = "2" * 64


def quoted(value):
    return "'" + value.replace("'", "''") + "'"


class EnrollmentTransactions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.geteuid() == 0:
            raise RuntimeError("Disposable fixture must not run as root")
        for name in ("initdb", "postgres", "pg_ctl", "psql", "pg_dump"):
            if not (BIN / name).is_file():
                raise RuntimeError("Build the isolated PostgreSQL 15.18 catalog fixture first")
        cls.root = Path(tempfile.mkdtemp(prefix="gp-enrollment-fixture-"))
        cls.data = cls.root / "data"
        cls.socket = cls.root / "socket"
        cls.socket.mkdir(mode=0o700)
        cls.env = {"PATH": "/usr/bin:/bin", "HOME": str(cls.root), "LANG": "C", "LC_ALL": "C"}
        cls.started = False
        cls.addClassCleanup(cls.cleanup)
        cls.tool("initdb", ["-D", str(cls.data), "-U", "fixture_admin",
                           "--auth-local=trust", "--auth-host=reject", "--no-locale", "--encoding=UTF8"])
        cls.tool("pg_ctl", ["-D", str(cls.data), "-l", str(cls.root / "server.log"),
                           "-w", "-t", "15", "-o",
                           f"-c listen_addresses='' -k {cls.socket} -p 16435 -c shared_buffers=16MB -c max_connections=16",
                           "start"])
        cls.started = True
        identity = cls.query("SELECT json_build_object('data',current_setting('data_directory'),"
                             "'listen',current_setting('listen_addresses'),'version',current_setting('server_version_num'),"
                             "'db',current_database(),'socket',inet_server_addr());")
        value = json.loads(identity.stdout)
        if value != {"data": str(cls.data), "listen": "", "version": "150018",
                     "db": "postgres", "socket": None}:
            raise RuntimeError("Disposable-cluster identity check refused")
        cls.query(SQL.read_text())

    @classmethod
    def tool(cls, name, args, text=None):
        return subprocess.run([str(BIN / name), *args], input=text, text=True,
                              env=cls.env, capture_output=True, timeout=20, check=True)

    @classmethod
    def query(cls, text, user="fixture_admin", ok=True):
        # Absolute, owned socket arguments and a clean environment override all
        # workspace PG/DATABASE_URL settings. No startup/password files are used.
        result = subprocess.run([
            str(BIN / "psql"), "-X", "-w", "-qAt", "-v", "ON_ERROR_STOP=1",
            "-h", str(cls.socket), "-p", "16435", "-U", user, "-d", "postgres"],
            input="SET statement_timeout='8s'; SET lock_timeout='5s';\n" + text,
            text=True, env={**cls.env, "PGPASSFILE": "/dev/null", "PGSERVICEFILE": "/dev/null"},
            capture_output=True, timeout=15)
        if ok and result.returncode:
            raise AssertionError(result.stderr[:1500])
        return result

    @classmethod
    def cleanup(cls):
        if cls.started or (cls.data / "postmaster.pid").exists():
            # Do not delete a cluster unless stop succeeded.
            cls.tool("pg_ctl", ["-D", str(cls.data), "-m", "fast", "-w", "-t", "15", "stop"])
        shutil.rmtree(cls.root)

    def setUp(self):
        self.query("TRUNCATE fixture_enrollment.outbox,fixture_enrollment.admissions,"
                   "fixture_enrollment.users RESTART IDENTITY CASCADE;"
                   "UPDATE fixture_enrollment.gate SET state='CLOSED',checkpoint='fixture-cp-0';")

    def prepare(self, approval="fixture-approval", digest=HASH, subject="owner@example.test",
                checkpoint="fixture-cp-0", fail=False, ok=True):
        return self.query("SELECT fixture_enrollment.prepare(" +
                          ",".join(map(quoted, [approval, digest, subject, checkpoint])) +
                          "," + str(fail).lower() + ");", "fixture_enroller", ok)

    def finalize(self, checkpoint="fixture-cp-0", ack=ACK, ok=True):
        return self.query("SELECT fixture_enrollment.finalize(" +
                          ",".join(map(quoted, ["fixture-approval", HASH, ack, checkpoint, "fixture-cp-1"])) +
                          ");", "fixture_enroller", ok)

    def state(self):
        return json.loads(self.query("SELECT json_build_object("
            "'users',(SELECT count(*) FROM fixture_enrollment.users),"
            "'active',(SELECT count(*) FROM fixture_enrollment.users WHERE active),"
            "'admissions',(SELECT count(*) FROM fixture_enrollment.admissions),"
            "'outbox',(SELECT count(*) FROM fixture_enrollment.outbox));").stdout)

    def test_01_inactive_until_ack_and_exact_retry_after_lost_reply(self):
        first = json.loads(self.prepare().stdout)
        self.assertEqual(self.state(), {"users": 1, "active": 0, "admissions": 1, "outbox": 1})
        retry = json.loads(self.prepare().stdout)
        self.assertTrue(retry["replayed"])
        self.assertEqual(retry["userId"], first["userId"])
        final = json.loads(self.finalize().stdout)
        self.assertEqual(final["userId"], first["userId"])
        repeated = json.loads(self.finalize(checkpoint="fixture-cp-1").stdout)
        self.assertTrue(repeated["replayed"])
        self.assertEqual(self.state(), {"users": 1, "active": 1, "admissions": 1, "outbox": 2})

    def test_02_concurrent_distinct_approvals_never_grant_twice(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
            results = list(executor.map(lambda number: self.prepare(
                approval=f"fixture-{number}", subject=f"owner-{number}@example.test", ok=False), range(4)))
        self.assertEqual(sum(result.returncode == 0 for result in results), 1)
        self.assertEqual(self.state()["users"], 1)
        self.assertEqual(self.state()["active"], 0)

    def test_03_same_approval_concurrent_retries_have_one_committed_identity(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
            results = list(executor.map(lambda _: self.prepare(), range(4)))
        values = [json.loads(result.stdout) for result in results]
        self.assertEqual(len({value["userId"] for value in values}), 1)
        self.assertEqual(self.state()["outbox"], 1)

    def test_04_injected_precommit_failure_rolls_back_every_record(self):
        failure = self.prepare(fail=True, ok=False)
        self.assertIn("INJECTED_BEFORE_COMMIT", failure.stderr)
        self.assertEqual(self.state(), {"users": 0, "active": 0, "admissions": 0, "outbox": 0})
        self.assertEqual(json.loads(self.prepare().stdout)["state"], "PENDING_ACK")

    def test_05_conflicting_approval_bytes_cannot_rebind_account(self):
        self.prepare()
        result = self.prepare(digest="3" * 64, ok=False)
        self.assertIn("APPROVAL_CONFLICT", result.stderr)
        self.assertEqual(self.state()["users"], 1)
        self.assertEqual(self.state()["active"], 0)

    def test_06_disabled_or_removed_identity_never_reopens_setup(self):
        self.prepare()
        self.finalize()
        self.query("UPDATE fixture_enrollment.users SET active=false;")
        self.assertIn("RECOVERY_REQUIRED_ACCOUNT",
                      self.prepare(checkpoint="fixture-cp-1", ok=False).stderr)
        # Simulate administrator tampering with account/history rows, not a
        # normal application permission: the independent gate remains sealed.
        self.query("TRUNCATE fixture_enrollment.outbox,fixture_enrollment.admissions,"
                   "fixture_enrollment.users CASCADE;")
        self.assertIn("ENROLLMENT_SEALED",
                      self.prepare(checkpoint="fixture-cp-1", ok=False).stderr)

    def test_07_restored_older_database_disagrees_with_independent_checkpoint(self):
        snapshot = self.tool("pg_dump", ["-h", str(self.socket), "-p", "16435",
                                        "-U", "fixture_admin", "-d", "postgres",
                                        "--schema=fixture_enrollment"]).stdout
        self.prepare()
        self.finalize()
        outside_database_checkpoint = "fixture-cp-1"  # Simulated independent custodian, NOT a real receipt.
        self.query("DROP SCHEMA fixture_enrollment CASCADE;\n" + snapshot)
        result = self.prepare(checkpoint=outside_database_checkpoint, ok=False)
        self.assertIn("RECOVERY_REQUIRED_CHECKPOINT", result.stderr)
        self.assertEqual(self.state()["users"], 0)

    def test_08_runtime_cannot_prepare_finalize_write_seal_or_create_admin(self):
        for statement in [
            f"SELECT fixture_enrollment.prepare('fixture-approval','{HASH}','owner@example.test','fixture-cp-0');",
            f"SELECT fixture_enrollment.finalize('fixture-approval','{HASH}','{ACK}','fixture-cp-0','fixture-cp-1');",
            "UPDATE fixture_enrollment.gate SET state='CLOSED';",
            "INSERT INTO fixture_enrollment.users(subject,role,active) VALUES('x@example.test','superAdmin',true);",
        ]:
            result = self.query(statement, "fixture_runtime", False)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("permission denied", result.stderr)
        self.assertEqual(self.state()["users"], 0)

    def test_09_missing_or_conflicting_ack_keeps_prepared_account_inactive(self):
        self.prepare()
        self.assertNotEqual(self.finalize(ack="", ok=False).returncode, 0)
        self.assertEqual(self.state()["active"], 0)
        self.finalize()
        self.assertIn("ACK_CONFLICT",
                      self.finalize(checkpoint="fixture-cp-1", ack="3" * 64, ok=False).stderr)
        self.assertEqual(self.state()["outbox"], 2)

    def test_10_null_inputs_cannot_bypass_sql_three_valued_denial(self):
        self.prepare()
        for statement in [
            "SELECT fixture_enrollment.prepare('fixture-approval',NULL,'owner@example.test','fixture-cp-0');",
            f"SELECT fixture_enrollment.prepare('fixture-approval','{HASH}','owner@example.test',NULL);",
            f"SELECT fixture_enrollment.finalize('fixture-approval','{HASH}',NULL,'fixture-cp-0','fixture-cp-1');",
            f"SELECT fixture_enrollment.finalize('fixture-approval','{HASH}','{ACK}',NULL,'fixture-cp-1');",
        ]:
            result = self.query(statement, "fixture_enroller", False)
            self.assertIn("MISSING_FIXTURE_INPUT", result.stderr)
        self.assertEqual(self.state()["active"], 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
