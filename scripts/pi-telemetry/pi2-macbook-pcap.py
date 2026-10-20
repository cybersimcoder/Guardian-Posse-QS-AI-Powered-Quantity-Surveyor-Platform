#!/usr/bin/env python3
"""Explicitly approved, bounded native Pi2 capture; raw bytes stay on the Pi."""
import argparse
import fcntl
from datetime import datetime, timezone
import hashlib
import importlib.util
import ipaddress
import json
import os
from pathlib import Path
import platform
import re
import shlex
import shutil
import socket
import stat
import struct
import subprocess
import sys
import tempfile
import time
import uuid

if "gp_tcp_baseline" not in sys.modules:
    spec = importlib.util.spec_from_file_location(
        "gp_tcp_baseline", Path(__file__).with_name("pi2-target-connect-check.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    sys.modules["gp_tcp_baseline"] = module
baseline = sys.modules["gp_tcp_baseline"]

ROOT = Path("/var/lib/gp-pi2-captures")
UNITS = ("pi-fleet-agent.service", "gp-pi2-agent.service", "gp-pentest-pi.service")
AGENT = Path("/opt/gp-pentest-pi/agent.js")
AGENT_PIN = "f9b4755e9e782f75f03da8c94b045aca8256f466ff9a122379a5fbe0ca3b9655"
SECONDS, PACKETS, SNAPLEN = 60, 2000, 256
MAX_PCAP_BYTES = 24 + PACKETS * (16 + SNAPLEN)

class CommandError(RuntimeError):
    def __init__(self, program, code):
        self.program, self.code = Path(program).name, code
        super().__init__("Local command failed; raw diagnostics withheld")


def command(args, timeout=20):
    value = subprocess.run(args, capture_output=True, text=True, timeout=timeout,
                           env={"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "DEBIAN_FRONTEND": "noninteractive"})
    if value.returncode:
        raise CommandError(args[0], value.returncode)
    return value.stdout


def protected_directory(path):
    info = path.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077:
        raise ValueError("Unsafe capture directory")


def protected_bytes(path, limit):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(stream.fileno())
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or
                info.st_mode & 0o022 or info.st_size > limit):
            raise ValueError("Unsafe or oversized local evidence")
        value = stream.read(limit + 1)
    if len(value) > limit:
        raise ValueError("Evidence size limit exceeded")
    return value


def install_native_sources(sources, base=Path("/opt/gp-pi2-capture")):
    names = ("pi2-target-connect-check.py", "pi2-macbook-pcap.py")
    if set(sources) != set(names) or any(not isinstance(sources[name], bytes) for name in names):
        raise ValueError("Unexpected native program sources")
    for parent in (base.parent.parent.parent, base.parent.parent, base.parent):
        info = parent.lstat()
        if not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o022:
            raise ValueError("Unsafe native program parent")
    if not base.exists():
        base.mkdir(mode=0o755)
    identity = hashlib.sha256(b"".join(name.encode() + b"\0" + sources[name] for name in names)).hexdigest()[:16]
    directory = base / identity
    for path in (base, directory):
        if not path.exists():
            path.mkdir(mode=0o755)
        info = path.lstat()
        if not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o022:
            raise ValueError("Unsafe native program directory")
    for name in names:
        path = directory / name
        if path.exists() or path.is_symlink():
            if path.lstat().st_mode & 0o022 or protected_bytes(path, 2 * 1024 * 1024) != sources[name]:
                raise ValueError("Occupied native source differs; nothing will be replaced")
            continue
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o644)
        with os.fdopen(fd, "wb") as stream:
            stream.write(sources[name])
            stream.flush()
            os.fsync(stream.fileno())
    return str(directory / "pi2-macbook-pcap.py")


def snapshot(unit):
    value = subprocess.run(
        ["/usr/bin/systemctl", "show", unit, "--no-pager",
         "--property=Id,LoadState,UnitFileState,ActiveState,SubState,MainPID,ExecStart,Result,ExecMainStatus"],
        capture_output=True, text=True, timeout=20,
        env={"PATH": "/usr/sbin:/usr/bin:/sbin:/bin"})
    fields = dict(line.split("=", 1) for line in value.stdout.splitlines() if "=" in line)
    # A completed transient unit may be garbage-collected before readback.
    missing = (unit.startswith("gp-macbook-pcap-") and fields.get("LoadState") == "not-found" and
               fields.get("ActiveState") == "inactive" and fields.get("MainPID") == "0")
    if value.returncode and not missing:
        raise CommandError("systemctl", value.returncode)
    return fields


def public_state(value):
    # Never return ExecStart, environment files, argv or journal contents.
    allowed = {"active", "inactive", "failed", "activating", "deactivating", "running",
               "dead", "exited", "enabled", "disabled", "enabled-runtime", "static", "masked", "loaded",
               "not-found", "success", "timeout", "exit-code", "signal", "resources", "start-limit-hit"}
    result = {key: val if val in allowed else "other" for key, val in value.items()
              if key in ("LoadState", "UnitFileState", "ActiveState", "SubState", "Result")}
    pid = value.get("MainPID", "")
    result["MainPID"] = int(pid) if re.fullmatch(r"[0-9]{1,12}", pid) else None
    status = value.get("ExecMainStatus", "")
    result["ExecMainStatus"] = int(status) if re.fullmatch(r"[0-9]{1,12}", status) else None
    return result


def repair_agent_permissions(path=AGENT, expected=AGENT_PIN):
    """Metadata-only repair of exact reviewed bytes; never replace the source."""
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        fcntl.flock(stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        before = os.fstat(stream.fileno())
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_size > 2 * 1024 * 1024:
            raise ValueError("Expected a bounded, unaliased regular agent source")
        data = stream.read(2 * 1024 * 1024 + 1)
        if len(data) > 2 * 1024 * 1024 or hashlib.sha256(data).hexdigest() != expected:
            raise ValueError("Source differs; no permission change permitted")
        current = path.lstat()
        if (current.st_dev, current.st_ino) != (before.st_dev, before.st_ino):
            raise ValueError("Agent path changed; no permission change permitted")
        os.fchown(stream.fileno(), 0, 0)
        os.fchmod(stream.fileno(), 0o644)
        os.fsync(stream.fileno())
        after = os.fstat(stream.fileno())
        current = path.lstat()
        stream.seek(0)
        unchanged = hashlib.sha256(stream.read(2 * 1024 * 1024 + 1)).hexdigest() == expected
        if (not unchanged or after.st_uid != 0 or after.st_gid != 0 or
                stat.S_IMODE(after.st_mode) != 0o644 or
                (current.st_dev, current.st_ino) != (after.st_dev, after.st_ino)):
            raise ValueError("Permission repair readback failed; do not start agent")
        return {"status": "REPAIRED", "sourceBytesUnchanged": True,
                "before": {"ownerUid": before.st_uid, "groupGid": before.st_gid,
                           "mode": oct(stat.S_IMODE(before.st_mode))},
                "after": {"ownerUid": after.st_uid, "groupGid": after.st_gid,
                          "mode": oct(stat.S_IMODE(after.st_mode))}}


def activate_services(repair_permissions=False):
    results = {}
    for unit in UNITS:
        step, diagnostics = "unit_availability", {}
        try:
            before = snapshot(unit)
            if before.get("LoadState") != "loaded" or before.get("UnitFileState") == "masked":
                raise ValueError("Existing unit unavailable; no replacement or unmasking permitted")
            if unit == "gp-pentest-pi.service":
                if repair_permissions:
                    step = "pentest_permission_repair"
                    if before.get("ActiveState") != "inactive" or before.get("MainPID") != "0":
                        raise ValueError("Permission repair requires the pentest agent stopped")
                    diagnostics["permissionRepair"] = repair_agent_permissions()
                step = "pentest_source_read"
                try:
                    info = AGENT.lstat()
                    diagnostics["agentFile"] = {
                        "regular": stat.S_ISREG(info.st_mode), "ownerUid": info.st_uid,
                        "mode": oct(info.st_mode & 0o777), "bytes": info.st_size}
                except OSError:
                    diagnostics["agentFile"] = {"metadataAvailable": False}
                actual_hash = hashlib.sha256(protected_bytes(AGENT, 2 * 1024 * 1024)).hexdigest()
                diagnostics["agentSha256"] = actual_hash
                diagnostics["agentHashMatches"] = actual_hash == AGENT_PIN
                step = "pentest_source_hash"
                if actual_hash != AGENT_PIN:
                    raise ValueError("Pentest source pin mismatch")
                step = "pentest_entrypoint"
                entry = before.get("ExecStart", "")
                executable = re.search(r"\bpath=([^ ;]+)", entry)
                argv = re.search(r"argv\[\]=(.*?) ;", entry)
                parsed_argv = shlex.split(argv[1]) if argv else []
                diagnostics["entrypointChecks"] = {
                    "executableMatches": bool(executable and executable[1] == "/usr/bin/node"),
                    "argvMatches": parsed_argv == ["/usr/bin/node", str(AGENT)],
                    "argvCount": len(parsed_argv)}
                if (not executable or executable[1] != "/usr/bin/node" or not argv or
                        parsed_argv != ["/usr/bin/node", str(AGENT)]):
                    raise ValueError("Unexpected pentest entrypoint")
            step = "enable_boot_startup"
            command(["/usr/bin/systemctl", "enable", unit])
            # Do not restart an active sender or interrupt its signed chain.
            if before.get("ActiveState") != "active":
                step = "start_stopped_service"
                command(["/usr/bin/systemctl", "start", unit], timeout=35)
            step = "service_readback"
            after = snapshot(unit)
            ready = (after.get("ActiveState") == "active" and
                     after.get("UnitFileState") in ("enabled", "enabled-runtime") and
                     after.get("MainPID", "0") != "0")
            results[unit] = {"status": "ON" if ready else "NOT_READY", **public_state(after), **diagnostics}
        except Exception as error:
            results[unit] = {"status": "NOT_ACTIVATED", "failedCheck": step,
                             "reason": type(error).__name__, **diagnostics}
            if isinstance(error, CommandError):
                results[unit].update(failedProgram=error.program, exitCode=error.code)
    return results


def services_only(repair_permissions=False):
    if os.geteuid() != 0 or sys.platform != "linux" or platform.machine() not in ("arm64", "aarch64"):
        raise ValueError("Run only with approved administrator access on ARM64 Pi2")
    services = activate_services(True) if repair_permissions else activate_services()
    return {"status": "ALL_THREE_SERVICES_ON" if all(
        value["status"] == "ON" for value in services.values()) else "SERVICE_ACTIVATION_INCOMPLETE",
        "services": services, "captureStarted": False, "scanStarted": False,
        "existingPacketEvidenceModified": False}


def tools(install_missing):
    missing = [package for executable, package in (("tcpdump", "tcpdump"), ("ip", "iproute2"))
               if not shutil.which(executable)]
    if missing:
        if not install_missing:
            raise ValueError("Missing capture tools; installation was not authorized")
        if not Path("/usr/bin/apt-get").is_file():
            raise ValueError("Supported native apt package manager unavailable")
        print("Installing missing native capture packages: " + ", ".join(missing), flush=True)
        command(["/usr/bin/apt-get", "update"], timeout=180)
        command(["/usr/bin/apt-get", "install", "-y", "--no-install-recommends", *missing], timeout=300)
    for required in ("tcpdump", "ip", "systemd-run", "systemctl"):
        if not shutil.which(required):
            raise ValueError("Required native capture executable unavailable")
    tcpdump = shutil.which("tcpdump")
    info = Path(tcpdump).stat()
    if info.st_uid != 0 or info.st_mode & 0o022:
        raise ValueError("Unsafe tcpdump executable")
    version = command([tcpdump, "--version"])
    return tcpdump, [line for line in version.splitlines()
                     if line.startswith(("tcpdump version", "libpcap version"))][:2]


def route(target):
    rows = json.loads(command([shutil.which("ip"), "-j", "-4", "route", "get", target]))
    row = rows[0]
    interface, source = row.get("dev", ""), row.get("prefsrc", row.get("src", ""))
    if not re.fullmatch(r"[A-Za-z0-9_.:-]{1,15}", interface) or interface == "lo":
        raise ValueError("No supported routed capture interface")
    source = str(ipaddress.IPv4Address(source))
    if source == target:
        raise ValueError("Target resolves to this Pi rather than the remote MacBook")
    return interface, source


def capture_command(unit, tcpdump, interface, source, target, output):
    bpf = f"tcp and host {source} and host {target}"
    return ["/usr/bin/systemd-run", "--quiet", "--unit=" + unit,
            "--property=RuntimeMaxSec=60s", "--property=TimeoutStopSec=5s",
            "--property=KillMode=control-group", "--property=KillSignal=SIGINT",
            "--property=UMask=0077", "--property=NoNewPrivileges=yes",
            "--property=LimitFSIZE=" + str(MAX_PCAP_BYTES),
            tcpdump, "-p", "-nn", "-i", interface, "-s", str(SNAPLEN),
            "-c", str(PACKETS), "-U", "-Z", "root", "-w", str(output), bpf]


def summarize(data, source, target):
    formats = {b"\xd4\xc3\xb2\xa1": ("<", 1e6), b"\xa1\xb2\xc3\xd4": (">", 1e6),
               b"\x4d\x3c\xb2\xa1": ("<", 1e9), b"\xa1\xb2\x3c\x4d": (">", 1e9)}
    if len(data) < 24 or data[:4] not in formats:
        raise ValueError("Expected a complete classic PCAP")
    endian, scale = formats[data[:4]]
    major, minor, _, _, snaplen, link = struct.unpack(endian + "HHIIII", data[4:24])
    if (major, minor) != (2, 4) or snaplen != SNAPLEN or link not in (1, 101, 113, 276):
        raise ValueError("Unsupported PCAP header or link type")
    position, count, skipped, truncated = 24, 0, 0, 0
    first, last, flows = None, None, {}
    while position < len(data):
        if len(data) - position < 16:
            raise ValueError("Truncated PCAP record header")
        sec, frac, captured, original = struct.unpack(endian + "IIII", data[position:position + 16])
        position += 16
        if captured > SNAPLEN or captured > original or len(data) - position < captured or count >= PACKETS:
            raise ValueError("Invalid or incomplete PCAP record")
        frame = data[position:position + captured]
        position += captured
        count += 1
        truncated += captured < original
        timestamp = sec + frac / scale
        first = timestamp if first is None else min(first, timestamp)
        last = timestamp if last is None else max(last, timestamp)
        offset = {1: 14, 101: 0, 113: 16, 276: 20}[link]
        if link == 1 and len(frame) >= 14:
            protocol = int.from_bytes(frame[12:14], "big")
            while protocol in (0x8100, 0x88a8) and len(frame) >= offset + 4:
                protocol = int.from_bytes(frame[offset + 2:offset + 4], "big")
                offset += 4
            if protocol != 0x0800:
                skipped += 1
                continue
        ip = frame[offset:]
        ihl = (ip[0] & 15) * 4 if ip else 0
        if len(ip) < 20 or ip[0] >> 4 != 4 or ihl < 20 or len(ip) < ihl + 14 or ip[9] != 6:
            skipped += 1
            continue
        if int.from_bytes(ip[6:8], "big") & 0x1fff:
            skipped += 1
            continue
        src, dst = socket.inet_ntoa(ip[12:16]), socket.inet_ntoa(ip[16:20])
        if {src, dst} != {source, target}:
            raise ValueError("Out-of-scope endpoints in capture; no payload displayed")
        sport, dport = struct.unpack("!HH", ip[ihl:ihl + 4])
        outbound = src == source
        pi_port, mac_port = (sport, dport) if outbound else (dport, sport)
        flow = flows.setdefault((pi_port, mac_port), {
            "piPort": pi_port, "macPort": mac_port, "piToMacPackets": 0,
            "macToPiPackets": 0, "syn": 0, "synAck": 0, "rst": 0, "fin": 0})
        flow["piToMacPackets" if outbound else "macToPiPackets"] += 1
        flags = ip[ihl + 13]
        flow["synAck" if flags & 0x12 == 0x12 else "syn"] += bool(flags & 2)
        flow["rst"] += bool(flags & 4)
        flow["fin"] += bool(flags & 1)
    return {"packets": count, "unparsedPackets": skipped, "snaplenTruncatedPackets": truncated,
            "firstPacketUnixTime": first, "lastPacketUnixTime": last,
            "flowCount": len(flows), "flows": list(flows.values())[:50],
            "additionalFlowsNotPrinted": max(0, len(flows) - 50),
            "packetLimitReached": count == PACKETS}


def run(target, install_missing=False, services=False):
    address = ipaddress.IPv4Address(target)
    if not any(address in subnet for subnet in baseline.PRIVATE):
        raise ValueError("Only one explicitly authorized private IPv4 host is supported")
    target = str(address)
    if os.geteuid() != 0 or sys.platform != "linux" or platform.machine() not in ("arm64", "aarch64"):
        raise ValueError("Run with approved administrator access on ARM64 Pi2")
    native = (install_native_sources(globals()["GP_CAPTURE_NATIVE_SOURCES"])
              if "GP_CAPTURE_NATIVE_SOURCES" in globals() else str(Path(__file__).resolve()))
    tcpdump, versions = tools(install_missing)
    interface, source = route(target)
    if any(p.is_symlink() for p in (Path("/var"), Path("/var/lib"), ROOT)):
        raise ValueError("Symlinked capture parent is not permitted")
    if not ROOT.exists():
        ROOT.mkdir(mode=0o700)
    protected_directory(ROOT)
    directory = Path(tempfile.mkdtemp(prefix="macbook-", dir=ROOT))
    pcap = directory / "packets.pcap"
    report = {"target": target, "piSourceAddress": source, "interface": interface,
              "captureDirectory": str(directory), "pcapPath": str(pcap),
              "startedAt": datetime.now(timezone.utc).isoformat(), "maxSeconds": SECONDS,
              "maxPackets": PACKETS, "snaplenBytes": SNAPLEN, "maxPcapBytes": MAX_PCAP_BYTES,
              "toolVersions": versions, "automaticUpload": False,
              "installedCaptureProgram": native,
              "sourceClass": "operator-authorized-unsigned-native-capture",
              "fleetCutover": "NOT_PERFORMED", "governedDispatch": "NOT_QUALIFIED"}
    report["services"] = activate_services() if services else {"status": "NOT_CHANGED"}
    unit = "gp-macbook-pcap-" + uuid.uuid4().hex[:12]
    report["captureUnit"] = unit + ".service"
    attempted, started = False, time.monotonic()
    report["capturePhase"] = "launch"
    try:
        print(f"Capturing ONLY {source} <-> {target} TCP on {interface}; up to 60 seconds / 2000 packets.", flush=True)
        attempted = True
        command(capture_command(unit, tcpdump, interface, source, target, pcap))
        time.sleep(0.75)
        initial = snapshot(unit + ".service")
        report["initialCaptureState"] = public_state(initial)
        if initial.get("ActiveState") != "active" or initial.get("MainPID", "0") == "0":
            raise RuntimeError("Capture did not remain active")
        report["capturePhase"] = "connect_test_and_capture"
        report["connectTest"] = baseline.check(target)
        deadline = started + SECONDS
        while time.monotonic() < deadline:
            if snapshot(unit + ".service").get("ActiveState") != "active":
                break
            time.sleep(min(1, max(0, deadline - time.monotonic())))
        report["status"] = "CAPTURE_FINISHED_AWAITING_LOCAL_PARSE"
    except BaseException as error:
        report.update(status="CAPTURE_INTERRUPTED_OR_FAILED", reason=type(error).__name__)
    finally:
        if attempted:
            try:
                command(["/usr/bin/systemctl", "stop", unit + ".service"], timeout=12)
            except Exception:
                report["stopCommand"] = "FAILED_OR_TIMED_OUT"
        try:
            state = snapshot(unit + ".service")
            report["finalCaptureState"] = public_state(state)
            stopped = state.get("ActiveState") in ("inactive", "failed") and state.get("MainPID") == "0"
        except Exception:
            stopped = False
        report["captureProcessStopped"] = stopped
        report["elapsedSeconds"] = round(time.monotonic() - started, 2)
        if not stopped:
            report["status"] = "CAPTURE_STOP_UNVERIFIED"
        elif pcap.exists():
            try:
                if pcap.is_symlink():
                    raise ValueError("Unexpected evidence symlink")
                os.chmod(pcap, 0o600, follow_symlinks=False)
                raw = protected_bytes(pcap, MAX_PCAP_BYTES)
                report["pcapBytes"] = len(raw)
                report["pcapSha256"] = hashlib.sha256(raw).hexdigest()
                report["packetSummary"] = summarize(raw, source, target)
                if report["status"] == "CAPTURE_FINISHED_AWAITING_LOCAL_PARSE":
                    report["status"] = ("CAPTURE_COMPLETE" if report["packetSummary"]["packets"]
                                        else "CAPTURE_COMPLETE_NO_PACKETS")
            except Exception as error:
                report.update(status="PCAP_RETAINED_PARSE_FAILED", parseError=type(error).__name__)
        else:
            report["pcapCreated"] = False
        report["servicesAfter"] = {}
        for unit_name in UNITS:
            try:
                report["servicesAfter"][unit_name] = public_state(snapshot(unit_name))
            except Exception:
                report["servicesAfter"][unit_name] = {"status": "READBACK_FAILED"}
        report["allThreeServicesOn"] = all(
            row.get("ActiveState") == "active" and row.get("MainPID") not in (None, 0) and
            row.get("UnitFileState") in ("enabled", "enabled-runtime")
            for row in report["servicesAfter"].values())
        report_path = directory / "report.json"
        fd = os.open(report_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, "w") as stream:
            json.dump(report, stream, indent=2)
            stream.flush()
            os.fsync(stream.fileno())
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--run", action="store_true")
    action.add_argument("--services-only", action="store_true")
    parser.add_argument("--target")
    parser.add_argument("--install-missing", action="store_true")
    parser.add_argument("--activate-gp-services", action="store_true")
    parser.add_argument("--repair-pentest-permissions", action="store_true")
    args = parser.parse_args()
    if args.repair_pentest_permissions and not args.services_only:
        parser.error("--repair-pentest-permissions requires --services-only")
    try:
        report = (services_only(args.repair_pentest_permissions) if args.services_only else
                  run(args.target, args.install_missing, args.activate_gp_services) if args.run else
                  {"status": "NO_ACTION"})
    except Exception as error:
        report = {"status": "CAPTURE_NOT_STARTED", "reason": type(error).__name__}
        if isinstance(error, CommandError):
            report.update(failedProgram=error.program, exitCode=error.code)
    print(json.dumps(report, indent=2), flush=True)
