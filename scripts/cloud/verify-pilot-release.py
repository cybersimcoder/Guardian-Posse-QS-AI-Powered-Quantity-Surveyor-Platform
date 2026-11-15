#!/usr/bin/env python3
"""Pinned, offline verification of staged cloud archives; never starts the app."""
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import stat
import subprocess
import sys
import tempfile

PINS = {
    "manifestSha256": "2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c",
    "filesCount": 16,
    "componentsCount": 11,
    "trust": {"keys": [{
        "keyId": "projects/creatorvault-467515/locations/us-central1/keyRings/gp-cloud-release-signing/cryptoKeys/gp-cloud-platform/cryptoKeyVersions/1",
        "algorithm": "ECDSA_P256_SHA256",
        "status": "active",
        "spkiSha256": "cc4fcf1d85eb1eb27739f780389b280723e92b38418dfcf5ba8d67673474b7b5",
        "publicKeyPem": "-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEeCR8duLrT5hzO0CM7isGAIHgllvG\nZkjmGlJcpNIZ2dEf7YJgNGmfGsMCKR1rxek8vq/Tu+pfYUiTkoC6K1dj4g==\n-----END PUBLIC KEY-----\n",
    }]},
}
RELEASE = Path("/srv/guardian-posse/cloud-releases") / PINS["manifestSha256"]
NODE = Path("/opt/guardian-posse/runtime/node-v24.22.3-linux-x64/bin/node")
INSTALL = Path("/usr/local/libexec/guardian-posse-cloud/verify-pilot-release.py")

# Existing product verifier, kept verbatim and checked by a drift test.
VERIFY_JS = r'''#!/usr/bin/env node
/* External-trust Ed25519 / P-256 release-manifest verifier; private keys are never read
 * from environment values, only an operator-controlled file path is used by
 * the builder. */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
const [releaseArg, registryArg, expectedId] = process.argv.slice(2);
if (!releaseArg || !registryArg || !expectedId) throw new Error("usage: verify-release-signature RELEASE TRUST_REGISTRY EXPECTED_KEY_ID");
if (!path.isAbsolute(registryArg)) throw new Error("release trust registry must be an approved absolute path");
const release = path.resolve(releaseArg), registryPath = path.resolve(registryArg);
const envelope = JSON.parse(fs.readFileSync(path.join(release, "release-signature.json"), "utf8"));
if (envelope.schema !== "gp.release-signature-envelope.v1" || !["Ed25519", "ECDSA_P256_SHA256"].includes(envelope.algorithm) || envelope.keyId !== expectedId || typeof envelope.signature !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(envelope.signature) || Buffer.from(envelope.signature, "base64").toString("base64") !== envelope.signature) throw new Error("invalid or unexpected release signature envelope");
const registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
const entry = (registry.keys || registry).find?.(item => item.keyId === expectedId);
if (!entry) throw new Error("expected release trust key is not pinned");
let publicKey;
if (typeof entry.publicKeyPem === "string") publicKey = entry.publicKeyPem;
else if (typeof entry.publicKeyPath === "string" && path.isAbsolute(entry.publicKeyPath)) publicKey = fs.readFileSync(entry.publicKeyPath, "utf8");
else throw new Error("trust entry requires PEM or absolute publicKeyPath");
const key = crypto.createPublicKey(publicKey);
if (envelope.algorithm === "Ed25519" && key.asymmetricKeyType !== "ed25519") throw new Error("release trust key must be Ed25519");
if (envelope.algorithm === "ECDSA_P256_SHA256" &&
    (key.asymmetricKeyType !== "ec" || key.asymmetricKeyDetails?.namedCurve !== "prime256v1")) throw new Error("release trust key must be P-256");
if (entry.spkiSha256) {
  const actual = crypto.createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex");
  if (actual !== entry.spkiSha256) throw new Error("pinned SPKI fingerprint mismatch");
}
const manifest = fs.readFileSync(path.join(release, "release-manifest.json"));
if (!crypto.verify(envelope.algorithm === "Ed25519" ? null : "sha256", manifest, key, Buffer.from(envelope.signature, "base64"))) throw new Error("release manifest signature verification failed");
console.log("release signature verified");'''


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def fingerprint(s):
    return (s.st_dev, s.st_ino, s.st_mode, s.st_uid, s.st_gid,
            s.st_nlink, s.st_size, s.st_mtime_ns, s.st_ctime_ns)


