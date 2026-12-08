import importlib.util
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).with_name("catalog-fixture-cache.py")
spec = importlib.util.spec_from_file_location("fixture_cache", SCRIPT)
cache = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cache)


class CacheTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory(prefix="catalog-cache-synthetic-")
        self.addCleanup(self.folder.cleanup)
        self.base = Path(self.folder.name)
        self.recipe = self.base / "prepare.sh"
        self.recipe.write_text("synthetic pinned-source and build recipe")
        self.runtime = self.base / "runtime"
        for name in ("bin/postgres", "bin/initdb", "bin/pg_ctl", "bin/psql", "bin/createdb",
                     "lib/postgresql/pg_trgm.so", "share/postgresql/extension/pg_trgm.control"):
            target = self.runtime / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text("synthetic " + name)
            if name.startswith("bin/"):
                target.chmod(0o700)

    def record(self):
        cache.record(self.base, self.recipe)

    def test_exact_inputs_and_bytes_are_reused_without_a_compiler_run(self):
        self.record()
        self.assertTrue(cache.verify(self.base, self.recipe))
        self.assertNotIn("flags", (self.base / "runtime-cache.json").read_text())

    def test_changed_recipe_or_compiler_flags_are_stale(self):
        self.record()
        self.recipe.write_text("changed recipe")
        self.assertFalse(cache.verify(self.base, self.recipe))
        self.record()
        with patch.dict("os.environ", {"CFLAGS": "-DSYNTHETIC_CHANGED=1"}):
            self.assertFalse(cache.verify(self.base, self.recipe))

    def test_changed_compiler_fingerprint_is_stale(self):
        self.record()
        completed = subprocess.CompletedProcess([], 0, b"synthetic different compiler", b"")
        with patch.object(cache.subprocess, "run", return_value=completed):
            self.assertFalse(cache.verify(self.base, self.recipe))

    def test_missing_extra_changed_files_and_permissions_are_stale(self):
        self.record()
        binary = self.runtime / "bin/postgres"
        binary.write_text("changed")
        self.assertFalse(cache.verify(self.base, self.recipe))
        self.record()
        binary.chmod(0o600)
        self.assertFalse(cache.verify(self.base, self.recipe))
        self.record()
        (self.runtime / "unreviewed-extra").write_text("extra")
        self.assertFalse(cache.verify(self.base, self.recipe))
        self.record()
        binary.unlink()
        self.assertFalse(cache.verify(self.base, self.recipe))

    def test_escape_links_and_missing_or_malformed_records_are_rejected(self):
        self.assertFalse(cache.verify(self.base, self.recipe))
        self.record()
        (self.base / "runtime-cache.json").write_text("{")
        self.assertFalse(cache.verify(self.base, self.recipe))
        self.record()
        (self.runtime / "escape").symlink_to(self.recipe)
        self.assertFalse(cache.verify(self.base, self.recipe))

    def test_tool_and_io_failures_are_not_misclassified_as_stale(self):
        self.record()
        with patch.object(cache.subprocess, "run", side_effect=OSError("synthetic unavailable compiler")):
            with self.assertRaises(OSError):
                cache.verify(self.base, self.recipe)
        with patch.object(cache.Path, "read_text", side_effect=PermissionError("synthetic denied")):
            with self.assertRaises(PermissionError):
                cache.verify(self.base, self.recipe)

    def test_changed_inputs_during_build_cannot_be_recorded_as_current(self):
        before = cache.input_digest(self.recipe)
        self.recipe.write_text("synthetic change during build")
        with self.assertRaises(ValueError):
            cache.record(self.base, self.recipe, before)
        self.assertFalse((self.base / "runtime-cache.json").exists())

    def test_preparation_reuses_verified_runtime_and_propagates_tool_errors(self):
        # Run the actual shell fast path in the non-root Linux sandbox. Only the
        # runtime is synthetic; a matching record is required before build reuse.
        script = Path(__file__).with_name("prepare-catalog-postgres-fixture.sh")
        root = self.base / "workspace"
        scripts = root / "scripts/offline"
        scripts.mkdir(parents=True)
        shutil.copy2(script, scripts / script.name)
        shutil.copy2(SCRIPT, scripts / SCRIPT.name)
        state_script = script.with_name("catalog-postgres-fixture-state.mjs")
        shutil.copy2(state_script, scripts / state_script.name)
        binaries = root / "bin"
        binaries.mkdir()
        curl = binaries / "curl"
        curl.write_text("#!/bin/sh\nexit 97\n")
        curl.chmod(0o700)
        environment = {**os.environ, "PATH": str(binaries) + os.pathsep + os.environ["PATH"]}
        base = root / "generated-artifacts/catalog-qualification"
        base.parent.mkdir(parents=True)
        shutil.copytree(self.runtime, base / "runtime")
        binary = base / "runtime/bin/postgres"
        binary.write_text("#!/bin/sh\nprintf 'postgres (PostgreSQL) 15.18\\n'\n")
        binary.chmod(0o700)
        helper_spec = importlib.util.spec_from_file_location("fixture_copy", scripts / SCRIPT.name)
        helper = importlib.util.module_from_spec(helper_spec)
        helper_spec.loader.exec_module(helper)
        helper.record(base, scripts / script.name)
        subprocess.run(["node", str(scripts / state_script.name), "--write",
                        "11df0df97fe3ea4ba9a791faaf39cee1d2fe571e78885b5b55d8517d27c323b4"],
                       capture_output=True, check=True, env=environment)
        result = subprocess.run(["bash", str(scripts / script.name)], capture_output=True, text=True, env=environment)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Verified exact-input compiler fixture cache", result.stdout)
        self.assertFalse((base / "postgresql-15.18.tar.bz2").exists())
        # Tool errors must not invoke curl or delete the previously verified runtime.
        (scripts / SCRIPT.name).write_text("raise RuntimeError('synthetic helper failure')")
        result = subprocess.run(["bash", str(scripts / script.name)], capture_output=True, text=True, env=environment)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("synthetic helper failure", result.stderr)
        self.assertTrue(binary.exists())
        self.assertFalse((base / "postgresql-15.18.tar.bz2").exists())


if __name__ == "__main__":
    unittest.main()
