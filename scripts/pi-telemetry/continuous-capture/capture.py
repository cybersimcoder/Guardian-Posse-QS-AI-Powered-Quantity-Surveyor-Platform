"""Continuous tcpdump stream; rotation does not restart tcpdump."""
import ctypes
import os
from pathlib import Path
import selectors
import re
import signal
import subprocess
import time
from l2scope import assert_window
import uuid

from policy import STATE, audit, bpf, digest, network, read_json, safe_dir, validate
from writer import Writer


def kill_process(process):
    if process.poll() is not None:
        return
    os.killpg(process.pid, signal.SIGINT)
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        os.killpg(process.pid, signal.SIGKILL)
        process.wait(timeout=3)


def parent_death_guard(parent):
    # Linux-only, single-threaded supervisor. No orphan tcpdump after SIGKILL.
    if ctypes.CDLL(None, use_errno=True).prctl(1, signal.SIGKILL, 0, 0, 0) != 0:
        os._exit(125)
    if os.getppid() != parent:
        os._exit(125)


def free_bytes(root):
    info = os.statvfs(root)
    return info.f_bavail * info.f_frsize


class Capture:
    def __init__(self, policy, root=STATE):
        validate(policy)
        if policy.get("layer2Scope"):
            assert_window(policy["layer2Scope"])
        self.root, self.policy = root, policy
        self.policy_hash = digest(policy)
        self.network_due = 0
        self.closed = False
        self.counters = {"captured": None, "receivedByFilter": None, "droppedByKernel": None}
        self.stderr_buffer = b""
        self.stats_due = time.monotonic() + 30
        context = network(policy["interface"])
        if context["fingerprint"] != policy["networkFingerprint"]:
            raise ValueError("NETWORK_CHANGED")
        if not context["anchored"] and not policy["isolatedLink"]:
            raise ValueError("UNANCHORED_NETWORK")
        if free_bytes(root) < policy["reserveMiB"] * 1024 * 1024:
            raise ValueError("STORAGE_RESERVE_REACHED")
        folder = root / "engagements"
        for part in (policy["engagement"], policy["networkFingerprint"][:16], uuid.uuid4().hex):
            safe_dir(folder)
            folder /= part
        safe_dir(folder)
        binding = {"policySha256": self.policy_hash, "networkFingerprint": policy["networkFingerprint"],
                   "engagement": policy["engagement"], "session": folder.name,
                   "captureRelease": Path(__file__).parent.name}
        self.writer = Writer(folder, binding)
        args = ["/usr/bin/tcpdump", "-nn", "-i", policy["interface"], "-s",
                str(policy.get("layer2Scope", {}).get("snapshotBytes", 256)),
                "-U", "-Z", "root", "-w", "-"]
        if not policy["promiscuous"]:
            args.append("-p")
        args.append(bpf(policy))
        parent = os.getpid()
        self.process = subprocess.Popen(
            args, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            env={"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "TZ": "UTC"},
            start_new_session=True, preexec_fn=lambda: parent_death_guard(parent))
        os.set_blocking(self.process.stdout.fileno(), False)
        os.set_blocking(self.process.stderr.fileno(), False)
        self.selector = selectors.DefaultSelector()
        self.selector.register(self.process.stdout, selectors.EVENT_READ)
        self.selector.register(self.process.stderr, selectors.EVENT_READ)
        self.guard = None
        try:
            # Route/address/link changes are stop events, not authority to rescope.
            import socket
            self.guard = socket.socket(socket.AF_NETLINK, socket.SOCK_RAW, socket.NETLINK_ROUTE)
            self.guard.bind((0, 1 | 0x10 | 0x40 | 0x100 | 0x400))
            self.guard.setblocking(False)
            self.selector.register(self.guard, selectors.EVENT_READ)
            audit("CAPTURE_STARTED", binding, root)
        except BaseException:
            self.close("START_FAILED")
            raise

    def consume(self, key, discard=False):
        value = os.read(key.fileobj.fileno(), 65536)
        if not value:
            self.selector.unregister(key.fileobj)
            return False
        if key.fileobj is self.process.stderr:
            self.stderr_buffer = (self.stderr_buffer + value)[-8192:]
            lines = self.stderr_buffer.split(b"\n")
            self.stderr_buffer = lines.pop()
            for line in lines:
                match = re.fullmatch(rb"(\d+) packets? (captured|received by filter|dropped by kernel)", line.strip())
                if match:
                    name = {b"captured": "captured", b"received by filter": "receivedByFilter",
                            b"dropped by kernel": "droppedByKernel"}[match[2]]
                    self.counters[name] = int(match[1])
            self.writer.binding["tcpdumpCumulativeCounters"] = dict(self.counters)
        elif not discard:
            self.writer.feed(value)
        return True

    def tick(self):
        if self.policy.get("layer2Scope"):
            assert_window(self.policy["layer2Scope"])
        current = read_json(self.root / "active-policy.json")
        if current is None or digest(validate(current)) != self.policy_hash:
            raise ValueError("POLICY_REVOKED_OR_CHANGED")
        if free_bytes(self.root) < self.policy["reserveMiB"] * 1024 * 1024:
            raise ValueError("STORAGE_RESERVE_REACHED")
        if time.monotonic() >= self.network_due:
            observed = network(self.policy["interface"])
            if observed["fingerprint"] != self.policy["networkFingerprint"]:
                raise ValueError("NETWORK_CHANGED")
            self.network_due = time.monotonic() + 2
        for key, _ in self.selector.select(timeout=0.25):
            if key.fileobj is self.guard:
                self.guard.recv(65536)
                raise ValueError("NETWORK_EVENT_RECHECK_REQUIRED")
            if not self.consume(key) and key.fileobj is self.process.stdout:
                raise RuntimeError("TCPDUMP_EXITED")
        if time.monotonic() >= self.stats_due and self.process.poll() is None:
            os.kill(self.process.pid, signal.SIGUSR1)
            self.stats_due = time.monotonic() + 30
        self.writer.tick()
        if self.process.poll() is not None:
            raise RuntimeError("TCPDUMP_EXITED")

    def status(self):
        return {"capturePid": self.process.pid, "captureRunning": self.process.poll() is None,
                "closedSegmentsThisSession": self.writer.closed,
                "currentSegmentPackets": self.writer.packets,
                "session": str(self.writer.directory.relative_to(self.root)),
                "policySha256": self.policy_hash, "lastClosedSegment": self.writer.last_receipt,
                "tcpdumpCumulativeCounters": dict(self.counters)}

    def close(self, outcome):
        if self.closed:
            return
        self.closed = True
        discard = outcome in {"NETWORK_CHANGED", "NETWORK_EVENT_RECHECK_REQUIRED",
                              "POLICY_REVOKED_OR_CHANGED", "STORAGE_RESERVE_REACHED"}
        try:
            if self.guard:
                try:
                    self.selector.unregister(self.guard)
                except KeyError:
                    pass
            if self.process.poll() is None:
                os.killpg(self.process.pid, signal.SIGINT)
            deadline = time.monotonic() + 5
            # Drain while stopping: waiting first can deadlock a full stdout pipe.
            while self.selector.get_map() and time.monotonic() < deadline:
                for key, _ in self.selector.select(timeout=0.1):
                    self.consume(key, discard)
            kill_process(self.process)
        finally:
            if self.process.poll() is None:
                os.killpg(self.process.pid, signal.SIGKILL)
                self.process.wait(timeout=3)
            self.selector.close()
            if self.guard:
                self.guard.close()
            self.process.stdout.close()
            self.process.stderr.close()
            self.writer.stop(outcome)
            audit("CAPTURE_STOPPED", {"policySha256": self.policy_hash, "outcome": outcome,
                                     "closedSegments": self.writer.closed}, self.root)
