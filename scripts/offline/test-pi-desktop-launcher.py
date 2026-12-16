import os
import importlib.util
import json
from contextlib import redirect_stdout, redirect_stderr
from io import StringIO
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from xml.etree import ElementTree


SOURCE = Path(__file__).with_name("install-pi-desktop-launcher.py").resolve()
SPEC = importlib.util.spec_from_file_location("pi_desktop_launcher", SOURCE)
LAUNCHER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(LAUNCHER)
NAME = "guardian-posse-pi-launcher"


class LauncherTest(unittest.TestCase):
    def setUp(self):
        self.addCleanup((temp := tempfile.TemporaryDirectory()).cleanup)
        self.home = Path(temp.name) / "Pi user"
        self.desktop = self.home / "My Desktop"
        self.data = self.home / "App Data"
        self.bin = self.home / "bin"
        self.shortcut = self.desktop / f"{NAME}.desktop"
        self.root = self.data / NAME
        self.called = self.home / "browser-call"
        self.dialog = self.home / "desktop-error"
        for folder in (self.desktop, self.bin):
            folder.mkdir(parents=True)
        self.env = {
            **os.environ, "HOME": str(self.home),
            "PATH": f"{self.bin}:{Path(sys.executable).parent}:{os.environ['PATH']}",
            "XDG_DATA_HOME": str(self.data), "BROWSER_CALL": str(self.called),
            "DESKTOP_FOLDER": str(self.desktop), "DESKTOP_ERROR": str(self.dialog),
            "EXPECTED_UID": str(os.getuid()),
        }
        for key in ("DISPLAY", "WAYLAND_DISPLAY", "DBUS_SESSION_BUS_ADDRESS"):
            self.env.pop(key, None)
        self.stub("xdg-user-dir", 'test "$1" = DESKTOP && printf "%s\\n" "$DESKTOP_FOLDER"')
        self.stub("xdg-open", 'test "$#" = 1 && test "$(id -u)" = "$EXPECTED_UID" && printf "%s\\n" "$1" > "$BROWSER_CALL"')
        class Gui(BaseHTTPRequestHandler):
            def do_GET(self):
                status = {"/unavailable": 503, "/auth": 401, "/redirect": 302}.get(self.path, 200)
                self.send_response(status)
                self.send_header("Content-Type", "application/json" if self.path == "/json" else "text/html")
                if status == 302:
                    self.send_header("Location", "https://elsewhere.example/")
                self.end_headers()

            def log_message(self, *_):
                pass

        server = ThreadingHTTPServer(("127.0.0.1", 0), Gui)
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        Thread(target=server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{server.server_port}"

    def stub(self, name, contents):
        path = self.bin / name
        path.write_text("#!/bin/sh\n" + contents + "\n")
        path.chmod(0o700)

    def cli(self, *args, installed=False):
        source = self.root / "launcher.py" if installed else SOURCE
        return subprocess.run([sys.executable, str(source), *args], env=self.env,
                              capture_output=True, text=True, timeout=10)

    def install(self, url=None, role="generic"):
        result = self.cli("install", "--url", url or self.url + "/", "--role", role)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_installer_creates_shortcut_without_a_display_or_browser_launch(self):
        result = self.cli("install-auto", "--role", "pi1", "--url", self.url + "/")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(self.shortcut.exists())
        self.assertEqual(self.shortcut.stat().st_uid, os.getuid())
        self.assertFalse(self.called.exists())

    def test_headless_install_does_not_create_a_fake_desktop(self):
        self.desktop.rmdir()
        result = self.cli("install-auto", "--role", "pi2", "--url", self.url + "/")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["outcome"], "skipped_headless")
        self.assertFalse(self.desktop.exists())
        self.assertFalse(self.root.exists())

    def test_agent_only_profile_reports_no_gui_instead_of_a_dead_shortcut(self):
        result = self.cli("install-auto", "--role", "pi2", "--url", "")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["outcome"], "skipped_agent_only")
        self.assertFalse(self.shortcut.exists())

    def test_offline_hub_uses_its_configured_frontend_port_without_sourcing_env(self):
        config = self.home / "synthetic-hub.env"
        config.write_text('GUARDIAN_PORT="5189" # commissioned port\n')
        with patch.dict(os.environ, {"GUARDIAN_PORT": ""}):
            self.assertEqual(LAUNCHER.hub_gui_url(config), "http://127.0.0.1:5189/")
        with patch.dict(os.environ, {"GUARDIAN_PORT": "5191"}):
            self.assertEqual(LAUNCHER.hub_gui_url(config), "http://127.0.0.1:5191/")
        marker = self.home / "must-not-run"
        config.write_text(f"GUARDIAN_PORT=$(touch '{marker}')\n")
        with patch.dict(os.environ, {"GUARDIAN_PORT": ""}):
            with self.assertRaisesRegex(ValueError, "not a literal"):
                LAUNCHER.hub_gui_url(config)
        self.assertFalse(marker.exists())

    def test_automatic_install_preserves_conflicting_shortcuts(self):
        self.shortcut.write_text("operator-managed shortcut")
        result = self.cli("install-auto", "--role", "pi1", "--url", self.url + "/")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.shortcut.read_text(), "operator-managed shortcut")

    def test_root_install_drops_to_selected_desktop_user_with_clean_environment(self):
        account = SimpleNamespace(pw_uid=os.getuid(), pw_name="desktop-owner",
                                  pw_dir=str(self.home), pw_shell="/bin/bash")
        def launch(command, **kwargs):
            self.assertEqual(command[:4], ["/usr/sbin/runuser", "-u", "desktop-owner", "--"])
            self.assertIn("-i", command)
            self.assertIn("HOME=" + str(self.home), command)
            self.assertNotIn("DISPLAY", " ".join(command))
            staged = Path(command[command.index("install-auto") - 1])
            self.assertEqual(staged.read_bytes(), SOURCE.read_bytes())
            self.assertTrue(staged.with_name(NAME + ".svg").exists())
            self.assertEqual(stat.S_IMODE(staged.parent.stat().st_mode), 0o755)
            self.assertTrue(kwargs["capture_output"])
            return SimpleNamespace(returncode=0, stdout="created\n")
        with patch.object(LAUNCHER.os, "geteuid", return_value=0), \
             patch.object(LAUNCHER.pwd, "getpwall", return_value=[account]), \
             patch.object(LAUNCHER.shutil, "which", return_value="/usr/sbin/runuser"), \
             patch.object(LAUNCHER.subprocess, "run", side_effect=launch):
            self.assertEqual(LAUNCHER.install_automatically(self.url, "pi1", "desktop-owner"), "created")

    def test_all_outcomes_are_distinct_private_credential_free_observations(self):
        evidence = self.home / "evidence"
        secret = "synthetic-credential-do-not-retain"
        self.env["PENTEST_API_KEY"] = secret
        historical = self.home / "historical-signed-receipt.json"
        historical.write_text('{"signature":"retain-exact-bytes"}\n')
        outcomes = []
        def attempt(url):
            result = self.cli("install-auto", "--role", "pi2", "--url", url,
                              "--evidence-dir", str(evidence))
            record = json.loads(result.stdout)
            outcome = record["outcome"]
            outcomes.append(outcome)
            self.assertEqual(result.returncode, 1 if outcome in {"blocked_conflict", "failed"} else 0)
            self.assertIn("Desktop shortcut: " + outcome, result.stderr)
            self.assertEqual(set(record), {"schema", "observedAt", "role", "outcome", "scope", "attestation"})
            self.assertEqual(record["schema"], "gp.pi-desktop-shortcut.v1")
            self.assertNotIn(secret, result.stdout + result.stderr)
            return record
        created = attempt(self.url + "/")
        original = {p.name: p.read_bytes() for p in evidence.iterdir()}
        attempt(self.url + "/")
        self.shortcut.write_text("operator content " + secret)
        attempt(self.url + "/")
        attempt("https://user:" + secret + "@example.com/")
        self.shortcut.unlink()
        shutil.rmtree(self.root)
        self.desktop.rmdir()
        attempt(self.url + "/")
        attempt("")
        self.assertEqual(outcomes, ["created", "already_present", "blocked_conflict", "failed",
                                    "skipped_headless", "skipped_agent_only"])
        records = list(evidence.iterdir())
        self.assertEqual(len(records), 6)
        for name, payload in original.items():
            self.assertEqual((evidence / name).read_bytes(), payload)
            self.assertEqual(json.loads(payload), created)
        for record in records:
            self.assertEqual(stat.S_IMODE(record.stat().st_mode), 0o600)
            self.assertNotIn(secret, record.read_text())
            self.assertNotIn(self.url, record.read_text())
        self.assertEqual(historical.read_text(), '{"signature":"retain-exact-bytes"}\n')

    def test_evidence_storage_failure_is_not_a_successful_skip(self):
        blocked = self.home / "not-a-directory"
        blocked.write_text("preserve")
        result = self.cli("install-auto", "--url", "", "--evidence-dir", str(blocked))
        self.assertEqual(result.returncode, 1)
        self.assertEqual(json.loads(result.stdout)["outcome"], "failed")
        self.assertIn("evidence could not be saved", result.stderr)
        self.assertEqual(blocked.read_text(), "preserve")

    def test_root_delegation_never_promotes_a_failed_or_unrecognized_child(self):
        account = SimpleNamespace(pw_uid=os.getuid(), pw_name="desktop-owner",
                                  pw_dir=str(self.home), pw_shell="/bin/bash")
        for code, output, exception in [
            (1, "blocked_conflict\n", LAUNCHER.ShortcutConflict),
            (1, "created\n", ValueError),
            (0, "unknown\n", ValueError),
        ]:
            with self.subTest(code=code, output=output), \
                 patch.object(LAUNCHER.os, "geteuid", return_value=0), \
                 patch.object(LAUNCHER.pwd, "getpwall", return_value=[account]), \
                 patch.object(LAUNCHER.shutil, "which", return_value="/usr/sbin/runuser"), \
                 patch.object(LAUNCHER.subprocess, "run",
                              return_value=SimpleNamespace(returncode=code, stdout=output)):
                with self.assertRaises(exception):
                    LAUNCHER.install_automatically(self.url, "pi1", "desktop-owner")

    def test_shell_wrapper_retains_skip_and_failure_status(self):
        wrapper = SOURCE.parent.parent / "spiderclaw-pi/install-desktop-shortcut.sh"
        evidence = self.home / "wrapper-evidence"
        for url, expected, code in [("", "skipped_agent_only", 0),
                                    ("https://u:synthetic-secret@example.com/", "failed", 1)]:
            env = {**self.env, "GP_DESKTOP_APP_URL": url}
            result = subprocess.run(["bash", str(wrapper), "pi2", "", str(evidence)],
                                    env=env, capture_output=True, text=True, timeout=10)
            self.assertEqual(result.returncode, code, result.stderr)
            self.assertEqual(result.stdout.strip(), expected)
            self.assertNotIn("synthetic-secret", result.stdout + result.stderr)
        self.assertEqual(len(list(evidence.iterdir())), 2)

    def test_missing_tools_and_ambiguous_accounts_are_failures_not_skips(self):
        account = SimpleNamespace(pw_uid=os.getuid(), pw_name="one",
                                  pw_dir=str(self.home), pw_shell="/bin/bash")
        other = SimpleNamespace(**{**account.__dict__, "pw_name": "two"})
        for root in (False, True):
            stdout, stderr = StringIO(), StringIO()
            with self.subTest(root=root), \
                 patch.object(sys, "argv", [str(SOURCE), "install-auto", "--url", self.url]), \
                 patch.object(LAUNCHER.os, "geteuid", return_value=0 if root else 1000), \
                 patch.object(LAUNCHER.pwd, "getpwall", return_value=[account, other]), \
                 patch.object(LAUNCHER.shutil, "which",
                              side_effect=lambda tool: "/fixture/xdg-user-dir" if tool == "xdg-user-dir" else None), \
                 patch.object(LAUNCHER.subprocess, "check_output", return_value=str(self.desktop) + "\n"), \
                 patch.dict(os.environ, {"SUDO_USER": "", "GP_DESKTOP_USER": ""}), \
                 redirect_stdout(stdout), redirect_stderr(stderr):
                self.assertEqual(LAUNCHER.main(), 1)
            self.assertEqual(json.loads(stdout.getvalue())["outcome"], "failed")
            self.assertNotIn("PI_DESKTOP_SKIPPED", stderr.getvalue())

    def test_modified_target_is_a_conflict_and_is_not_replaced(self):
        self.install()
        target = self.root / "target-url"
        target.write_text("https://user:synthetic-secret@example.com/")
        result = self.cli("install-auto", "--url", self.url)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(json.loads(result.stdout)["outcome"], "blocked_conflict")
        self.assertEqual(target.read_text(), "https://user:synthetic-secret@example.com/")
        self.assertNotIn("synthetic-secret", result.stdout + result.stderr)

    def test_root_install_refuses_an_ambiguous_desktop_owner(self):
        accounts = [SimpleNamespace(pw_uid=os.getuid(), pw_name=name,
                     pw_dir=str(self.home), pw_shell="/bin/bash") for name in ("one", "two")]
        with patch.object(LAUNCHER.os, "geteuid", return_value=0), \
             patch.object(LAUNCHER.pwd, "getpwall", return_value=accounts), \
             patch.dict(os.environ, {"SUDO_USER": ""}):
            with self.assertRaisesRegex(ValueError, "Multiple local users"):
                LAUNCHER.install_automatically(self.url, "pi1")

    def test_pi1_local_entry_and_exact_repeat(self):
        url = self.url + "/"
        self.install(url, "pi1")
        before = self.shortcut.stat().st_mtime_ns
        self.install(url, "pi1")
        self.assertEqual(self.shortcut.stat().st_mtime_ns, before)
        self.assertIn(f'Exec="{self.root / "launcher.py"}" open', self.shortcut.read_text())
        self.assertIn("Name=Guardian Posse · Pi 1 Sovereign", self.shortcut.read_text())
        self.assertNotEqual(self.cli("install", "--url", url, "--role", "pi2").returncode, 0)
        self.assertEqual(stat.S_IMODE(self.shortcut.stat().st_mode), 0o755)
        self.assertEqual(stat.S_IMODE((self.root / "target-url").stat().st_mode), 0o600)
        self.assertEqual(ElementTree.parse(self.root / f"{NAME}.svg").getroot().get("viewBox"), "0 0 128 128")
        result = self.cli("open", installed=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.called.read_text(), url + "\n")

    @unittest.skipUnless(shutil.which("gio"), "GLib desktop-entry runner not installed")
    def test_pi2_approved_hub_through_real_desktop_entry_parser(self):
        url = self.url + "/approved-pi2-gui"
        self.install(url, "pi2")
        self.assertIn("Name=Guardian Posse · Pi 2 Pen Testing", self.shortcut.read_text())
        result = subprocess.run(["gio", "launch", str(self.shortcut)], env=self.env,
                                capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 0, result.stderr)
        for _ in range(100):
            if self.called.exists() and self.called.read_text():
                break
            time.sleep(0.02)
        self.assertEqual(self.called.read_text(), url + "\n")

    def test_unavailable_gui_refuses_without_browser_fallback(self):
        for path, expected in [("/unavailable", "HTTP 503"), ("/redirect", "HTTP 302"),
                               ("/json", "did not return a GUI")]:
            with self.subTest(path=path):
                self.install(self.url + path, "pi2")
                result = self.cli("open", installed=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(expected, result.stderr)
                self.assertFalse(self.called.exists())
                self.assertEqual(self.cli("remove").returncode, 0)
        self.install(self.url + "/auth", "pi1")
        self.assertEqual(self.cli("open", installed=True).returncode, 0)
        self.assertEqual(self.called.read_text(), self.url + "/auth\n")

    def test_invalid_targets_stop_before_install(self):
        for url in ("", "file:///etc/passwd", "http://example.com/", "http://127.1/",
                    "http://[::1]other/", "http://localhost:0/", "https://u:p@example.com/",
                    "https://example.com/?secret=hidden", "https://example.com/#hidden"):
            with self.subTest(url=url):
                result = self.cli("install", "--url", url)
                self.assertNotEqual(result.returncode, 0)
                self.assertNotIn("hidden", result.stderr)
        self.assertFalse(self.shortcut.exists())
        self.assertFalse(self.root.exists())
        self.assertFalse(self.called.exists())

    def test_missing_config_and_opener_failure_are_reported(self):
        self.install()
        self.env["WAYLAND_DISPLAY"] = "fixture"
        self.stub("zenity", 'printf "%s\\n" "$*" > "$DESKTOP_ERROR"')
        self.stub("xdg-open", "exit 1")
        failed = self.cli("open", installed=True)
        self.assertNotEqual(failed.returncode, 0)
        self.assertIn("default browser could not open", self.dialog.read_text())
        (self.root / "target-url").unlink()
        missing = self.cli("open", installed=True)
        self.assertNotEqual(missing.returncode, 0)
        self.assertIn("No app URL is configured", self.dialog.read_text())
        self.assertFalse(self.called.exists())

    def test_remove_only_unchanged_owned_shortcut(self):
        self.install()
        unrelated = self.desktop / "unrelated.desktop"
        unrelated.write_text("keep this")
        changed = self.cli("install", "--url", "http://192.168.10.5/")
        self.assertNotEqual(changed.returncode, 0)
        self.assertIn("different app URL", changed.stderr)
        saved = self.shortcut.read_bytes()
        self.shortcut.write_text("replacement, do not remove")
        self.assertNotEqual(self.cli("remove").returncode, 0)
        self.assertEqual(self.shortcut.read_text(), "replacement, do not remove")
        self.shortcut.write_bytes(saved)
        self.assertEqual(self.cli("remove").returncode, 0)
        self.assertEqual(self.cli("remove").returncode, 0)
        self.assertFalse(self.shortcut.exists())
        self.assertFalse(self.root.exists())
        self.assertEqual(unrelated.read_text(), "keep this")

    def test_preserves_existing_shortcut_and_symlink(self):
        other = self.desktop / "other.desktop"
        other.write_text("unrelated")
        self.shortcut.symlink_to(other)
        result = self.cli("install", "--url", "http://localhost/")
        self.assertNotEqual(result.returncode, 0)
        self.assertTrue(self.shortcut.is_symlink())
        self.assertEqual(other.read_text(), "unrelated")
        self.assertFalse(self.root.exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
