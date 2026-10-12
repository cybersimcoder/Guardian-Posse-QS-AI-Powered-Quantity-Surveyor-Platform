import importlib.util
import json
import pathlib
import plistlib
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "log_summary", pathlib.Path(__file__).with_name("mac-nucleus-log-summary.py"))
summary = importlib.util.module_from_spec(spec)
spec.loader.exec_module(summary)


class LogSummaryTests(unittest.TestCase):
    def hub_fixture(self, home, config):
        file = home / "Library/LaunchAgents/com.guardianposse.hub.plist"
        file.parent.mkdir(parents=True)
        file.write_bytes(plistlib.dumps({"Label": "com.guardianposse.hub", **config}))

    def test_declared_nondefault_log_is_classified_without_environment_or_log_contents(self):
        with tempfile.TemporaryDirectory() as directory:
            home = pathlib.Path(directory)
            log = home / "custom-output.log"
            log.write_text("invalid private key; secret-fixture")
            self.hub_fixture(home, {
                "StandardErrorPath": str(log), "ProgramArguments": ["/bin/bash"],
                "EnvironmentVariables": {"SESSION_SECRET": "environment-secret-fixture"},
            })
            result = summary.collect_declared(home)
            self.assertEqual(len(result["logs"]), 1)
            self.assertIn("PRIVATE_KEY_PARSE", result["logs"][0]["categories"])
            self.assertNotIn("secret-fixture", json.dumps(result))
            self.assertNotIn("SESSION_SECRET", json.dumps(result))

    def test_wrapper_log_is_discovered_and_duplicate_paths_are_read_once(self):
        with tempfile.TemporaryDirectory() as directory:
            home = pathlib.Path(directory)
            log = home / "wrapper.log"
            log.write_text("User interaction is not allowed")
            self.hub_fixture(home, {"StandardOutPath": str(log),
                "ProgramArguments": ["/usr/bin/node", "/helper.mjs", str(log)]})
            result = summary.collect_declared(home)
            self.assertEqual(len(result["logs"]), 1)
            self.assertEqual(result["logs"][0]["source"], "launchd-stdout")
            self.assertEqual(result["logs"][0]["categories"], ["KEYCHAIN_LOCKED"])

    def test_configuration_and_credential_files_are_never_treated_as_logs(self):
        with tempfile.TemporaryDirectory() as directory:
            home = pathlib.Path(directory)
            self.hub_fixture(home, {"StandardOutPath": str(home / ".env.offline"),
                "StandardErrorPath": str(home / "credentials/queue.log"),
                "ProgramArguments": ["/usr/bin/node", str(home / "private-key.blob")]})
            with patch.object(summary, "summarize", side_effect=AssertionError("unsafe read")):
                result = summary.collect_declared(home)
            self.assertEqual(result["logDiscovery"], "NO_SAFE_LOG_PATHS_DECLARED")

    def test_installed_startup_hints_ignore_comments_and_never_execute_script(self):
        with tempfile.TemporaryDirectory() as directory:
            home = pathlib.Path(directory)
            startup = home / "GuardianPosseHub/scripts/offline/start.sh"
            startup.parent.mkdir(parents=True)
            startup.write_text("# NUCLEUS_MODE=encoder\nNUCLEUS_MODE=decoder pnpm nucleus-field\n"
                               "SECRET='startup-secret-fixture'\ntouch /never-execute-fixture\n")
            self.hub_fixture(home, {"ProgramArguments": ["/bin/bash", str(startup)]})
            result = summary.collect_declared(home)
            self.assertFalse(result["startup"]["encoderModeAssignment"])
            self.assertTrue(result["startup"]["decoderModeAssignment"])
            self.assertTrue(result["startup"]["sdkReference"])
            self.assertNotIn("startup-secret-fixture", json.dumps(result))

    def test_missing_plist_does_not_fall_back_to_guessed_log_directories(self):
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(summary, "summarize", side_effect=AssertionError("guessed read")):
                result = summary.collect_declared(pathlib.Path(directory))
            self.assertEqual(result["configuration"], "DECLARED_CONFIGURATION_UNAVAILABLE")
            self.assertEqual(result["logs"], [])

    def test_unexpected_job_label_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            home = pathlib.Path(directory)
            self.hub_fixture(home, {"Label": "other-job",
                                   "StandardOutPath": str(home / "other.log")})
            self.assertEqual(summary.collect_declared(home)["configuration"],
                             "DECLARED_CONFIGURATION_UNAVAILABLE")

    def test_private_key_error_is_classified_without_returning_log_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            path = pathlib.Path(directory) / "nucleus-encoder.log"
            path.write_text("secret-fixture-do-not-return\nError: invalid private key\n")
            result = summary.summarize(path)
            self.assertIn("PRIVATE_KEY_PARSE", result["categories"])
            self.assertNotIn("secret-fixture", json.dumps(result))
            self.assertNotIn("Error: invalid private key", json.dumps(result))

    def test_stale_error_outside_bounded_tail_is_not_reported(self):
        with tempfile.TemporaryDirectory() as directory:
            path = pathlib.Path(directory) / "nucleus-encoder.log"
            path.write_text("invalid private key\n" + "x" * summary.LIMIT
                            + "\nError: Cannot find module\n")
            result = summary.summarize(path)
            self.assertEqual(result["categories"], ["MISSING_MODULE"])

    def test_linked_file_is_never_read(self):
        with tempfile.TemporaryDirectory() as directory:
            target = pathlib.Path(directory) / "target.log"
            target.write_text("invalid private key")
            path = pathlib.Path(directory) / "nucleus-encoder.log"
            path.symlink_to(target)
            self.assertEqual(summary.summarize(path)["result"],
                             "SKIPPED_NONREGULAR_OR_OTHER_OWNER")

    def test_missing_file_is_explicit(self):
        with tempfile.TemporaryDirectory() as directory:
            result = summary.summarize(pathlib.Path(directory) / "missing.log")
            self.assertEqual(result["result"], "NOT_FOUND")
            self.assertNotIn("categories", result)

    def test_file_replacement_is_refused_before_reading(self):
        with tempfile.TemporaryDirectory() as directory:
            path = pathlib.Path(directory) / "nucleus-encoder.log"
            path.write_text("original log")
            original_open = summary.os.open

            def swapped_open(*args, **kwargs):
                path.rename(path.with_name("old.log"))
                path.write_text("invalid private key; secret-fixture")
                return original_open(*args, **kwargs)

            with patch.object(summary.os, "open", side_effect=swapped_open):
                result = summary.summarize(path)
            self.assertEqual(result["result"], "SKIPPED_CHANGED_FILE")
            self.assertNotIn("secret-fixture", json.dumps(result))
            self.assertNotIn("categories", result)

    def test_other_owner_is_refused(self):
        with tempfile.TemporaryDirectory() as directory:
            path = pathlib.Path(directory) / "nucleus-encoder.log"
            path.write_text("invalid private key")
            with patch.object(summary.os, "getuid", return_value=-1):
                result = summary.summarize(path)
            self.assertEqual(result["result"], "SKIPPED_NONREGULAR_OR_OTHER_OWNER")

    def test_locked_keychain_and_listening_history_remain_separate_clues(self):
        with tempfile.TemporaryDirectory() as directory:
            path = pathlib.Path(directory) / "nucleus-decoder.log"
            path.write_text("[nucleus-field] decoder listening on 127.0.0.1:7341\n"
                            "security: User interaction is not allowed\n")
            result = summary.summarize(path)
            self.assertIn("KEYCHAIN_LOCKED", result["categories"])
            self.assertIn("LISTENER_HISTORY", result["categories"])
            self.assertEqual(result["result"], "BOUNDED_HISTORY_READ_NOT_LIVE_PROOF")

    def test_unknown_error_is_not_misclassified(self):
        with tempfile.TemporaryDirectory() as directory:
            path = pathlib.Path(directory) / "nucleus-decoder.log"
            path.write_text("Error: unrecognized failure with secret-fixture")
            result = summary.summarize(path)
            self.assertEqual(result["categories"], [])
            self.assertNotIn("secret-fixture", json.dumps(result))

    def test_main_refuses_non_mac_before_inspecting_files(self):
        with patch.object(summary.platform, "system", return_value="Linux"):
            with self.assertRaises(SystemExit):
                summary.main()


if __name__ == "__main__":
    unittest.main()
