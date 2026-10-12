#!/usr/bin/env python3
"""Read-only, bounded codec log classification. Never return raw log lines."""
import datetime
import json
import os
import pathlib
import platform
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


def main():
    if platform.system() != "Darwin" or os.getuid() == 0:
        raise SystemExit("Run as the installation user on the physical Mac, without sudo.")
    home = pathlib.Path.home()
    locations = {
        "hub-private-logs": home / "GuardianPosseHub/.nucleus/logs",
        "hub-legacy-logs": home / "GuardianPosseHub/logs",
        "user-library-logs": home / "Library/Logs/Guardian Posse",
    }
    results = []
    for location, directory in locations.items():
        if directory.is_symlink():
            results.append({"location": location, "result": "SKIPPED_LINKED_DIRECTORY"})
            continue
        for role in ("encoder", "decoder"):
            results.append({"location": location, **summarize(
                directory / ("nucleus-" + role + ".log"))})
    print(json.dumps({
        "scope": "read-only log clues; not a root-cause or live-feed verdict",
        "rawLogLinesReturned": False, "keychainAccess": "NOT_REQUESTED",
        "servicesRestarted": False, "filesWritten": False, "logs": results,
    }, indent=2))


if __name__ == "__main__":
    main()
