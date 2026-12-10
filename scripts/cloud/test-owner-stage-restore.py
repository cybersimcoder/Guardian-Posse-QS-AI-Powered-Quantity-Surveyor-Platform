#!/usr/bin/env python3
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "owner_restore", Path(__file__).with_name("qualify-owner-stage-restore.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class RestoreSafetyTests(unittest.TestCase):
    def test_only_owned_nonce_names_are_accepted(self):
        self.assertEqual(module.scratch_names("ab" * 8),
                         ("gp_restore_qual_" + "ab" * 8, "gp_restore_owner_" + "ab" * 8))
        for nonce in ("", "gp_pilot_synthetic", "a;DROP DATABASE x", "../a", "f" * 17):
            with self.assertRaises(RuntimeError):
                module.scratch_names(nonce)

    def test_wrong_host_refused_before_sql(self):
        with patch.object(module.os, "geteuid", return_value=0), \
             patch.object(module.socket, "gethostname", return_value="another-host"), \
             patch.object(module, "sql") as sql:
            with self.assertRaises(RuntimeError):
                module.qualify()
            sql.assert_not_called()

    def test_live_database_mutations_are_refused(self):
        for statement in ("DROP TABLE public.qs_projects", "UPDATE platform_users SET active=false",
                          "CREATE TABLE anything(id int)", "RESTORE DATABASE",
                          "SELECT 1; DROP TABLE qs_projects", "SELECT password_hash FROM platform_users"):
            with patch.object(module, "checked") as checked:
                with self.assertRaises(RuntimeError):
                    module.sql(module.DATABASE, statement)
                checked.assert_not_called()

    def test_unknown_database_refused(self):
        with self.assertRaises(RuntimeError):
            module.sql("customer_database", "SELECT 1")

    def test_cleanup_never_drops_main_database(self):
        with patch.object(module, "sql") as sql:
            with self.assertRaises(RuntimeError):
                module.cleanup_scratch(module.DATABASE, "gp_pilot_owner")
            sql.assert_not_called()

    def test_cleanup_refuses_wrong_owner(self):
        database, owner = module.scratch_names("ab" * 8)
        with patch.object(module, "sql", return_value="someone_else") as sql:
            with self.assertRaises(RuntimeError):
                module.cleanup_scratch(database, owner)
            self.assertEqual(sql.call_count, 1)
            self.assertTrue(sql.call_args.args[1].startswith("SELECT "))

    def test_cleanup_only_drops_exact_owned_scratch_objects(self):
        database, owner = module.scratch_names("ab" * 8)
        with patch.object(module, "sql", side_effect=[owner, "", ""]) as sql:
            module.cleanup_scratch(database, owner)
        statements = [call.args[1] for call in sql.call_args_list]
        self.assertEqual(statements[1], "DROP DATABASE " + database + " WITH (FORCE);")
        self.assertEqual(statements[2], "DROP ROLE IF EXISTS " + owner + ";")


if __name__ == "__main__":
    unittest.main()
