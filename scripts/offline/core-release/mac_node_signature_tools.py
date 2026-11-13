"""Bounded, verification-only use of the system codesign tool; never run Node."""
import os
from pathlib import Path
import re
import selectors
import signal
import stat
import subprocess
import time

MAX_OUTPUT = 64 * 1024
TOOL_TIMEOUT = 20
TOOL = Path("/usr/bin/codesign")


class ToolRefusal(Exception):
    pass


def check_tool():
    for item in (Path("/"), Path("/usr"), Path("/usr/bin"), TOOL):
        info = item.lstat()
        valid_type = stat.S_ISREG(info.st_mode) if item == TOOL else stat.S_ISDIR(info.st_mode)
        if not valid_type or info.st_uid != 0 or info.st_mode & 0o022:
            raise ToolRefusal("UNSAFE_SYSTEM_CODESIGN_PATH")
    if not info.st_mode & 0o111:
        raise ToolRefusal("SYSTEM_CODESIGN_NOT_EXECUTABLE")


def run_codesign(operation, target, stage):
    if operation not in ("display", "verify") or target != stage / "node":
        raise ToolRefusal("CODESIGN_OPERATION_OUTSIDE_SCOPE")
    args = ([str(TOOL), "--display", "--verbose=4", str(target)] if operation == "display"
            else [str(TOOL), "--verify", "--strict", "--verbose=2", str(target)])
    child = subprocess.Popen(
        args, cwd=str(stage), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT, start_new_session=True, close_fds=True,
        env={"PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LANG": "C", "LC_ALL": "C",
             "TMPDIR": str(stage)})
    output = bytearray()
    try:
        deadline = time.monotonic() + TOOL_TIMEOUT
        with selectors.DefaultSelector() as ready:
            ready.register(child.stdout, selectors.EVENT_READ)
            while ready.get_map():
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise ToolRefusal("CODESIGN_TIMEOUT")
                for key, _ in ready.select(min(remaining, 0.25)):
                    data = os.read(key.fd, 4096)
                    if not data:
                        ready.unregister(key.fileobj)
                    else:
                        output.extend(data)
                        if len(output) > MAX_OUTPUT:
                            raise ToolRefusal("CODESIGN_OUTPUT_BOUND")
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise ToolRefusal("CODESIGN_TIMEOUT")
            try:
                code = child.wait(timeout=remaining)
            except subprocess.TimeoutExpired:
                raise ToolRefusal("CODESIGN_TIMEOUT") from None
        return {"exitCode": code, "outputBytes": len(output),
                "text": output.decode("utf8", errors="replace")}
    finally:
        # Kill the private process group even if its leader already exited:
        # a child inheriting the output pipe must not defeat the deadline.
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        child.stdout.close()
        try:
            child.wait(timeout=3)
        except subprocess.TimeoutExpired:
            raise ToolRefusal("CODESIGN_TERMINATION_UNCONFIRMED") from None


def signature_fields(text):
    result = {"authorities": [], "signatureKind": "NOT_ESTABLISHED"}
    for line in text.splitlines():
        if line == "Signature=adhoc":
            result["signatureKind"] = "AD_HOC"
        for prefix, key in (("Identifier=", "identifier"), ("TeamIdentifier=", "teamIdentifier"),
                            ("CDHash=", "cdHash"), ("Timestamp=", "timestampDisplay")):
            if line.startswith(prefix):
                value = line[len(prefix):]
                if len(value) <= 256 and re.fullmatch(r"[A-Za-z0-9_ .:+,@()/=-]+", value):
                    if key in result:
                        raise ToolRefusal("AMBIGUOUS_SIGNATURE_DISPLAY")
                    result[key] = value
        if line.startswith("Authority="):
            value = line[len("Authority="):]
            if len(value) <= 256 and re.fullmatch(r"[A-Za-z0-9_ .:+,@()/=-]+", value):
                if len(result["authorities"]) >= 8:
                    raise ToolRefusal("SIGNATURE_AUTHORITY_BOUND")
                result["authorities"].append(value)
    if result["signatureKind"] != "AD_HOC" and result["authorities"]:
        result["signatureKind"] = "IDENTITY_BEARING_NOT_PUBLISHER_APPROVED"
    return result


def inspect_signature(target, stage):
    check_tool()
    shown = run_codesign("display", target, stage)
    result = signature_fields(shown["text"])
    result.update({"displayExitCode": shown["exitCode"], "displayOutputBytes": shown["outputBytes"],
                   "strictVerificationPassed": False, "expectedPublisherIdentityPinned": False,
                   "publisherApproved": False, "notarizationVerified": False})
    if shown["exitCode"] != 0:
        absent = any(line.endswith("code object is not signed at all")
                     for line in shown["text"].splitlines())
        result["signatureKind"] = "ABSENT" if absent else "NOT_ESTABLISHED"
        result["reason"] = "APPLE_SIGNATURE_ABSENT" if absent else "APPLE_SIGNATURE_DISPLAY_FAILED"
        return result
    verified = run_codesign("verify", target, stage)
    result.update({"verifyExitCode": verified["exitCode"],
                   "verifyOutputBytes": verified["outputBytes"],
                   "strictVerificationPassed": verified["exitCode"] == 0})
    if verified["exitCode"] != 0:
        result["reason"] = "APPLE_SIGNATURE_STRICT_VERIFICATION_FAILED"
    return result