def secure_entry(path, owner, directory=False):
    s = Path(path).lstat()
    require((stat.S_ISDIR(s.st_mode) if directory else stat.S_ISREG(s.st_mode))
            and s.st_uid == owner and not s.st_mode & 0o7022,
            "unsafe type, owner or permissions: " + str(path))
    if not directory:
        require(s.st_nlink == 1, "hardlinked file: " + str(path))
    return s


def secure_chain(path, owner=0, anchor=Path("/"), directory=False):
    path, anchor = Path(path), Path(anchor)
    require(path.is_absolute() and ".." not in path.parts, "noncanonical path")
    require(path == anchor or anchor in path.parents, "path outside trusted anchor")
    chain = [path]
    while chain[-1] != anchor:
        chain.append(chain[-1].parent)
    for item in reversed(chain):
        secure_entry(item, owner, directory=(item != path or directory))


def read_checked(path, owner, limit, capture=False):
    before = secure_entry(path, owner)
    require(before.st_size <= limit, "file exceeds allowed size: " + str(path))
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    data, digest, count = [], hashlib.sha256(), 0
    with os.fdopen(fd, "rb") as source:
        require(fingerprint(os.fstat(source.fileno())) == fingerprint(before),
                "file changed before read")
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            count += len(chunk)
            require(count <= limit, "file grew during read")
            digest.update(chunk)
            if capture:
                data.append(chunk)
        require(fingerprint(os.fstat(source.fileno())) == fingerprint(before),
                "file changed during read")
    require(count == before.st_size, "short file read")
    require(fingerprint(secure_entry(path, owner)) == fingerprint(before),
            "file changed after read")
    return count, digest.hexdigest(), b"".join(data)


def inventory(release, owner):
    found = {}
    def walk(directory):
        for child in directory.iterdir():
            s = child.lstat()
            directory_entry = stat.S_ISDIR(s.st_mode)
            checked = secure_entry(child, owner, directory=directory_entry)
            name = child.relative_to(release).as_posix()
            found[name + ("/" if directory_entry else "")] = fingerprint(checked)
            require(len(found) <= 64, "excessive release entries")
            if directory_entry:
                walk(child)
    walk(release)
    return found


