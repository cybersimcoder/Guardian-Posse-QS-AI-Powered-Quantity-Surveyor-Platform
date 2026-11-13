"""WI-SIGN-23: one approved disposable Installer signing invocation; never install."""
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import selectors
import signal
import stat
import subprocess
import time

import mac_release_signatures as signatures

TEAM = "4QUDTVQXHN"
CERTIFICATE_SHA1 = "7b1a181172098cf6bdb821ce1015d9a35a77d657"
CERTIFICATE_SHA256 = "27dc817940d33c719c09ad70238e6f7c0fe2502814222b661dcb9d8673a8a0e9"
FOLDER = "GuardianPosse-Installer-signing-probe"
IDENTIFIER = "com.guardianposse.installer-signing-probe"
INSTALL_LOCATION = "/private/tmp/GuardianPosse-Installer-Probe-DO-NOT-INSTALL"
TEXT = b"DISPOSABLE GUARDIAN POSSE INSTALLER SIGNING PROBE. NEVER INSTALL THIS PACKAGE.\n"
TOOLS = ("/usr/bin/pkgbuild", "/usr/bin/productbuild", "/usr/bin/productsign", "/usr/sbin/pkgutil")


class Refusal(Exception):
    pass


class NativeFailure(Refusal):
    def __init__(self, tool, code, output, log_name):
        super().__init__("PROBE_NATIVE_TOOL_REJECTED_OPERATION")
        text = output.decode("utf8", errors="replace").lower()
        category = "UNCLASSIFIED_NATIVE_TOOL_REJECTION"
        for tokens, label in (
                (("could not find appropriate signing identity", "no identity found"),
                 "PINNED_IDENTITY_UNAVAILABLE_MESSAGE"),
                (("user interaction is not allowed", "errsecinternalcomponent", "cancel"),
                 "KEY_USE_OR_INTERACTION_FAILURE_MESSAGE"),
                (("timestamp",), "TIMESTAMP_FAILURE_MESSAGE"),
                (("permission denied", "operation not permitted"), "FILESYSTEM_PERMISSION_MESSAGE"),
                (("unknown option", "unrecognized option", "usage:"), "ARGUMENT_OR_USAGE_MESSAGE")):
            if any(token in text for token in tokens):
                category = label
                break
        self.diagnostics = {"tool": Path(tool).name, "exitCode": code,
                            "messageCategory": category, "privateToolLog": log_name,
                            "categoryScope": "message classification, not a verified root cause"}


def require(value, reason):
    if not value:
        raise Refusal(reason)


def root_path():
    return Path.home() / FOLDER


def check_environment():
    for leaf in (Path.home(), *(Path(tool) for tool in TOOLS)):
        for item in reversed((leaf, *leaf.parents)):
            info = item.lstat()
            executable = str(leaf) in TOOLS and item == leaf
            kind = stat.S_ISREG(info.st_mode) if executable else stat.S_ISDIR(info.st_mode)
            expected_owner = 0 if str(leaf) in TOOLS else None
            require(kind and not info.st_mode & 0o022 and
                    info.st_uid in ((0,) if expected_owner == 0 else (0, os.getuid())),
                    "UNSAFE_HOME_OR_SYSTEM_PACKAGING_TOOL")
            if executable:
                require(info.st_mode & 0o111 and not info.st_mode & 0o6000,
                        "UNSAFE_PACKAGING_TOOL_EXECUTION_MODE")
    require(Path.home().stat().st_uid == os.getuid(), "OWNED_NORMAL_USER_HOME_REQUIRED")


def commands(root):
    return (
        [TOOLS[0], "--root", str(root / "payload"), "--identifier", IDENTIFIER,
         "--version", "0.0.0", "--install-location", INSTALL_LOCATION, "--ownership", "preserve",
         str(root / "DO-NOT-INSTALL-component.pkg")],
        [TOOLS[1], "--package", str(root / "DO-NOT-INSTALL-component.pkg"),
         str(root / "DO-NOT-INSTALL-unsigned.pkg")],
        [TOOLS[2], "--sign", CERTIFICATE_SHA1, "--timestamp",
         str(root / "DO-NOT-INSTALL-unsigned.pkg"), str(root / "DO-NOT-INSTALL-signed.pkg")],
        [TOOLS[3], "--check-signature", str(root / "DO-NOT-INSTALL-signed.pkg")],
    )


def write_new(path, data):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "wb") as stream:
        stream.write(data)


