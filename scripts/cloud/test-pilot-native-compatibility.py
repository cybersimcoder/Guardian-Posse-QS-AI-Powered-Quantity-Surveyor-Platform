#!/usr/bin/env python3
"""Local control fixtures; no real systemd services, cloud or API execution."""
from contextlib import ExitStack, redirect_stderr, redirect_stdout
import copy
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import runpy
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("native", HERE / "check-pilot-native-compatibility.py")
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)
STARTUP = runpy.run_path(str(HERE / "connect-pilot-startup.py"))


def baseline():
    return {
        "User": "999", "Group": "994", "DynamicUser": "no", "SupplementaryGroups": "",
        "WorkingDirectory": str(STARTUP["RUNTIME"] / "api-server"), "NoNewPrivileges": "yes",
        "PrivateTmp": "yes", "ProtectSystem": "strict", "ProtectHome": "yes", "Restart": "no",
        "TimeoutStartUSec": "5min", "IPAddressDeny": "0.0.0.0/0 ::/0",
        "IPAddressAllow": "127.0.0.0/8 ::1/128", "RestrictAddressFamilies": "AF_UNIX AF_INET",
    }


def loaded(path, script):
    result = baseline()
    result.update({
        "LoadState": "loaded", "FragmentPath": str(path), "DropInPaths": "",
        "NeedDaemonReload": "no", "ActiveState": "inactive", "Type": "oneshot",
        "ExecStartPre": "{ path=/usr/bin/python3 ; argv[]=/usr/bin/python3 -I " +
                        str(native.STARTUP) + " --verify-binding ; ignore_errors=no ; }",
        "ExecStart": "{ path=" + STARTUP["NODE"] + " ; argv[]=" + STARTUP["NODE"] +
                     " " + str(script) + " ; ignore_errors=no ; }",
        "Result": "success", "ExecMainStatus": "0",
    })
    return result


def report():
    component = str(STARTUP["RUNTIME"] / "api-server")
    return {
        "status": "NODE_SHARP_SYNTHETIC_PASSED", "manifestSha256": STARTUP["MANIFEST"],
        "nodeVersion": native.NODE_VERSION, "nodePath": STARTUP["NODE"],
        "platform": "linux", "architecture": "x64", "uid": 999, "gid": 994,
        "nodeModuleAbi": "137", "nodeNapi": "10", "sharpVersion": "fixture", "vipsVersion": "fixture",
        "sharpEntry": component + "/node_modules/sharp/lib/index.js",
        "nativeAddonPaths": [component + "/node_modules/@img/sharp-linux-x64/sharp.node"],
        "pngRoundtripPassed": True, "resizePassed": True,
        "inputKind": "synthetic-2x2-rgba", "applicationStarted": False,
    }


class NativeUnitTests(unittest.TestCase):
    def test_pinned_startup_source_matches_the_qualified_helper(self):
        self.assertEqual(hashlib.sha256((HERE / "connect-pilot-startup.py").read_bytes()).hexdigest(),
                         native.STARTUP_SHA256)

    def test_wrong_host_or_user_never_loads_control_code(self):
        for user, host in [(1000, "gp-cloud-pilot-1"), (0, "wrong-host")]:
            with self.subTest(user=user, host=host), \
                    patch.object(os, "geteuid", return_value=user), \
                    patch.object(native.socket, "gethostname", return_value=host), \
                    patch.object(Path, "lstat") as checked:
                with self.assertRaisesRegex(RuntimeError, "root on"):
                    native.load_controls()
                checked.assert_not_called()

    def test_template_changes_only_the_harmless_exec_command(self):
        script = Path("/run/fixture/native-probe.cjs")
        actual = native.render_probe(STARTUP, script)
        original = STARTUP["render_unit"](probe=True, activation=False)
        self.assertEqual(actual.replace(
            ("ExecStart=" + STARTUP["NODE"] + " " + str(script) + "\n").encode(),
            ("ExecStart=/usr/bin/echo " + STARTUP["EXECUTED"] + "\n").encode()), original)
        self.assertNotIn(b"dist/index.mjs", actual)
        self.assertNotIn(b"[Install]", actual)
        self.assertNotIn(b"--activation-blocked", actual)
        self.assertIn(b"--verify-binding", actual)

    def test_loaded_probe_keeps_every_qualified_policy_property(self):
        path, script = Path("/run/fixture.service"), Path("/run/fixture.cjs")
        controls = dict(STARTUP, state=Mock(return_value=loaded(path, script)))
        native.check_loaded(controls, path.name, path, script, baseline())
        for key in native.POLICY_KEYS:
            changed = loaded(path, script)
            changed[key] = "unexpected"
            controls["state"].return_value = changed
            with self.subTest(key=key), self.assertRaises(RuntimeError):
                native.check_loaded(controls, path.name, path, script, baseline())

    def test_bad_network_dropins_command_or_prestart_are_rejected(self):
        path, script = Path("/run/fixture.service"), Path("/run/fixture.cjs")
        for change in [
            {"IPAddressDeny": ""}, {"IPAddressAllow": "0.0.0.0/0"},
            {"RestrictAddressFamilies": "AF_UNIX AF_INET AF_INET6"}, {"DropInPaths": "/override"},
            {"ExecStartPre": ""}, {"ExecStart": "API command"}, {"Type": "exec"},
            {"ActiveState": "active"}, {"FragmentPath": "/other"}, {"NeedDaemonReload": "yes"},
        ]:
            values = loaded(path, script)
            values.update(change)
            controls = dict(STARTUP, state=Mock(return_value=values))
            with self.subTest(change=change), self.assertRaises(RuntimeError):
                native.check_loaded(controls, path.name, path, script, baseline())


