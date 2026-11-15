#!/usr/bin/env python3
"""Stage this exact pilot ZIP without executing or unpacking application payloads."""
import fcntl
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
import zipfile

PINS = {
    "zipSize": 129343955,
    "zipSha256": "48dd602c01a56a80bba7d365d6d7d4fd42e62791ef85bc7c395bb6735eea44f1",
    "manifestSha256": "2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c",
    "prefix": "gp-cloud-signing-candidate-20261114/",
    "trust": {"keys": [{
        "keyId": "projects/creatorvault-467515/locations/us-central1/keyRings/gp-cloud-release-signing/cryptoKeys/gp-cloud-platform/cryptoKeyVersions/1",
        "algorithm": "ECDSA_P256_SHA256",
        "status": "active",
        "spkiSha256": "cc4fcf1d85eb1eb27739f780389b280723e92b38418dfcf5ba8d67673474b7b5",
        "publicKeyPem": "-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEeCR8duLrT5hzO0CM7isGAIHgllvG\nZkjmGlJcpNIZ2dEf7YJgNGmfGsMCKR1rxek8vq/Tu+pfYUiTkoC6K1dj4g==\n-----END PUBLIC KEY-----\n",
    }]},
}

# The existing product verifier is embedded verbatim for an offline first install.
# A drift test compares these bytes with the authoritative source.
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


