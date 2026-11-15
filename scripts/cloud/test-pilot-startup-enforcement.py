#!/usr/bin/env python3
"""Startup policy fixtures; no real services, accounts, or app processes are used."""
import copy
from contextlib import ExitStack, redirect_stdout, redirect_stderr
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("startup", HERE / "connect-pilot-startup.py")
startup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(startup)


def bound_result():
    return {"status": "PILOT_EXTRACTED_RUNTIME_BINDING_VERIFIED",
            "manifestSha256": startup.MANIFEST, "runtimePath": str(startup.RUNTIME),
            "publisherSignatureVerified": True, "extractedRuntimeVerified": True,
            "applicationStarted": False,
            "components": 11, "regularFilesVerified": 41123, "symlinksVerified": 1550,
            "verificationElapsedSeconds": 12.5}


def loaded_values(*, production=True, activation=True, path=None):
    pre = "{ path=/usr/bin/python3 ; argv[]=" + str(startup.INSTALL) + " --verify-binding ; ignore_errors=no ; }"
    if activation:
        pre += " { path=/usr/bin/python3 ; argv[]=" + str(startup.INSTALL) + " --activation-blocked ; ignore_errors=no ; }"
    start = ("{ path=" + startup.NODE + " ; argv[]=" +
             str(startup.RUNTIME / "api-server/dist/index.mjs") + " ; }") if production else (
             "{ path=/usr/bin/echo ; argv[]=/usr/bin/echo harmless ; }")
    return {"LoadState": "loaded", "FragmentPath": str(path or startup.UNIT_FILE),
            "DropInPaths": "", "NeedDaemonReload": "no", "User": "999", "Group": "994",
            "DynamicUser": "no", "NoNewPrivileges": "yes", "PrivateTmp": "yes",
            "ProtectSystem": "strict", "ProtectHome": "yes", "ExecStartPre": pre,
            "ExecStart": start, "UnitFileState": "disabled", "ActiveState": "inactive",
            "IPAddressDeny": "0.0.0.0/0 ::/0", "IPAddressAllow": "127.0.0.0/8 ::1/128",
            "RestrictAddressFamilies": "AF_UNIX AF_INET", "SupplementaryGroups": "",
            "WorkingDirectory": str(startup.RUNTIME / "api-server"), "Restart": "no",
            "Type": "exec" if production else "oneshot", "TimeoutStartUSec": "5min"}


def raw_loaded_values(*, omit_file_state=False, missing_binding=False, ignored_binding=False):
    values = loaded_values()
    values.pop("ExecStartPre")
    if omit_file_state:
        values.pop("UnitFileState")
    text = "\n".join(key + "=" + value for key, value in values.items()) + "\n"
    # Match the operator's systemctl output: each command repeats the key.
    for flag in (["--activation-blocked"] if missing_binding else
                 ["--verify-binding", "--activation-blocked"]):
        ignore = "yes" if ignored_binding and flag == "--verify-binding" else "no"
        text += ("ExecStartPre={ path=/usr/bin/python3 ; argv[]=/usr/bin/python3 -I " +
                 str(startup.INSTALL) + " " + flag + " ; ignore_errors=" + ignore +
                 " ; start_time=[n/a] ; stop_time=[n/a] ; pid=0 ; code=(null) ; status=0/0 }\n")
    return text


