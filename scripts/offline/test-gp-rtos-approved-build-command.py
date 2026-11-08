#!/usr/bin/env python3
"""Directory/command fixtures only; never compile or execute a native worker."""
import contextlib
import io
import os
import re
import stat
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

MANUAL = Path(__file__).resolve().parents[2] / "docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md"
TEXT = MANUAL.read_text()
CODE = re.search(r"<<'GP_RTOS_APPROVED_DIRECTORIES'\n(.*?)\nGP_RTOS_APPROVED_DIRECTORIES", TEXT, re.S)[1]


class ApprovedBuildCommandTests(unittest.TestCase):
    def fixture(self, scenario):
        with tempfile.TemporaryDirectory() as directory:
            home = Path(directory)
            guardian = home / "Library/Application Support/GuardianPosse"
            if scenario != "missing_parent":
                guardian.mkdir(parents=True, mode=0o700)
            base = guardian / "GP_RTOS"
            if scenario in {"private", "unsafe", "occupied", "symlink"}:
                base.mkdir(mode=0o700)
                (base / "builds").mkdir(mode=0o700)
                if scenario == "private":
                    (base / "packages").mkdir(mode=0o700)
                if scenario == "unsafe":
                    (base / "builds").chmod(0o777)
                if scenario == "occupied":
                    (base / "builds/candidate-7d52d99d9a44").mkdir()
                if scenario == "symlink":
                    (base / "builds").rmdir()
                    (base / "builds").symlink_to(home / "absent")
            before = sorted(str(p.relative_to(home)) for p in home.rglob("*"))
            original = Path.lstat

            def mac_ancestor_metadata(path):
                info = original(path)
                # Linux sandbox / and /tmp are writable; simulate ordinary Mac
                # ancestors only outside the fixture. Never relax delivered code.
                if path != home and home not in path.parents:
                    return os.stat_result((info.st_mode & ~0o022, *info[1:]))
                return info

            with patch.object(Path, "home", return_value=home), \
                 patch.object(Path, "lstat", mac_ancestor_metadata), \
                 contextlib.redirect_stdout(io.StringIO()):
                if scenario in {"missing_parent", "unsafe", "occupied", "symlink"}:
                    with self.assertRaises(SystemExit):
                        exec(compile(CODE, "<delivered-directory-command>", "exec"), {})
                    self.assertEqual(before, sorted(str(p.relative_to(home)) for p in home.rglob("*")))
                else:
                    exec(compile(CODE, "<delivered-directory-command>", "exec"), {})
                    for path in (base, base / "builds", base / "packages"):
                        self.assertEqual(stat.S_IMODE(original(path).st_mode), 0o700)
                    self.assertFalse((base / "builds/candidate-7d52d99d9a44").exists())

    def test_create_only_missing_approved_directories(self):
        self.fixture("missing")

    def test_safe_existing_directories_are_not_repaired(self):
        self.fixture("private")

    def test_refusals_do_not_mutate_or_repair(self):
        for scenario in ["missing_parent", "unsafe", "occupied", "symlink"]:
            with self.subTest(scenario=scenario):
                self.fixture(scenario)

    def test_invocation_is_single_and_syntax_valid(self):
        block = re.search(r"```sh\n(/usr/bin/env -i HOME=.*?GP_RTOS_APPROVED_BUILD\n)```", TEXT, re.S)[1]
        self.assertEqual(block.count('TMPDIR=/tmp/ /bin/bash "$root/scripts/offline/build-gp-rtos-mac-candidate.sh"'), 1)
        self.assertNotIn("chmod", CODE)
        self.assertNotIn("mkdir -p", block)
        self.assertNotIn("sudo", block)
        result = subprocess.run(["/bin/bash", "-n"], input=block, text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
