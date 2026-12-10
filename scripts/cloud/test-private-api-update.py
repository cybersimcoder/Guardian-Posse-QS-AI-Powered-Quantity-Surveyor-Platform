#!/usr/bin/env python3
"""Synthetic controller regression tests. Never contacts Google or systemd."""
import contextlib
import hashlib
import importlib.util
import io
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("api_update", Path(__file__).with_name("update-private-api.py"))
update = importlib.util.module_from_spec(spec)
spec.loader.exec_module(update)


class ApiUnitTests(unittest.TestCase):
    def fixture(self):
        runtime = Path("/old-runtime")
        old = {"INSTALL": Path("/old/activate.py")}
        raw = (b"[Service]\nType=exec\nUser=999\nGroup=994\nIPAddressDeny=any\n"
               b"IPAddressAllow=localhost\nNoNewPrivileges=yes\nPrivateTmp=yes\nProtectSystem=strict\n"
               b"WorkingDirectory=/old-runtime/api-server\n"
               b"EnvironmentFile=/preserved/runtime.env\nReadWritePaths=/preserved/state\n"
               b"ExecStartPre=+/usr/bin/python3 -I /old/activate.py --verify-config\n"
               b"ExecStart=/pinned/node /old-runtime/api-server/dist/index.mjs\n")
        old["unit"] = lambda controls: raw
        return old, {"RUNTIME": runtime}, raw

    def test_unit_preserves_environment_state_and_every_sandbox_line(self):
        old, controls, raw = self.fixture()
        expected = raw.replace(b"/old-runtime/api-server", b"/new-runtime/api-server").replace(
            b"/old/activate.py --verify-config", str(update.INSTALL).encode() + b" --verify")
        self.assertEqual(update.api_unit(old, controls, Path("/new-runtime")), expected)

    def test_unrecognized_guard_template_is_denied(self):
        old, controls, raw = self.fixture()
        old["unit"] = lambda _: raw.replace(b"--verify-config", b"--unguarded")
        with self.assertRaisesRegex(RuntimeError, "guard template"):
            update.api_unit(old, controls, Path("/new"))

    def test_incomplete_runtime_replacement_is_denied(self):
        old, controls, raw = self.fixture()
        old["unit"] = lambda _: raw.replace(b"WorkingDirectory=/old-runtime/api-server", b"WorkingDirectory=/different")
        with self.assertRaisesRegex(RuntimeError, "runtime template"):
            update.api_unit(old, controls, Path("/new"))


class SwitchTests(unittest.TestCase):
    def exercise(self, failure=None):
        calls, starts = [], {"new": 0, "old": 0}
        states = {"old-api": "active", update.UNIT: "inactive"}

        def systemctl(verb, unit):
            calls.append((verb, unit))
            if verb == "start":
                key = "old" if unit == "old-api" else "new"
                starts[key] += 1
                if (failure == "new-start" and key == "new" and starts[key] == 1 or
                    failure == "second-new-start" and key == "new" and starts[key] == 2 or
                    failure == "old-rehearsal-start" and key == "old" and starts[key] == 1):
                    raise RuntimeError("synthetic start failure")
                states[unit] = "active"
            else:
                states[unit] = "inactive"
                if failure == "partial-old-stop" and unit == "old-api" and len(calls) == 1:
                    raise RuntimeError("synthetic partial stop")

        old = {"API": "old-api", "systemctl": systemctl}
        controls = {"state": lambda unit: {"ActiveState": states[unit]}}
        readiness_calls = 0

        def readiness(_):
            nonlocal readiness_calls
            readiness_calls += 1
            if failure == "new-readiness" and readiness_calls == 1:
                raise RuntimeError("synthetic readiness failure")

        output = io.StringIO()
        with patch.object(update, "readiness", side_effect=readiness), \
             patch.object(update, "verify"), \
             patch.object(update, "web_identity", return_value=b"changed" if failure == "web-changed" else b"same"), \
             contextlib.redirect_stdout(output):
            if failure:
                with self.assertRaises(RuntimeError):
                    update.switch_api(old, controls, {"UNIT": "web"}, b"same")
                self.assertEqual(states["old-api"], "active")
                self.assertEqual(states[update.UNIT], "inactive")
                self.assertIn("API_UPDATE_ROLLBACK=OLD_API_RESTORED", output.getvalue())
            else:
                update.switch_api(old, controls, {"UNIT": "web"}, b"same")
                self.assertEqual(states[update.UNIT], "active")
                self.assertEqual(states["old-api"], "inactive")
                self.assertIn("API_UPDATE_ROLLBACK_REHEARSAL=OLD_API_RESTORED", output.getvalue())
        self.assertFalse(any(unit == "web" for _, unit in calls))
        return calls

    def test_success_rehearses_api_rollback_before_final_promotion(self):
        self.assertEqual(self.exercise(), [
            ("stop", "old-api"), ("start", update.UNIT), ("stop", update.UNIT),
            ("start", "old-api"), ("stop", "old-api"), ("start", update.UNIT),
        ])

    def test_partial_stop_failure_restores_old_api(self):
        self.exercise("partial-old-stop")

    def test_new_start_failure_restores_old_api(self):
        self.exercise("new-start")

    def test_new_readiness_failure_restores_old_api(self):
        self.exercise("new-readiness")

    def test_failed_rollback_rehearsal_attempts_restoration_again(self):
        self.exercise("old-rehearsal-start")

    def test_failed_second_start_restores_old_api(self):
        self.exercise("second-new-start")

    def test_changed_browser_identity_rolls_back_the_api(self):
        self.exercise("web-changed")


