"""Pinned-publisher Apple validation. Never sign, install, launch or submit code."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import selectors
import shutil
import signal
import stat
import subprocess
import tempfile
import time

from inspect_mac_node_candidate import identity

POLICY_SCHEMA = "gp.mac-release.apple-policy.v1"


def require(value, reason):
    if not value:
        raise ValueError(reason)


def native_run(args, timeout=60):
    allowed = (
        (len(args) == 7 and args[:5] == ["/usr/bin/codesign", "--verify", "--deep", "--strict", "-R"]) or
        (len(args) == 4 and args[:3] == ["/usr/bin/codesign", "--verify", "--strict"]) or
        (len(args) == 4 and args[:3] == ["/usr/bin/codesign", "--display", "--verbose=4"]) or
        (len(args) == 3 and args[:2] == ["/usr/bin/lipo", "-archs"]) or
        (len(args) == 3 and args[:2] == ["/usr/sbin/pkgutil", "--check-signature"]) or
        (len(args) == 4 and args[:2] == ["/usr/sbin/pkgutil", "--expand-full"]) or
        (len(args) == 4 and args[:3] == ["/usr/bin/xcrun", "stapler", "validate"]) or
        (len(args) == 6 and args[:3] == ["/usr/sbin/spctl", "--assess", "--type"] and
         args[3] in ("execute", "install") and args[4] == "--verbose=2")
    )
    require(allowed, "unapproved verification operation")
    child = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, start_new_session=True, close_fds=True,
                             env={"PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LC_ALL": "C"})
    data, deadline = bytearray(), time.monotonic() + timeout
    try:
        with selectors.DefaultSelector() as ready:
            ready.register(child.stdout, selectors.EVENT_READ)
            while ready.get_map():
                remaining = deadline - time.monotonic()
                require(remaining > 0, "Apple validation timeout")
                for key, _ in ready.select(min(remaining, 0.25)):
                    block = os.read(key.fd, 4096)
                    if not block:
                        ready.unregister(key.fileobj)
                    else:
                        data.extend(block)
                        require(len(data) <= 1024 * 1024, "Apple validation output bound")
            remaining = deadline - time.monotonic()
            require(remaining > 0, "Apple validation timeout")
            try:
                require(child.wait(timeout=remaining) == 0, "Apple verification tool rejected artifact")
            except subprocess.TimeoutExpired:
                raise ValueError("Apple validation timeout") from None
        return data.decode("utf8", errors="replace")
    finally:
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        child.stdout.close()
        child.wait(timeout=3)


def regular(path, limit):
    info = path.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and
            not info.st_mode & 0o022 and 0 < info.st_size <= limit, "unsafe verification input")
    return info


def file_hash(path, limit=16 * 1024**3):
    before = regular(path, limit)
    digest, count = hashlib.sha256(), 0
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        require(identity(os.fstat(stream.fileno())) == identity(before), "verification input changed")
        while True:
            block = stream.read(64 * 1024)
            if not block:
                break
            count += len(block)
            require(count <= limit, "verification size bound")
            digest.update(block)
        require(identity(os.fstat(stream.fileno())) == identity(before) and
                identity(path.lstat()) == identity(before)
                and count == before.st_size, "verification input changed")
    return digest.hexdigest()


def no_duplicate_keys(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "duplicate signing-policy key")
        result[key] = value
    return result


def validate_policy(policy):
    require(isinstance(policy, dict) and set(policy) == {
        "schema", "teamId", "applicationCertificateSha1", "bundleId", "installerCertificateSha256"
    }, "unexpected Apple signing-policy fields")
    require(policy["schema"] == POLICY_SCHEMA, "unsupported Apple signing-policy schema")
    for key, pattern in (("teamId", r"[A-Z0-9]{10}"),
                         ("applicationCertificateSha1", r"[a-fA-F0-9]{40}"),
                         ("installerCertificateSha256", r"[a-fA-F0-9]{64}"),
                         ("bundleId", r"[A-Za-z0-9][A-Za-z0-9.-]{2,199}")):
        require(isinstance(policy[key], str) and re.fullmatch(pattern, policy[key]),
                "invalid Apple signing-policy value")
    return policy


def load_policy(path, expected_hash, excluded_root):
    require(isinstance(expected_hash, str) and re.fullmatch(r"[a-f0-9]{64}", expected_hash),
            "independently approved Apple-policy SHA-256 required")
    path = Path(os.path.abspath(path))
    for item in (path, *path.parents):
        require(not item.is_symlink(), "linked Apple signing-policy path")
    require(not path.is_relative_to(Path(excluded_root).resolve()),
            "Apple policy must be external to the artifact/input tree")
    require(file_hash(path, 16 * 1024) == expected_hash, "Apple signing-policy checksum mismatch")
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as source:
        raw = source.read(16 * 1024 + 1)
    require(len(raw) <= 16 * 1024, "Apple policy size bound")
    require(hashlib.sha256(raw).hexdigest() == expected_hash, "Apple signing-policy changed")
    return validate_policy(json.loads(raw, object_pairs_hook=no_duplicate_keys))


def application_requirement(policy):
    validate_policy(policy)
    return ('=anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists'
            f' and certificate leaf = H"{policy["applicationCertificateSha1"]}"'
            f' and certificate leaf[subject.OU] = "{policy["teamId"]}"'
            f' and identifier "{policy["bundleId"]}"')


def one_field(text, field):
    matches = re.findall(rf"^{re.escape(field)}=(.+)$", text, re.M)
    require(len(matches) == 1, "missing or ambiguous Apple signature display field")
    return matches[0].strip()


def validate_app(app, policy, run=native_run, assess=False):
    requirement = application_requirement(policy)
    app = Path(app)
    require(app.suffix == ".app" and app.is_dir() and not app.is_symlink(), "real app bundle required")
    info_path = app / "Contents/Info.plist"
    regular(info_path, 1024 * 1024)
    info = plistlib.loads(info_path.read_bytes())
    require(info.get("CFBundleIdentifier") == policy["bundleId"], "app bundle identity mismatch")
    name = info.get("CFBundleExecutable")
    require(isinstance(name, str) and name not in (".", "..") and
            re.fullmatch(r"[A-Za-z0-9._ -]+", name), "unsafe declared app executable")
    binary = app / "Contents/MacOS" / name
    regular(binary, 1024**3)
    require(os.access(binary, os.X_OK), "declared app executable is not executable")
    run(["/usr/bin/codesign", "--verify", "--deep", "--strict", "-R", requirement, str(app)])
    from mac_app_inputs import verify_nested_macos_code
    nested = verify_nested_macos_code(app, run)
    shown = run(["/usr/bin/codesign", "--display", "--verbose=4", str(app)])
    require(one_field(shown, "TeamIdentifier") == policy["teamId"] and
            one_field(shown, "Identifier") == policy["bundleId"], "app displayed identity mismatch")
    stamp = one_field(shown, "Timestamp")
    require(stamp.lower().strip(" ()") not in ("none", "unavailable", "null", "n/a"),
            "secure timestamp display missing")
    flags = re.findall(r"\bflags=0x([a-fA-F0-9]+)\(", shown)
    require(len(flags) == 1 and int(flags[0], 16) & 0x10000, "hardened runtime missing")
    require(run(["/usr/bin/lipo", "-archs", str(binary)]).split() == ["arm64"],
            "declared app executable must be ARM64-only")
    if assess:
        run(["/usr/sbin/spctl", "--assess", "--type", "execute", "--verbose=2", str(app)])
    return {"applicationSignature": "approved-leaf-team-bundle-verified",
            "hardenedRuntime": "verified", "secureTimestamp": "present-in-verified-display",
            "architecture": "arm64", "bundleId": policy["bundleId"],
            "teamId": policy["teamId"], "appExecuted": False, "nestedCodeVerification": nested}


def validate_installer_display(text, policy):
    validate_policy(policy)
    return validate_installer_identity_display(
        text, policy["teamId"], policy["installerCertificateSha256"])


def validate_installer_identity_display(text, team_id, certificate_sha256):
    """Shared Installer-only check; full release-policy validation stays above."""
    require(isinstance(team_id, str) and re.fullmatch(r"[A-Z0-9]{10}", team_id),
            "invalid Installer Team ID")
    require(isinstance(certificate_sha256, str) and
            re.fullmatch(r"[a-fA-F0-9]{64}", certificate_sha256), "invalid Installer certificate pin")
    require(re.search(r"^\s*Status:\s*signed by a developer certificate issued by Apple for distribution\s*$",
                      text, re.M), "trusted Developer ID Installer status missing")
    timestamps = re.findall(r"^\s*Signed with a trusted timestamp on:[ \t]*(\S[^\r\n]*)$", text, re.M)
    require(len(timestamps) == 1 and timestamps[0].strip().lower().strip(" ()") not in
            ("none", "unavailable", "null", "n/a"), "trusted Installer timestamp missing")
    leaf = re.findall(r"^\s*1\.\s+Developer ID Installer: [^\n]+\(([A-Z0-9]{10})\)\s*$",
                      text, re.M)
    require(leaf == [team_id], "Installer team/type mismatch")
    # Parse only certificate 1, never an intermediate/root fingerprint.
    chain = re.split(r"(?m)^\s*1\.\s+", text)
    require(len(chain) == 2, "ambiguous Installer leaf certificate")
    block = re.split(r"(?m)^\s*2\.\s+", chain[1])[0]
    parts = re.split(r"SHA256 Fingerprint:\s*", block)
    require(len(parts) == 2, "Installer leaf fingerprint missing or ambiguous")
    octets = []
    for line in parts[1].splitlines():
        clean = line.strip()
        if not clean:
            continue
        require(re.fullmatch(r"(?:[a-fA-F0-9]{2}\s*)+", clean), "invalid Installer fingerprint")
        octets.extend(re.findall(r"[a-fA-F0-9]{2}", clean))
        if len(octets) >= 32:
            break
    require(len(octets) == 32 and "".join(octets).lower() ==
            certificate_sha256.lower(), "Installer leaf certificate mismatch")
    return {"installerSignature": "approved-leaf-team-verified",
            "secureTimestamp": "present-in-verified-installer-display"}


def validate_package(package, policy, expected_hash, run=native_run):
    require(re.fullmatch(r"[a-f0-9]{64}", expected_hash or ""), "pinned package SHA-256 required")
    package = Path(package).absolute()
    require(file_hash(package) == expected_hash, "package checksum mismatch")
    result = validate_installer_display(run(["/usr/sbin/pkgutil", "--check-signature", str(package)]), policy)
    run(["/usr/bin/xcrun", "stapler", "validate", str(package)])
    run(["/usr/sbin/spctl", "--assess", "--type", "install", "--verbose=2", str(package)])
    work = Path(tempfile.mkdtemp(prefix="gp-release-signature-"))
    try:
        expanded = work / "expanded"
        run(["/usr/sbin/pkgutil", "--expand-full", str(package), str(expanded)])
        apps, count = [], 0
        for current, directories, files in os.walk(expanded, followlinks=False):
            count += len(directories) + len(files)
            require(count <= 100000, "expanded package entry bound")
            for name in list(directories):
                child = Path(current) / name
                if name.endswith(".app"):
                    require(not child.is_symlink(), "linked packaged app")
                    apps.append(child)
                    directories.remove(name)
        require(len(apps) == 1, "package must contain exactly one owner app")
        result["app"] = validate_app(apps[0], policy, run, assess=True)
        require(file_hash(package) == expected_hash, "package changed during Apple validation")
        result.update(packageSha256=expected_hash, stapledNotarization="validated",
                      gatekeeperInstall="accepted", gatekeeperApp="accepted",
                      installed=False, appExecuted=False, releaseReady=False,
                      status="APPLE_SIGNATURE_CHECKS_PASSED_NOT_RELEASE_ACCEPTED")
    except BaseException:
        # Preserve failed extraction for inspection, never retry or overwrite it.
        raise
    else:
        shutil.rmtree(work)
    return result


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    for key in ("package", "expected-package", "policy", "expected-policy"):
        cli.add_argument("--" + key, required=True)
    args = cli.parse_args()
    import platform
    require(platform.system() == "Darwin" and platform.machine() == "arm64" and os.getuid() != 0,
            "non-root Apple Silicon validation host required")
    policy = load_policy(args.policy, args.expected_policy, Path(args.package).parent)
    print(json.dumps(validate_package(args.package, policy, args.expected_package)))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        raise SystemExit("STOP: Apple artifact validation failed; no installation or release acceptance")