def validate_work(root):
    require(root == root_path(), "ONLY_FIXED_APPROVED_PROBE_DIRECTORY_ALLOWED")
    info = root.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == os.getuid() and
            stat.S_IMODE(info.st_mode) == 0o700, "UNSAFE_PROBE_DIRECTORY")
    payload = root / "payload"
    info = payload.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == os.getuid() and
            stat.S_IMODE(info.st_mode) == 0o700, "UNSAFE_PROBE_PAYLOAD_DIRECTORY")
    require({p.name for p in payload.iterdir()} == {"NEVER-INSTALL.txt"},
            "PROBE_MUST_CONTAIN_ONLY_TEST_TEXT")
    content = payload / "NEVER-INSTALL.txt"
    info = content.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid() and
            info.st_nlink == 1 and stat.S_IMODE(info.st_mode) == 0o600,
            "PROBE_TEXT_MUST_BE_OWNED_NONEXECUTABLE_PRIVATE_REGULAR_FILE")
    require(signatures.file_hash(content, 4096) == hashlib.sha256(TEXT).hexdigest(),
            "PROBE_PAYLOAD_TEXT_CHANGED")


def native(args, timeout=None):
    root = root_path()
    approved = commands(root)
    require(args in approved, "PROBE_OPERATION_OUTSIDE_APPROVED_SCOPE")
    validate_work(root)
    index = approved.index(args)
    if index < 3:
        require(not os.path.lexists(args[-1]), "PROBE_OUTPUT_ALREADY_EXISTS_NO_OVERWRITE")
    if index > 0:
        source = root / ("DO-NOT-INSTALL-component.pkg" if index == 1 else
                         "DO-NOT-INSTALL-unsigned.pkg" if index == 2 else "DO-NOT-INSTALL-signed.pkg")
        signatures.file_hash(source, 32 * 1024**2)
    limit = 180 if index == 2 else 60
    require(timeout is None or isinstance(timeout, (int, float)) and 0 < timeout <= limit,
            "PROBE_TIMEOUT_BOUND")
    child = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, start_new_session=True, close_fds=True,
                             env={"PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LC_ALL": "C"})
    output, deadline = bytearray(), time.monotonic() + (limit if timeout is None else timeout)
    try:
        with selectors.DefaultSelector() as ready:
            ready.register(child.stdout, selectors.EVENT_READ)
            while ready.get_map():
                remaining = deadline - time.monotonic()
                require(remaining > 0, "PROBE_NATIVE_TOOL_TIMEOUT")
                for key, _ in ready.select(min(remaining, 0.25)):
                    block = os.read(key.fd, 4096)
                    if not block:
                        ready.unregister(key.fileobj)
                    else:
                        output.extend(block)
                        require(len(output) <= 256 * 1024, "PROBE_NATIVE_TOOL_OUTPUT_BOUND")
            remaining = deadline - time.monotonic()
            require(remaining > 0, "PROBE_NATIVE_TOOL_TIMEOUT")
            try:
                code = child.wait(timeout=remaining)
            except subprocess.TimeoutExpired:
                raise Refusal("PROBE_NATIVE_TOOL_TIMEOUT") from None
            log_name = "tool-" + str(index + 1) + ".log"
            write_new(root / log_name, bytes(output))
            if code != 0:
                raise NativeFailure(args[0], code, output, log_name)
        return output.decode("utf8", errors="strict")
    finally:
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        child.stdout.close()
        child.wait(timeout=3)


