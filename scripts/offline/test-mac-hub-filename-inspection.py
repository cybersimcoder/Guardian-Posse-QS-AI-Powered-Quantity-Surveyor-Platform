import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

SOURCE = Path(__file__).with_name("mac-hub-filename-inspection.py")
spec = importlib.util.spec_from_file_location("filename_inspection", SOURCE)
helper = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helper)


class FilenameInspectionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name)
        self.root = self.home / helper.LOCATION
        self.root.mkdir()

    def inspect(self):
        return helper.collect(True, home=str(self.home), platform="darwin", uid=os.getuid())

    def test_disabled_gate_performs_no_account_or_filesystem_access(self):
        with patch.object(helper.os, "open", side_effect=AssertionError), \
                patch.object(helper.pwd, "getpwuid", side_effect=AssertionError):
            self.assertEqual(helper.collect()["status"], "PREPARATION_ONLY_NOT_ARMED")

    def test_default_os_account_home_contract(self):
        with patch.object(helper.pwd, "getpwuid", return_value=SimpleNamespace(pw_dir=str(self.home))):
            result = helper.collect(True, platform="darwin", uid=os.getuid())
        self.assertEqual(result["status"], "LOCAL_FILENAMES_OBSERVED")
        self.assertEqual(result["entryCount"], 0)

    def test_only_names_and_types_no_file_open_or_recursion(self):
        (self.root / ".existing-settings").write_text("SYNTHETIC_PRIVATE_CONTENT")
        (self.root / "nested").mkdir()
        (self.root / "nested" / "HIDDEN_NESTED_NAME").write_text("PRIVATE")
        real_open = os.open

        def directory_open(name, flags, **kwargs):
            self.assertTrue(flags & os.O_DIRECTORY)
            self.assertTrue(flags & os.O_NOFOLLOW)
            return real_open(name, flags, **kwargs)

        with patch("builtins.open", side_effect=AssertionError), \
                patch.object(helper.os, "open", side_effect=directory_open):
            result = self.inspect()
        self.assertEqual(result["status"], "LOCAL_FILENAMES_OBSERVED")
        self.assertEqual(result["entryCount"], 2)
        self.assertNotIn("SYNTHETIC_PRIVATE_CONTENT", json.dumps(result))
        self.assertNotIn("HIDDEN_NESTED_NAME", json.dumps(result))
        self.assertFalse(result["configFileIdentified"])

    def test_missing_location_does_not_search_elsewhere(self):
        self.root.rmdir()
        self.assertEqual(self.inspect()["reason"], "LOCATION_MISSING")

    def test_root_symlink_refused(self):
        self.root.rmdir()
        outside = self.home / "outside"
        outside.mkdir()
        self.root.symlink_to(outside, target_is_directory=True)
        self.assertEqual(self.inspect()["reason"], "LOCATION_IS_SYMLINK")

    def test_regular_file_instead_of_root_refused(self):
        self.root.rmdir()
        self.root.write_text("SYNTHETIC")
        self.assertEqual(self.inspect()["reason"], "LOCATION_NOT_DIRECTORY")

    def test_child_symlink_not_followed(self):
        (self.root / "link").symlink_to(self.home / "nonexistent")
        self.assertEqual(self.inspect()["entries"],
                         [{"name": "link", "type": "SYMLINK_NOT_FOLLOWED"}])

    def test_exactly_64_entries_permitted(self):
        for n in range(64):
            (self.root / str(n)).touch()
        self.assertEqual(self.inspect()["entryCount"], 64)

    def test_65th_entry_stops_without_partial_listing(self):
        for n in range(65):
            (self.root / str(n)).touch()
        result = self.inspect()
        self.assertEqual(result["reason"], "ENTRY_LIMIT_EXCEEDED")
        self.assertNotIn("entries", result)

    def test_control_characters_are_json_escaped(self):
        (self.root / "odd\nfilename").touch()
        self.assertIn("odd\\nfilename", json.dumps(self.inspect(), ensure_ascii=True))

    def test_root_replacement_is_not_followed_and_cannot_succeed(self):
        scan = os.scandir

        def replace_then_scan(fd):
            self.root.rename(self.home / "original")
            self.root.symlink_to(self.home, target_is_directory=True)
            return scan(fd)

        with patch.object(helper.os, "scandir", side_effect=replace_then_scan):
            result = self.inspect()
        self.assertEqual(result["reason"], "LOCATION_CHANGED")
        self.assertNotIn("entries", result)

    def test_delivered_stdin_bytes_remain_disabled(self):
        result = subprocess.run([sys.executable, "-I", "-S", "-B", "-"],
                                input=SOURCE.read_text(), text=True, capture_output=True, timeout=5)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stderr, "")
        self.assertEqual(json.loads(result.stdout)["status"], "PREPARATION_ONLY_NOT_ARMED")


if __name__ == "__main__":
    unittest.main()
