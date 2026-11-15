#!/usr/bin/env python3
"""Bind an inert, read-only runtime tree to pinned signed archives; no app execution."""
import ctypes
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import time

MANIFEST = "2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c"
ARCHIVE_VERIFIER = Path("/usr/local/libexec/guardian-posse-cloud/verify-pilot-release.py")
ARCHIVE_VERIFIER_SHA256 = "accf2049200ff20175f37000e048ba39343b37aab7cd0f22ac66e1dd9acedd5b"
INSTALL = Path("/usr/local/libexec/guardian-posse-cloud/bind-pilot-runtime.py")
RUNTIME_PARENT = Path("/srv/guardian-posse/cloud-runtimes")
RUNTIME = RUNTIME_PARENT / MANIFEST
INDEX = "runtime-binding.json"
MAX_ENTRIES = 60000
MAX_FILE_BYTES = 512 * 1024 * 1024
MAX_COMPONENT_BYTES = 2 * 1024 * 1024 * 1024
MAX_RUNTIME_BYTES = 4 * 1024 * 1024 * 1024


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def canonical(value):
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode()


def digest_bytes(data):
    return hashlib.sha256(data).hexdigest()


def secure_path(path, *, owner=0, anchor=Path("/"), directory=False):
    path, anchor = Path(path), Path(anchor)
    require(path.is_absolute() and ".." not in path.parts, "noncanonical trusted path")
    require(path == anchor or anchor in path.parents, "path outside trusted anchor")
    for item in reversed([path] + list(path.parents)):
        if item != anchor and anchor not in item.parents:
            continue
        s = item.lstat()
        is_dir = item != path or directory
        require((stat.S_ISDIR(s.st_mode) if is_dir else stat.S_ISREG(s.st_mode))
                and s.st_uid == owner and not s.st_mode & 0o7022,
                "unsafe trusted path: " + str(item))
        if not is_dir:
            require(s.st_nlink == 1, "hardlinked trusted file")


def private_lock_directory(path=Path("/run/guardian-posse-cloud"), *, owner=0,
                           anchor=Path("/")):
    """Never require the system-wide shared /run/lock directory to be private."""
    path = Path(path)
    secure_path(path.parent, owner=owner, anchor=anchor, directory=True)
    try:
        path.mkdir(mode=0o700)
    except FileExistsError:
        pass
    secure_path(path, owner=owner, anchor=anchor, directory=True)
    require(stat.S_IMODE(path.lstat().st_mode) == 0o700,
            "private binding lock directory must have mode 0700")
    return path