def execute(pin, approve=False, run=None, check=None):
    result = {
        "schema": "gp.mac-hub.installer-signing-probe.v1", "status": "STOPPED_INSTALLER_SIGNING_PROBE",
        "phase": "APPROVAL_AND_HOST", "reviewProcedurePayloadSha256": pin,
        "observedAtUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "observationTimeScope": "LOCAL_OS_CLOCK_NOT_ATTESTED",
        "approvedTeamId": TEAM, "approvedInstallerCertificateSha256": CERTIFICATE_SHA256,
        "probeFolder": "~/" + FOLDER, "probeFolderCreated": False,
        "signingAttempted": False, "productsignInvocationAttempts": 0, "signingToolSucceeded": False,
        "privateKeyMayHaveBeenUsed": False, "timestampServiceMayHaveBeenContacted": False,
        "signatureAndTimestampVerified": False, "packageInstalled": False, "packageOpened": False,
        "appExecuted": False, "nodeExecuted": False, "stageRead": False,
        "keysCreated": False, "privateKeyExported": False, "keychainUnlocked": False,
        "trustSettingsChanged": False, "notarizationSubmitted": False,
        "applicationIdentityChanged": False, "baselineRepeated": False, "servicesChanged": False,
        "restartPerformed": False, "releaseReady": False, "receiptWritten": False,
        "limitations": ["one productsign invocation; no automatic retries or folder replacement",
                       "disposable test product archive, never customer release media",
                       "timestamp operation may contact Apple; OS trust services may also use network",
                       "unsigned local report, not hardware attestation or production acceptance"],
    }
    run, check = run or native, check or check_environment
    root = None
    try:
        require(approve is True, "EXPLICIT_SINGLE_PROBE_SIGNING_APPROVAL_REQUIRED")
        require(platform.system() == "Darwin" and platform.machine() == "arm64" and
                os.getuid() != 0 and os.geteuid() == os.getuid(),
                "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
        require(isinstance(pin, str) and re.fullmatch(r"[a-f0-9]{64}", pin), "INVALID_PROBE_PAYLOAD_PIN")
        result["phase"] = "NATIVE_TOOL_AND_HOME_CHECK"
        check()
        candidate = root_path()
        result["phase"] = "CLAIM_FRESH_SINGLE_ATTEMPT_FOLDER"
        try:
            candidate.mkdir(mode=0o700, exist_ok=False)
        except FileExistsError:
            raise Refusal("PROBE_FOLDER_ALREADY_EXISTS_DO_NOT_RETRY_OR_DELETE") from None
        root = candidate
        result["probeFolderCreated"] = True
        (root / "payload").mkdir(mode=0o700)
        write_new(root / "payload/NEVER-INSTALL.txt", TEXT)
        steps = commands(root)
        result["phase"] = "BUILD_DISPOSABLE_COMPONENT"
        run(steps[0])
        component_hash = signatures.file_hash(root / "DO-NOT-INSTALL-component.pkg", 32 * 1024**2)
        result["phase"] = "ASSEMBLE_DISPOSABLE_PRODUCT_ARCHIVE"
        run(steps[1])
        require(signatures.file_hash(root / "DO-NOT-INSTALL-component.pkg", 32 * 1024**2) ==
                component_hash, "COMPONENT_CHANGED_DURING_PRODUCT_BUILD")
        unsigned = root / "DO-NOT-INSTALL-unsigned.pkg"
        unsigned_hash = signatures.file_hash(unsigned, 32 * 1024**2)
        validate_work(root)
        result["phase"] = "ONE_INSTALLER_SIGNING_AND_TIMESTAMP_ATTEMPT"
        write_new(root / "signing-attempt.claim", json.dumps({
            "certificateSha256": CERTIFICATE_SHA256, "unsignedPackageSha256": unsigned_hash,
            "payloadSha256": pin}).encode())
        result.update(signingAttempted=True, productsignInvocationAttempts=1,
                      privateKeyMayHaveBeenUsed=True, timestampServiceMayHaveBeenContacted=True)
        run(steps[2])
        result["signingToolSucceeded"] = True
        signed = root / "DO-NOT-INSTALL-signed.pkg"
        signed_hash = signatures.file_hash(signed, 32 * 1024**2)
        require(signatures.file_hash(unsigned, 32 * 1024**2) == unsigned_hash,
                "UNSIGNED_INPUT_CHANGED_DURING_SIGNING")
        result["phase"] = "VERIFY_EXACT_INSTALLER_AND_TRUSTED_TIMESTAMP"
        display = run(steps[3])
        result["signatureValidation"] = signatures.validate_installer_identity_display(
            display, TEAM, CERTIFICATE_SHA256)
        require(signatures.file_hash(signed, 32 * 1024**2) == signed_hash,
                "SIGNED_PACKAGE_CHANGED_DURING_VERIFICATION")
        validate_work(root)
        result.update(status="DISPOSABLE_INSTALLER_SIGNING_TIMESTAMP_VERIFIED_NOT_RELEASE_ACCEPTED",
                      phase="PROBE_FINISHED", signatureAndTimestampVerified=True,
                      unsignedPackageSha256=unsigned_hash, signedPackageSha256=signed_hash)
    except BaseException as error:
        if isinstance(error, Refusal):
            result["reason"] = str(error)
            if isinstance(error, NativeFailure):
                result["nativeDiagnostics"] = error.diagnostics
        elif isinstance(error, ValueError) and result["phase"] == "VERIFY_EXACT_INSTALLER_AND_TRUSTED_TIMESTAMP":
            result["reason"] = "INSTALLER_SIGNATURE_OR_TIMESTAMP_VERIFICATION_FAILED"
            result["verificationReason"] = str(error)[:160]
        else:
            result["reason"] = "PROBE_INTERRUPTED" if isinstance(error, KeyboardInterrupt) else "PROBE_STEP_FAILED"
    if root is not None:
        try:
            result["receiptWritten"] = True
            write_new(root / "probe-report.json", (json.dumps(result, indent=2) + "\n").encode())
        except BaseException:
            result["receiptWritten"] = False
            result["receiptWriteFailure"] = "RETAIN_PROBE_NO_AUTOMATIC_RETRY"
            if result["signatureAndTimestampVerified"]:
                result["status"] = "STOPPED_VERIFIED_PROBE_RECEIPT_WRITE_FAILED"
    return result


if __name__ == "__main__":
    raise SystemExit("STOP: use the approved single-attempt Installer signing probe handoff")
