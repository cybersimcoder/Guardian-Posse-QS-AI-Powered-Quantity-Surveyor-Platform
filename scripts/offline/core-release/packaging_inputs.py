"""Pinned, credential-free release inputs. Standard library only; no imports of apps."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import stat
import subprocess
import re

SCHEMA = "gp.core-packaging.inputs.v1"
MAX_ENTRIES = 500000
PRIVATE_NAMES = {".git", ".ssh", ".aws", ".npmrc", ".netrc", ".pypirc",
                 ".guardian-posse", ".nucleus", "secrets",
                 "identity-ed25519.pem", "agent.json", "chain.json", "spool",
                 "keychain", "login.keychain-db", "hub-info.env"}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def directory(value):
    p = Path(os.path.abspath(value))
    for parent in [p, *p.parents]:
        if parent.is_symlink():
            raise ValueError("linked directory input")
    if not p.is_dir():
        raise ValueError("directory unavailable")
    if p.stat().st_mode & 0o022:
        raise ValueError("group/world writable input directory")
    return p


def regular_bytes(p, limit=None):
    fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        before = os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or (limit and before.st_size > limit):
            raise ValueError("invalid or oversized regular input")
        with os.fdopen(os.dup(fd), "rb") as stream:
            data = stream.read()
        after = os.fstat(fd)
        if (before.st_size, before.st_mtime_ns, before.st_ino) != (
                after.st_size, after.st_mtime_ns, after.st_ino):
            raise ValueError("input changed while reading")
        return data
    finally:
        os.close(fd)


def reviewed_public_file(name, data):
    """Narrow opt-in source/public exceptions; never permit a private key."""
    if name == ".npmrc":
        return not re.search(rb"(_auth(?:token)?|password|username)\s*=", data, re.I)
    if name.startswith(".env.") and name.endswith((".example", ".sample", ".template")):
        return b"\0" not in data
    if name.endswith(".pub.pem"):
        try:
            text = data.decode("ascii").strip()
            body = re.fullmatch(r"-----BEGIN PUBLIC KEY-----\s+([A-Za-z0-9+/=\s]+)\s+-----END PUBLIC KEY-----", text)
            if not body:
                return False
            raw = base64.b64decode(re.sub(r"\s", "", body[1]), validate=True)
            # Ed25519 SPKI: public material only, exactly one 32-byte public key.
            return len(raw) == 44 and raw[:12] == bytes.fromhex("302a300506032b6570032100")
        except (ValueError, UnicodeError):
            return False
    return False


def public_files_under(observed, prefix):
    prefix = prefix.rstrip("/") + "/"
    return {p[len(prefix):]: h for p, h in observed.get("reviewedPublicSourceFiles", {}).items()
            if p.startswith(prefix)}


def inventory(root, public_files=None):
    root = directory(root)
    public_files = public_files or {}
    if not isinstance(public_files, dict):
        raise ValueError("invalid reviewed public-source declaration")
    for rel, hashed in public_files.items():
        if (not isinstance(rel, str) or rel.startswith("/") or "\\" in rel or
                any(part in ("", ".", "..") for part in rel.split("/")) or
                not isinstance(hashed, str) or not re.fullmatch(r"[a-f0-9]{64}", hashed)):
            raise ValueError("invalid reviewed public-source path or digest")
    rows = []
    declared = set()

    def walk(folder):
        for p in sorted(folder.iterdir()):
            rel = p.relative_to(root).as_posix()
            name = p.name.lower()
            st = p.lstat()
            if rel in public_files:
                # Explicit path+digest declarations are themselves bound by the
                # externally approved inventory. No blanket filename exemption.
                if not stat.S_ISREG(st.st_mode):
                    raise ValueError("reviewed public input is not regular")
                data = regular_bytes(p, 1024 * 1024)
                if digest(data) != public_files[rel] or not reviewed_public_file(name, data):
                    raise ValueError("reviewed public-source input refused")
                declared.add(rel)
            elif (name in PRIVATE_NAMES or name.startswith(".env") or
                  name.endswith((".pem", ".key", ".p12", ".pfx", ".keychain", ".log"))):
                raise ValueError("private/state input refused")
            mode = stat.S_IMODE(st.st_mode)
            if st.st_mode & (stat.S_ISUID | stat.S_ISGID) or (not p.is_symlink() and mode & 0o022):
                raise ValueError("unsafe input mode")
            row = {"path": rel, "mode": mode}
            if p.is_symlink():
                target = os.readlink(p)
                resolved = p.resolve(strict=True)
                if Path(target).is_absolute() or not resolved.is_relative_to(root):
                    raise ValueError("escaping or absolute input link")
                row.update(type="symlink", target=target)
            elif p.is_dir():
                row.update(type="directory")
            elif p.is_file():
                # Hash without loading large native runtimes into memory.
                fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW)
                try:
                    before = os.fstat(fd)
                    if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1:
                        raise ValueError("linked or non-regular input")
                    hasher = hashlib.sha256()
                    with os.fdopen(os.dup(fd), "rb") as stream:
                        for block in iter(lambda: stream.read(1024 * 1024), b""):
                            hasher.update(block)
                    after = os.fstat(fd)
                    if (before.st_size, before.st_mtime_ns, before.st_ino) != (
                            after.st_size, after.st_mtime_ns, after.st_ino):
                        raise ValueError("input changed while hashing")
                    row.update(type="file", size=before.st_size, sha256=hasher.hexdigest())
                finally:
                    os.close(fd)
            else:
                raise ValueError("special input refused")
            rows.append(row)
            if len(rows) > MAX_ENTRIES:
                raise ValueError("input inventory limit")
            if row["type"] == "directory":
                walk(p)
    walk(root)
    if not rows:
        raise ValueError("empty input")
    if declared != set(public_files):
        raise ValueError("reviewed public-source declaration missing from inputs")
    result = {"schema": SCHEMA, "entries": rows}
    if public_files:
        result["reviewedPublicSourceFiles"] = public_files
    return result


def verify(root, manifest, expected):
    if len(expected) != 64 or any(c not in "0123456789abcdef" for c in expected):
        raise ValueError("independently supplied inventory SHA-256 required")
    root = directory(root)
    manifest = Path(os.path.abspath(manifest))
    if manifest.is_relative_to(root):
        raise ValueError("inventory must remain outside payload inputs")
    raw = regular_bytes(manifest, 128 * 1024 * 1024)
    if digest(raw) != expected:
        raise ValueError("inventory pin mismatch")
    parsed = json.loads(raw)
    observed = inventory(root, parsed.get("reviewedPublicSourceFiles"))
    if parsed != observed:
        raise ValueError("input bytes, modes or inventory changed")
    return observed


def output_parent(output, inputs):
    output = Path(os.path.abspath(output))
    parent = directory(output.parent)
    if output.exists() or output.is_symlink():
        raise ValueError("refusing existing output directory")
    if output.is_relative_to(inputs) or inputs.is_relative_to(output):
        raise ValueError("overlapping input/output")
    st = parent.stat()
    if st.st_uid != os.getuid() or st.st_mode & 0o022:
        raise ValueError("output parent must be owned and not group/world writable")
    return output


def run(args):
    # Never inherit Node overrides, signing secrets, service or application config.
    result = subprocess.run(args, check=True, capture_output=True, timeout=300,
                            env={"PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LC_ALL": "C"})
    return result.stdout.decode("utf8").strip()


def publish(stage, output):
    # Exclusive reservation, not rename-over-an-existing-directory.
    output.mkdir(mode=0o700)
    for p in stage.iterdir():
        os.rename(p, output / p.name)


def receipt(product, filename, payload, pin):
    hasher = hashlib.sha256()
    with open(payload, "rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            hasher.update(block)
    return {"schema": "gp.core-packaging.candidate.v1", "product": product,
            "artifact": filename, "sha256": hasher.hexdigest(),
            "inputInventorySha256": pin, "status": "PACKAGED_NOT_RELEASE_ACCEPTED",
            "releaseReady": False, "installed": False, "published": False}


def write_json(p, value):
    with open(p, "x", encoding="utf8") as stream:
        json.dump(value, stream, indent=2)
        stream.write("\n")


def main():
    cli = argparse.ArgumentParser(description="Inventory prepared release inputs; this does not approve them.")
    cli.add_argument("--inputs", required=True)
    cli.add_argument("--output", required=True)
    cli.add_argument("--public-source-file", action="append", default=[],
                     help="individually reviewed relative-path=sha256; narrow public source types only")
    args = cli.parse_args()
    root = directory(args.inputs)
    out = output_parent(args.output, root)
    # Inventory is one file, not an output directory.
    public_files = {}
    for declaration in args.public_source_file:
        rel, hashed = declaration.rsplit("=", 1)
        if rel in public_files:
            raise ValueError("duplicate public-source declaration")
        public_files[rel] = hashed
    value = inventory(root, public_files)
    write_json(out, value)
    print(json.dumps({"status": "INVENTORIED_NOT_APPROVED", "sha256": digest(regular_bytes(out))}))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, RuntimeError):
        raise SystemExit("STOP: inventory unavailable or unsafe; no approval established")
