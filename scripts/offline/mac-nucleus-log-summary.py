#!/usr/bin/env python3
"""Read-only, bounded codec log classification. Never return raw log lines."""
import datetime
import json
import os
import pathlib
import platform
import plistlib
import re
import stat

LIMIT = 65536
PATTERNS = {
    "PRIVATE_KEY_PARSE": r"invalid private key|ERR_OSSL_UNSUPPORTED|ERR_OSSL_PEM_NO_START_LINE|ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE",
    "KEYCHAIN_LOCKED": r"User interaction is not allowed|keychain is locked|errSecInteractionNotAllowed",
    "KEYCHAIN_ITEM_MISSING": r"specified item could not be found|errSecItemNotFound",
    "CREDENTIAL_STATE": r"credential state binding|credential state rollback|credential state.*invalid|NUCLEUS_CREDENTIAL_ID is required|NUCLEUS_CREDENTIAL_STATE_FILE is required",
    "MISSING_MODULE": r"Cannot find module|ERR_MODULE_NOT_FOUND",
    "MISSING_TOOL": r"(?:nucleus-field|tsx|pnpm|node): (?:command )?not found|spawn (?:nucleus-field|tsx|pnpm|node) ENOENT",
    "PORT_COLLISION": r"EADDRINUSE|address already in use",
    "MIRROR_CONFIGURATION": r"Mac dual delivery|Mirror metadata|Mirror file/directory|Mirror directory is redirected",
    "CODEBOOK_REJECTION": r"Refusing configured codebook|codebook.*digest.*match|NUCLEUS_CODEBOOK_APPROVED_DIGEST is required",
    "DELIVERY_ERROR": r"telemetry delivery degraded|heartbeat.*(?:failed|rejected)|receipt.*(?:failed|rejected)",
    "LISTENER_HISTORY": r"\[nucleus-field\].*listening on",
}


def summarize(path):
    result = {"file": path.name}
    try:
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid():
            return {**result, "result": "SKIPPED_NONREGULAR_OR_OTHER_OWNER"}
        descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(descriptor, "rb") as stream:
            opened = os.fstat(stream.fileno())
            if (not stat.S_ISREG(opened.st_mode) or opened.st_uid != os.getuid()
                    or (opened.st_dev, opened.st_ino) != (info.st_dev, info.st_ino)):
                return {**result, "result": "SKIPPED_CHANGED_FILE"}
            info = opened
            stream.seek(max(0, info.st_size - LIMIT))
            tail = stream.read(LIMIT).decode("utf-8", errors="replace")
        result.update({
            "result": "BOUNDED_HISTORY_READ_NOT_LIVE_PROOF",
            "modifiedUtc": datetime.datetime.fromtimestamp(
                info.st_mtime, datetime.timezone.utc).isoformat(),
            "categories": [code for code, pattern in PATTERNS.items()
                           if re.search(pattern, tail, re.IGNORECASE)],
        })
    except FileNotFoundError:
        result["result"] = "NOT_FOUND"
    except (OSError, ValueError):
        result["result"] = "UNREADABLE"
    return result


def read_owned_small(path, limit):
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid():
        raise ValueError("UNSAFE_CONFIGURATION_PATH")
    descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(descriptor, "rb") as stream:
        opened = os.fstat(stream.fileno())
        if (not stat.S_ISREG(opened.st_mode) or opened.st_uid != os.getuid()
                or (opened.st_dev, opened.st_ino) != (info.st_dev, info.st_ino)
                or opened.st_size > limit):
            raise ValueError("CHANGED_OR_OVERSIZED_CONFIGURATION")
        value = stream.read(limit + 1)
        if len(value) > limit:
            raise ValueError("OVERSIZED_CONFIGURATION")
        return value


def collect_declared(home):
    report = {
        "scope": "declared shared-Hub log history; codec attribution and execution unverified",
        "rawLogLinesReturned": False, "keychainAccess": "NOT_REQUESTED",
        "servicesRestarted": False, "filesWritten": False, "logs": [],
    }
    try:
        config = plistlib.loads(read_owned_small(
            home / "Library/LaunchAgents/com.guardianposse.hub.plist", LIMIT))
        if not isinstance(config, dict) or config.get("Label") != "com.guardianposse.hub":
            raise ValueError("UNEXPECTED_HUB_LABEL")
        args = config.get("ProgramArguments", [])
        if not isinstance(args, list) or not all(isinstance(arg, str) for arg in args):
            raise ValueError("INVALID_ARGUMENT_METADATA")
    except Exception:
        return {**report, "configuration": "DECLARED_CONFIGURATION_UNAVAILABLE"}
    report["configuration"] = "OWNED_HUB_PLIST_READ"
    candidates = [("launchd-stdout", config.get("StandardOutPath")),
                  ("launchd-stderr", config.get("StandardErrorPath"))]
    candidates += [("argument-log", arg) for arg in args[:64]]
    seen = set()
    for source, value in candidates:
        if not isinstance(value, str) or not pathlib.Path(value).is_absolute():
            continue
        path = pathlib.Path(value)
        if (path.suffix.lower() not in (".log", ".out", ".err", ".stdout", ".stderr", ".txt")
                or "credentials" in path.parts or path.name.startswith(".env")):
            continue
        if value not in seen and len(seen) < 8:
            seen.add(value)
            report["logs"].append({"source": source, **summarize(path)})
    if not report["logs"]:
        report["logDiscovery"] = "NO_SAFE_LOG_PATHS_DECLARED"
    starts = [arg for arg in args[:64] if pathlib.Path(arg).is_absolute()
              and arg.endswith("/scripts/offline/start.sh")]
    report["startup"] = {"result": "SINGLE_STARTUP_SCRIPT_NOT_IDENTIFIED"}
    if len(starts) == 1:
        try:
            script = read_owned_small(pathlib.Path(starts[0]), 262144).decode("utf-8")
            active = "\n".join(line for line in script.splitlines()
                               if not line.lstrip().startswith("#"))
            report["startup"] = {
                "result": "STARTUP_TEXT_HINTS_NOT_EXECUTION_PROOF",
                "encoderModeAssignment": bool(re.search(r"\b(?:NUCLEUS|NEURPAC)_MODE=['\"]?encoder\b", active)),
                "decoderModeAssignment": bool(re.search(r"\b(?:NUCLEUS|NEURPAC)_MODE=['\"]?decoder\b", active)),
                "sdkReference": "nucleus-sdk" in active or "nucleus-field" in active,
            }
        except Exception:
            report["startup"] = {"result": "STARTUP_SCRIPT_UNREADABLE"}
    return report


def main():
    if platform.system() != "Darwin" or os.getuid() == 0:
        raise SystemExit("Run as the installation user on the physical Mac, without sudo.")
    print(json.dumps(collect_declared(pathlib.Path.home()), indent=2))


if __name__ == "__main__":
    main()