class ReportTests(unittest.TestCase):
    def validate(self, data):
        return native.validate_report([native.REPORT_PREFIX + json.dumps(data)], STARTUP)

    def test_scoped_success_report_is_accepted(self):
        self.assertTrue(self.validate(report())["pngRoundtripPassed"])

    def test_missing_duplicate_and_oversized_reports_are_rejected(self):
        line = native.REPORT_PREFIX + json.dumps(report())
        for lines in [[], [line, line], [native.REPORT_PREFIX + " " * 16385]]:
            with self.subTest(lines=len(lines)), self.assertRaises(RuntimeError):
                native.validate_report(lines, STARTUP)

    def test_nonobject_report_is_rejected(self):
        for data in [[], None, "success", True]:
            with self.subTest(data=data), self.assertRaisesRegex(RuntimeError, "must be an object"):
                self.validate(data)

    def test_wrong_runtime_identity_result_or_scope_is_rejected(self):
        for key, value in [
            ("manifestSha256", "wrong"), ("nodeVersion", "v20.0.0"), ("nodePath", "/usr/bin/node"),
            ("platform", "darwin"), ("architecture", "arm64"), ("uid", 0), ("gid", 0),
            ("pngRoundtripPassed", False), ("resizePassed", False), ("applicationStarted", True),
            ("applicationStarted", 0), ("inputKind", "customer-data"), ("vipsVersion", ""),
            ("nativeAddonPaths", []), ("nativeAddonPaths", ["/tmp/unbound.node"]),
            ("sharpEntry", "/outside/sharp.js"),
            ("sharpEntry", str(STARTUP["RUNTIME"] / "api-server") + "/../unbound.js"),
        ]:
            data = report()
            data[key] = value
            with self.subTest(key=key, value=value), self.assertRaises(RuntimeError):
                self.validate(data)


