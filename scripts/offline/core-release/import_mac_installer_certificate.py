"""WI-SIGN-22: exact approved public Installer import, never signing or repair."""
import hashlib
import os
from pathlib import Path
import platform
import selectors
import signal
import stat
import subprocess
import tempfile
import time

import inspect_mac_public_signers as public

TEAM = "4QUDTVQXHN"
CERTIFICATE_SHA256 = "27dc817940d33c719c09ad70238e6f7c0fe2502814222b661dcb9d8673a8a0e9"
CERTIFICATE_SHA1 = "7b1a181172098cf6bdb821ce1015d9a35a77d657"
CERTIFICATE_SIZE = 1481
PICKER = ('return POSIX path of (choose file with prompt '
          '"Choose the approved Developer ID Installer .cer, NOT the certificate signing request")')
require = public.require


def check_tools():
    public.check_tools()
    leaf = Path("/usr/bin/osascript")
    info = leaf.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and
            not info.st_mode & 0o6022 and info.st_mode & 0o111,
            "UNSAFE_SYSTEM_FILE_PICKER")


def login_keychain():
    target = Path.home() / "Library/Keychains/login.keychain-db"
    for item in reversed((target, *target.parents)):
        info = item.lstat()
        expected = stat.S_ISREG(info.st_mode) if item == target else stat.S_ISDIR(info.st_mode)
        require(expected and info.st_uid in (0, os.getuid()) and not info.st_mode & 0o022,
                "UNSAFE_EXISTING_LOGIN_KEYCHAIN_PATH")
        if item == target:
            require(info.st_uid == os.getuid() and info.st_nlink == 1,
                    "EXISTING_USER_LOGIN_KEYCHAIN_REQUIRED")
    return target


def approved_bytes(chosen):
    chosen = Path(chosen)
    require(chosen.is_absolute() and chosen.suffix.lower() == ".cer",
            "SELECT_INSTALLER_CER_NOT_CSR")
    before = chosen.lstat()
    require(stat.S_ISREG(before.st_mode) and before.st_nlink == 1 and
            before.st_uid == os.getuid() and not before.st_mode & 0o022 and
            before.st_size == CERTIFICATE_SIZE, "SELECTED_PUBLIC_CERTIFICATE_METADATA_REFUSED")
    fd = os.open(chosen, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        opened = os.fstat(stream.fileno())
        require((opened.st_dev, opened.st_ino) == (before.st_dev, before.st_ino),
                "SELECTED_CERTIFICATE_CHANGED")
        raw = stream.read(CERTIFICATE_SIZE + 1)
        after = os.fstat(stream.fileno())
    require(len(raw) == CERTIFICATE_SIZE and
            hashlib.sha256(raw).hexdigest() == CERTIFICATE_SHA256,
            "NOT_THE_APPROVED_INSTALLER_CERTIFICATE")
    for info in (after, chosen.lstat()):
        require((info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns) ==
                (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns, before.st_ctime_ns),
                "SELECTED_CERTIFICATE_CHANGED")
    return raw


def approved_der(raw):
    require(isinstance(raw, bytes) and len(raw) == CERTIFICATE_SIZE and
            hashlib.sha256(raw).hexdigest() == CERTIFICATE_SHA256,
            "NOT_THE_APPROVED_EMBEDDED_INSTALLER_CERTIFICATE")
    return raw


def native(args, timeout=None):
    picker = args == ["/usr/bin/osascript", "-e", PICKER]
    importing = len(args) == 5 and args[:3] == ["/usr/bin/security", "add-certificates", "-k"]
    require(picker or importing, "INSTALLER_IMPORT_OPERATION_OUTSIDE_SCOPE")
    limit = 120 if picker else 20
    require(timeout is None or isinstance(timeout, (int, float)) and 0 < timeout <= limit,
            "INSTALLER_IMPORT_TIMEOUT_BOUND")
    if importing:
        require(Path(args[3]) == login_keychain(), "ONLY_EXISTING_LOGIN_KEYCHAIN_ALLOWED")
        staged = Path(args[4])
        parent = staged.parent.lstat()
        require(staged.parent.name.startswith("gp-installer-public-") and
                stat.S_ISDIR(parent.st_mode) and parent.st_uid == os.getuid() and
                stat.S_IMODE(parent.st_mode) == 0o700, "PRIVATE_PUBLIC_CERTIFICATE_STAGE_REQUIRED")
        approved_bytes(staged)
    child = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, start_new_session=True, close_fds=True,
                             env={"PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LC_ALL": "C"})
    data, deadline = bytearray(), time.monotonic() + (limit if timeout is None else timeout)
    try:
        with selectors.DefaultSelector() as ready:
            ready.register(child.stdout, selectors.EVENT_READ)
            while ready.get_map():
                remaining = deadline - time.monotonic()
                require(remaining > 0, "INSTALLER_IMPORT_TOOL_TIMEOUT")
                for key, _ in ready.select(min(remaining, 0.25)):
                    block = os.read(key.fd, 4096)
                    if not block:
                        ready.unregister(key.fileobj)
                    else:
                        data.extend(block)
                        require(len(data) <= 64 * 1024, "INSTALLER_IMPORT_TOOL_OUTPUT_BOUND")
            remaining = deadline - time.monotonic()
            require(remaining > 0, "INSTALLER_IMPORT_TOOL_TIMEOUT")
            try:
                require(child.wait(timeout=remaining) == 0,
                        "PUBLIC_FILE_SELECTION_CANCELLED_OR_FAILED" if picker else "PUBLIC_IMPORT_TOOL_FAILED")
            except subprocess.TimeoutExpired:
                raise public.Refusal("INSTALLER_IMPORT_TOOL_TIMEOUT") from None
        return data.decode("utf8", errors="strict")
    finally:
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        child.stdout.close()
        child.wait(timeout=3)