class GateTests(unittest.TestCase):
    def test_binding_dependency_pin_matches_the_previously_qualified_helper(self):
        raw = (HERE / "bind-pilot-runtime.py").read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(), startup.BINDER_SHA256)

    def test_binding_check_runs_only_the_installed_verifier_with_a_clean_environment(self):
        result = subprocess.CompletedProcess([], 0, json.dumps(bound_result()), "")
        with patch.object(startup, "context"), patch.object(subprocess, "run", return_value=result) as run:
            checked = startup.verify_binding()
        self.assertTrue(checked["extractedRuntimeVerified"])
        self.assertEqual(run.call_args.args[0], ["/usr/bin/python3", "-I", str(startup.BINDER)])
        self.assertEqual(run.call_args.kwargs["timeout"], 240)
        self.assertEqual(run.call_args.kwargs["env"],
                         {"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "LANG": "C.UTF-8"})

    def test_binding_failure_or_unexpected_result_is_rejected(self):
        for change in [None, {"extractedRuntimeVerified": False}, {"manifestSha256": "wrong"},
                       {"regularFilesVerified": 0}]:
            with self.subTest(change=change):
                checked = bound_result()
                if change:
                    checked.update(change)
                result = subprocess.CompletedProcess([], 1 if change is None else 0,
                                                     json.dumps(checked), "rejected")
                with patch.object(startup, "context"), patch.object(subprocess, "run", return_value=result):
                    with self.assertRaises(RuntimeError):
                        startup.verify_binding()

    def test_activation_barrier_has_no_environment_override(self):
        with patch.dict(os.environ, {"GP_ALLOW_ACTIVATION": "true", "NODE_ENV": "production"}), \
                redirect_stderr(io.StringIO()) as output:
            with self.assertRaises(SystemExit) as error:
                startup.block_activation()
        self.assertEqual(error.exception.code, 78)
        self.assertIn(startup.BLOCKED, output.getvalue().splitlines())

    def test_wrong_user_or_host_is_rejected_before_dependency_loading(self):
        with patch.object(os, "geteuid", return_value=1000), \
                patch.object(startup, "secure_path") as checked:
            with self.assertRaisesRegex(RuntimeError, "root on"):
                startup.context()
            checked.assert_not_called()
        with patch.object(os, "geteuid", return_value=0), \
                patch.object(socket, "gethostname", return_value="wrong-host"):
            with self.assertRaisesRegex(RuntimeError, "root on"):
                startup.context()

    def test_changed_binding_helper_is_not_executed(self):
        with tempfile.TemporaryDirectory() as directory:
            helper = Path(directory) / "untrusted.py"
            helper.write_bytes(b"print('MUST NOT EXECUTE')\n")
            with patch.object(startup, "BINDER", helper), \
                    patch.object(os, "geteuid", return_value=0), \
                    patch.object(socket, "gethostname", return_value="gp-cloud-pilot-1"), \
                    patch.object(startup, "secure_path"), patch("builtins.print") as output:
                with self.assertRaisesRegex(RuntimeError, "independent pin"):
                    startup.context()
                output.assert_not_called()


class UnitTests(unittest.TestCase):
    def test_real_unit_enforces_binding_then_activation_before_the_exact_api_command(self):
        text = startup.render_unit().decode()
        pre = [line for line in text.splitlines() if line.startswith("ExecStartPre=")]
        self.assertEqual(pre, [
            "ExecStartPre=+/usr/bin/python3 -I " + str(startup.INSTALL) + " --verify-binding",
            "ExecStartPre=+/usr/bin/python3 -I " + str(startup.INSTALL) + " --activation-blocked"])
        self.assertIn("ExecStart=" + startup.NODE + " " +
                      str(startup.RUNTIME / "api-server/dist/index.mjs"), text)
        self.assertIn("Type=exec\n", text)
        for value in ["User=999", "Group=994", "NoNewPrivileges=yes", "PrivateTmp=yes",
                      "ProtectSystem=strict", "ProtectHome=yes", "IPAddressDeny=any",
                      "IPAddressAllow=localhost", "RestrictAddressFamilies=AF_UNIX AF_INET",
                      "TimeoutStartSec=300s", "Restart=no"]:
            self.assertIn(value + "\n", text)
        self.assertNotIn("DynamicUser=yes", text)
        self.assertEqual(hashlib.sha256(startup.render_unit()).hexdigest(),
                         "afa2f6faab8019321fa0a81876b2886138d854959d9f629752710338e057a8cb")

    def test_probes_can_only_execute_echo_and_keep_the_same_restrictions(self):
        for activation in [True, False]:
            with self.subTest(activation=activation):
                text = startup.render_unit(probe=True, activation=activation).decode()
                self.assertIn("ExecStart=/usr/bin/echo " + startup.EXECUTED, text)
                self.assertNotIn(startup.NODE, text)
                self.assertNotIn("dist/index.mjs", text)
                self.assertIn("IPAddressDeny=any", text)
                self.assertIn("ExecStartPre=+/usr/bin/python3", text)
        with self.assertRaises(RuntimeError):
            startup.render_unit(probe=True, marker="unapproved command")

    def test_disabled_loaded_unit_is_accepted_without_dropins(self):
        with patch.object(startup, "state", return_value=loaded_values()):
            checked = startup.check_loaded(startup.SERVICE, startup.UNIT_FILE, production=True)
        self.assertEqual(checked["ActiveState"], "inactive")

    def test_missing_guard_enabled_service_dropins_or_changed_restrictions_are_rejected(self):
        for change in [{"DropInPaths": "/unexpected.conf"}, {"UnitFileState": "enabled"},
                       {"ActiveState": "active"}, {"NeedDaemonReload": "yes"},
                       {"User": "0"}, {"DynamicUser": "yes"}, {"ProtectSystem": "no"},
                       {"IPAddressDeny": ""}, {"IPAddressAllow": "0.0.0.0/0"},
                       {"RestrictAddressFamilies": "AF_UNIX AF_INET AF_INET6"},
                       {"TimeoutStartUSec": "10s"},
                       {"ExecStartPre": "ignored"}, {"FragmentPath": "/different.service"}]:
            with self.subTest(change=change):
                checked = loaded_values()
                checked.update(change)
                with patch.object(startup, "state", return_value=checked):
                    with self.assertRaises(RuntimeError):
                        startup.check_loaded(startup.SERVICE, startup.UNIT_FILE, production=True)

    def probe(self, *, activation, leak=False, missing_binding=False):
        lines = ([] if missing_binding else [startup.BOUND])
        lines += [startup.BLOCKED] if activation else [startup.EXECUTED]
        if leak:
            lines.append(startup.FORBIDDEN)
        def command(args, **kwargs):
            if "start" in args:
                return subprocess.CompletedProcess(args, 1 if activation else 0, "", "")
            return subprocess.CompletedProcess(args, 0, "\n".join(lines), "")
        with patch.object(startup, "check_loaded"), \
                patch.object(startup, "run", side_effect=command), \
                patch.object(startup, "state", return_value={
                    "Result": "success", "ExecMainStatus": "0",
                    "ExecMainStartTimestampMonotonic": "1" if leak or not activation else "0"}):
            startup.check_probe("harmless.service", Path("/fixture"), activation=activation)

    def test_success_control_requires_binding_and_harmless_execution(self):
        self.probe(activation=False)
        with self.assertRaisesRegex(RuntimeError, "completed the installed binding"):
            self.probe(activation=False, missing_binding=True)

    def test_denial_control_proves_execstart_was_not_reached(self):
        self.probe(activation=True)
        with self.assertRaisesRegex(RuntimeError, "did not prevent"):
            self.probe(activation=True, leak=True)

    def test_service_state_read_errors_are_not_treated_as_absence(self):
        with patch.object(startup, "run", return_value=subprocess.CompletedProcess(
                [], 1, "", "cannot connect to bus")):
            with self.assertRaisesRegex(RuntimeError, "cannot establish"):
                startup.state(startup.SERVICE)

    def test_operator_readback_retains_both_prestart_rows_in_order(self):
        result = subprocess.CompletedProcess([], 0, raw_loaded_values(), "")
        with patch.object(startup, "run", return_value=result):
            checked = startup.check_loaded(startup.SERVICE, startup.UNIT_FILE, production=True)
        pre = checked["ExecStartPre"]
        self.assertEqual(len(pre.splitlines()), 2)
        self.assertLess(pre.index("--verify-binding"), pre.index("--activation-blocked"))

    def test_raw_missing_or_ignored_binding_is_still_rejected(self):
        for kwargs, message in [({"missing_binding": True}, "binding startup check"),
                                ({"ignored_binding": True}, "failure is not enforced")]:
            result = subprocess.CompletedProcess([], 0, raw_loaded_values(**kwargs), "")
            with self.subTest(kwargs=kwargs), patch.object(startup, "run", return_value=result):
                with self.assertRaisesRegex(RuntimeError, message):
                    startup.check_loaded(startup.SERVICE, startup.UNIT_FILE, production=True)

    def test_duplicate_scalar_properties_are_rejected_not_overwritten(self):
        result = subprocess.CompletedProcess([], 0, raw_loaded_values() + "User=0\n", "")
        with patch.object(startup, "run", return_value=result):
            with self.assertRaisesRegex(RuntimeError, "duplicate scalar service property: User"):
                startup.state(startup.SERVICE)

    def test_nonzero_readback_is_rejected_even_with_loaded_output(self):
        result = subprocess.CompletedProcess([], 1, raw_loaded_values(), "readback failed")
        with patch.object(startup, "run", return_value=result):
            with self.assertRaisesRegex(RuntimeError, "readback command failed"):
                startup.state(startup.SERVICE)

    def test_missing_file_state_requires_independent_disabled_readback(self):
        result = subprocess.CompletedProcess([], 0, raw_loaded_values(omit_file_state=True), "")
        disabled = subprocess.CompletedProcess([], 1, "disabled\n", "")
        with patch.object(startup, "run", side_effect=[result, disabled]) as run:
            checked = startup.check_loaded(startup.SERVICE, startup.UNIT_FILE, production=True)
        self.assertEqual(checked["UnitFileState"], "disabled")
        self.assertEqual(run.call_args.args[0],
                         ["/usr/bin/systemctl", "is-enabled", startup.SERVICE])

    def test_absent_file_state_is_not_permission_to_assume_disabled(self):
        result = subprocess.CompletedProcess([], 0, raw_loaded_values(omit_file_state=True), "")
        for code, output in [(0, "enabled\n"), (1, ""), (1, "masked\n"), (0, "disabled\n")]:
            with self.subTest(code=code, output=output), patch.object(startup, "run", side_effect=[
                    result, subprocess.CompletedProcess([], code, output, "fixture")]):
                with self.assertRaisesRegex(RuntimeError, "independently confirm"):
                    startup.state(startup.SERVICE)


class RepairTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.path = self.base / "connect-pilot-startup.py"
        self.unit = self.base / "gp-cloud-pilot-api.service"
        self.old = b"pinned old startup helper\n"
        self.new = b"corrected startup helper\n"
        self.pin = hashlib.sha256(self.old).hexdigest()
        self.backup = self.path.with_name(self.path.name + ".previous-" + self.pin)
        self.path.write_bytes(self.old)
        def publish(source, destination):
            path = Path(destination)
            if path.exists():
                if path.read_bytes() != source:
                    raise RuntimeError("different existing backup")
                return
            path.write_bytes(source)
            path.chmod(0o444)
        self.archive = {"secure_chain": Mock(),
                        "read_checked": lambda path, *args: (0, "", Path(path).read_bytes()),
                        "publish_verifier": Mock(side_effect=publish)}
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(startup, "INSTALL", self.path))
        self.stack.enter_context(patch.object(startup, "UNIT_FILE", self.unit))
        self.stack.enter_context(patch.object(startup, "PREVIOUS_STARTUP_SHA256", self.pin))
        self.unit.write_bytes(startup.render_unit())
        self.checked = self.stack.enter_context(patch.object(startup, "check_loaded"))
        self.stack.enter_context(redirect_stderr(io.StringIO()))

    def test_only_known_predecessor_is_backed_up_and_atomically_repaired(self):
        previous = startup.existing_startup_source(self.archive, self.new)
        self.assertEqual(previous, self.old)
        with patch.object(os, "replace", wraps=os.replace) as replace:
            self.assertTrue(startup.publish_startup_source(self.archive, self.new, previous))
        self.assertEqual(self.path.read_bytes(), self.new)
        self.assertEqual(self.path.stat().st_mode & 0o777, 0o444)
        self.assertEqual(self.backup.read_bytes(), self.old)
        self.assertEqual(self.unit.read_bytes(), startup.render_unit())
        replace.assert_called_once()
        self.assertEqual(len(self.checked.call_args_list), 2)
        self.assertEqual(list(self.base.glob(".startup-repair-*")), [])

    def test_unknown_existing_source_is_rejected_before_any_publication(self):
        self.path.write_bytes(b"unknown helper")
        with self.assertRaisesRegex(RuntimeError, "unknown existing startup helper"):
            startup.existing_startup_source(self.archive, self.new)
        self.archive["publish_verifier"].assert_not_called()
        self.assertEqual(self.path.read_bytes(), b"unknown helper")

    def test_conflicting_unit_or_missing_unit_prevents_repair(self):
        for missing in (False, True):
            with self.subTest(missing=missing):
                if missing:
                    self.unit.unlink()
                else:
                    self.unit.write_bytes(b"unrelated service")
                with self.assertRaises(RuntimeError):
                    startup.publish_startup_source(self.archive, self.new, self.old)
                self.assertEqual(self.path.read_bytes(), self.old)
        self.archive["publish_verifier"].assert_not_called()

    def test_changed_helper_is_not_replaced(self):
        self.path.write_bytes(b"changed during verification")
        with self.assertRaisesRegex(RuntimeError, "nothing overwritten"):
            startup.publish_startup_source(self.archive, self.new, self.old)
        self.assertEqual(self.path.read_bytes(), b"changed during verification")
        self.archive["publish_verifier"].assert_not_called()

    def test_conflicting_backup_is_preserved_and_prevents_repair(self):
        self.backup.write_bytes(b"unrelated backup")
        with self.assertRaisesRegex(RuntimeError, "different existing backup"):
            startup.publish_startup_source(self.archive, self.new, self.old)
        self.assertEqual(self.path.read_bytes(), self.old)
        self.assertEqual(self.backup.read_bytes(), b"unrelated backup")

    def test_failed_atomic_replace_keeps_old_helper_and_removes_candidate(self):
        with patch.object(os, "replace", side_effect=OSError("fixture replace failed")):
            with self.assertRaisesRegex(OSError, "fixture replace failed"):
                startup.publish_startup_source(self.archive, self.new, self.old)
        self.assertEqual(self.path.read_bytes(), self.old)
        self.assertEqual(self.backup.read_bytes(), self.old)
        self.assertEqual(list(self.base.glob(".startup-repair-*")), [])

    def test_service_becoming_active_prevents_atomic_replace(self):
        self.checked.side_effect = [None, RuntimeError("API must remain disabled and inactive")]
        with self.assertRaisesRegex(RuntimeError, "must remain disabled"):
            startup.publish_startup_source(self.archive, self.new, self.old)
        self.assertEqual(self.path.read_bytes(), self.old)
        self.assertEqual(list(self.base.glob(".startup-repair-*")), [])

    def test_identical_current_helper_is_idempotent(self):
        self.path.write_bytes(self.new)
        previous = startup.existing_startup_source(self.archive, self.new)
        self.assertFalse(startup.publish_startup_source(self.archive, self.new, previous))
        self.assertFalse(self.backup.exists())
        self.checked.assert_not_called()


class AccountTests(unittest.TestCase):
    def validate(self, user="", group="", shadow="!"):
        files = {
            "/etc/passwd": "root:x:0:0:root:/root:/bin/bash\n"
                "gp-cloud-runtime:x:999:994:Guardian Posse cloud pilot runtime:/nonexistent:/usr/sbin/nologin\n" + user,
            "/etc/group": "root:x:0:\ngp-cloud-runtime:x:994:\n" + group,
            "/etc/shadow": "gp-cloud-runtime:" + shadow + ":20000:0:99999:7:::\n"}
        with patch.object(Path, "read_text", lambda p: files[str(p)]):
            startup.validate_account()

    def test_exact_qualified_account_is_accepted_without_modification(self):
        self.validate()

    def test_extra_group_shared_identity_or_unlocked_password_is_rejected(self):
        for kwargs in [{"group": "sudo:x:27:gp-cloud-runtime\n"},
                       {"user": "another:x:999:995:other:/nonexistent:/usr/sbin/nologin\n"},
                       {"shadow": ""}]:
            with self.subTest(kwargs=kwargs), self.assertRaises(RuntimeError):
                self.validate(**kwargs)


class InstallationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.source = b"startup fixture"

    def install(self, *, binding_failure=False, probe_failure=False, conflict=False,
                existing=False, active=False, unknown_helper=False):
        self.published, self.commands, self.controls = {}, [], []
        archive = {"secure_chain": Mock()}
        def publish(source, destination):
            self.published[Path(destination)] = source
        archive["publish_verifier"] = Mock(side_effect=publish)
        archive["read_checked"] = lambda path, *args: (0, "", self.published[Path(path)])
        binding = {"private_lock_directory": lambda: self.base}
        def command(args, **kwargs):
            self.commands.append(args)
            return subprocess.CompletedProcess(args, 0, "", "")
        def probe(unit, path, **kwargs):
            self.controls.append(unit)
            if probe_failure:
                raise RuntimeError("fixture control failure")
        def unlink(path, *args, **kwargs):
            del self.published[path]
        if conflict:
            self.published[startup.UNIT_FILE] = b"unrelated service"
        if existing:
            self.published.update({startup.UNIT_FILE: startup.render_unit(), startup.INSTALL: self.source})
        if unknown_helper:
            self.published[startup.INSTALL] = b"unknown helper"
        with ExitStack() as stack:
            stack.enter_context(patch.object(startup, "context", return_value=(binding, archive)))
            stack.enter_context(patch.object(os, "fstat", return_value=SimpleNamespace(
                st_mode=0o100600, st_uid=0, st_nlink=1)))
            stack.enter_context(patch.object(startup, "validate_account"))
            before = loaded_values() if existing or active else {"LoadState": "not-found"}
            if active:
                before["ActiveState"] = "active"
            stack.enter_context(patch.object(startup, "state", return_value=before))
            stack.enter_context(patch.object(startup, "verify_binding",
                side_effect=RuntimeError("binding rejected") if binding_failure else None))
            stack.enter_context(patch.object(os.path, "lexists", side_effect=lambda p: Path(p) in self.published))
            stack.enter_context(patch.object(startup, "run", side_effect=command))
            stack.enter_context(patch.object(startup, "check_loaded", return_value={"ActiveState": "inactive"}))
            stack.enter_context(patch.object(startup, "check_probe", side_effect=probe))
            stack.enter_context(patch.object(Path, "unlink", unlink))
            output = stack.enter_context(redirect_stdout(io.StringIO()))
            stack.enter_context(redirect_stderr(io.StringIO()))
            startup.install_from_source(self.source)
            return json.loads(output.getvalue())

    def test_installs_disabled_guarded_unit_and_starts_only_harmless_controls(self):
        checked = self.install()
        self.assertTrue(checked["serviceGateWired"])
        self.assertTrue(checked["activationBlocked"])
        self.assertFalse(checked["serviceEnabled"])
        self.assertFalse(checked["applicationStarted"])
        self.assertEqual(self.published[startup.UNIT_FILE], startup.render_unit())
        self.assertEqual(self.published[startup.INSTALL], self.source)
        self.assertEqual(len(self.controls), 2)
        self.assertTrue(all(name != startup.SERVICE for name in self.controls))
        for args in self.commands:
            self.assertNotIn("enable", args)
            self.assertNotIn("restart", args)
            if "stop" in args:
                self.assertNotEqual(args[-1], startup.SERVICE)
        self.assertEqual(set(self.published), {startup.INSTALL, startup.UNIT_FILE})

    def test_bad_binding_prevents_all_service_or_gate_publication(self):
        with self.assertRaisesRegex(RuntimeError, "binding rejected"):
            self.install(binding_failure=True)
        self.assertEqual(self.published, {})
        self.assertEqual(self.commands, [])

    def test_existing_different_service_is_preserved(self):
        with self.assertRaisesRegex(RuntimeError, "nothing overwritten"):
            self.install(conflict=True)
        self.assertEqual(self.published, {startup.UNIT_FILE: b"unrelated service"})
        self.assertEqual(self.commands, [])

    def test_failed_control_cleans_only_its_own_units_and_never_reports_success(self):
        with self.assertRaisesRegex(RuntimeError, "fixture control failure"):
            self.install(probe_failure=True)
        self.assertEqual(set(self.published), {startup.INSTALL, startup.UNIT_FILE})
        stops = [args[-1] for args in self.commands if "stop" in args]
        self.assertEqual(len(stops), 2)
        self.assertNotIn(startup.SERVICE, stops)

    def test_identical_disabled_installation_can_be_rechecked(self):
        checked = self.install(existing=True)
        self.assertTrue(checked["serviceGateWired"])
        self.assertFalse(checked["serviceEnabled"])

    def test_active_api_is_never_stopped_or_modified(self):
        with self.assertRaisesRegex(RuntimeError, "nothing stopped"):
            self.install(active=True)
        self.assertEqual(self.published, {})
        self.assertEqual(self.commands, [])

    def test_unknown_installed_helper_is_not_overwritten(self):
        with self.assertRaisesRegex(RuntimeError, "unknown existing startup helper"):
            self.install(unknown_helper=True)
        self.assertEqual(self.published, {startup.INSTALL: b"unknown helper"})
        self.assertEqual(self.commands, [])


if __name__ == "__main__":
    unittest.main()
