#!/usr/bin/env python3
"""Synthetic-only GP pairing. Run on Zo, never on an air-gapped Hub."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import ssl
import stat
import urllib.error
import urllib.request

CLOUD = "https://kojieai.com"
SCOPE = "zo:synthetic-connection-check:read"
UUID = r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def request(path, body=None, token=None):
    headers = {"Accept": "application/json", "Accept-Encoding": "identity"}
    if token:
        headers["Authorization"] = "Bearer " + token
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(CLOUD + path, data=data, headers=headers,
                                 method="POST" if body is not None else "GET")
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), NoRedirect(),
        urllib.request.HTTPSHandler(context=ssl.create_default_context()))
    try:
        response = opener.open(req, timeout=10)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        content = response.read(4097)
        if len(content) > 4096:
            raise ValueError("Response limit")
        value = json.loads(content)
        if not isinstance(value, dict):
            raise ValueError("Invalid response")
        return response.code, value


def private_directory(home):
    folder = home / ".gp-zo-connection"
    try:
        folder.mkdir(mode=0o700)
    except FileExistsError:
        pass
    st = folder.lstat()
    if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.getuid() or st.st_mode & 0o077:
        raise ValueError("Private state directory required")
    return folder


def start(home=None, http=request):
    # This secret is generated and retained on Zo. GP receives only its hash.
    secret = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode().rstrip("=")
    code, result = http("/api/governance-observer/zo-connections/start",
                        {"secretSha256": hashlib.sha256(secret.encode()).hexdigest()})
    identifier = result.get("id", "")
    expected_path = f"/guardianposse-grid/pi-fleet?zoConnection={identifier}"
    if code != 201 or not re.fullmatch(UUID, identifier) or result.get("verificationPath") != expected_path:
        raise ValueError("Pairing was not started")
    folder = private_directory(Path.home() if home is None else home)
    state = folder / f"pending-{identifier}.json"
    fd = os.open(state, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump({"schema": "gp.zo.private-pairing.v1", "cloudBase": CLOUD,
                   "connectionId": identifier, "secret": secret}, f)
        f.flush()
        os.fsync(f.fileno())
    return {"status": "PENDING_OWNER_APPROVAL", "connectionId": identifier,
            "verificationUrl": CLOUD + expected_path, "privateStateFile": str(state),
            "instruction": "Open verificationUrl yourself, sign in to GP, compare the request ID, and approve synthetic-only access. Then run --check with this state path. Never display, upload, or paste the private state contents.",
            "liveEvidenceAccess": False, "airGapConnected": False}


def check(filename, http=request):
    fd = os.open(filename, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, "rb") as f:
        st = os.fstat(f.fileno())
        if not stat.S_ISREG(st.st_mode) or st.st_uid != os.getuid() or st.st_mode & 0o077 or st.st_size > 2048:
            raise ValueError("Private state file required")
        raw = f.read(2049)
        if len(raw) > 2048:
            raise ValueError("State limit")
        value = json.loads(raw)
    if not isinstance(value, dict) or set(value) != {"schema", "cloudBase", "connectionId", "secret"}:
        raise ValueError("Invalid state")
    if value["schema"] != "gp.zo.private-pairing.v1" or value["cloudBase"] != CLOUD:
        raise ValueError("Invalid state binding")
    if not isinstance(value["connectionId"], str) or not re.fullmatch(UUID, value["connectionId"]):
        raise ValueError("Invalid identifier")
    if not isinstance(value["secret"], str) or not re.fullmatch(r"[A-Za-z0-9_-]{43}", value["secret"]):
        raise ValueError("Invalid secret")
    token = f"gpzc_{value['connectionId']}.{value['secret']}"
    code, result = http("/api/governance-observer/zo-connection-check", token=token)
    if code == 401:
        return {"status": "EXPIRED_REVOKED_OR_INVALID", "liveEvidenceAccess": False}
    status = "PENDING_APPROVAL" if code == 202 else "AUTHENTICATED_SYNTHETIC_READ"
    if code not in (200, 202) or result.get("status") != status or result.get("scope") != SCOPE:
        raise ValueError("Unexpected check response")
    if result.get("schema") != "gp.zo.synthetic-connection-check.v1" or result.get("connectionId") != value["connectionId"]:
        raise ValueError("Wrong connection")
    for key in ("liveEvidenceAccess", "providerIdentityVerified", "airGapConnected", "productionReady"):
        if result.get(key) is not False:
            raise ValueError("Unexpected authority claim")
    # Never print raw replies, headers, secrets, or the private state.
    return {"connectionId": value["connectionId"], "status": status, "scope": SCOPE,
            "liveEvidenceAccess": False, "providerIdentityVerified": False,
            "airGapConnected": False, "productionReady": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--start", action="store_true")
    group.add_argument("--check", metavar="PRIVATE_STATE_FILE")
    args = parser.parse_args()
    try:
        result = start() if args.start else check(args.check)
        print(json.dumps(result, indent=2))
        if result["status"] == "EXPIRED_REVOKED_OR_INVALID":
            raise SystemExit(1)
    except (OSError, ValueError, TypeError, KeyError, urllib.error.URLError):
        print(json.dumps({"status": "PAIRING_FAILED", "detail": "No credential displayed. Check the published feature, TLS, connectivity, and private file permissions. Do not print the state file."}))
        raise SystemExit(1)