def stage_release(archive, root, node, pins):
    """Explicit inputs permit isolated fixture tests; the CLI below pins everything."""
    root = Path(root).absolute()
    require(root.resolve() == root, "symlinked staging root")
    root.mkdir(mode=0o755, exist_ok=True)
    s = root.lstat()
    require(stat.S_ISDIR(s.st_mode) and s.st_uid == os.geteuid()
            and not s.st_mode & 0o022, "unsafe staging root permissions")
    require(re.fullmatch(r"[a-f0-9]{64}", pins["manifestSha256"]), "invalid release ID")
    destination = root / pins["manifestSha256"]
    lock_fd = os.open(root / ".stage.lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(lock_fd, "r+b") as lock:
        s = os.fstat(lock.fileno())
        require(stat.S_ISREG(s.st_mode) and s.st_uid == os.geteuid()
                and s.st_nlink == 1 and not s.st_mode & 0o022, "unsafe staging lock")
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        require(not os.path.lexists(destination), "release already exists; nothing overwritten")
        with tempfile.TemporaryDirectory(prefix=".staging-", dir=root) as temporary:
            work = Path(temporary)
            fd = os.open(archive, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            with os.fdopen(fd, "rb") as source:
                s = os.fstat(source.fileno())
                require(stat.S_ISREG(s.st_mode) and s.st_size == pins["zipSize"], "wrong archive type or size")
                digest, count = hashlib.sha256(), 0
                with (work / "snapshot.zip").open("xb") as snapshot:
                    for chunk in iter(lambda: source.read(1024 * 1024), b""):
                        count += len(chunk)
                        require(count <= pins["zipSize"], "archive grew during copy")
                        digest.update(chunk)
                        snapshot.write(chunk)
                require(count == pins["zipSize"] and digest.hexdigest() == pins["zipSha256"], "archive checksum mismatch")
            candidate = work / "candidate"
            candidate.mkdir(mode=0o755)
            with zipfile.ZipFile(work / "snapshot.zip") as bundle:
                infos = bundle.infolist()
                require(len(infos) <= 64 and len(infos) == len({i.filename for i in infos}), "duplicate or excessive ZIP entries")
                prefix = pins["prefix"]
                metadata = {}
                for name in ("release-manifest.json", "release-signature.json"):
                    info = bundle.getinfo(prefix + name)
                    require(info.file_size <= 65536 and not info.flag_bits & 1, "invalid metadata entry")
                    metadata[name] = bundle.read(info)
                raw = metadata["release-manifest.json"]
                require(hashlib.sha256(raw).hexdigest() == pins["manifestSha256"], "manifest pin mismatch")
                manifest = json.loads(raw)
                require(manifest["schema"] == "gp.cloud-release-manifest.v1"
                        and manifest["product"] == "guardian-posse-cloud-platform", "unexpected release product")
                for name, data in metadata.items():
                    (candidate / name).write_bytes(data)
                keys = pins["trust"]["keys"]
                require(len(keys) == 1 and keys[0]["status"] == "active"
                        and not keys[0].get("revoked") and not keys[0].get("revokedAt"), "inactive publisher authority")
                (work / "publisher-trust.json").write_text(json.dumps(pins["trust"]))
                (work / "verify.mjs").write_text(VERIFY_JS)
                result = subprocess.run(
                    [str(node), str(work / "verify.mjs"), str(candidate),
                     str(work / "publisher-trust.json"), keys[0]["keyId"]],
                    stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=30,
                    env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"})
                require(result.returncode == 0, "publisher signature rejected")
                print(result.stdout.strip())
                expected = {}
                for item in manifest["files"]:
                    name = item["path"]
                    require(isinstance(name, str) and re.fullmatch(r"[A-Za-z0-9/_.,-]+", name)
                            and all(p not in ("", ".", "..") for p in name.split("/"))
                            and name not in expected and name not in metadata
                            and type(item["size"]) is int and item["size"] >= 0
                            and re.fullmatch(r"[a-f0-9]{64}", item["sha256"]), "unsafe manifest file")
                    expected[name] = (item["size"], item["sha256"])
                expected.update({n: (len(b), hashlib.sha256(b).hexdigest()) for n, b in metadata.items()})
                directories = {prefix}
                for name in expected:
                    parts = name.split("/")
                    directories.update(prefix + "/".join(parts[:i]) + "/" for i in range(1, len(parts)))
                seen = set()
                for info in infos:
                    mode = stat.S_IFMT(info.external_attr >> 16)
                    require(mode in (0, stat.S_IFREG, stat.S_IFDIR) and not info.flag_bits & 1, "ZIP link or special entry")
                    if info.is_dir():
                        require(info.filename in directories and mode in (0, stat.S_IFDIR), "unexpected directory")
                        continue
                    require(mode in (0, stat.S_IFREG) and info.filename.startswith(prefix), "unsafe ZIP entry")
                    name = info.filename[len(prefix):]
                    require(name in expected and info.file_size == expected[name][0], "unexpected ZIP file or size")
                    target = candidate / name
                    digest = hashlib.sha256()
                    if name not in metadata:
                        target.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
                        with bundle.open(info) as source, target.open("xb") as output:
                            for chunk in iter(lambda: source.read(1024 * 1024), b""):
                                digest.update(chunk)
                                output.write(chunk)
                    else:
                        digest.update(metadata[name])
                    require(digest.hexdigest() == expected[name][1], "payload hash mismatch: " + name)
                    target.chmod(0o444)
                    seen.add(name)
                require(seen == set(expected), "missing release files")
            require(not os.path.lexists(destination), "release destination appeared; refusing overwrite")
            candidate.rename(destination)
    return {"status": "PILOT_RELEASE_STAGED_NOT_ACTIVATED", "path": str(destination),
            "publisherSignatureVerified": True, "filesVerified": len(expected),
            "components": len(manifest["components"]), "applicationStarted": False}


if __name__ == "__main__":
    try:
        require(os.geteuid() == 0, "root is required")
        require(socket.gethostname() == "gp-cloud-pilot-1", "wrong target hostname")
        require(os.path.ismount("/srv/guardian-posse"), "data volume is not mounted")
        require(len(sys.argv) == 2, "pass the uploaded ZIP path")
        print(json.dumps(stage_release(
            sys.argv[1], "/srv/guardian-posse/cloud-releases",
            "/opt/guardian-posse/runtime/node-v24.22.3-linux-x64/bin/node", PINS), indent=2))
    except Exception as error:
        sys.exit("STAGING_REJECTED: " + str(error))
