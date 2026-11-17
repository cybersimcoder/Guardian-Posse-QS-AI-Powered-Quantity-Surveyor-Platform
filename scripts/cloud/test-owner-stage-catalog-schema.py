#!/usr/bin/env python3
"""Real PostgreSQL tests; creates its own socket-only disposable cluster."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

SQL = Path(__file__).with_name("owner-stage-catalog-schema.sql").read_text()


class ServiceSchemaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        for tool in ("initdb", "pg_ctl", "createdb", "psql"):
            if not shutil.which(tool):
                raise RuntimeError("Required disposable PostgreSQL tool missing: " + tool)
        cls.temp = tempfile.TemporaryDirectory(prefix="gp_owner_schema_")
        cls.root = Path(cls.temp.name)
        cls.data, cls.socket = cls.root / "data", cls.root / "socket"
        cls.socket.mkdir(mode=0o700)
        subprocess.run(["initdb", "-D", str(cls.data), "--auth=trust", "--username=postgres"],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        subprocess.run(["pg_ctl", "-D", str(cls.data), "-l", str(cls.root / "server.log"),
                        "-o", f"-k {cls.socket} -c listen_addresses=''", "-w", "-t", "30", "start"],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        cls.command = ["psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1",
                       "-h", str(cls.socket), "-U", "postgres", "-d", "gp_pilot_synthetic"]
        subprocess.run(["createdb", "-h", str(cls.socket), "-U", "postgres", "gp_pilot_synthetic"],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        cls.execute("CREATE ROLE gp_pilot_owner NOLOGIN; "
                    "CREATE ROLE gp_pilot_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;")

    @classmethod
    def tearDownClass(cls):
        result = subprocess.run(["pg_ctl", "-D", str(cls.data), "-m", "immediate", "-w", "stop"],
                                stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        if result.returncode:
            raise RuntimeError("Failed to stop disposable cluster; retained " + str(cls.root))
        cls.temp.cleanup()

    @classmethod
    def execute(cls, sql, check=True):
        result = subprocess.run(cls.command, input=sql, text=True, capture_output=True)
        if check and result.returncode:
            raise AssertionError(result.stderr)
        return result

    def setUp(self):
        self.execute("""
          DROP SCHEMA IF EXISTS gp_pilot_app CASCADE;
          DROP SCHEMA public CASCADE;
          CREATE SCHEMA public;
          REVOKE CREATE ON SCHEMA public FROM PUBLIC;
          GRANT USAGE ON SCHEMA public TO gp_pilot_app;
          CREATE TABLE public.gp_cloud_schema_admission(manifest_sha256 text);
          CREATE TABLE public.platform_users(id integer primary key, name text);
          CREATE TABLE public.qs_projects(id integer primary key, name text);
          INSERT INTO public.platform_users VALUES(1,'synthetic-preserved-user');
          INSERT INTO public.qs_projects VALUES(1,'synthetic-preserved-project');
          GRANT SELECT ON public.platform_users,public.qs_projects TO gp_pilot_app;
          ALTER ROLE gp_pilot_app RESET search_path;
        """)

    def test_missing_service_tables_reproduce_original_database_error(self):
        result = self.execute("SET ROLE gp_pilot_app; SELECT COUNT(*) FROM kev_catalog;", False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('relation "kev_catalog" does not exist', result.stderr)

    def test_migration_repairs_queries_and_preserves_original_data(self):
        result = self.execute(SQL)
        self.assertIn("OWNER_STAGE_SERVICE_SCHEMA_APPLIED", result.stdout)
        self.assertEqual(self.execute(
            "SET ROLE gp_pilot_app; SELECT COUNT(*) FROM kev_catalog;").stdout.strip(), "0")
        self.assertEqual(self.execute(
            "SELECT name FROM public.platform_users;").stdout.strip(), "synthetic-preserved-user")
        self.assertEqual(self.execute(
            "SELECT name FROM public.qs_projects;").stdout.strip(), "synthetic-preserved-project")
        self.assertEqual(self.execute(
            "SELECT count(*) FROM gp_pilot_app.white_label_partners;").stdout.strip(), "0")
        self.assertEqual(self.execute(
            "SELECT public_schema_snapshot IS NOT NULL FROM gp_pilot_app.owner_stage_catalog_admission;"
        ).stdout.strip(), "t")

    def test_runtime_cannot_write_or_create(self):
        self.execute(SQL)
        for operation in (
            "CREATE TABLE gp_pilot_app.forbidden(id integer)",
            "INSERT INTO gp_pilot_app.kev_catalog(cve_id) VALUES('CVE-2099-0000')",
            "UPDATE gp_pilot_app.white_label_partners SET name='forbidden'",
            "DELETE FROM gp_pilot_app.kev_control_map",
            "CREATE TABLE public.forbidden(id integer)",
        ):
            self.assertNotEqual(self.execute("SET ROLE gp_pilot_app; " + operation, False).returncode, 0)

    def test_public_collision_aborts_without_shadowing_or_partial_objects(self):
        self.execute("CREATE TABLE public.kev_catalog(original integer);")
        result = self.execute(SQL, False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("public relation collision", result.stderr)
        self.assertEqual(self.execute(
            "SELECT to_regnamespace('gp_pilot_app') IS NULL;").stdout.strip(), "t")

    def test_repeat_refuses_without_overwriting_admission(self):
        self.execute(SQL)
        self.assertIn("service schema exists", self.execute(SQL, False).stderr)
        self.assertEqual(self.execute(
            "SELECT count(*) FROM gp_pilot_app.owner_stage_catalog_admission;").stdout.strip(), "1")

    def test_custom_runtime_search_path_aborts_without_changes(self):
        self.execute("ALTER ROLE gp_pilot_app SET search_path=public;")
        self.assertIn("custom runtime search path", self.execute(SQL, False).stderr)
        self.assertEqual(self.execute(
            "SELECT to_regnamespace('gp_pilot_app') IS NULL;").stdout.strip(), "t")

    def test_failure_after_creation_rolls_back_entire_addition(self):
        broken = SQL.replace("COMMIT;", "SELECT 1/0;\nCOMMIT;")
        self.assertNotEqual(self.execute(broken, False).returncode, 0)
        self.assertEqual(self.execute(
            "SELECT to_regnamespace('gp_pilot_app') IS NULL;").stdout.strip(), "t")


if __name__ == "__main__":
    unittest.main()
