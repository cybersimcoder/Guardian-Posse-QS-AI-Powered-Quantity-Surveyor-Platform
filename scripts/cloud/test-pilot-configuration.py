#!/usr/bin/env python3
"""Configuration preparation fixtures; no database, cloud or application startup."""
from contextlib import ExitStack, redirect_stderr, redirect_stdout
import copy
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import runpy
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("configuration", HERE / "prepare-pilot-configuration.py")
configuration = importlib.util.module_from_spec(spec)
spec.loader.exec_module(configuration)
STARTUP = runpy.run_path(str(HERE / "connect-pilot-startup.py"))


def database():
    return {
        "serverVersionNum": 150015,
        "dataDirectory": "/srv/guardian-posse/postgresql/15/gppilot",
        "listenAddresses": "127.0.0.1", "port": 5432,
        "dataChecksums": "on", "passwordEncryption": "scram-sha-256", "hbaParseErrors": 0,
        "proposedDatabaseExists": False, "otherDatabaseCount": 0, "postgresPublicTableCount": 0,
        "proposedRolesPresent": {role: False for role in configuration.ROLES},
    }


class ConfigurationTests(unittest.TestCase):
    def test_pin_matches_previously_qualified_startup_controls(self):
        self.assertEqual(hashlib.sha256((HERE / "connect-pilot-startup.py").read_bytes()).hexdigest(),
                         configuration.STARTUP_SHA256)

    def test_wrong_host_or_identity_never_loads_controls(self):
        for uid, host in [(1000, "gp-cloud-pilot-1"), (0, "other")]:
            with self.subTest(uid=uid, host=host), patch.object(os, "geteuid", return_value=uid), \
                    patch.object(configuration.socket, "gethostname", return_value=host), \
                    patch.object(Path, "lstat") as stat:
                with self.assertRaisesRegex(RuntimeError, "root on"):
                    configuration.load_controls()
                stat.assert_not_called()

    def test_expected_database_foundation_is_accepted(self):
        self.assertEqual(configuration.validate_database(database())["port"], 5432)

    def test_changed_foundation_or_malformed_metadata_is_rejected(self):
        for key, value in [
            ("serverVersionNum", 160000), ("serverVersionNum", "150015"),
            ("dataDirectory", "/other"), ("listenAddresses", "*"), ("port", 5433),
            ("dataChecksums", "off"), ("passwordEncryption", "md5"), ("hbaParseErrors", 1),
            ("proposedDatabaseExists", 0), ("otherDatabaseCount", -1),
            ("postgresPublicTableCount", "0"), ("proposedRolesPresent", {}),
        ]:
            data = database()
            data[key] = value
            with self.subTest(key=key, value=value), self.assertRaises(RuntimeError):
                configuration.validate_database(data)

    def test_existing_database_roles_and_tables_are_reviewed_never_overwritten(self):
        data = database()
        data["proposedDatabaseExists"] = True
        data["proposedRolesPresent"]["gp_pilot_app"] = True
        data["otherDatabaseCount"] = 1
        draft = configuration.configuration_draft(STARTUP, data, {})
        self.assertEqual(len(draft["manualReview"]), 3)
        for key in ("credentialsCreated", "schemaChanged", "applicationAccountCreated",
                    "serviceEnabled", "applicationStarted"):
            self.assertIs(draft[key], False)

    def test_draft_never_selects_auth_copies_keys_or_claims_schema_readiness(self):
        draft = configuration.configuration_draft(STARTUP, database(), {})
        self.assertFalse(draft["authentication"]["targetModeSelected"])
        self.assertFalse(draft["authentication"]["providerChanged"])
        self.assertFalse(draft["authentication"]["workspaceClerkKeysCopied"])
        self.assertFalse(draft["authentication"]["outboundPolicyChanged"])
        self.assertFalse(draft["environmentContract"]["credentialsGenerated"])
        self.assertFalse(draft["environmentContract"]["environmentFileWritten"])
        self.assertEqual(draft["proposedDatabase"]["schemaState"], "NOT_APPLIED_OR_QUALIFIED")
        self.assertTrue(draft["activationBlocked"])

    def test_catalog_sql_is_explicitly_readonly_bounded_and_never_reads_passwords_or_app_rows(self):
        sql = configuration.SQL.upper()
        self.assertIn("BEGIN TRANSACTION READ ONLY;", sql)
        self.assertIn("SET LOCAL SEARCH_PATH = PG_CATALOG;", sql)
        self.assertIn("SET LOCAL STATEMENT_TIMEOUT = '10S';", sql)
        self.assertIn("ROLLBACK;", sql)
        for forbidden in ("CREATE ", "ALTER ", "DROP ", "INSERT ", "UPDATE ", "DELETE ",
                          "PG_AUTHID", "ROLPASSWORD", "SELECT *"):
            self.assertNotIn(forbidden, sql)
        for role in configuration.ROLES:
            self.assertIn(role, configuration.SQL)
        self.assertIn(configuration.DATABASE, configuration.SQL)

    def test_static_hints_are_not_auth_or_schema_qualification(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            dist = root / "api-server/dist"
            dist.mkdir(parents=True)
            (dist / "index.mjs").write_bytes(b"PORT DATABASE_URL SESSION_SECRET CREATE TABLE")
            controls = dict(STARTUP, RUNTIME=root)
            archive = {"read_checked": lambda path, *args: (
                Path(path).stat().st_size, "fixture", Path(path).read_bytes())}
            result = configuration.inspect_runtime(controls, archive)
        self.assertTrue(result["environmentNameMarkers"]["DATABASE_URL"])
        self.assertTrue(result["ddlStringsObserved"])
        self.assertTrue(result["staticHintsOnly"])
        self.assertFalse(result["authenticationCoverageQualified"])
        self.assertFalse(result["schemaCompletenessQualified"])

    def test_missing_bundle_does_not_produce_a_configuration_draft(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(RuntimeError, "bundle inventory"):
                configuration.inspect_runtime(dict(STARTUP, RUNTIME=Path(directory)), {})

    def test_actual_signed_release_chunk_count_fits_the_bounded_scanner(self):
        # The admitted release has 144 top-level mjs files, not fewer than 128.
        files = [Path("/signed-fixture/dist") / ("chunk-" + str(i) + ".mjs") for i in range(144)]
        archive = {"read_checked": Mock(return_value=(12, "fixture", b"GP_AUTH_MODE"))}
        with patch.object(Path, "glob", return_value=files):
            result = configuration.inspect_runtime(STARTUP, archive)
        self.assertEqual(result["filesInspected"], 144)
        self.assertTrue(result["environmentNameMarkers"]["GP_AUTH_MODE"])

    def test_excessive_chunk_count_is_rejected_before_reading_files(self):
        files = [Path("/signed-fixture/dist") / (str(i) + ".mjs") for i in range(257)]
        archive = {"read_checked": Mock()}
        with patch.object(Path, "glob", return_value=files):
            with self.assertRaisesRegex(RuntimeError, "bundle inventory"):
                configuration.inspect_runtime(STARTUP, archive)
        archive["read_checked"].assert_not_called()

    def run_preparation(self, *, fail_binding=False, active=False, bad_db=False, sql_error=False):
        with tempfile.TemporaryDirectory() as directory, ExitStack() as stack:
            root = Path(directory)
            self.commands = []
            controls = dict(STARTUP)
            controls["validate_account"] = Mock()
            controls["check_loaded"] = Mock(side_effect=RuntimeError("API active") if active else None)
            controls["verify_binding"] = Mock(side_effect=RuntimeError("binding rejected") if fail_binding else None)
            def run(args, **kwargs):
                self.commands.append(args)
                self.command_kwargs = kwargs
                if sql_error:
                    raise RuntimeError("catalog query failed")
                data = database()
                if bad_db:
                    data["listenAddresses"] = "*"
                return subprocess.CompletedProcess(args, 0, json.dumps(data), "")
            controls["run"] = run
            self.controls = controls
            archive = {}
            binding = {"private_lock_directory": lambda: root}
            stack.enter_context(patch.object(configuration, "load_controls", return_value=(controls, binding, archive)))
            stack.enter_context(patch.object(configuration, "inspect_runtime", return_value={"staticHintsOnly": True}))
            stack.enter_context(patch.object(os, "fstat", return_value=SimpleNamespace(
                st_mode=0o100600, st_uid=0, st_nlink=1)))
            output = stack.enter_context(redirect_stdout(io.StringIO()))
            stack.enter_context(redirect_stderr(io.StringIO()))
            try:
                configuration.prepare_from_source(b"configuration preparation fixture")
            finally:
                self.output = output.getvalue()

    def test_preparation_runs_only_catalog_query_and_rechecks_inactive_api(self):
        self.run_preparation()
        draft = json.loads(self.output)
        self.assertEqual(draft["status"], "PILOT_AUTH_DATABASE_CONFIGURATION_DRAFT_NOT_APPLIED")
        self.assertEqual(len(self.commands), 1)
        args = self.commands[0]
        self.assertEqual(args[:5], ["/usr/sbin/runuser", "-u", "postgres", "--", "/usr/bin/psql"])
        for option in ("--no-psqlrc", "--no-password", "--quiet", "--host=/var/run/postgresql",
                       "--dbname=dbname=postgres user=postgres passfile=/dev/null connect_timeout=5",
                       "--set=ON_ERROR_STOP=1"):
            self.assertIn(option, args)
        self.assertEqual(self.command_kwargs, {"timeout": 30})
        self.controls["verify_binding"].assert_called_once()
        self.assertEqual(self.controls["check_loaded"].call_count, 2)
        self.assertFalse(draft["schemaChanged"])
        self.assertFalse(draft["credentialsCreated"])

    def test_active_api_and_bad_binding_prevent_even_catalog_query(self):
        for kwargs in ({"active": True}, {"fail_binding": True}):
            with self.subTest(kwargs=kwargs), self.assertRaises(RuntimeError):
                self.run_preparation(**kwargs)
            self.assertEqual(self.commands, [])
            self.assertEqual(self.output, "")

    def test_sql_failure_or_unexpected_db_never_emits_success(self):
        for kwargs in ({"sql_error": True}, {"bad_db": True}):
            with self.subTest(kwargs=kwargs), self.assertRaises(RuntimeError):
                self.run_preparation(**kwargs)
            self.assertEqual(self.output, "")


if __name__ == "__main__":
    unittest.main()
