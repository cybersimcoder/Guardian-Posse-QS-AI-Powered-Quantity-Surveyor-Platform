"""Root-local standing passive-capture policy; no network transmission."""
import fcntl
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
import stat
import subprocess
import tempfile
import time
from l2scope import validate_scope, layer2_bpf

STATE = Path("/var/lib/gp-pi2-continuous")
RUNTIME = Path("/etc/gp-pi2-continuous/runtime.json")
UNIT = "gp-pentest-pi.service"
LEGACY = Path("/opt/gp-pentest-pi/agent.js")
LEGACY_SHA = "f9b4755e9e782f75f03da8c94b045aca8256f466ff9a122379a5fbe0ca3b9655"


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode()


def digest(value):
    return hashlib.sha256(canonical(value)).hexdigest()


def safe_dir(path, private=True):
    if not path.exists():
        path.mkdir(mode=0o700 if private else 0o755)
    info = path.lstat()
    if (not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or
            info.st_mode & (0o077 if private else 0o022)):
        raise ValueError("UNSAFE_DIRECTORY")


def read_bytes(path, maximum=65536):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(stream.fileno())
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or
                info.st_mode & 0o022 or info.st_size > maximum):
            raise ValueError("UNSAFE_FILE")
        value = stream.read(maximum + 1)
    if len(value) > maximum:
        raise ValueError("OVERSIZED_FILE")
    return value


def read_json(path):
    return json.loads(read_bytes(path))


