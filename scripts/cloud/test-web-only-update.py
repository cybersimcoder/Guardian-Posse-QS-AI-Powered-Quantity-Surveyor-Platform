import contextlib
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("update", HERE / "update-private-web.py")
update = importlib.util.module_from_spec(spec)
spec.loader.exec_module(update)


class UpdateTests(unittest.TestCase):
    def test_unit_changes_only_the_two_web_execution_lines(self):
        old = {"INSTALL": Path("/old/activation.py"), "GATEWAY": Path("/old/gateway.py")}
        raw = (b"[Service]\nIPAddressDeny=any\nUser=999\n"
               b"ExecStartPre=+/usr/bin/python3 -I /old/activation.py --verify-config\n"
               b"ExecStart=/usr/bin/python3 -I /old/gateway.py\n")
        old["unit"] = lambda controls, gateway: raw
        changed = update.web_unit(old, {})
        self.assertIn(b"IPAddressDeny=any\nUser=999\n", changed)
        self.assertIn(str(update.GATEWAY).encode(), changed)
        self.assertNotIn(b"/old/gateway.py", changed)
        self.assertEqual(changed.count(b"ExecStartPre="), 1)

    def test_unit_refuses_an_unrecognized_old_template(self):
        with self.assertRaises(RuntimeError):
            update.web_unit({
                "unit": lambda controls, gateway: b"changed",
                "INSTALL": Path("/old/activation.py"), "GATEWAY": Path("/old/gateway.py"),
            }, {})

    def test_gateway_derivation_is_bound_to_signed_manifest_entry(self):
        template = (HERE / "cloudshell-gateway-template.py").read_bytes()
        manifest = json.dumps({"files": [{
            "path": "controls/cloudshell-gateway-template.py",
            "size": len(template), "sha256": hashlib.sha256(template).hexdigest(),
        }]}).encode()
        digest = hashlib.sha256(manifest).hexdigest()

        def read(path, owner, limit, capture):
            raw = manifest if path.name == "release-manifest.json" else template
            return len(raw), hashlib.sha256(raw).hexdigest(), raw

        with patch.object(update, "MANIFEST", digest):
            derived = update.gateway_bytes({"read_checked": read})
            self.assertIn(digest.encode(), derived)
            self.assertNotIn(b"__ADMITTED_RELEASE_MANIFEST_SHA256__", derived)
            with self.assertRaises(RuntimeError):
                update.gateway_bytes({"read_checked": lambda *args: (1, "wrong", b"x")})

    def exercise_apply(self, *, fail_stop=False, fail_start=False, reject_new=False):
        calls = []
        source = "def install_from_source(raw): pass\n"
        sources = {name: source for name in ("verify-canonical-release.py", "bind-canonical-runtime.py")}
        pins = {name: hashlib.sha256(raw.encode()).hexdigest() for name, raw in sources.items()}
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)

            def systemctl(verb, unit=None):
                if unit is not None:
                    calls.append((verb, unit))
                if fail_stop and (verb, unit) == ("stop", "old-web"):
                    raise RuntimeError("synthetic stop failure")
                if fail_start and (verb, unit) == ("start", update.UNIT):
                    raise RuntimeError("synthetic start failure")

            def state(unit):
                if unit == "old-api":
                    return {"ActiveState": "active", "UnitFileState": "disabled"}
                if unit == "old-web":
                    return {"ActiveState": "active", "UnitFileState": "disabled"}
                return {"LoadState": "loaded" if reject_new else "not-found"}

            old = {
                "API": "old-api", "WEB": "old-web", "systemctl": systemctl,
                "write_private": lambda *args: None, "command": lambda *args, **kwargs: b"",
            }
            archive = {"publish_verifier": lambda *args, **kwargs: None}
            binding = {"private_lock_directory": lambda: root}
            original_fstat = update.os.fstat

            def fstat(fd):
                info = original_fstat(fd)
                return SimpleNamespace(st_mode=info.st_mode, st_nlink=info.st_nlink, st_uid=0)

            patches = [
                patch.object(update, "SOURCE_PINS", pins),
                patch.object(update, "existing", return_value=(old, {"state": state}, binding, archive)),
                patch.object(update, "api_identity", return_value=b"same-api-process"),
                patch.object(update, "await_web"),
                patch.object(update, "verify"),
                patch.object(update, "web_unit", return_value=b"new-web-unit"),
                patch.object(update, "gateway_bytes", return_value=b'APPROVED_BROWSER_ORIGIN="https://fixture.test"'),
                patch.object(update, "http", side_effect=lambda path, **kwargs:
                    (401, b"") if path.endswith("/me") else
                    (500 if kwargs.get("origin") == "https://unapproved.example" else 400, b"")),
                patch.object(update.os, "fstat", side_effect=fstat),
            ]
            output = io.StringIO()
            with contextlib.ExitStack() as stack:
                for item in patches:
                    stack.enter_context(item)
                stack.enter_context(contextlib.redirect_stdout(output))
                if fail_stop or fail_start or reject_new:
                    with self.assertRaises(RuntimeError):
                        update.apply(sources, "synthetic-controller")
                else:
                    update.apply(sources, "synthetic-controller")
            self.assertFalse(any(unit == "old-api" for verb, unit in calls))
            return calls, output.getvalue()

    def test_success_switches_only_web_and_never_restarts_api(self):
        calls, output = self.exercise_apply()
        self.assertEqual(calls, [("stop", "old-web"), ("start", update.UNIT)])
        self.assertIn('"databaseUnchanged": true', output)
        self.assertIn('"browserLoginVerified": false', output)

    def test_failed_new_start_restores_old_web_without_touching_api(self):
        calls, output = self.exercise_apply(fail_start=True)
        self.assertEqual(calls[-2:], [("stop", update.UNIT), ("start", "old-web")])
        self.assertIn("OLD_WEB_RESTORED", output)

    def test_partial_stop_failure_still_attempts_to_restore_old_web(self):
        calls, output = self.exercise_apply(fail_stop=True)
        self.assertEqual(calls[-1], ("start", "old-web"))
        self.assertIn("OLD_WEB_RESTORED", output)

    def test_existing_new_unit_is_refused_without_stopping_anything(self):
        calls, _ = self.exercise_apply(reject_new=True)
        self.assertEqual(calls, [])


if __name__ == "__main__":
    unittest.main()