def load_archive_verifier():
    secure_path(ARCHIVE_VERIFIER)
    fd = os.open(ARCHIVE_VERIFIER, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as source:
        raw = source.read(65537)
    require(len(raw) <= 65536 and digest_bytes(raw) == ARCHIVE_VERIFIER_SHA256,
            "installed archive verifier does not match the independent pin")
    namespace = {"__name__": "approved_archive_verifier"}
    exec(compile(raw, str(ARCHIVE_VERIFIER), "exec"), namespace)
    # Only this independently hash-pinned control-plane helper is loaded.
    # Nothing in the signed application payload is imported or executed.
    return namespace


def member_name(member):
    name = member.name
    require(isinstance(name, str) and 0 < len(name) <= 2048
            and not any(ord(c) < 32 or ord(c) == 127 for c in name)
            and "\\" not in name and not name.startswith("/"), "unsafe archive path")
    if name.startswith("./"):
        name = name[2:]
    if name.endswith("/") and member.isdir():
        name = name[:-1]
    if name in ("", "."):
        require(member.isdir(), "archive root is not a directory")
        return ""
    require(all(part not in ("", ".", "..") for part in name.split("/"))
            and len(name.split("/")) <= 64, "unsafe archive path")
    return name


def resolve_link(plan, parent, target):
    require(target and not target.startswith("/") and "\\" not in target
            and len(target) <= 2048
            and not any(ord(c) < 32 or ord(c) == 127 for c in target),
            "unsafe symlink target")
    resolved = parent.split("/") if parent else []
    pending, hops = target.split("/"), 0
    while pending:
        part, pending = pending[0], pending[1:]
        if part in ("", "."):
            continue
        if part == "..":
            require(resolved, "symlink escapes component")
            resolved.pop()
            continue
        candidate = "/".join(resolved + [part])
        require(candidate in plan, "dangling symlink")
        entry = plan[candidate]
        if entry["kind"] == "symlink":
            hops += 1
            require(hops <= 40, "symlink cycle or excessive chain")
            link = entry["target"]
            require(link and not link.startswith("/") and "\\" not in link
                    and not any(ord(c) < 32 or ord(c) == 127 for c in link),
                    "unsafe symlink target")
            pending = link.split("/") + pending
        else:
            require(not pending or entry["kind"] == "dir", "symlink traverses a non-directory")
            resolved.append(part)
    return "/".join(resolved)


def validate_plan(plan):
    for name in list(plan):
        parts = name.split("/") if name else []
        for i in range(1, len(parts)):
            parent = "/".join(parts[:i])
            if parent not in plan:
                plan[parent] = {"kind": "dir", "mode": 0o555}
            require(plan[parent]["kind"] == "dir", "archive writes through a non-directory parent")
    require(len(plan) <= MAX_ENTRIES, "excessive expanded archive entries")
    for name, entry in plan.items():
        if entry["kind"] == "symlink":
            resolve_link(plan, name.rpartition("/")[0], entry["target"])


def stream_bytes(source, size, output=None):
    count, digest = 0, hashlib.sha256()
    while True:
        chunk = source.read(1024 * 1024)
        if not chunk:
            break
        count += len(chunk)
        require(count <= size, "archive member exceeds declared size")
        digest.update(chunk)
        if output is not None:
            output.write(chunk)
    require(count == size, "truncated archive member")
    return digest.hexdigest()


def scan_archive(path, expected, *, owner=0, destination=None, expected_plan=None):
    """Hash the same opened archive before reading it; never use extractall."""
    secure_path(path, owner=owner, anchor=Path(path).parent)
    before = Path(path).lstat()
    require(before.st_size == expected["size"], "archive size changed")
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    plan, total = {"": {"kind": "dir", "mode": 0o555}}, 0
    seen = set()
    with os.fdopen(fd, "rb") as source:
        stamp = lambda s: (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns)
        require(stamp(os.fstat(source.fileno())) == stamp(before), "archive changed before open")
        require(stream_bytes(source, expected["size"]) == expected["sha256"],
                "archive checksum changed")
        source.seek(0)
        if destination is not None:
            require(expected_plan is not None, "extraction requires a validated plan")
            Path(destination).mkdir(mode=0o700)
            for name, entry in sorted(expected_plan.items(), key=lambda pair: (pair[0].count("/"), pair[0])):
                if name and entry["kind"] == "dir":
                    (Path(destination) / name).mkdir(mode=0o700)
        with tarfile.open(fileobj=source, mode="r:gz") as archive:
            for member in archive:
                name = member_name(member)
                require(name not in seen, "duplicate archive entry")
                seen.add(name)
                require(len(seen) <= MAX_ENTRIES, "excessive archive entries")
                require(not member.mode & 0o7000 and member.sparse is None
                        and not any(k.startswith("GNU.sparse") for k in member.pax_headers),
                        "special permissions or sparse archive member")
                if member.isdir():
                    require(member.size == 0, "directory has payload bytes")
                    entry = {"kind": "dir", "mode": 0o555}
                elif member.issym():
                    require(member.size == 0, "symlink has payload bytes")
                    entry = {"kind": "symlink", "target": member.linkname}
                elif member.isfile():
                    require(0 <= member.size <= MAX_FILE_BYTES, "oversized archive member")
                    total += member.size
                    require(total <= MAX_COMPONENT_BYTES, "oversized component")
                    entry = {"kind": "file", "size": member.size,
                             "mode": 0o555 if member.mode & 0o111 else 0o444}
                    output = None
                    try:
                        if destination is not None:
                            known = expected_plan.get(name)
                            require(known is not None and known["kind"] == "file"
                                    and known["size"] == member.size and known["mode"] == entry["mode"],
                                    "archive differs from validated extraction plan")
                            out_fd = os.open(Path(destination) / name,
                                             os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,
                                             0o600)
                            output = os.fdopen(out_fd, "wb")
                        with archive.extractfile(member) as incoming:
                            entry["sha256"] = stream_bytes(incoming, member.size, output)
                        if output is not None:
                            output.flush()
                            os.fchmod(output.fileno(), entry["mode"])
                    finally:
                        if output is not None:
                            output.close()
                else:
                    raise RuntimeError("hardlink or special archive entry")
                plan[name] = entry
        validate_plan(plan)
        require(stamp(os.fstat(source.fileno())) == stamp(before)
                and stamp(Path(path).lstat()) == stamp(before), "archive changed during inspection")
    if destination is not None:
        require(plan == expected_plan, "archive differs from validated extraction plan")
        # All regular files and real directories exist before any link is made.
        for name, entry in plan.items():
            if entry["kind"] == "symlink":
                os.symlink(entry["target"], Path(destination) / name)
        for name, entry in sorted(plan.items(), key=lambda pair: -pair[0].count("/")):
            if entry["kind"] == "dir":
                (Path(destination) / name).chmod(0o555)
    return plan


def build_plans(gate, *, owner=0):
    gate["verify_release"]()
    release = gate["RELEASE"]
    _, manifest_hash, raw = gate["read_checked"](release / "release-manifest.json", owner, 65536, True)
    require(manifest_hash == MANIFEST, "manifest changed after signature verification")
    manifest = json.loads(raw)
    files = {item["path"]: item for item in manifest["files"]}
    plans, components, payloads = {}, [], set()
    total = 0
    for component in manifest["components"]:
        directory, payload = component["directory"], component["payload"]
        require(isinstance(directory, str) and re.fullmatch(r"artifacts/[a-z0-9-]+", directory),
                "unsafe component directory")
        slug = directory.split("/")[1]
        require(slug not in plans and component["kind"] in ("api", "web")
                and payload == "payloads/" + slug + ".tar.gz" and payload in files,
                "duplicate or invalid component mapping")
        plan = scan_archive(release / payload, files[payload], owner=owner)
        regular = sum(e["kind"] == "file" for e in plan.values())
        require(type(component["regularFiles"]) is int and regular == component["regularFiles"],
                "signed component file count differs")
        total += sum(e.get("size", 0) for e in plan.values())
        require(total <= MAX_RUNTIME_BYTES, "oversized runtime")
        plans[slug] = plan
        payloads.add(payload)
        components.append({"component": slug, "kind": component["kind"],
                           "basePath": component["basePath"], "payload": payload,
                           "payloadSha256": files[payload]["sha256"],
                           "treeSha256": digest_bytes(canonical(plan)),
                           "regularFiles": regular,
                           "symlinks": sum(e["kind"] == "symlink" for e in plan.values())})
    require(payloads == {p for p in files if p.startswith("payloads/")},
            "unmapped signed payload")
    index = {"schema": "gp.cloud-runtime-binding.v1", "manifestSha256": MANIFEST,
             "components": components, "source": "recomputed-from-signed-archives"}
    return plans, index, files


def verify_tree(root, plan, *, owner=0):
    found = set()
    def walk(path, name):
        require(name in plan, "unexpected extracted entry: " + name)
        entry, s = plan[name], path.lstat()
        require(s.st_uid == owner, "wrong extracted owner: " + name)
        kind = entry["kind"]
        found.add(name)
        if kind == "dir":
            require(stat.S_ISDIR(s.st_mode) and stat.S_IMODE(s.st_mode) == 0o555,
                    "unsafe extracted directory: " + name)
            for child in path.iterdir():
                walk(child, name + "/" + child.name if name else child.name)
        elif kind == "symlink":
            require(stat.S_ISLNK(s.st_mode) and os.readlink(path) == entry["target"],
                    "changed extracted symlink: " + name)
        else:
            require(stat.S_ISREG(s.st_mode) and s.st_nlink == 1
                    and stat.S_IMODE(s.st_mode) == entry["mode"]
                    and s.st_size == entry["size"], "unsafe extracted file: " + name)
            fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            with os.fdopen(fd, "rb") as source:
                opened = os.fstat(source.fileno())
                require((opened.st_dev, opened.st_ino) == (s.st_dev, s.st_ino), "file changed before read")
                require(stream_bytes(source, entry["size"]) == entry["sha256"],
                        "extracted file checksum differs: " + name)
                after = os.fstat(source.fileno())
                require((s.st_size, s.st_mtime_ns, s.st_ctime_ns) ==
                        (after.st_size, after.st_mtime_ns, after.st_ctime_ns),
                        "extracted file changed during read")
    walk(Path(root), "")
    require(found == set(plan), "missing extracted entries")


def verify_runtime(root, plans, index, *, owner=0):
    root = Path(root)
    require(stat.S_IMODE(root.lstat().st_mode) == 0o555, "runtime root is not read-only")
    secure_path(root, owner=owner, anchor=root, directory=True)
    require({p.name for p in root.iterdir()} == set(plans) | {INDEX},
            "unexpected or missing runtime component")
    expected = canonical(index)
    metadata = root / INDEX
    secure_path(metadata, owner=owner, anchor=root)
    require(stat.S_IMODE(metadata.lstat().st_mode) == 0o444, "unsafe binding index mode")
    fd = os.open(metadata, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as source:
        require(source.read(len(expected) + 1) == expected,
                "binding index differs from signed-archive reconstruction")
    for slug, plan in plans.items():
        verify_tree(root / slug, plan, owner=owner)
    return {"status": "PILOT_EXTRACTED_RUNTIME_BINDING_VERIFIED",
            "manifestSha256": MANIFEST, "components": len(plans),
            "regularFilesVerified": sum(sum(e["kind"] == "file" for e in p.values()) for p in plans.values()),
            "symlinksVerified": sum(sum(e["kind"] == "symlink" for e in p.values()) for p in plans.values()),
            "publisherSignatureVerified": True, "extractedRuntimeVerified": True,
            "applicationStarted": False, "serviceGateWired": False, "runtimePath": str(root)}


def rename_no_replace(source, destination):
    libc = ctypes.CDLL(None, use_errno=True)
    rename = libc.renameat2
    rename.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint]
    rename.restype = ctypes.c_int
    if rename(-100, os.fsencode(source), -100, os.fsencode(destination), 1) != 0:
        code = ctypes.get_errno()
        raise OSError(code, os.strerror(code), str(destination))


def remove_private_stage(stage):
    # Only a newly created private staging tree reaches this cleanup function.
    for directory, children, _ in os.walk(stage, followlinks=False):
        Path(directory).chmod(0o700)
    shutil.rmtree(stage)


def prepare_runtime(gate, plans, index, files, *, parent=RUNTIME_PARENT, owner=0,
                    anchor=Path("/")):
    parent = Path(parent)
    secure_path(parent.parent, owner=owner, anchor=anchor, directory=True)
    if not os.path.lexists(parent):
        parent.mkdir(mode=0o755)
    secure_path(parent, owner=owner, anchor=anchor, directory=True)
    destination = parent / MANIFEST
    if os.path.lexists(destination):
        verify_runtime(destination, plans, index, owner=owner)
        return destination
    required = sum(e.get("size", 0) for p in plans.values() for e in p.values()) + 256 * 1024 * 1024
    require(shutil.disk_usage(parent).free >= required, "insufficient space for inert runtime")
    stage = Path(tempfile.mkdtemp(prefix=".binding-", dir=parent))
    try:
        for component in index["components"]:
            slug, payload = component["component"], component["payload"]
            scan_archive(gate["RELEASE"] / payload, files[payload], owner=owner,
                         destination=stage / slug, expected_plan=plans[slug])
        (stage / INDEX).write_bytes(canonical(index))
        (stage / INDEX).chmod(0o444)
        stage.chmod(0o555)
        verify_runtime(stage, plans, index, owner=owner)
        rename_no_replace(stage, destination)
        fd = os.open(parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    finally:
        if stage.exists():
            remove_private_stage(stage)
    return destination


def install_from_source(source):
    started = time.monotonic()
    require(isinstance(source, bytes) and 0 < len(source) <= 65536, "invalid binding helper source")
    gate = load_archive_verifier()
    gate["require_target"]()
    lock_directory = private_lock_directory()
    fd = os.open(lock_directory / "binding.lock",
                 os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    with os.fdopen(fd, "r+b") as lock:
        s = os.fstat(lock.fileno())
        require(stat.S_ISREG(s.st_mode) and s.st_uid == 0 and s.st_nlink == 1
                and not s.st_mode & 0o077, "unsafe binding lock")
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if os.path.lexists(INSTALL):
            _, _, old = gate["read_checked"](INSTALL, 0, len(source), True)
            require(old == source, "different binding verifier already installed")
        print("BINDING_STEP=verify_signature_and_plan_archives", file=sys.stderr, flush=True)
        plans, index, files = build_plans(gate)
        print("BINDING_STEP=extract_or_recheck_read_only_runtime", file=sys.stderr, flush=True)
        prepare_runtime(gate, plans, index, files)
        gate["publish_verifier"](source, destination=INSTALL)
        print("BINDING_STEP=run_installed_binding_verifier", file=sys.stderr, flush=True)
        result = subprocess.run(
            ["/usr/bin/python3", "-I", str(INSTALL)], check=False, capture_output=True,
            text=True, timeout=600, stdin=subprocess.DEVNULL,
            env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"}, cwd="/")
        require(result.returncode == 0, "installed binding verifier failed: " + result.stderr[-4000:])
        checked = json.loads(result.stdout)
        require(checked["status"] == "PILOT_EXTRACTED_RUNTIME_BINDING_VERIFIED",
                "installed binding verifier did not pass")
        checked.update(status="PILOT_RUNTIME_BOUND_NOT_ACTIVATED",
                       bindingVerifierPath=str(INSTALL), bindingVerifierSha256=digest_bytes(source),
                       installationElapsedSeconds=round(time.monotonic() - started, 3))
        print(json.dumps(checked, indent=2))


if __name__ == "__main__":
    try:
        started = time.monotonic()
        require(len(sys.argv) == 1, "this pinned binding verifier takes no arguments")
        secure_path(Path(__file__).absolute())
        gate = load_archive_verifier()
        gate["require_target"]()
        secure_path(RUNTIME, directory=True)
        plans, index, _ = build_plans(gate)
        checked = verify_runtime(RUNTIME, plans, index)
        checked["verificationElapsedSeconds"] = round(time.monotonic() - started, 3)
        print(json.dumps(checked, indent=2))
    except Exception as error:
        sys.exit("RUNTIME_BINDING_REJECTED: " + str(error))
