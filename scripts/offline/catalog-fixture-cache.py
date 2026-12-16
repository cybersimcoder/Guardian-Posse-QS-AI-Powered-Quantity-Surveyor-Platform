#!/usr/bin/env python3
"""Verified local compiler cache, not release or installed-device evidence."""
import hashlib
import json
import os
from pathlib import Path
import shlex
import shutil
import stat
import subprocess
import sys


def digest(data):
    return hashlib.sha256(data).hexdigest()


def input_digest(script):
    tools = []
    for command in (shlex.split(os.environ.get("CC", "cc")), ["make"], ["ld"]):
        executable = shutil.which(command[0])
        if not executable:
            raise RuntimeError("Required compiler-cache tool is unavailable")
        version = subprocess.run(command + ["--version"], check=True,
                                 capture_output=True, timeout=10)
        tools.append([executable, digest(Path(executable).read_bytes()),
                      digest(version.stdout + version.stderr)])
    inputs = {
        "recipe": digest(Path(script).read_bytes()),
        "platform_recipe": (
            digest(Path(script).with_name("catalog-postgres-fixture-state.mjs").read_bytes())
            if Path(script).with_name("catalog-postgres-fixture-state.mjs").exists() else None
        ),
        "recipe_path": str(Path(script).resolve()),
        "cache_tool": digest(Path(__file__).read_bytes()),
        "tools": tools,
        # Retain only a digest, never environment values, in the cache record.
        "flags": {key: os.environ.get(key, "") for key in (
            "CC", "CFLAGS", "CPPFLAGS", "LDFLAGS", "CPP", "AR", "RANLIB",
            "MAKEFLAGS", "CONFIG_SITE", "PKG_CONFIG_PATH",
        )},
    }
    site = os.environ.get("CONFIG_SITE")
    if site and Path(site).is_file():
        inputs["config_site"] = digest(Path(site).read_bytes())
    return digest(json.dumps(inputs, sort_keys=True).encode())


def inventory(runtime):
    runtime = Path(runtime)
    if runtime.is_symlink() or not runtime.is_dir():
        raise ValueError("Missing or linked fixture directory")
    result = []
    for item in sorted(runtime.rglob("*")):
        info = item.lstat()
        entry = {"path": item.relative_to(runtime).as_posix(),
                 "mode": stat.S_IMODE(info.st_mode)}
        if item.is_symlink():
            if not item.resolve().is_relative_to(runtime.resolve()):
                raise ValueError("Fixture symlink escapes its directory")
            entry.update(kind="link", target=os.readlink(item))
        elif item.is_file():
            entry.update(kind="file", sha256=digest(item.read_bytes()))
        elif item.is_dir():
            entry.update(kind="directory")
        else:
            raise ValueError("Unexpected fixture file type")
        result.append(entry)
    required = {"bin/postgres", "bin/initdb", "bin/pg_ctl", "bin/psql", "bin/createdb",
                "lib/postgresql/pg_trgm.so", "share/postgresql/extension/pg_trgm.control"}
    files = {entry["path"] for entry in result if entry["kind"] == "file"}
    if not required <= files:
        raise ValueError("Incomplete PostgreSQL fixture")
    return result


def verify(base, script):
    expected = input_digest(script)  # Tool failures are errors, not stale caches.
    try:
        record = json.loads((Path(base) / "runtime-cache.json").read_text())
        return record == {"input_digest": expected,
                          "inventory": inventory(Path(base) / "runtime")}
    except (FileNotFoundError, ValueError):
        return False


def record(base, script, expected=None):
    base = Path(base)
    current = input_digest(script)
    if expected is not None and current != expected:
        raise ValueError("Fixture build inputs changed during preparation")
    value = {"input_digest": current,
             "inventory": inventory(base / "runtime")}
    temporary = base / "runtime-cache.json.tmp"
    # The preparation script owns the exclusive fixture lock.
    with temporary.open("w") as output:
        json.dump(value, output, sort_keys=True)
        output.flush()
        os.fsync(output.fileno())
    temporary.replace(base / "runtime-cache.json")


def main():
    if len(sys.argv) not in (4, 5):
        raise ValueError("Usage: catalog-fixture-cache.py verify|fingerprint|record BASE RECIPE [EXPECTED]")
    action, base, script = sys.argv[1:4]
    if action == "fingerprint" and len(sys.argv) == 4:
        print(input_digest(script))
        return 0
    if action == "record":
        if len(sys.argv) != 5:
            raise ValueError("Pre-build fingerprint required")
        record(base, script, sys.argv[4])
        return 0
    if action == "verify" and len(sys.argv) == 4:
        return 0 if verify(base, script) else 10
    raise ValueError("Unknown cache action")


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        # A malformed/missing record is stale; tool or I/O errors must fail.
        print("Fixture cache tool failed; no cached runtime was accepted.", file=sys.stderr)
        sys.exit(2)
