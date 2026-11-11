"""No live capture, scan, host install, privilege change or network mutation."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import signal
import struct
import subprocess
import sys
import tempfile
import time
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

FOLDER = Path(__file__).with_name("continuous-capture")
sys.path.insert(0, str(FOLDER))
import policy
import writer
import capture
import verify

spec = importlib.util.spec_from_file_location("capture_agent_test", FOLDER / "agent.py")
agent = importlib.util.module_from_spec(spec)
spec.loader.exec_module(agent)
spec = importlib.util.spec_from_file_location("capture_install_test", FOLDER / "install.py")
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


def observed():
    identity = {"interface": "wlan1", "deviceMac": "00:00:00:00:00:01",
                "prefixes": ["192.168.1.0/24"], "gateways": ["192.168.1.1"],
                "gatewayMacs": ["00:00:00:00:00:02"], "bssid": None,
                "boot": "00000000-0000-0000-0000-000000000001", "carrierChanges": 1, "ifindex": 3}
    return {**identity, "anchored": True, "fingerprint": policy.digest(identity)}


def grant():
    context = observed()
    return {"schema": "gp.local-passive-policy.v1", "authority": "local-root-attested-until-revoked",
            "engagement": "lab", "interface": "wlan1", "cidrs": ["192.168.1.0/24"],
            "networkFingerprint": context["fingerprint"], "networkObservation": context,
            "promiscuous": False, "isolatedLink": False, "reserveMiB": 512,
            "retention": "operator-administered-no-automatic-deletion"}


def fixture_root(path):
    path.mkdir(mode=0o700, exist_ok=True)


def header(endian="<"):
    return struct.pack(endian + "IHHIIII", 0xa1b2c3d4, 2, 4, 0, 0, 256, 1)


def record(value=b"frame-fixture", endian="<"):
    return struct.pack(endian + "IIII", 1, 0, len(value), len(value)) + value


class PolicyTests(unittest.TestCase):
    def test_authority_is_passive_explicit_and_not_remote(self):
        self.assertEqual(policy.validate(grant())["authority"], "local-root-attested-until-revoked")
        for field, value in (("authority", "online"), ("engagement", "../elsewhere"),
                             ("retention", "delete-old"), ("reserveMiB", 0)):
            with self.subTest(field=field), self.assertRaises(ValueError):
                policy.validate({**grant(), field: value})

    def test_network_preimage_is_bound_not_just_an_unexplained_hash(self):
        bad = grant()
        bad["networkObservation"]["prefixes"] = ["10.0.0.0/8"]
        with self.assertRaises(ValueError):
            policy.validate(bad)

    def test_bpf_binds_both_endpoints_and_supports_ipv6(self):
        value = policy.bpf({**grant(), "cidrs": ["192.168.1.0/24", "2001:db8::/64"]})
        for text in ("src net 192.168.1.0/24", "dst net 192.168.1.0/24",
                     "src net 2001:db8::/64", "dst net 2001:db8::/64", "ip6", "arp"):
            self.assertIn(text, value)
        self.assertNotIn("shell", value)

    def test_no_arbitrary_bpf_domains_or_global_default(self):
        for value in ([], ["0.0.0.0/0"], ["::/0"], ["example.com"], ["10.0.0.1/24"],
                      ["192.168.1.0/24; id"], ["224.0.0.0/4"]):
            with self.subTest(value=value), self.assertRaises(ValueError):
                policy.scopes(value)

    def test_no_approval_without_explicit_attestation(self):
        with patch.object(agent, "network") as network:
            with self.assertRaises(ValueError):
                agent.approve(SimpleNamespace(ack_authorized=False))
        network.assert_not_called()

    def test_unanchored_network_needs_isolated_link_opt_in(self):
        args = SimpleNamespace(ack_authorized=True, interface="wlan1", isolated_link=False)
        with patch.object(agent, "network", return_value={**observed(), "anchored": False}):
            with self.assertRaises(ValueError):
                agent.approve(args)

    def test_approval_compiles_but_never_scans_and_stop_is_durable(self):
        args = SimpleNamespace(ack_authorized=True, interface="wlan1", isolated_link=False,
                               cidr=["192.168.1.0/24"], connected_subnets=False, engagement="lab",
                               promiscuous=False, reserve_mib=512)
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            with patch.object(agent, "network", return_value=observed()), \
                    patch.object(agent, "command", return_value="") as command, \
                    patch.object(agent, "control_lock") as lock, patch.object(agent, "audit"), \
                    patch.object(policy, "safe_dir", side_effect=fixture_root):
                result = agent.approve(args, root)
                self.assertEqual(json.loads((root / "active-policy.json").read_text())["cidrs"], args.cidr)
                stop = agent.revoke(root)
                self.assertIsNone(json.loads((root / "active-policy.json").read_text()))
        self.assertEqual(command.call_args.args[0][:4], ["/usr/bin/tcpdump", "-i", "wlan1", "-d"])
        self.assertEqual(result["status"], "POLICY_APPROVED")
        self.assertFalse(stop["evidenceDeletion"])


class WriterTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.addCleanup(patch.stopall)
        patch.object(writer, "safe_dir", side_effect=fixture_root).start()
        patch.object(policy, "safe_dir", side_effect=fixture_root).start()

    def test_split_stream_preserves_exact_records_across_rotations(self):
        sink = writer.Writer(self.root, {"policySha256": "a" * 64}, segment_bytes=60)
        value = header() + record(b"one") + record(b"two") + record(b"three")
        for index in range(0, len(value), 7):
            sink.feed(value[index:index + 7])
        sink.stop("STOPPED")
        files = sorted(self.root.glob("*.pcap"))
        self.assertGreater(len(files), 1)
        reconstructed = header() + b"".join(path.read_bytes()[24:] for path in files)
        self.assertEqual(reconstructed, value)
        for path in files:
            receipt = json.loads(path.with_suffix(".json").read_text())
            self.assertEqual(receipt["sha256"], hashlib.sha256(path.read_bytes()).hexdigest())
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)

    def test_rotation_is_not_a_capture_process_restart(self):
        sink = writer.Writer(self.root, {}, segment_bytes=60)
        with patch.object(capture.subprocess, "Popen") as spawn:
            sink.feed(header() + record(b"one") + record(b"two"))
            sink.stop("STOPPED")
        spawn.assert_not_called()
        self.assertEqual(sink.closed, 2)

    def test_big_endian_stream(self):
        sink = writer.Writer(self.root, {})
        sink.feed(header(">") + record(b"one", ">"))
        sink.stop("STOPPED")
        self.assertEqual(sink.closed, 1)

    def test_no_overwrite_of_existing_archive(self):
        target = self.root / "segment-00000001.pcap"
        target.write_bytes(b"prior-evidence")
        sink = writer.Writer(self.root, {})
        sink.feed(header() + record())
        with self.assertRaises(FileExistsError):
            sink.finish("STOPPED")
        self.assertEqual(target.read_bytes(), b"prior-evidence")
        self.assertTrue(sink.partial.exists())

    def test_incomplete_tail_retained_and_labeled(self):
        sink = writer.Writer(self.root, {})
        sink.feed(header() + record() + record()[:18])
        sink.stop("INTERRUPTED")
        self.assertEqual((self.root / "stream-tail.partial").read_bytes(), record()[:18])
        self.assertEqual(json.loads((self.root / "stream-tail.json").read_text())["outcome"],
                         "INCOMPLETE_STREAM_TAIL")

    def test_oversized_record_fails_closed(self):
        sink = writer.Writer(self.root, {})
        try:
            with self.assertRaises(ValueError):
                sink.feed(header() + struct.pack("<IIII", 1, 0, 257, 257))
        finally:
            sink.stop("REJECTED")

    def test_verifier_rechecks_file_bytes_and_rejects_tampering(self):
        folder = self.root / "engagements" / "lab" / ("a" * 16) / ("b" * 32)
        folder.mkdir(parents=True)
        sink = writer.Writer(folder, {"policySha256": "c" * 64,
                                     "networkFingerprint": "a" * 64,
                                     "engagement": "lab", "session": "b" * 32})
        sink.feed(header() + record())
        sink.stop("STOPPED")
        file = next(folder.glob("*.pcap"))
        relative = str(file.relative_to(self.root))
        with patch.object(verify, "safe_dir", side_effect=fixture_root), \
                patch.object(verify, "read_bytes", side_effect=lambda path, limit: path.read_bytes()), \
                patch.object(verify, "read_json", side_effect=lambda path: json.loads(path.read_text())):
            self.assertEqual(verify.verify_segment(relative, self.root)["packets"], 1)
            file.write_bytes(file.read_bytes()[:-1] + b"X")
            with self.assertRaises(ValueError):
                verify.verify_segment(relative, self.root)

    def test_verifier_rejects_other_paths_without_reading_files(self):
        for relative in ("/etc/gp/pentest.env", "engagements/../../key.pem", "other/file.pcap"):
            with self.subTest(relative=relative), patch.object(verify, "read_bytes") as read:
                with self.assertRaises(ValueError):
                    verify.verify_segment(relative, self.root)
                read.assert_not_called()


class GuardTests(unittest.TestCase):
    def instance(self):
        value = capture.Capture.__new__(capture.Capture)
        value.root, value.policy = Path("/fixture"), grant()
        value.policy_hash = policy.digest(value.policy)
        value.network_due, value.stats_due = 0, float("inf")
        value.selector, value.writer, value.process = Mock(), Mock(), Mock()
        value.writer.binding = {}
        value.selector.select.return_value = []
        value.process.poll.return_value = None
        return value

    def test_network_change_pauses_without_rescoping(self):
        value = self.instance()
        with patch.object(capture, "read_json", return_value=grant()), \
                patch.object(capture, "free_bytes", return_value=10**10), \
                patch.object(capture, "network", return_value={"fingerprint": "other"}):
            with self.assertRaisesRegex(ValueError, "NETWORK_CHANGED"):
                value.tick()
        value.writer.feed.assert_not_called()

    def test_stop_revokes_before_more_packet_reads(self):
        value = self.instance()
        with patch.object(capture, "read_json", return_value=None):
            with self.assertRaisesRegex(ValueError, "POLICY_REVOKED"):
                value.tick()
        value.selector.select.assert_not_called()

    def test_low_storage_stops_without_deletion(self):
        value = self.instance()
        with patch.object(capture, "read_json", return_value=grant()), \
                patch.object(capture, "free_bytes", return_value=1024), \
                patch.object(Path, "unlink") as remove:
            with self.assertRaisesRegex(ValueError, "STORAGE_RESERVE_REACHED"):
                value.tick()
        remove.assert_not_called()

    def test_loss_counters_are_allowlisted_not_raw_stderr(self):
        value = self.instance()
        value.counters = {"captured": None, "receivedByFilter": None, "droppedByKernel": None}
        value.stderr_buffer = b""
        value.process.stderr = Mock()
        key = SimpleNamespace(fileobj=value.process.stderr)
        with patch.object(capture.os, "read", return_value=(
                b"private-ignored-banner\n1 packet captured\n7 packets received by filter\n2 packets dropped by kernel\n")):
            value.consume(key)
        self.assertEqual(value.counters, {"captured": 1, "receivedByFilter": 7, "droppedByKernel": 2})
        self.assertNotIn("private-ignored-banner", json.dumps(value.counters))

    def test_revoked_capture_discards_pending_pipe_bytes_not_archive_files(self):
        value = self.instance()
        value.process.stderr = Mock()
        key = SimpleNamespace(fileobj=Mock())
        with patch.object(capture.os, "read", return_value=b"not-retained-after-revocation"):
            value.consume(key, discard=True)
        value.writer.feed.assert_not_called()

    def test_acceptance_does_not_promote_a_running_label_to_qualified(self):
        status = {"state": "CAPTURING", "captureRunning": True, "updatedAt": time.time(),
                  "supervisorPid": 123, "telemetry": {"state": "RUNNING"},
                  "policySha256": policy.digest(grant())}
        with patch.object(verify, "read_json", side_effect=[status, grant()]), \
                patch.object(verify, "network", return_value=observed()):
            result = verify.acceptance({"ActiveState": "active", "UnitFileState": "enabled", "MainPID": "123"})
        self.assertEqual(result["status"], "NATIVE_CAPTURE_ACCEPTANCE_INCOMPLETE")
        self.assertFalse(result["checks"]["closedSegmentVerified"])
        self.assertEqual(result["fullQualification"], "NOT_YET_ESTABLISHED")

    def test_parent_death_kills_only_disposable_child_without_any_capture(self):
        if sys.platform != "linux":
            self.skipTest("Linux process guard")
        code = ("import os,subprocess,sys,time;sys.path.insert(0,sys.argv[1]);"
                "from capture import parent_death_guard;"
                "parent=os.getpid();"
                "p=subprocess.Popen([sys.executable,'-c','import time;time.sleep(30)'],"
                "preexec_fn=lambda:parent_death_guard(parent),start_new_session=True);"
                "print(p.pid,flush=True);time.sleep(30)")
        parent = subprocess.Popen([sys.executable, "-I", "-c", code, str(FOLDER.resolve())],
                                  stdout=subprocess.PIPE, text=True)
        child = None
        try:
            child = int(parent.stdout.readline())
            parent.kill()
            parent.wait(timeout=3)
            deadline = time.monotonic() + 3
            running = True
            while time.monotonic() < deadline:
                try:
                    state = Path(f"/proc/{child}/stat").read_text().rsplit(")", 1)[1].split()[0]
                    running = state not in ("Z", "X")
                except (FileNotFoundError, ProcessLookupError):
                    running = False
                if not running:
                    break
                time.sleep(0.05)
            self.assertFalse(running)
        finally:
            if parent.poll() is None:
                parent.kill()
                parent.wait()
            parent.stdout.close()
            if child:
                try:
                    os.kill(child, signal.SIGKILL)
                except ProcessLookupError:
                    pass


class InstallerTests(unittest.TestCase):
    def install_fixture(self, fail=False):
        import grp
        import pwd
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        base, state, config = root / "opt/gp", root / "var/state", root / "etc/config"
        drop, cli = root / "etc/systemd/override.conf", base / "gp-pi2-capture"
        legacy, fragment = root / "legacy/agent.js", root / "unit.service"
        legacy.parent.mkdir()
        legacy.write_bytes(b"reviewed-legacy-fixture")
        fragment.write_text("original-service-untouched")
        legacy_bytes = legacy.read_bytes()
        original_lstat = Path.lstat
        original_stat, original_is_file = Path.stat, Path.is_file
        binaries = {"/usr/bin/tcpdump", "/usr/sbin/ip", "/usr/sbin/iw"}
        def metadata_stat(path, *args, **kwargs):
            if str(path) in binaries:
                return SimpleNamespace(st_uid=0, st_mode=0o100755)
            return original_stat(path, *args, **kwargs)
        def metadata(path, *args, **kwargs):
            if str(path) == "/etc/gp/pentest.env":
                return SimpleNamespace(st_mode=0o100640, st_uid=0)
            value = original_lstat(path, *args, **kwargs)
            return SimpleNamespace(st_mode=value.st_mode, st_uid=0)
        def directory(path, mode):
            if path.is_relative_to(root):
                path.mkdir(mode=mode, parents=True, exist_ok=True)
        restarted = [False]
        def show(unit):
            if unit != installer.UNIT:
                return {"MainPID": "111" if unit == "pi-fleet-agent.service" else "222"}
            return {"LoadState": "loaded", "ActiveState": "active", "SubState": "running",
                    "MainPID": "333", "UnitFileState": "enabled",
                    "User": pwd.getpwuid(os.getuid()).pw_name, "Group": grp.getgrgid(os.getgid()).gr_name,
                    "WorkingDirectory": str(legacy.parent), "FragmentPath": str(fragment),
                    "ExecStart": "{ path=/usr/bin/node ; argv[]=/usr/bin/node " + str(legacy) + " ; }"}
        def checked(args, **kwargs):
            if args == ["/usr/bin/systemctl", "restart", installer.UNIT] and not restarted[0]:
                restarted[0] = True
                if fail:
                    raise RuntimeError("fixture-start-failure")
            return ""
        sources = {name: (FOLDER / name).read_bytes() for name in installer.NAMES}
        patches = [
            patch.object(installer, "BASE", base), patch.object(installer, "STATE", state),
            patch.object(installer, "CONFIG", config), patch.object(installer, "DROP", drop),
            patch.object(installer, "CLI", cli), patch.object(installer, "LEGACY", legacy),
            patch.object(installer, "PIN", hashlib.sha256(legacy_bytes).hexdigest()),
            patch.object(installer.os, "geteuid", return_value=0),
            patch.object(installer.platform, "machine", return_value="aarch64"),
            patch.object(installer, "show", side_effect=show),
            patch.object(installer, "checked", side_effect=checked),
            patch.object(installer, "directory", side_effect=directory),
            patch.object(installer, "read", side_effect=lambda path, *args: path.read_bytes()),
            patch.object(Path, "lstat", metadata),
            patch.object(Path, "is_file", new=lambda path: True if str(path) in binaries else original_is_file(path)),
            patch.object(Path, "stat", metadata_stat),
            patch.object(policy, "safe_dir", side_effect=fixture_root),
            patch.object(policy, "audit"),
        ]
        from contextlib import ExitStack
        with ExitStack() as stack:
            for item in patches:
                stack.enter_context(item)
            if fail:
                with self.assertRaises(RuntimeError):
                    installer.install(sources)
                self.assertFalse(drop.exists())
                self.assertFalse(cli.exists())
                self.assertFalse((config / "runtime.json").exists())
            else:
                result = installer.install(sources)
                self.assertEqual(result["status"], "INSTALLED_NATIVE_ACCEPTANCE_PENDING")
                self.assertTrue(result["companionsNotRestarted"])
                self.assertEqual(json.loads((config / "runtime.json").read_text())["telemetryUid"], os.getuid())
                self.assertTrue(drop.exists())
                self.assertEqual(cli.stat().st_mode & 0o777, 0o755)
            self.assertEqual(legacy.read_bytes(), legacy_bytes)
            self.assertEqual(fragment.read_text(), "original-service-untouched")

    def test_native_install_fixture_writes_only_managed_upgrade_and_keeps_reporter_identity(self):
        self.install_fixture()

    def test_failed_start_restores_old_service_configuration_without_replacing_source(self):
        self.install_fixture(fail=True)

    def test_dropin_scopes_restart_to_existing_agent_and_preserves_privilege_split(self):
        text = installer.dropin("/opt/gp-pi2-continuous/releases/" + "a" * 16).decode()
        self.assertIn("User=root", text)
        self.assertIn("WatchdogSec=20", text)
        self.assertIn("KillMode=control-group", text)
        self.assertNotIn("EnvironmentFile=", text)
        self.assertNotIn("pi-fleet-agent", text)
        self.assertNotIn("gp-pi2-agent", text)

    def test_original_source_and_unrelated_units_are_not_install_targets(self):
        source = (FOLDER / "install.py").read_text()
        self.assertNotIn("exclusive(LEGACY", source)
        self.assertNotIn("os.chown(LEGACY", source)
        self.assertNotIn("EnvironmentFile=", source)
        self.assertNotIn('"restart", "pi-fleet-agent', source)
        self.assertNotIn('"restart", "gp-pi2-agent', source)

    def test_native_install_refuses_cloud_host_before_any_command(self):
        with patch.object(installer.platform, "machine", return_value="x86_64"), \
                patch.object(installer, "checked") as command:
            with self.assertRaises(ValueError):
                installer.install({})
        command.assert_not_called()


if __name__ == "__main__":
    unittest.main()
