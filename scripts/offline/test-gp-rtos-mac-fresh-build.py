#!/usr/bin/env python3
"""Actual make + synthetic compiler fixtures; never execute a native worker."""
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BUILDER = ROOT / "scripts/offline/build-gp-rtos-mac-candidate.sh"
MAKEFILE = ROOT / "native/gp-rtos-harness/Makefile"


class FreshMacBuildTests(unittest.TestCase):
    def fixture(self, work, fail=False):
        harness = work / "native/gp-rtos-harness"
        harness.mkdir(parents=True)
        (harness / "Makefile").write_bytes(MAKEFILE.read_bytes())
        inputs = ["FreeRTOSConfig.h", "src/gp_nc2.c", "src/gp_sha256.c",
                  "service/gp_rtos_service.c", "../vendor/freertos-kernel/tasks.c",
                  "../vendor/freertos-kernel/queue.c", "../vendor/freertos-kernel/list.c",
                  "../vendor/freertos-kernel/portable/ThirdParty/GCC/Posix/port.c",
                  "../vendor/freertos-kernel/portable/ThirdParty/GCC/Posix/utils/wait_for_event.c"]
        for name in inputs:
            target = harness / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text("synthetic public source; not compiled as C")
        foreign = harness / "build/gp_rtos_service"
        foreign.parent.mkdir()
        foreign.write_bytes(b"\x7fELF-foreign-fixture-never-execute")
        # Git archive assigns equal timestamps to source and tracked outputs.
        import os
        for path in work.rglob("*"):
            if path.is_file():
                os.utime(path, (1_000_000_000, 1_000_000_000))
        compiler = work / "fixture-compiler.py"
        compiler.write_text(
            "import pathlib, sys\n"
            "target = pathlib.Path(sys.argv[sys.argv.index('-o') + 1])\n"
            "pathlib.Path(__file__).with_suffix('.called').write_text('called')\n"
            + ("sys.exit(7)\n" if fail else "target.write_bytes(b'fresh-target-fixture-not-a-real-Mach-O')\n"))
        return harness, foreign, compiler

    def make(self, harness, compiler, output=None):
        args = [shutil.which("make"), "-C", str(harness),
                "CC=" + sys.executable + " " + str(compiler)]
        if output is not None:
            args.append("BUILD=" + str(output))
        return subprocess.run([*args, "service"], text=True, capture_output=True, timeout=20)

    def test_negative_control_reuses_archived_foreign_binary(self):
        with tempfile.TemporaryDirectory() as name:
            harness, foreign, compiler = self.fixture(Path(name))
            result = self.make(harness, compiler)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("Nothing to be done", result.stdout)
            self.assertFalse(compiler.with_suffix(".called").exists())
            self.assertTrue(foreign.read_bytes().startswith(b"\x7fELF"))

    def test_fresh_output_invokes_compiler_without_touching_foreign_output(self):
        with tempfile.TemporaryDirectory() as name:
            work = Path(name)
            harness, foreign, compiler = self.fixture(work)
            original = foreign.read_bytes()
            fresh = work / "mac-source-build"
            result = self.make(harness, compiler, fresh)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertTrue(compiler.with_suffix(".called").exists())
            self.assertEqual((fresh / "gp_rtos_service").read_bytes(),
                             b"fresh-target-fixture-not-a-real-Mach-O")
            self.assertEqual(foreign.read_bytes(), original)

    def test_compile_failure_never_falls_back_to_foreign_output(self):
        with tempfile.TemporaryDirectory() as name:
            work = Path(name)
            harness, foreign, compiler = self.fixture(work, fail=True)
            fresh = work / "mac-source-build"
            result = self.make(harness, compiler, fresh)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse((fresh / "gp_rtos_service").exists())
            self.assertTrue(foreign.read_bytes().startswith(b"\x7fELF"))

    def test_builder_consumes_only_the_fresh_target(self):
        source = BUILDER.read_text()
        self.assertIn('BUILD="$TMP/mac-source-build"', source)
        self.assertIn('BIN="$TMP/mac-source-build/gp_rtos_service"', source)
        self.assertNotIn('BIN="$TMP/native/gp-rtos-harness/build/gp_rtos_service"', source)
        self.assertNotIn("make clean", source)
        gate = (ROOT / "scripts/offline/test-native-capability-source.sh").read_text()
        self.assertIn("test-gp-rtos-mac-fresh-build.py", gate)


if __name__ == "__main__":
    unittest.main()