def matching(report):
    matches = [item for item in report.get("installerCandidates", [])
               if item.get("teamId") == TEAM and
               item.get("certificateSha256") == CERTIFICATE_SHA256 and
               item.get("certificateSha1") == CERTIFICATE_SHA1]
    require(len(matches) <= 1, "AMBIGUOUS_APPROVED_INSTALLER_OBSERVATION")
    return matches[0] if matches else None


def execute(pin, run=None, observe=None, check=None, certificate_der=None):
    result = {
        "schema": "gp.mac-hub.approved-installer-public-import.v1",
        "status": "STOPPED_INSTALLER_PUBLIC_IMPORT", "phase": "HOST",
        "observedAtUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "observationTimeScope": "LOCAL_OS_CLOCK_NOT_ATTESTED",
        "reviewProcedurePayloadSha256": pin, "approvedTeamId": TEAM,
        "certificateSource": "EMBEDDED_APPROVED_PUBLIC_DER" if certificate_der is not None else "FILE_PICKER",
        "approvedInstallerCertificateSha256": CERTIFICATE_SHA256,
        "importAttempted": False, "importToolSucceeded": False,
        "importOutcome": "NOT_ATTEMPTED", "temporaryApprovedPublicCopyWritten": False,
        "keychainPublicMetadataRead": False, "publicIdentityReport": None,
        "signingPerformed": False, "privateKeyExported": False, "privateKeyImported": False,
        "keysCreated": False, "keychainUnlocked": False, "trustSettingsChanged": False,
        "stageRead": False, "nodeExecuted": False, "baselineRepeated": False,
        "servicesChanged": False, "restartPerformed": False, "releaseReady": False,
        "limitations": ["unsigned operator-run report, not host attestation",
                       "Installer basic-policy listing is not a signing-capability test",
                       "no direct network request; OS trust services may use caches/network",
                       ("only embedded approved public bytes and existing Keychain path metadata are used"
                        if certificate_der is not None else
                        "only the selected public file and existing Keychain path metadata are read"),
                       "approved public import is a Keychain write, not a read-only operation"],
    }
    run, observe = run or native, observe or public.collect
    check = check or (public.check_tools if certificate_der is not None else check_tools)
    try:
        require(platform.system() == "Darwin" and platform.machine() == "arm64" and
                os.getuid() != 0 and os.geteuid() == os.getuid(),
                "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
        require(isinstance(pin, str) and len(pin) == 64 and all(c in "0123456789abcdef" for c in pin),
                "INVALID_IMPORT_HANDOFF_PIN")
        if certificate_der is not None:
            result["phase"] = "APPROVED_EMBEDDED_CERTIFICATE_BYTES"
            approved_der(certificate_der)
        result["phase"] = "TOOLS_AND_EXISTING_LOGIN_KEYCHAIN"
        check()
        target = login_keychain()
        result["phase"] = "PRE_IMPORT_PUBLIC_METADATA"
        before = observe(pin)
        result["publicIdentityReport"] = before
        result["keychainPublicMetadataRead"] = before.get("keychainPublicMetadataRead", False)
        require(before.get("status") == "PUBLIC_SIGNER_METADATA_OBSERVED_NOT_APPROVED",
                "PRE_IMPORT_PUBLIC_INSPECTION_FAILED")
        existing = matching(before)
        if existing:
            result["importOutcome"] = "ALREADY_PRESENT_NO_IMPORT"
            result["status"] = ("APPROVED_CERTIFICATE_ALREADY_PRESENT_IDENTITY_LISTED_NOT_SIGNING_TESTED"
                                if existing.get("validIdentityListed") else
                                "STOPPED_CERTIFICATE_PRESENT_BUT_NO_VALID_IDENTITY")
            result["phase"] = "OBSERVATION_FINISHED"
            return result
        if certificate_der is None:
            result["phase"] = "CHOOSE_APPROVED_INSTALLER_CER_NOT_CSR"
            selected = run(["/usr/bin/osascript", "-e", PICKER]).removesuffix("\n")
            require(selected and "\n" not in selected and "\r" not in selected and "\0" not in selected,
                    "PUBLIC_CERTIFICATE_SELECTION_REFUSED")
            raw = approved_bytes(Path(selected))
        else:
            raw = approved_der(certificate_der)
        result["phase"] = "IMPORT_EXACT_APPROVED_PUBLIC_CERTIFICATE"
        with tempfile.TemporaryDirectory(prefix="gp-installer-public-") as work:
            os.chmod(work, 0o700)
            copy = Path(work) / "approved-installer.cer"
            fd = os.open(copy, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
            with os.fdopen(fd, "wb") as stream:
                stream.write(raw)
            result["temporaryApprovedPublicCopyWritten"] = True
            result["importOutcome"] = "UNKNOWN_AFTER_IMPORT_ATTEMPT"
            result["importAttempted"] = True
            run(["/usr/bin/security", "add-certificates", "-k", str(target), str(copy)])
            result["importToolSucceeded"] = True
            result["importOutcome"] = "PUBLIC_CERTIFICATE_ADD_COMMAND_SUCCEEDED"
        result["phase"] = "POST_IMPORT_PUBLIC_METADATA"
        after = observe(pin)
        result["publicIdentityReport"] = after
        result["keychainPublicMetadataRead"] = after.get("keychainPublicMetadataRead", False)
        require(after.get("status") == "PUBLIC_SIGNER_METADATA_OBSERVED_NOT_APPROVED",
                "POST_IMPORT_PUBLIC_INSPECTION_FAILED")
        found = matching(after)
        require(found is not None, "APPROVED_CERTIFICATE_NOT_OBSERVED_AFTER_IMPORT")
        result["status"] = ("PUBLIC_CERTIFICATE_IMPORTED_IDENTITY_LISTED_NOT_SIGNING_TESTED"
                            if found.get("validIdentityListed") else
                            "STOPPED_PUBLIC_CERTIFICATE_IMPORTED_BUT_NO_VALID_IDENTITY")
        result["phase"] = "OBSERVATION_FINISHED"
    except Exception as error:
        result["reason"] = str(error) if isinstance(error, public.Refusal) else "PUBLIC_INSTALLER_IMPORT_FAILED"
    return result


if __name__ == "__main__":
    raise SystemExit("STOP: use the approved one-phase Installer import handoff; no operations performed")