class JavascriptTests(unittest.TestCase):
    def test_complete_delivered_javascript_parses(self):
        result = subprocess.run(["node", "--check"], input=native.probe_script(STARTUP),
                                capture_output=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr.decode())

    def test_wrong_node_version_fails_without_a_success_report(self):
        script = native.probe_script(STARTUP).replace(
            b'"nodeVersion":"v24.22.3"', b'"nodeVersion":"v0.0.0"')
        result = subprocess.run(["node"], input=script, capture_output=True, timeout=20)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(b"PILOT_NATIVE_SYNTHETIC_FAILED", result.stderr)
        self.assertNotIn(native.REPORT_PREFIX.encode(), result.stdout)

    def test_exact_image_operations_work_with_local_sharp_not_target_qualification(self):
        script = native.probe_script(STARTUP).decode()
        operations = script.split("  sharp.cache(false);", 1)[1].split("  const nativeAddonPaths", 1)[0]
        sharp = HERE.parent.parent / "artifacts/api-server/node_modules/sharp"
        fixture = ("const assert = require('node:assert/strict');\nconst sharp = require(" +
                   json.dumps(str(sharp)) + ");\n(async () => {\nsharp.cache(false);\n" +
                   operations + "\nconsole.log('LOCAL_IMAGE_OPERATIONS_PASSED');\n})()" +
                   ".catch(error => { console.error(error); process.exitCode=1; });")
        result = subprocess.run(["node"], input=fixture, capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("LOCAL_IMAGE_OPERATIONS_PASSED", result.stdout)


class OrchestrationTests(unittest.TestCase):
    def run_probe(self, *, failed=False, missing_binding=False, active=False,
                  changed_node=False, changed_script=False, invalid_report=False):
        with tempfile.TemporaryDirectory() as directory, ExitStack() as stack:
            root = Path(directory)
            fake_run = root / "run"
            (fake_run / "systemd/system").mkdir(parents=True)
            self.commands = []
            self.published = []
            self.output = ""
            controls = dict(STARTUP)
            controls["check_loaded"] = Mock(
                side_effect=RuntimeError("API active") if active else None, return_value=baseline())
            controls["validate_account"] = Mock()
            controls["verify_binding"] = Mock()
            self.controls = controls
            def path(value):
                text = str(value)
                if text == "/run" or text.startswith("/run/"):
                    return fake_run / text.removeprefix("/run").lstrip("/")
                return Path(value)
            def publish(source, destination):
                self.published.append(Path(destination))
                Path(destination).write_bytes(source)
                Path(destination).chmod(0o444)
            node_reads = []
            def read(file, *args):
                if str(file) == controls["NODE"]:
                    node_reads.append(file)
                    return (1234, "b" * 64 if changed_node and len(node_reads) > 1 else "a" * 64, b"")
                data = Path(file).read_bytes()
                return len(data), hashlib.sha256(data).hexdigest(), data
            archive = {"secure_chain": Mock(), "read_checked": read, "publish_verifier": publish}
            def state(unit):
                unit_path = fake_run / "systemd/system" / unit
                script = next(fake_run.glob("gp-cloud-native-probe-*/native-probe.cjs"))
                return loaded(unit_path, script)
            controls["state"] = state
            def run(args, **kwargs):
                self.commands.append(args)
                if args[0] == "/usr/bin/journalctl" and "--output=cat" in args:
                    data = report()
                    if invalid_report:
                        data["resizePassed"] = False
                    if changed_script:
                        script = next(fake_run.glob("gp-cloud-native-probe-*/native-probe.cjs"))
                        script.chmod(0o644)
                        script.write_bytes(b"changed")
                    lines = ([] if missing_binding else [controls["BOUND"]])
                    lines.append(native.REPORT_PREFIX + json.dumps(data))
                    return subprocess.CompletedProcess(args, 0, "\n".join(lines), "")
                return subprocess.CompletedProcess(args, 1 if failed and "start" in args else 0, "", "")
            controls["run"] = run
            binding = {"private_lock_directory": lambda: root}
            stack.enter_context(patch.object(native, "load_controls", return_value=(controls, binding, archive)))
            stack.enter_context(patch.object(native, "Path", side_effect=path))
            stack.enter_context(patch.object(os, "fstat", return_value=SimpleNamespace(
                st_mode=0o100600, st_uid=0, st_nlink=1)))
            output = stack.enter_context(redirect_stdout(io.StringIO()))
            stack.enter_context(redirect_stderr(io.StringIO()))
            try:
                native.run_probe_from_source(b"readable native probe fixture")
            finally:
                self.output = output.getvalue()
                self.remaining = [str(p.relative_to(fake_run)) for p in fake_run.rglob("*") if p.is_file()]

    def test_success_cleans_only_probe_and_rechecks_binding_and_inactive_api(self):
        self.run_probe()
        data = json.loads(self.output)
        self.assertEqual(data["status"], "PILOT_NODE_SHARP_SYNTHETIC_PASSED_NOT_ACTIVATED")
        self.assertFalse(data["applicationStarted"])
        self.assertFalse(data["serviceEnabled"])
        self.assertTrue(data["bindingReverifiedAfterProbe"])
        self.assertEqual(self.remaining, [])
        self.controls["verify_binding"].assert_called_once()
        self.assertEqual(self.controls["check_loaded"].call_count, 2)
        self.assertEqual(len(self.published), 2)
        for args in self.commands:
            self.assertNotIn("enable", args)
            self.assertNotIn("restart", args)
            if any(action in args for action in ("start", "stop", "reset-failed")):
                self.assertNotIn(STARTUP["SERVICE"], args)
                self.assertTrue(args[-1].startswith("gp-cloud-native-control-"))

    def test_failed_native_control_cleans_up_without_reporting_success(self):
        with self.assertRaisesRegex(RuntimeError, "native control failed"):
            self.run_probe(failed=True)
        self.assertEqual(self.remaining, [])
        self.assertEqual(self.output, "")
        self.controls["verify_binding"].assert_not_called()

    def test_missing_binding_marker_is_not_a_native_pass(self):
        with self.assertRaisesRegex(RuntimeError, "native control failed"):
            self.run_probe(missing_binding=True)
        self.assertEqual(self.remaining, [])
        self.assertEqual(self.output, "")

    def test_active_api_is_never_stopped_or_modified(self):
        with self.assertRaisesRegex(RuntimeError, "API active"):
            self.run_probe(active=True)
        self.assertEqual(self.commands, [])
        self.assertEqual(self.published, [])

    def test_changed_node_after_probe_is_rejected_after_cleanup(self):
        with self.assertRaisesRegex(RuntimeError, "Node executable changed"):
            self.run_probe(changed_node=True)
        self.assertEqual(self.remaining, [])
        self.assertEqual(self.output, "")

    def test_invalid_synthetic_result_is_rejected_after_cleanup(self):
        with self.assertRaisesRegex(RuntimeError, "resizePassed"):
            self.run_probe(invalid_report=True)
        self.assertEqual(self.remaining, [])
        self.assertEqual(self.output, "")

    def test_changed_control_script_is_preserved_not_deleted(self):
        with self.assertRaisesRegex(RuntimeError, "nothing overwritten"):
            self.run_probe(changed_script=True)
        self.assertEqual(len(self.remaining), 1)
        self.assertTrue(self.remaining[0].endswith("/native-probe.cjs"))
        self.assertEqual(self.output, "")


if __name__ == "__main__":
    unittest.main()