def verify_release(release=RELEASE, node=NODE, pins=PINS, *, owner=0,
                   anchor=Path("/"), check_runtime=True, work_root=Path("/run")):
    """Explicit fixture inputs are not exposed by the installed CLI."""
    release, node = Path(release), Path(node)
    secure_chain(release, owner, anchor, directory=True)
    secure_chain(work_root, owner, anchor, directory=True)
    if check_runtime:
        secure_chain(node, owner, anchor)
        require(os.access(node, os.X_OK), "Node runtime is not executable")
    initial = inventory(release, owner)
    _, manifest_digest, raw = read_checked(release / "release-manifest.json", owner, 65536, True)
    require(manifest_digest == pins["manifestSha256"], "manifest pin mismatch")
    _, _, envelope_raw = read_checked(release / "release-signature.json", owner, 65536, True)
    keys = pins["trust"]["keys"]
    require(len(keys) == 1 and keys[0].get("status") == "active"
            and not keys[0].get("revoked") and not keys[0].get("revokedAt"),
            "inactive or ambiguous publisher authority")
    envelope = json.loads(envelope_raw)
    require(envelope.get("algorithm") == keys[0]["algorithm"]
            and envelope.get("keyId") == keys[0]["keyId"], "unexpected signing authority")
    # Execute only the embedded verifier and the trusted Node binary. Never
    # import a script from the release or inherit Node preload settings.
    with tempfile.TemporaryDirectory(prefix="gp-cloud-verify-", dir=work_root) as temporary:
        work = Path(temporary)
        snapshot = work / "metadata"
        snapshot.mkdir()
        (snapshot / "release-manifest.json").write_bytes(raw)
        (snapshot / "release-signature.json").write_bytes(envelope_raw)
        (work / "trust.json").write_text(json.dumps(pins["trust"]))
        (work / "verify.mjs").write_text(VERIFY_JS)
        result = subprocess.run(
            [str(node), str(work / "verify.mjs"), str(snapshot),
             str(work / "trust.json"), keys[0]["keyId"]],
            stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=30,
            env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"}, cwd=work)
        require(result.returncode == 0, "publisher signature rejected")
    manifest = json.loads(raw)
    require(manifest.get("schema") == "gp.cloud-release-manifest.v1"
            and manifest.get("product") == "guardian-posse-cloud-platform",
            "unexpected release product")
    require(isinstance(manifest.get("files"), list)
            and isinstance(manifest.get("components"), list), "invalid manifest inventory")
    expected = {"release-manifest.json", "release-signature.json"}
    directories = set()
    for item in manifest["files"]:
        name = item["path"]
        require(isinstance(name, str) and re.fullmatch(r"[A-Za-z0-9/_.,-]+", name)
                and all(p not in ("", ".", "..") for p in name.split("/"))
                and name not in expected and type(item["size"]) is int
                and 0 <= item["size"] <= 1024 * 1024 * 1024
                and re.fullmatch(r"[a-f0-9]{64}", item["sha256"]), "unsafe manifest file")
        expected.add(name)
        parts = name.split("/")
        directories.update("/".join(parts[:i]) + "/" for i in range(1, len(parts)))
        size, digest, _ = read_checked(release / name, owner, item["size"])
        require(size == item["size"] and digest == item["sha256"],
                "payload hash mismatch: " + name)
    require(set(initial) == expected | directories, "unexpected or missing release entry")
    require(inventory(release, owner) == initial, "release changed during verification")
    secure_chain(release, owner, anchor, directory=True)
    if check_runtime:
        secure_chain(node, owner, anchor)
    require(len(expected) == pins.get("filesCount", len(expected)), "wrong file count")
    require(len(manifest["components"]) == pins.get("componentsCount", len(manifest["components"])),
            "wrong component count")
    return {"status": "PILOT_SIGNED_ARCHIVES_VERIFIED", "publisherSignatureVerified": True,
            "manifestSha256": manifest_digest, "filesVerified": len(expected),
            "components": len(manifest["components"]), "applicationStarted": False,
            "extractedRuntimeVerified": False, "serviceGateWired": False}


def publish_verifier(source, destination=INSTALL, *, owner=0, anchor=Path("/")):
    """Install without replacing an existing file or trusting release code."""
    destination = Path(destination)
    for directory in reversed([destination.parent] + list(destination.parent.parents)):
        if directory == anchor or anchor in directory.parents:
            if not directory.exists() and not directory.is_symlink():
                directory.mkdir(mode=0o755)
            secure_chain(directory, owner, anchor, directory=True)
    if os.path.lexists(destination):
        _, _, existing = read_checked(destination, owner, len(source), True)
        require(existing == source, "different verifier already installed; nothing overwritten")
        return
    fd, temporary = tempfile.mkstemp(prefix=".verify-", dir=destination.parent)
    try:
        with os.fdopen(fd, "wb") as output:
            output.write(source)
            output.flush()
            os.fchmod(output.fileno(), 0o444)
            os.fsync(output.fileno())
        os.link(temporary, destination, follow_symlinks=False)
    finally:
        os.unlink(temporary)
    directory_fd = os.open(destination.parent, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(directory_fd)
    finally:
        os.close(directory_fd)


def require_target():
    require(os.geteuid() == 0, "root is required")
    require(socket.gethostname() == "gp-cloud-pilot-1", "wrong target hostname")
    require(os.path.ismount("/srv/guardian-posse"), "data volume is not mounted")


def install_from_source(source):
    require_target()
    require(isinstance(source, bytes) and 0 < len(source) <= 65536, "invalid verifier source")
    verify_release()
    publish_verifier(source)
    # Re-run the installed bytes in a fresh isolated interpreter, not just the
    # in-memory bootstrap. This verifies archives, not an extracted runtime.
    result = subprocess.run(
        ["/usr/bin/python3", "-I", str(INSTALL)], check=True, capture_output=True,
        text=True, timeout=60, stdin=subprocess.DEVNULL,
        env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"}, cwd="/")
    checked = json.loads(result.stdout)
    require(checked["status"] == "PILOT_SIGNED_ARCHIVES_VERIFIED", "installed verifier failed")
    checked.update(status="PILOT_SIGNATURE_VERIFIER_INSTALLED_NOT_WIRED",
                   verifierPath=str(INSTALL),
                   verifierSha256=hashlib.sha256(source).hexdigest())
    print(json.dumps(checked, indent=2))


if __name__ == "__main__":
    try:
        require_target()
        require(len(sys.argv) == 1, "this pinned verifier takes no arguments")
        secure_chain(Path(__file__).absolute())
        print(json.dumps(verify_release(), indent=2))
    except Exception as error:
        sys.exit("SIGNATURE_VERIFICATION_REJECTED: " + str(error))