def atomic_json(path, value):
    safe_dir(path.parent)
    if path.is_symlink():
        raise ValueError("UNSAFE_JSON_PATH")
    fd, temporary = tempfile.mkstemp(prefix=".pending-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(canonical(value) + b"\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
        fsync_dir(path.parent)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def fsync_dir(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def audit(event, data, root=STATE):
    """Single-file locked hash chain; local integrity only, not a signature."""
    safe_dir(root)
    fd = os.open(root / "audit.jsonl", os.O_RDWR | os.O_APPEND | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "r+b") as stream:
        fcntl.flock(stream.fileno(), fcntl.LOCK_EX)
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077:
            raise ValueError("UNSAFE_AUDIT")
        stream.seek(max(0, info.st_size - 65536))
        tail = stream.read().splitlines()
        previous = json.loads(tail[-1])["hash"] if tail else "GENESIS"
        body = {"time": time.time(), "event": event, "data": data, "previous": previous}
        row = {**body, "hash": digest(body)}
        encoded = canonical(row) + b"\n"
        if len(encoded) > 16000:
            raise ValueError("OVERSIZED_AUDIT_EVENT")
        stream.write(encoded)
        stream.flush()
        os.fsync(stream.fileno())
        return row["hash"]


def command(arguments, timeout=3):
    result = subprocess.run(arguments, capture_output=True, text=True, timeout=timeout,
                            env={"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "TZ": "UTC"})
    if result.returncode:
        raise RuntimeError("LOCAL_COMMAND_FAILED")
    return result.stdout


def interface_name(value):
    if not re.fullmatch(r"[A-Za-z0-9_.:-]{1,15}", value) or value == "lo":
        raise ValueError("INVALID_INTERFACE")
    return value


def network(interface):
    """Observe only: route/address/neighbor cache queries and Wi-Fi link status."""
    interface_name(interface)
    rows = json.loads(command(["/usr/sbin/ip", "-j", "address", "show", "dev", interface]))
    if len(rows) != 1 or rows[0].get("operstate") not in ("UP", "UNKNOWN"):
        raise ValueError("INTERFACE_NOT_UP")
    row = rows[0]
    prefixes = []
    for addr in row.get("addr_info", []):
        parsed = ipaddress.ip_interface(f'{addr["local"]}/{addr["prefixlen"]}')
        if not parsed.ip.is_link_local and not parsed.ip.is_loopback:
            prefixes.append(str(parsed.network))
    routes = []
    for family in ("-4", "-6"):
        routes += json.loads(command(["/usr/sbin/ip", "-j", family, "route", "show", "default", "dev", interface]))
    neighbors = json.loads(command(["/usr/sbin/ip", "-j", "neigh", "show", "dev", interface]))
    gateways = sorted({entry["gateway"] for entry in routes if entry.get("gateway")})
    gateway_macs = sorted({entry["lladdr"].lower() for entry in neighbors
                           if entry.get("dst") in gateways and
                           re.fullmatch(r"(?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}", entry.get("lladdr", ""))})
    bssid = None
    if Path("/sys/class/net", interface, "wireless").exists():
        link = command(["/usr/sbin/iw", "dev", interface, "link"])
        match = re.search(r"Connected to ((?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2})", link)
        bssid = match[1].lower() if match else None
    anchored = bool(gateway_macs or bssid)
    identity = {"interface": interface, "deviceMac": row.get("address"),
                "prefixes": sorted(set(prefixes)), "gateways": gateways,
                "gatewayMacs": gateway_macs, "bssid": bssid,
                "boot": Path("/proc/sys/kernel/random/boot_id").read_text().strip(),
                "carrierChanges": int(Path("/sys/class/net", interface, "carrier_changes").read_text()),
                "ifindex": row["ifindex"]}
    return {**identity, "anchored": anchored, "fingerprint": digest(identity)}


def scopes(values):
    if not values or len(values) > 32:
        raise ValueError("EXPLICIT_SCOPE_REQUIRED")
    result = []
    for value in values:
        net = ipaddress.ip_network(value, strict=True)
        if net.prefixlen == 0 or net.is_multicast or net.is_loopback or net.is_unspecified:
            raise ValueError("UNSUPPORTED_SCOPE")
        result.append(str(net))
    return sorted(set(result))


def validate(policy):
    if (policy.get("schema") != "gp.local-passive-policy.v1" or
            policy.get("authority") != "local-root-attested-until-revoked" or
            not re.fullmatch(r"[a-zA-Z0-9_-]{1,48}", policy.get("engagement", "")) or
            not re.fullmatch(r"[a-f0-9]{64}", policy.get("networkFingerprint", ""))):
        raise ValueError("INVALID_POLICY")
    interface_name(policy["interface"])
    if policy.get("layer2Scope") is not None:
        layer2 = validate_scope(policy["layer2Scope"])
        if (policy["cidrs"] != [] or layer2["interface"] != policy["interface"] or
                layer2["engagement"] != policy["engagement"] or
                layer2["capturePoint"] not in ("SPAN", "TAP") or
                policy.get("promiscuous") is not True or policy.get("isolatedLink") is not True):
            raise ValueError("L2_POLICY_MUST_MATCH_ISOLATED_APPROVED_OBSERVATION")
    else:
        scopes(policy["cidrs"])
    observation = policy.get("networkObservation", {})
    identity = {key: value for key, value in observation.items() if key not in ("fingerprint", "anchored")}
    if digest(identity) != policy["networkFingerprint"] or observation.get("fingerprint") != policy["networkFingerprint"]:
        raise ValueError("NETWORK_BINDING_PREIMAGE_MISMATCH")
    if (type(policy.get("promiscuous")) is not bool or
            type(policy.get("isolatedLink")) is not bool or
            type(policy.get("reserveMiB")) is not int or not 64 <= policy["reserveMiB"] <= 65536):
        raise ValueError("INVALID_POLICY_LIMITS")
    if policy.get("retention") != "operator-administered-no-automatic-deletion":
        raise ValueError("INVALID_RETENTION")
    return policy


def bpf(policy):
    if policy.get("layer2Scope") is not None:
        return layer2_bpf(policy["layer2Scope"])
    nets = scopes(policy["cidrs"])
    families = []
    for version in (4, 6):
        selected = [net for net in nets if ipaddress.ip_network(net).version == version]
        if selected:
            source = " or ".join("src net " + net for net in selected)
            target = " or ".join("dst net " + net for net in selected)
            protocol = "(ip or arp)" if version == 4 else "ip6"
            families.append(f"({protocol} and ({source}) and ({target}))")
    return " or ".join(families)


def notify(message):
    # systemd provides this non-secret Unix socket; it is never persisted/printed.
    address = os.environ.get("NOTIFY_SOCKET")
    if not address:
        return
    address = "\0" + address[1:] if address.startswith("@") else address
    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as client:
        client.sendto(message.encode(), address)