class ApplyBoundaryTests(unittest.TestCase):
    def exercise(self, *, backup_failure=False, native_failure=False, occupied=False, identity_changed=False):
        source = "def install_from_source(source): pass\n"
        sources = {name: source for name in ("verify-canonical-release.py", "bind-canonical-runtime.py",
                                            "native-probe-library.py")}
        pins = {name: hashlib.sha256(value.encode()).hexdigest() for name, value in sources.items()}
        calls, published = [], []
        states = {"old-api": "active", "web": "active"}

        def state(unit):
            if unit in states:
                return {"ActiveState": states[unit], "UnitFileState": "disabled"}
            return {"LoadState": "loaded" if occupied else "not-found"}

        with tempfile.TemporaryDirectory() as temp:
            old = {
                "API": "old-api", "systemctl": lambda verb, *units: calls.append((verb, *units)),
                "schema_snapshot": lambda: "schema", "write_private": lambda *a: None,
                "command": lambda *a, **k: b"",
            }
            existing = (old, {"UNIT": "web"}, {"state": state},
                        {"private_lock_directory": lambda: Path(temp)},
                        {"publish_verifier": lambda raw, **kw: published.append(kw["destination"])})
            original_fstat = update.os.fstat

            def owned_fstat(fd):
                info = original_fstat(fd)
                return SimpleNamespace(st_mode=info.st_mode, st_uid=0, st_nlink=info.st_nlink)

            with contextlib.ExitStack() as stack:
                stack.enter_context(patch.object(update, "SOURCE_PINS", pins))
                stack.enter_context(patch.object(update, "existing", return_value=existing))
                stack.enter_context(patch.object(update.os, "fstat", side_effect=owned_fstat))
                stack.enter_context(patch.object(update.signal, "signal"))
                stack.enter_context(patch.object(update.shutil, "disk_usage", return_value=SimpleNamespace(free=10 * 1024 ** 3)))
                stack.enter_context(patch.object(update, "web_identity", return_value=b"same"))
                identity = stack.enter_context(patch.object(update, "identity_snapshot",
                    side_effect=["before", "changed" if identity_changed else "before"]))
                stack.enter_context(patch.object(update, "readiness"))
                stack.enter_context(patch.object(update, "backup_database",
                    side_effect=RuntimeError("backup failure") if backup_failure else None,
                    return_value={"archiveInventoryReadable": True}))
                stack.enter_context(patch.object(update, "verify_binding",
                    return_value=({}, {"RUNTIME": Path("/new")})))
                stack.enter_context(patch.object(update, "native_probe",
                    side_effect=RuntimeError("native failure") if native_failure else None,
                    return_value={"nodeVersion": "synthetic"}))
                stack.enter_context(patch.object(update, "api_unit", return_value=b"unit"))
                stack.enter_context(patch.object(update, "verify"))
                switch = stack.enter_context(patch.object(update, "switch_api"))
                stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
                if backup_failure or native_failure or occupied or identity_changed:
                    with self.assertRaises(RuntimeError):
                        update.apply(sources, "controller")
                else:
                    update.apply(sources, "controller")
                if backup_failure or native_failure or occupied:
                    switch.assert_not_called()
                    self.assertFalse(any(call[0] in ("stop", "start") for call in calls))
                return published, identity

    def test_failed_backup_prevents_any_installation_or_api_switch(self):
        published, _ = self.exercise(backup_failure=True)
        self.assertEqual(published, [])

    def test_failed_native_probe_prevents_api_unit_publication_and_switch(self):
        published, _ = self.exercise(native_failure=True)
        self.assertFalse(any(path.name.endswith(".service") for path in published))

    def test_occupied_unit_is_denied_before_backup_or_installation(self):
        published, identity = self.exercise(occupied=True)
        self.assertEqual(published, [])
        identity.assert_not_called()

    def test_success_preserves_existing_identity_snapshot(self):
        self.exercise()

    def test_tampered_source_is_denied_before_target_access(self):
        with patch.object(update, "SOURCE_PINS", {"component.py": "0" * 64}), \
             patch.object(update, "existing") as existing:
            with self.assertRaisesRegex(RuntimeError, "source differs"):
                update.apply({"component.py": "altered"}, "controller")
            existing.assert_not_called()


if __name__ == "__main__":
    unittest.main(verbosity=2)
