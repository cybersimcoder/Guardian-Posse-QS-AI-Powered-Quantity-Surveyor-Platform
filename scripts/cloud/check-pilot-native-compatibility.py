#!/usr/bin/env python3
"""One bounded Node/Sharp synthetic control; never import/start the API."""
import fcntl
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import socket
import stat
import sys
import time

STARTUP = Path("/usr/local/libexec/guardian-posse-cloud/connect-pilot-startup.py")
STARTUP_SHA256 = "10a79c89b3767130094f2820b35e909716070e3139f03e63582ea90b62aa874c"
NODE_VERSION = "v24.22.3"
REPORT_PREFIX = "PILOT_NATIVE_SYNTHETIC_REPORT="
POLICY_KEYS = (
    "User", "Group", "DynamicUser", "SupplementaryGroups", "WorkingDirectory",
    "NoNewPrivileges", "PrivateTmp", "ProtectSystem", "ProtectHome", "Restart",
    "TimeoutStartUSec",
)


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def load_controls():
    require(os.geteuid() == 0 and socket.gethostname() == "gp-cloud-pilot-1",
            "root on gp-cloud-pilot-1 is required")
    for entry in reversed([STARTUP] + list(STARTUP.parents)):
        s = entry.lstat()
        kind = stat.S_ISREG(s.st_mode) if entry == STARTUP else stat.S_ISDIR(s.st_mode)
        require(kind and s.st_uid == 0 and not s.st_mode & 0o7022,
                "unsafe startup control or ancestor")
        if entry == STARTUP:
            require(s.st_nlink == 1, "hardlinked startup control")
    fd = os.open(STARTUP, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as source:
        raw = source.read(65537)
    require(len(raw) <= 65536 and hashlib.sha256(raw).hexdigest() == STARTUP_SHA256,
            "installed startup control does not match the independent pin")
    controls = {"__name__": "pinned_startup_controls"}
    exec(compile(raw, str(STARTUP), "exec"), controls)
    binding, archive = controls["context"]()
    return controls, binding, archive


def probe_expected(controls):
    return {
        "manifestSha256": controls["MANIFEST"],
        "componentPath": str(controls["RUNTIME"] / "api-server"),
        "nodePath": controls["NODE"], "nodeVersion": NODE_VERSION,
        "uid": controls["UID"], "gid": controls["GID"],
    }


def probe_script(controls):
    expected = json.dumps(probe_expected(controls), sort_keys=True, separators=(",", ":"))
    return (r"""'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const expected = _EXPECTED_;
const deadline = setTimeout(() => {
  console.error('PILOT_NATIVE_SYNTHETIC_FAILED: deadline exceeded');
  process.exit(70);
}, 30000);
async function main() {
  assert.equal(process.version, expected.nodeVersion);
  assert.equal(process.execPath, expected.nodePath);
  assert.equal(process.platform, 'linux');
  assert.equal(process.arch, 'x64');
  assert.equal(process.cwd(), expected.componentPath);
  assert.equal(process.getuid(), expected.uid);
  assert.equal(process.geteuid(), expected.uid);
  assert.equal(process.getgid(), expected.gid);
  assert.equal(process.getegid(), expected.gid);
  assert(process.getgroups().every(group => group === expected.gid));
  assert.equal(process.env.NODE_OPTIONS, undefined);
  assert.equal(process.env.NODE_PATH, undefined);
  const root = fs.realpathSync(expected.componentPath) + path.sep;
  const inside = file => fs.realpathSync(file).startsWith(root);
  const fromRuntime = createRequire(path.join(expected.componentPath, 'package.json'));
  const sharpEntry = fromRuntime.resolve('sharp');
  assert(inside(sharpEntry), 'Sharp resolved outside the signed API component');
  const sharp = fromRuntime('sharp');
  assert.equal(typeof sharp, 'function');
  assert.equal(typeof sharp.versions.sharp, 'string');
  assert.equal(typeof sharp.versions.vips, 'string');
  assert(sharp.versions.sharp.length > 0 && sharp.versions.vips.length > 0);
  sharp.cache(false);
  sharp.concurrency(1);
  const input = Buffer.from([
    255,0,0,255, 0,255,0,255,
    0,0,255,255, 255,255,255,255
  ]);
  const png = await sharp(input, { raw: { width: 2, height: 2, channels: 4 } }).png().toBuffer();
  const decoded = await sharp(png, { limitInputPixels: 16 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(decoded.info.width, 2);
  assert.equal(decoded.info.height, 2);
  assert.equal(decoded.info.channels, 4);
  assert(decoded.data.equals(input), 'Synthetic PNG roundtrip changed pixels');
  const resized = await sharp(png, { limitInputPixels: 16 })
    .resize(1, 1, { kernel: 'nearest' }).png().toBuffer();
  const metadata = await sharp(resized, { limitInputPixels: 16 }).metadata();
  assert.equal(metadata.format, 'png');
  assert.equal(metadata.width, 1);
  assert.equal(metadata.height, 1);
  const nativeAddonPaths = Object.keys(fromRuntime.cache)
    .filter(file => file.endsWith('.node')).map(file => fs.realpathSync(file)).sort();
  assert(nativeAddonPaths.length > 0, 'No native addon was loaded');
  assert(nativeAddonPaths.every(inside), 'Native addon escaped the signed API component');
  console.log('PILOT_NATIVE_SYNTHETIC_REPORT=' + JSON.stringify({
    status: 'NODE_SHARP_SYNTHETIC_PASSED',
    manifestSha256: expected.manifestSha256,
    nodeVersion: process.version, nodePath: process.execPath,
    nodeModuleAbi: process.versions.modules, nodeNapi: process.versions.napi,
    platform: process.platform, architecture: process.arch,
    uid: process.getuid(), gid: process.getgid(),
    sharpVersion: sharp.versions.sharp, vipsVersion: sharp.versions.vips,
    sharpEntry: fs.realpathSync(sharpEntry), nativeAddonPaths,
    pngRoundtripPassed: true, resizePassed: true,
    inputKind: 'synthetic-2x2-rgba', applicationStarted: false
  }));
}
main().catch(error => {
  console.error('PILOT_NATIVE_SYNTHETIC_FAILED: ' + error.message);
  process.exitCode = 1;
}).finally(() => clearTimeout(deadline));
""".replace("_EXPECTED_", expected)).encode()


def render_probe(controls, script):
    unit = controls["render_unit"](probe=True, activation=False)
    before = "ExecStart=/usr/bin/echo " + controls["EXECUTED"] + "\n"
    require(unit.decode().count(before) == 1, "unexpected qualified control template")
    return unit.replace(before.encode(),
                        ("ExecStart=" + controls["NODE"] + " " + str(script) + "\n").encode())


def check_loaded(controls, unit, path, script, baseline):
    values = controls["state"](unit)
    require(values.get("LoadState") == "loaded" and values.get("FragmentPath") == str(path)
            and not values.get("DropInPaths") and values.get("NeedDaemonReload") == "no"
            and values.get("ActiveState") == "inactive" and values.get("Type") == "oneshot",
            "native control source, state or type differs")
    for key in POLICY_KEYS:
        require(key in baseline and values.get(key) == baseline[key],
                "native control lost qualified restriction: " + key)
    for key in ("IPAddressDeny", "IPAddressAllow"):
        networks = lambda value: {str(ipaddress.ip_network(item)) for item in value.split()}
        require(networks(values.get(key, "")) == networks(baseline[key]),
                "native control lost qualified network restriction: " + key)
    require(set(values.get("RestrictAddressFamilies", "").split()) ==
            set(baseline["RestrictAddressFamilies"].split()),
            "native control address families differ")
    pre = values.get("ExecStartPre", "")
    require(pre.count("path=") == 1 and pre.count("ignore_errors=no") == 1
            and ("argv[]=/usr/bin/python3 -I " + str(STARTUP) + " --verify-binding ;") in pre
            and "--activation-blocked" not in pre, "native control binding pre-start differs")
    command = values.get("ExecStart", "")
    require(command.count("path=") == 1 and
            ("argv[]=" + controls["NODE"] + " " + str(script) + " ;") in command,
            "native control command differs")


def validate_report(lines, controls):
    found = [line[len(REPORT_PREFIX):] for line in lines if line.startswith(REPORT_PREFIX)]
    require(len(found) == 1 and len(found[0]) <= 16384, "missing or ambiguous native report")
    report = json.loads(found[0])
    require(isinstance(report, dict), "native report must be an object")
    expected = probe_expected(controls)
    for key, value in {
        "status": "NODE_SHARP_SYNTHETIC_PASSED", "manifestSha256": expected["manifestSha256"],
        "nodeVersion": NODE_VERSION, "nodePath": expected["nodePath"],
        "platform": "linux", "architecture": "x64", "uid": expected["uid"], "gid": expected["gid"],
        "pngRoundtripPassed": True, "resizePassed": True,
        "inputKind": "synthetic-2x2-rgba", "applicationStarted": False,
    }.items():
        require(type(report.get(key)) is type(value) and report[key] == value,
                "unexpected native report field: " + key)
    for key in ("nodeModuleAbi", "nodeNapi", "sharpVersion", "vipsVersion"):
        require(isinstance(report.get(key), str) and 0 < len(report[key]) <= 128,
                "missing native version field: " + key)
    paths = report.get("nativeAddonPaths")
    require(isinstance(paths, list) and 0 < len(paths) <= 16, "missing native addon paths")
    for path in [report.get("sharpEntry")] + paths:
        require(isinstance(path, str) and path.startswith(expected["componentPath"] + "/")
                and ".." not in Path(path).parts, "native module report escaped signed component")
    return report


def run_probe_from_source(source):
    require(isinstance(source, bytes) and 0 < len(source) <= 65536, "invalid native probe source")
    controls, binding, archive = load_controls()
    lock_dir = binding["private_lock_directory"]()
    fd = os.open(lock_dir / "service-startup.lock",
                 os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    with os.fdopen(fd, "r+b") as lock:
        s = os.fstat(lock.fileno())
        require(stat.S_ISREG(s.st_mode) and s.st_uid == 0 and s.st_nlink == 1
                and not s.st_mode & 0o077, "unsafe shared startup lock")
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        controls["validate_account"]()
        baseline = controls["check_loaded"](controls["SERVICE"], controls["UNIT_FILE"], production=True)
        node_before = archive["read_checked"](Path(controls["NODE"]), 0, 128 * 1024 * 1024)[:2]
        suffix = str(os.getpid()) + "-" + str(time.monotonic_ns())
        directory = Path("/run") / ("gp-cloud-native-probe-" + suffix)
        unit = "gp-cloud-native-control-" + suffix + ".service"
        unit_path = Path("/run/systemd/system") / unit
        script = directory / "native-probe.cjs"
        script_bytes = probe_script(controls)
        unit_bytes = render_probe(controls, script)
        created_script = created_unit = False
        archive["secure_chain"](directory.parent, directory=True)
        directory.mkdir(mode=0o755)
        try:
            directory.chmod(0o755)  # Deterministic traversal even with an operator umask of 077.
            archive["secure_chain"](directory, directory=True)
            archive["publish_verifier"](script_bytes, destination=script)
            created_script = True
            require(not os.path.lexists(unit_path), "native control unit collision")
            archive["publish_verifier"](unit_bytes, destination=unit_path)
            created_unit = True
            run = controls["run"]
            run(["/usr/bin/systemd-analyze", "verify", str(unit_path)], timeout=60)
            run(["/usr/bin/systemctl", "daemon-reload"])
            check_loaded(controls, unit, unit_path, script, baseline)
            print("NATIVE_COMPATIBILITY_STEP=bound_node_sharp_synthetic_control",
                  file=sys.stderr, flush=True)
            result = run(["/usr/bin/systemctl", "start", unit], timeout=330, check=False)
            run(["/usr/bin/journalctl", "--sync"])
            lines = run(["/usr/bin/journalctl", "--unit=" + unit, "--no-pager",
                         "--lines=100", "--output=cat"]).stdout.splitlines()
            observed = controls["state"](unit)
            require(result.returncode == 0 and observed.get("Result") == "success"
                    and observed.get("ExecMainStatus") == "0" and controls["BOUND"] in lines,
                    "native control failed; API not started. Scoped journal:\n" +
                    "\n".join(lines[-30:]))
            report = validate_report(lines, controls)
        finally:
            if created_unit:
                controls["run"](["/usr/bin/systemctl", "stop", unit], timeout=30, check=False)
                controls["run"](["/usr/bin/systemctl", "reset-failed", unit], check=False)
                controls["require_existing_matches"](archive, unit_path, unit_bytes)
                unit_path.unlink()
                controls["run"](["/usr/bin/systemctl", "daemon-reload"])
            if created_script:
                controls["require_existing_matches"](archive, script, script_bytes)
                script.unlink()
            directory.rmdir()
        require(archive["read_checked"](Path(controls["NODE"]), 0, 128 * 1024 * 1024)[:2]
                == node_before, "Node executable changed during probe")
        controls["verify_binding"]()
        controls["check_loaded"](controls["SERVICE"], controls["UNIT_FILE"], production=True)
        print(json.dumps({
            "status": "PILOT_NODE_SHARP_SYNTHETIC_PASSED_NOT_ACTIVATED",
            "manifestSha256": controls["MANIFEST"],
            "probeHelperSha256": hashlib.sha256(source).hexdigest(),
            "probeScriptSha256": hashlib.sha256(script_bytes).hexdigest(),
            "nodeExecutableSha256Observed": node_before[1],
            "bindingReverifiedAfterProbe": True, "temporaryControlCleaned": True,
            "serviceEnabled": False, "applicationStarted": False, "activationBlocked": True,
            "nativeReport": report,
        }, indent=2))


if __name__ == "__main__":
    sys.exit("Use the checksum-checked Cloud Shell launcher; no standalone activation command exists.")
