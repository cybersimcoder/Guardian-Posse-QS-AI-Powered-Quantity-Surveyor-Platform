"""Retained dependency observations are simulated; no native package code runs."""
import html
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import textwrap
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import review_retained_mac_dependencies as retained
import render_retained_mac_dependencies as handoff
import test_mac_app_review as fixtures

FOLDER = "GuardianPosseHub-isolated-build.Z5LE81"


class RetainedDependencyTests(unittest.TestCase):
    def setUp(self):
        self.f = fixtures.MacAppReviewTests(
            "test_readonly_success_never_calls_subprocess_or_writes_files")
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.expected = self.f.expected
        self.home = self.f.root / "retained-home"
        self.home.mkdir(mode=0o700)
        self.root = self.home / FOLDER
        self.f.f.retained.rename(self.root)
        self.root.chmod(0o700)
        self.source = self.root / "source"

    def put(self, relative, data=b'{"name":"example","version":"1.2.3"}'):
        target = self.root / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return target

    def inspect(self, expected=None):
        with patch.object(fixtures.review.platform, "system", return_value="Darwin"), \
                patch.object(fixtures.review.platform, "machine", return_value="arm64"):
            return retained.inspect(self.root, expected or self.expected, FOLDER)

    def snapshot(self):
        return {p.relative_to(self.root): p.read_bytes() for p in self.root.rglob("*")
                if p.is_file() and not p.is_symlink()}

    def test_metadata_availability_is_not_closure_or_approval_and_never_writes(self):
        self.put("source/node_modules/example/package.json")
        before = self.snapshot()
        real_open = os.open

        def no_write(path, flags, *args, **kwargs):
            self.assertFalse(flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC))
            return real_open(path, flags, *args, **kwargs)

        with patch.object(os, "open", side_effect=no_write), \
                patch.object(subprocess, "run", side_effect=AssertionError("NO_EXEC")), \
                patch.object(subprocess, "Popen", side_effect=AssertionError("NO_EXEC")):
            result = self.inspect()
        self.assertEqual(result["status"], "RETAINED_AVAILABILITY_INSPECTED_NOT_APPROVED")
        self.assertFalse(result["releaseReady"])
        self.assertFalse(result["dependenciesCopied"])
        self.assertEqual(result["dependencyInputApproval"], "NOT_GRANTED")
        metadata = result["declaredPackages"][0]["packages"][0]["lookups"][0]
        self.assertEqual(metadata["version"], "1.2.3")
        self.assertEqual(metadata["status"], "PACKAGE_METADATA_PRESENT_NOT_QUALIFIED")
        self.assertEqual(before, self.snapshot())

    def test_internal_pnpm_alias_can_supply_metadata_without_execution(self):
        self.put("source/node_modules/.pnpm/example@1/node_modules/example/package.json")
        (self.source / "node_modules/example").symlink_to(".pnpm/example@1/node_modules/example")
        path, status = retained.confined_path(self.root, "source/node_modules/example/package.json")
        self.assertEqual(status, "INTERNAL_ALIAS")
        self.assertTrue(path.is_file())
        metadata = retained.package_metadata(self.root, "source/node_modules/example/package.json")
        self.assertEqual(metadata["packageName"], "example")
        self.assertEqual(metadata["status"], "PACKAGE_METADATA_PRESENT_NOT_QUALIFIED")

    def test_absolute_escaping_and_private_alias_targets_are_never_read(self):
        modules = self.source / "node_modules"
        modules.mkdir()
        outside = self.home / "outside"
        outside.mkdir()
        (outside / "package.json").write_text("PRIVATE_SENTINEL_NEVER_READ")
        for name, target in (
                ("absolute", str(outside)), ("escape", "../../../../outside"),
                ("private", "../.ssh"), ("loop", "loop")):
            (modules / name).symlink_to(target)
        with patch.object(retained, "regular_bytes", side_effect=AssertionError("NO_TARGET_READ")):
            absolute = retained.package_metadata(self.root, "source/node_modules/absolute/package.json")
            escape = retained.package_metadata(self.root, "source/node_modules/escape/package.json")
            private = retained.package_metadata(self.root, "source/node_modules/private/package.json")
            loop = retained.package_metadata(self.root, "source/node_modules/loop/package.json")
        self.assertEqual(absolute["pathStatus"], "ABSOLUTE_OR_UNSUPPORTED_LINK_NOT_FOLLOWED")
        self.assertEqual(escape["pathStatus"], "OUTSIDE_BUILD_LINK_NOT_FOLLOWED")
        self.assertEqual(private["pathStatus"], "PRIVATE_PATH_NOT_READ")
        self.assertEqual(loop["pathStatus"], "LINK_LIMIT_NOT_FOLLOWED")
        self.assertNotIn(str(outside), json.dumps([absolute, escape, private, loop]))

    def test_hardlinks_and_unsafe_modes_are_reported_without_reading_metadata(self):
        target = self.put("source/node_modules/example/package.json")
        os.link(target, target.parent / "shared-copy")
        with patch.object(retained, "regular_bytes", side_effect=AssertionError("NO_SHARED_READ")):
            result = retained.package_metadata(self.root, "source/node_modules/example/package.json")
        self.assertEqual(result["status"], "SHARED_METADATA_NOT_READ")
        target.chmod(0o666)
        result = retained.package_metadata(self.root, "source/node_modules/example/package.json")
        self.assertEqual(result["pathStatus"], "UNSAFE_OWNERSHIP_OR_MODE_NOT_READ")

    def test_directory_enumeration_is_bounded_and_store_is_presence_only(self):
        base = self.source / "node_modules"
        base.mkdir()
        for index in range(2050):
            (base / str(index)).mkdir()
        result = retained.directory_observation(self.root, "source/node_modules")
        self.assertEqual(result["entryCountExamined"], 2048)
        self.assertTrue(result["truncated"])
        (self.root / "pnpm-store").mkdir()
        with patch.object(os, "scandir", side_effect=AssertionError("NO_STORE_SCAN")):
            result = retained.directory_observation(self.root, "pnpm-store", list_entries=False)
        self.assertEqual(result["storeContents"], "NOT_ENUMERATED")

    def test_changed_record_pin_or_retained_bytes_are_refused(self):
        bad = dict(self.expected, retainedBuildReceiptSha256="0" * 64)
        with self.assertRaises(ValueError):
            self.inspect(bad)
        (self.source / "artifacts/api-server/dist/index.mjs").write_text("CHANGED")
        with self.assertRaises(ValueError):
            self.inspect()

    def test_handoff_roundtrips_one_command_and_refuses_unsupported_host(self):
        command, pin = handoff.build(self.expected, FOLDER)
        document = handoff.render(self.expected, FOLDER)
        field = re.search(r'<textarea id="command"[^>]*>(.*?)</textarea>', document, re.S)
        self.assertEqual(html.unescape(field[1]), command)
        self.assertIn(pin, document)
        self.assertEqual(document.count("<button "), 1)
        self.assertIn("WI-SIGN-08", document)
        with self.assertRaises(ValueError):
            handoff.build(self.expected, "../escape")
        if sys.platform != "darwin":
            result = subprocess.run(["/bin/bash"], input=command, text=True,
                                    capture_output=True, timeout=15)
            self.assertEqual(result.returncode, 1)
            self.assertIn("STOPPED_RETAINED_DEPENDENCY_REVIEW_NOT_APPROVED", result.stdout)
            self.assertIn(handoff.MARKER + "_END", result.stdout)

    def test_all_review_modes_load_actual_embedded_modules_without_checkout_imports(self):
        # Exercise the exact hash-checked payload/loader emitted in each mode.
        # Stop before home/retained inspection: no Mac preflight is bypassed,
        # and the syntax-aware case does not execute a parser or native Node.
        for options in ({}, {"external_imports": True},
                        {"parser_assets": {"syntheticLoaderFixture": True}}):
            with self.subTest(options=options):
                command, _ = handoff.build(self.expected, FOLDER, **options)
                program = "\n".join(command.splitlines()[1:-1])
                prefix = program.split("try:\n", 1)[0]
                load = "    raw =" + program.split("    raw =", 1)[1].split(
                    "    home = Path.home()", 1)[0]
                isolated = prefix + textwrap.dedent(load) + """
assert "jacob_runtime" in names
assert names.index("jacob_runtime") < names.index("mac_app_inputs")
assert sys.modules["mac_app_inputs"].validate_unified is sys.modules["jacob_runtime"].validate_unified
assert all(name in sys.modules for name in names)
print("EMBEDDED_MODULES_LOADED_WITHOUT_CHECKOUT")
"""
                result = subprocess.run(
                    [sys.executable, "-I", "-B", "-c", isolated],
                    cwd=self.home,
                    env={"HOME": str(self.home), "PATH": os.environ["PATH"],
                         "PYTHONPATH": str(HERE)},
                    capture_output=True, text=True, timeout=30)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertIn("EMBEDDED_MODULES_LOADED_WITHOUT_CHECKOUT", result.stdout)

    def test_complete_embedded_command_reads_only_the_synthetic_retained_build(self):
        self.put("source/node_modules/example/package.json")
        before = self.snapshot()
        command, _ = handoff.build(self.expected, FOLDER)
        program = command.split("\n", 1)[1].rsplit(handoff.MARKER + "\n", 1)[0]
        wrapper = ("import platform\nplatform.system=lambda:'Darwin'\n"
                   "platform.machine=lambda:'arm64'\nexec(compile(" +
                   repr(program) + ", '<synthetic-retained-review>', 'exec'))")
        result = subprocess.run([sys.executable, "-I", "-B", "-c", wrapper],
                                env={"HOME": str(self.home), "PATH": os.environ["PATH"]},
                                capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["status"], "RETAINED_AVAILABILITY_INSPECTED_NOT_APPROVED")
        self.assertFalse(report["packagesExecuted"])
        self.assertEqual(before, self.snapshot())


if __name__ == "__main__":
    unittest.main()
