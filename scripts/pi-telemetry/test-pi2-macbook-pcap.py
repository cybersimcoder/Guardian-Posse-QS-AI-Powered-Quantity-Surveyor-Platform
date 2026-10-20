import importlib.util
import json
from pathlib import Path
import socket
import struct
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "pcap_check", Path(__file__).with_name("pi2-macbook-pcap.py"))
pcap = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pcap)
SOURCE, TARGET = "192.168.1.20", "192.168.1.165"


def packet(source=SOURCE, target=TARGET, sport=42000, dport=8080, flags=2, payload=b""):
    ip = bytearray(20)
    ip[0], ip[9] = 0x45, 6
    ip[2:4] = struct.pack("!H", 40 + len(payload))
    ip[12:16], ip[16:20] = socket.inet_aton(source), socket.inet_aton(target)
    tcp = bytearray(20)
    tcp[:4] = struct.pack("!HH", sport, dport)
    tcp[12], tcp[13] = 0x50, flags
    return b"\0" * 12 + b"\x08\x00" + ip + tcp + payload


def fixture(frames, link=1, endian="<", original=None):
    header = struct.pack(endian + "IHHIIII", 0xa1b2c3d4, 2, 4, 0, 0, 256, link)
    for frame in frames:
        header += struct.pack(endian + "IIII", 1, 0, len(frame), original or len(frame)) + frame
    return header


