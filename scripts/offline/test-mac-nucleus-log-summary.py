import importlib.util
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "log_summary", pathlib.Path(__file__).with_name("mac-nucleus-log-summary.py"))
summary = importlib.util.module_from_spec(spec)
spec.loader.exec_module(summary)


class LogSummaryTests(unittest.TestCase):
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