class CaptureTests(unittest.TestCase):
    def test_permission_repair_only_changes_metadata_of_exact_reviewed_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "agent.js"
            data = b"reviewed-readiness-fixture"
            target.write_bytes(data)
            target.chmod(0o664)
            changed = [False]
            original_fstat = pcap.os.fstat
            def info(fd):
                value = original_fstat(fd)
                fields = {key: getattr(value, key) for key in (
                    "st_mode", "st_size", "st_dev", "st_ino", "st_nlink")}
                return SimpleNamespace(**fields, st_uid=0 if changed[0] else 1000,
                                       st_gid=0 if changed[0] else 1000)
            def chown(fd, uid, gid):
                self.assertEqual((uid, gid), (0, 0))
                changed[0] = True
            with patch.object(pcap.os, "fstat", side_effect=info), \
                    patch.object(pcap.os, "fchown", side_effect=chown) as owner:
                result = pcap.repair_agent_permissions(target, pcap.hashlib.sha256(data).hexdigest())
            owner.assert_called_once()
            self.assertEqual(result["before"]["ownerUid"], 1000)
            self.assertEqual(result["after"]["mode"], "0o644")
            self.assertTrue(result["sourceBytesUnchanged"])
            self.assertEqual(target.read_bytes(), data)

    def test_permission_repair_refuses_changed_source_without_any_metadata_changes(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "agent.js"
            target.write_bytes(b"unreviewed-code")
            with patch.object(pcap.os, "fchown") as owner, patch.object(pcap.os, "fchmod") as mode:
                with self.assertRaises(ValueError):
                    pcap.repair_agent_permissions(target)
            owner.assert_not_called()
            mode.assert_not_called()

    def test_permission_repair_rejects_symlinks_and_hardlinks(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "agent.js"
            target.write_bytes(b"fixture")
            link = Path(directory) / "link.js"
            link.symlink_to(target)
            with self.assertRaises(OSError):
                pcap.repair_agent_permissions(link)
            link.unlink()
            pcap.os.link(target, link)
            with self.assertRaises(ValueError):
                pcap.repair_agent_permissions(target, pcap.hashlib.sha256(b"fixture").hexdigest())

    def test_permission_repair_never_touches_a_running_pentest_agent(self):
        state = {"LoadState": "loaded", "ActiveState": "active", "UnitFileState": "enabled", "MainPID": "123"}
        with patch.object(pcap, "snapshot", return_value=state), \
                patch.object(pcap, "command"), \
                patch.object(pcap, "repair_agent_permissions") as repair:
            report = pcap.activate_services(True)["gp-pentest-pi.service"]
        self.assertEqual(report["failedCheck"], "pentest_permission_repair")
        repair.assert_not_called()

    def test_failed_permission_repair_does_not_start_pentest_agent(self):
        state = {"LoadState": "loaded", "ActiveState": "inactive", "UnitFileState": "enabled", "MainPID": "0"}
        with patch.object(pcap, "snapshot", return_value=state), \
                patch.object(pcap, "command") as command, \
                patch.object(pcap, "repair_agent_permissions", side_effect=ValueError("do-not-print-this")):
            report = pcap.activate_services(True)["gp-pentest-pi.service"]
        self.assertEqual(report["failedCheck"], "pentest_permission_repair")
        self.assertNotIn("do-not-print-this", json.dumps(report))
        self.assertFalse(any("gp-pentest-pi.service" in call.args[0] for call in command.call_args_list))

    def test_handshake_map_does_not_expose_payload(self):
        data = fixture([packet(payload=b"sensitive-fixture"),
                        packet(TARGET, SOURCE, 8080, 42000, 0x12)])
        report = pcap.summarize(data, SOURCE, TARGET)
        self.assertEqual(report["packets"], 2)
        self.assertEqual(report["flows"][0]["syn"], 1)
        self.assertEqual(report["flows"][0]["synAck"], 1)
        self.assertEqual(report["flows"][0]["macPort"], 8080)
        self.assertNotIn("sensitive-fixture", json.dumps(report))

    def test_supported_link_types_and_endianness(self):
        frame = packet()
        ip = frame[14:]
        cases = [(1, frame), (101, ip),
                 (113, b"\0" * 14 + b"\x08\x00" + ip),
                 (276, b"\x08\x00" + b"\0" * 18 + ip)]
        for link, frame in cases:
            for endian in ("<", ">"):
                with self.subTest(link=link, endian=endian):
                    self.assertEqual(pcap.summarize(fixture([frame], link, endian),
                                                   SOURCE, TARGET)["packets"], 1)

    def test_out_of_scope_endpoint_fails_closed(self):
        with self.assertRaises(ValueError):
            pcap.summarize(fixture([packet(target="192.168.1.99")]), SOURCE, TARGET)

    def test_partial_file_is_not_reported_as_valid(self):
        data = fixture([packet()])
        for broken in (data[:10], data[:-1], data + b"\1"):
            with self.subTest(length=len(broken)), self.assertRaises(ValueError):
                pcap.summarize(broken, SOURCE, TARGET)

    def test_truncated_snapshot_is_explicit_not_a_full_payload_claim(self):
        report = pcap.summarize(fixture([packet()], original=1500), SOURCE, TARGET)
        self.assertEqual(report["snaplenTruncatedPackets"], 1)

    def test_capture_command_scope_independent_timeout_no_promiscuous_or_upload(self):
        command = pcap.capture_command("gp-macbook-pcap-fixture", "/usr/bin/tcpdump",
                                       "wlan0", SOURCE, TARGET, Path("/private/packets.pcap"))
        self.assertIn("--property=RuntimeMaxSec=60s", command)
        self.assertIn("--property=KillMode=control-group", command)
        self.assertIn("--property=KillSignal=SIGINT", command)
        self.assertIn("--property=LimitFSIZE=544024", command)
        self.assertIn("-p", command)
        self.assertEqual(command[-1], f"tcp and host {SOURCE} and host {TARGET}")
        self.assertEqual(command[command.index("-s") + 1], "256")
        self.assertEqual(command[command.index("-c") + 1], "2000")
        self.assertNotIn("curl", command)
        self.assertNotIn("-G", command)
        self.assertNotIn("-W", command)

    def test_active_services_are_enabled_but_never_restarted(self):
        state = {"LoadState": "loaded", "ActiveState": "active", "UnitFileState": "enabled", "MainPID": "10",
                 "ExecStart": "{ path=/usr/bin/node ; argv[]=/usr/bin/node /opt/gp-pentest-pi/agent.js ; }"}
        with patch.object(pcap, "snapshot", return_value=state), \
                patch.object(pcap, "command") as command, \
                patch.object(pcap, "protected_bytes", return_value=b"fixture"), \
                patch.object(pcap.hashlib, "sha256") as digest:
            digest.return_value.hexdigest.return_value = pcap.AGENT_PIN
            result = pcap.activate_services()
        self.assertTrue(all(row["status"] == "ON" for row in result.values()))
        self.assertEqual([call.args[0] for call in command.call_args_list],
                         [["/usr/bin/systemctl", "enable", unit] for unit in pcap.UNITS])

    def test_stopped_pentest_service_can_be_started_under_new_approval(self):
        inactive = {"LoadState": "loaded", "ActiveState": "inactive", "UnitFileState": "disabled", "MainPID": "0",
                    "ExecStart": "{ path=/usr/bin/node ; argv[]=/usr/bin/node /opt/gp-pentest-pi/agent.js ; }"}
        active = {**inactive, "ActiveState": "active", "UnitFileState": "enabled", "MainPID": "10"}
        with patch.object(pcap, "snapshot", side_effect=[active, active, active, active, inactive, active]), \
                patch.object(pcap, "command") as command, \
                patch.object(pcap, "protected_bytes", return_value=b"fixture"), \
                patch.object(pcap.hashlib, "sha256") as digest:
            digest.return_value.hexdigest.return_value = pcap.AGENT_PIN
            result = pcap.activate_services()
        self.assertEqual(result["gp-pentest-pi.service"]["status"], "ON")
        self.assertIn(["/usr/bin/systemctl", "start", "gp-pentest-pi.service"],
                      [call.args[0] for call in command.call_args_list])

    def test_unreviewed_pentest_source_is_not_started_or_replaced(self):
        state = {"LoadState": "loaded", "ActiveState": "inactive", "UnitFileState": "disabled"}
        with patch.object(pcap, "snapshot", return_value=state), \
                patch.object(pcap, "command") as command, \
                patch.object(pcap, "protected_bytes", return_value=b"not-the-pinned-source"):
            result = pcap.activate_services()
        self.assertEqual(result["gp-pentest-pi.service"]["status"], "NOT_ACTIVATED")
        self.assertEqual(result["gp-pentest-pi.service"]["failedCheck"], "pentest_source_hash")
        self.assertFalse(any("gp-pentest-pi.service" in call.args[0] for call in command.call_args_list))

    def test_source_permission_failure_is_named_and_does_not_start_agent(self):
        state = {"LoadState": "loaded", "ActiveState": "inactive", "UnitFileState": "enabled"}
        with patch.object(pcap, "snapshot", return_value=state), \
                patch.object(pcap, "command") as command, \
                patch.object(pcap, "protected_bytes", side_effect=ValueError("private-error-fixture")):
            report = pcap.activate_services()["gp-pentest-pi.service"]
        self.assertEqual(report["failedCheck"], "pentest_source_read")
        self.assertNotIn("private-error-fixture", json.dumps(report))
        self.assertFalse(any("gp-pentest-pi.service" in call.args[0] for call in command.call_args_list))

    def test_unexpected_entrypoint_reports_booleans_not_private_argv(self):
        state = {"LoadState": "loaded", "ActiveState": "inactive", "UnitFileState": "enabled",
                 "ExecStart": "{ path=/usr/bin/node ; argv[]=/usr/bin/node private-argument-fixture ; }"}
        with patch.object(pcap, "snapshot", return_value=state), \
                patch.object(pcap, "command"), \
                patch.object(pcap, "protected_bytes", return_value=b"fixture"), \
                patch.object(pcap.hashlib, "sha256") as digest:
            digest.return_value.hexdigest.return_value = pcap.AGENT_PIN
            report = pcap.activate_services()["gp-pentest-pi.service"]
        self.assertEqual(report["failedCheck"], "pentest_entrypoint")
        self.assertTrue(report["entrypointChecks"]["executableMatches"])
        self.assertFalse(report["entrypointChecks"]["argvMatches"])
        self.assertNotIn("private-argument-fixture", json.dumps(report))

    def test_services_only_never_captures_installs_or_changes_evidence(self):
        with patch.object(pcap.os, "geteuid", return_value=0), \
                patch.object(pcap.platform, "machine", return_value="aarch64"), \
                patch.object(pcap, "activate_services", return_value={u: {"status": "ON"} for u in pcap.UNITS}), \
                patch.object(pcap, "run") as capture, \
                patch.object(pcap, "tools") as tools, \
                patch.object(pcap, "install_native_sources") as install:
            result = pcap.services_only()
        self.assertEqual(result["status"], "ALL_THREE_SERVICES_ON")
        self.assertFalse(result["captureStarted"])
        self.assertFalse(result["existingPacketEvidenceModified"])
        capture.assert_not_called()
        tools.assert_not_called()
        install.assert_not_called()

    def test_dependency_install_is_only_missing_capture_packages(self):
        def which(name):
            return None if name == "tcpdump" and not installed[0] else "/usr/bin/" + name
        installed = [False]
        def run(command, **kwargs):
            if command[:2] == ["/usr/bin/apt-get", "install"]:
                installed[0] = True
            return "tcpdump version fixture\nlibpcap version fixture\n"
        with patch.object(pcap.shutil, "which", side_effect=which), \
                patch.object(Path, "is_file", return_value=True), \
                patch.object(Path, "stat") as info, \
                patch.object(pcap, "command", side_effect=run) as command:
            info.return_value.st_uid, info.return_value.st_mode = 0, 0o100755
            pcap.tools(True)
        self.assertIn(["/usr/bin/apt-get", "install", "-y", "--no-install-recommends", "tcpdump"],
                      [call.args[0] for call in command.call_args_list])

    def test_route_uses_real_interface_and_rejects_local_target(self):
        with patch.object(pcap.shutil, "which", return_value="/usr/bin/ip"), \
                patch.object(pcap, "command", return_value=json.dumps([{"dev": "wlan0", "prefsrc": SOURCE}])):
            self.assertEqual(pcap.route(TARGET), ("wlan0", SOURCE))
        with patch.object(pcap.shutil, "which", return_value="/usr/bin/ip"), \
                patch.object(pcap, "command", return_value=json.dumps([{"dev": "lo", "prefsrc": TARGET}])):
            with self.assertRaises(ValueError):
                pcap.route(TARGET)

    def test_transient_unit_garbage_collection_is_explicit(self):
        result = subprocess.CompletedProcess([], 1,
            stdout="LoadState=not-found\nActiveState=inactive\nMainPID=0\n", stderr="private peer text")
        with patch.object(pcap.subprocess, "run", return_value=result):
            self.assertEqual(pcap.snapshot("gp-macbook-pcap-fixture.service")["LoadState"], "not-found")
            with self.assertRaises(pcap.CommandError):
                pcap.snapshot("pi-fleet-agent.service")

    def test_public_state_excludes_credentials_and_command_lines(self):
        result = pcap.public_state({"ExecStart": "private-fixture", "MainPID": "1", "ActiveState": "active"})
        self.assertNotIn("private-fixture", json.dumps(result))

    def test_wrong_host_never_installs_starts_or_captures(self):
        with patch.object(pcap.os, "geteuid", return_value=0), \
                patch.object(pcap.platform, "machine", return_value="x86_64"), \
                patch.object(pcap, "tools") as tools:
            with self.assertRaises(ValueError):
                pcap.run(TARGET, True, True)
            tools.assert_not_called()

    def test_complete_capture_flow_retains_private_pcap_and_only_stops_capture_unit(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary) / "captures"
            stopped = []
            def command(arguments, **kwargs):
                if arguments[0] == "/usr/bin/systemd-run":
                    path = Path(arguments[arguments.index("-w") + 1])
                    path.write_bytes(fixture([packet(), packet(TARGET, SOURCE, 8080, 42000, 0x12)]))
                elif arguments[:2] == ["/usr/bin/systemctl", "stop"]:
                    stopped.append(arguments[2])
                return ""
            def state(unit):
                if unit.startswith("gp-macbook-pcap-") and stopped:
                    return {"ActiveState": "inactive", "MainPID": "0"}
                return {"ActiveState": "active", "UnitFileState": "enabled", "MainPID": "10"}
            with patch.object(pcap, "ROOT", root), \
                    patch.object(pcap.os, "geteuid", return_value=0), \
                    patch.object(pcap.platform, "machine", return_value="aarch64"), \
                    patch.object(pcap, "tools", return_value=("/usr/bin/tcpdump", [])), \
                    patch.object(pcap, "route", return_value=("wlan0", SOURCE)), \
                    patch.object(pcap, "activate_services", return_value={"status": "ON"}), \
                    patch.object(pcap, "protected_directory"), \
                    patch.object(pcap, "protected_bytes", side_effect=lambda path, limit: path.read_bytes()), \
                    patch.object(pcap, "command", side_effect=command), \
                    patch.object(pcap, "snapshot", side_effect=state), \
                    patch.object(pcap.baseline, "check", return_value={"status": "CONNECT_TEST_COMPLETE"}), \
                    patch.object(pcap.time, "sleep"), \
                    patch.object(pcap.time, "monotonic", side_effect=[0, 61, 62]):
                report = pcap.run(TARGET, True, True)
            self.assertEqual(report["status"], "CAPTURE_COMPLETE")
            self.assertTrue(report["captureProcessStopped"])
            self.assertTrue(report["allThreeServicesOn"])
            self.assertEqual(report["packetSummary"]["packets"], 2)
            self.assertEqual(stopped, [report["captureUnit"]])
            directory = Path(report["captureDirectory"])
            self.assertEqual(directory.stat().st_mode & 0o777, 0o700)
            self.assertEqual((directory / "packets.pcap").stat().st_mode & 0o777, 0o600)
            self.assertEqual((directory / "report.json").stat().st_mode & 0o777, 0o600)
            self.assertFalse(report["automaticUpload"])

    def test_native_program_install_is_versioned_and_never_replaces_different_bytes(self):
        with tempfile.TemporaryDirectory() as temporary:
            parent = Path(temporary) / "usr/local/lib"
            parent.mkdir(parents=True)
            base = parent / "gp-pi2-capture"
            original_lstat = Path.lstat
            def root_owned(path, *args, **kwargs):
                value = original_lstat(path, *args, **kwargs)
                return SimpleNamespace(st_uid=0, st_mode=value.st_mode)
            sources = {"pi2-target-connect-check.py": b"# fixture baseline\n",
                       "pi2-macbook-pcap.py": b"# fixture capture\n"}
            with patch.object(Path, "lstat", root_owned), \
                    patch.object(pcap, "protected_bytes", side_effect=lambda path, limit: path.read_bytes()):
                installed = Path(pcap.install_native_sources(sources, base))
                self.assertEqual(installed.read_bytes(), sources[installed.name])
                self.assertEqual(pcap.install_native_sources(sources, base), str(installed))
                installed.write_bytes(b"occupied-different-program")
                with self.assertRaises(ValueError):
                    pcap.install_native_sources(sources, base)
                self.assertEqual(installed.read_bytes(), b"occupied-different-program")


if __name__ == "__main__":
    unittest.main()
