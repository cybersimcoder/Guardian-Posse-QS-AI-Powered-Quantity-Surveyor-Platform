"""WI-SIGN-20: existing public Apple certificate metadata only; no key use."""
import base64
import hashlib
import os
from pathlib import Path
import platform
import re
import selectors
import signal
import stat
import subprocess
import sys
import time

COMMANDS = {
    "application-identities": ["/usr/bin/security", "find-identity", "-v", "-p", "codesigning"],
    "installer-identities": ["/usr/bin/security", "find-identity", "-v", "-p", "basic"],
    "application-certificates": ["/usr/bin/security", "find-certificate", "-a", "-c",
                                 "Developer ID Application", "-p"],
    "installer-certificates": ["/usr/bin/security", "find-certificate", "-a", "-c",
                               "Developer ID Installer", "-p"],
    "certificate-fields": ["/usr/bin/openssl", "x509", "-noout", "-subject", "-enddate",
                            "-nameopt", "RFC2253"],
}
MAX_OUTPUT = 256 * 1024
MAX_CERTIFICATES = 12


class Refusal(Exception):
    pass


def require(value, reason):
    if not value:
        raise Refusal(reason)


def check_tools():
    for leaf in (Path("/usr/bin/security"), Path("/usr/bin/openssl")):
        for item in reversed((leaf, *leaf.parents)):
            info = item.lstat()
            correct = stat.S_ISREG(info.st_mode) if item == leaf else stat.S_ISDIR(info.st_mode)
            require(correct and info.st_uid == 0 and not info.st_mode & 0o022,
                    "UNSAFE_SYSTEM_PUBLIC_METADATA_TOOL")
        require(info.st_mode & 0o111 and not info.st_mode & 0o6000,
                "UNSAFE_SYSTEM_PUBLIC_METADATA_TOOL_EXECUTION_MODE")


def run_public_tool(operation, pem=None, timeout=15):
    require(operation in COMMANDS, "PUBLIC_METADATA_OPERATION_OUTSIDE_SCOPE")
    require(isinstance(timeout, (int, float)) and 0 < timeout <= 15, "PUBLIC_METADATA_TIMEOUT_BOUND")
    if operation == "certificate-fields":
        require(isinstance(pem, bytes) and 0 < len(pem) <= 16 * 1024,
                "PUBLIC_CERTIFICATE_INPUT_BOUND")
    else:
        require(pem is None, "UNEXPECTED_PUBLIC_METADATA_INPUT")
    child = subprocess.Popen(
        COMMANDS[operation], stdin=subprocess.PIPE if pem else subprocess.DEVNULL,
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True, close_fds=True,
        env={"PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LC_ALL": "C"})
    output, offset, deadline = bytearray(), 0, time.monotonic() + timeout
    try:
        with selectors.DefaultSelector() as ready:
            ready.register(child.stdout, selectors.EVENT_READ, "out")
            if pem:
                os.set_blocking(child.stdin.fileno(), False)
                ready.register(child.stdin, selectors.EVENT_WRITE, "in")
            while ready.get_map():
                remaining = deadline - time.monotonic()
                require(remaining > 0, "PUBLIC_METADATA_TOOL_TIMEOUT")
                for key, _ in ready.select(min(remaining, 0.25)):
                    if key.data == "in":
                        try:
                            written = os.write(key.fd, pem[offset:offset + 4096])
                        except BlockingIOError:
                            continue
                        offset += written
                        if offset == len(pem):
                            ready.unregister(key.fileobj)
                            child.stdin.close()
                    else:
                        block = os.read(key.fd, 4096)
                        if not block:
                            ready.unregister(key.fileobj)
                        else:
                            output.extend(block)
                            require(len(output) <= MAX_OUTPUT, "PUBLIC_METADATA_OUTPUT_BOUND")
            remaining = deadline - time.monotonic()
            require(remaining > 0, "PUBLIC_METADATA_TOOL_TIMEOUT")
            try:
                code = child.wait(timeout=remaining)
            except subprocess.TimeoutExpired:
                raise Refusal("PUBLIC_METADATA_TOOL_TIMEOUT") from None
        return {"exitCode": code, "text": output.decode("utf8", errors="strict")}
    finally:
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        if pem and not child.stdin.closed:
            child.stdin.close()
        child.stdout.close()
        child.wait(timeout=3)


def identity_rows(text, role):
    result = {}
    pattern = (r'^\s*\d+\)\s+([a-fA-F0-9]{40})\s+"Developer ID ' + role +
               r': [^\r\n"]+\(([A-Z0-9]{10})\)"\s*$')
    for line in text.splitlines():
        match = re.fullmatch(pattern, line)
        if match:
            fingerprint = match[1].lower()
            if fingerprint in result:
                require(result[fingerprint] == match[2], "CONFLICTING_PUBLIC_IDENTITY")
                continue
            require(len(result) < MAX_CERTIFICATES, "PUBLIC_IDENTITY_COUNT_BOUND")
            result[fingerprint] = match[2]
    return result


def public_certificates(text):
    pattern = re.compile(r"-----BEGIN CERTIFICATE-----\s*([A-Za-z0-9+/=\s]+?)"
                         r"\s*-----END CERTIFICATE-----")
    matches = list(pattern.finditer(text))
    require(len(matches) <= 2 * MAX_CERTIFICATES, "PUBLIC_CERTIFICATE_COUNT_BOUND")
    require(not pattern.sub("", text).strip(), "UNEXPECTED_PUBLIC_CERTIFICATE_OUTPUT")
    values, seen = [], set()
    for match in matches:
        pem = (match[0] + "\n").encode("ascii")
        require(len(pem) <= 16 * 1024, "PUBLIC_CERTIFICATE_INPUT_BOUND")
        der = base64.b64decode(re.sub(r"\s", "", match[1]), validate=True)
        require(der and der[0] == 0x30, "INVALID_PUBLIC_CERTIFICATE_ENCODING")
        sha1 = hashlib.sha1(der, usedforsecurity=False).hexdigest()
        sha256 = hashlib.sha256(der).hexdigest()
        if sha256 in seen:
            continue
        require(len(values) < MAX_CERTIFICATES, "PUBLIC_CERTIFICATE_COUNT_BOUND")
        seen.add(sha256)
        values.append((pem, sha1, sha256))
    return values


def certificate_fields(text, role):
    subjects = re.findall(r"^subject=\s*(.+)$", text, re.M)
    expires = re.findall(r"^notAfter=(.+)$", text, re.M)
    require(len(subjects) == len(expires) == 1, "UNSUPPORTED_PUBLIC_CERTIFICATE_FIELDS")
    parts, start, escaped = [], 0, False
    for index, char in enumerate(subjects[0]):
        if escaped:
            escaped = False
        elif char == "\\":
            escaped = True
        elif char == ",":
            parts.append(subjects[0][start:index])
            start = index + 1
    require(not escaped, "UNSUPPORTED_PUBLIC_CERTIFICATE_FIELDS")
    parts.append(subjects[0][start:])
    team = [part[3:] for part in parts if part.startswith("OU=")]
    names = [part[3:] for part in parts if part.startswith("CN=")]
    require(len(names) == 1, "CERTIFICATE_ROLE_OR_TEAM_UNESTABLISHED")
    named_team = re.findall(r"^Developer ID " + role + r":[^\r\n]*\(([A-Z0-9]{10})\)$", names[0])
    require(len(team) == 1 and team == named_team, "CERTIFICATE_ROLE_OR_TEAM_UNESTABLISHED")
    expiry = expires[0].strip()
    require(len(expiry) <= 64 and re.fullmatch(r"[A-Za-z0-9 :]+", expiry),
            "UNSUPPORTED_PUBLIC_CERTIFICATE_DATE")
    # Do not return a person's/organization's CN or any Keychain file paths.
    return team[0], expiry


def collect(payload_pin, run=None, check=None):
    report = {
        "schema": "gp.mac-hub.public-signing-identifiers.v1",
        "status": "STOPPED_PUBLIC_SIGNER_INSPECTION", "phase": "HOST",
        "reviewProcedurePayloadSha256": payload_pin,
        "pythonVersion": list(sys.version_info[:3]), "keychainPublicMetadataRead": False,
        "privateKeySigningPerformed": False, "privateKeyExported": False,
        "credentialsRequested": False, "keychainUnlocked": False, "keysCreated": False,
        "trustChanged": False, "filesWrittenByThisProcedure": False, "signingPerformed": False,
        "notarizationSubmitted": False, "nodeExecuted": False, "parserExecuted": False,
        "stageRead": False, "retainedBuildRead": False, "baselineRepeated": False,
        "servicesChanged": False, "restartPerformed": False, "rebootPerformed": False,
        "networkRequestedByThisProcedure": False, "signerApproved": False, "releaseReady": False,
        "applicationCandidates": [], "installerCandidates": [], "sameTeamPairs": [],
        "limitations": [
            "public Keychain observations are not independently approved GP signing authority",
            "identity enumeration does not test actual signing or private-key operability",
            "Installer basic-policy pairing does not verify Installer signing purpose",
            "no artifact signature, timestamp service or notarization access is tested",
            "no new keys, unlock, trust repair, application build or activation is performed",
            "trusted idle host assumed; OS Keychain bookkeeping is not a zero-write attestation",
        ],
    }
    run, check = run or run_public_tool, check or check_tools
    try:
        require(platform.system() == "Darwin" and platform.machine() == "arm64" and os.getuid() != 0,
                "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
        require(isinstance(payload_pin, str) and re.fullmatch(r"[a-f0-9]{64}", payload_pin),
                "INVALID_HANDOFF_PAYLOAD_PIN")
        report["phase"] = "SYSTEM_PUBLIC_METADATA_TOOLS"
        check()
        for role, prefix in (("Application", "application"), ("Installer", "installer")):
            report["phase"] = prefix.upper() + "_PUBLIC_IDENTIFIERS"
            identities = run(prefix + "-identities")
            require(identities["exitCode"] == 0, "PUBLIC_IDENTITY_ENUMERATION_FAILED")
            report["keychainPublicMetadataRead"] = True
            listed = identity_rows(identities["text"], role)
            certificates = run(prefix + "-certificates")
            # errSecItemNotFound is -25300, reported as shell exit 44. Preserve a
            # no-match observation, never reinterpret other tool failures as absence.
            if certificates["exitCode"] == 44:
                require(not listed, "LISTED_IDENTITY_CERTIFICATE_NOT_RETURNED")
                continue
            require(certificates["exitCode"] == 0, "PUBLIC_CERTIFICATE_LOOKUP_FAILED")
            candidates = report[prefix + "Candidates"]
            for pem, sha1, sha256 in public_certificates(certificates["text"]):
                fields = run("certificate-fields", pem)
                require(fields["exitCode"] == 0, "PUBLIC_CERTIFICATE_PARSE_FAILED")
                team, expiry = certificate_fields(fields["text"], role)
                if sha1 in listed:
                    require(listed[sha1] == team, "PUBLIC_IDENTITY_TEAM_CONFLICT")
                candidates.append({"role": role, "teamId": team, "certificateSha1": sha1,
                                   "certificateSha256": sha256, "notAfterDisplay": expiry,
                                   "validIdentityListed": listed.get(sha1) == team,
                                   "identityPolicy": "codesigning" if role == "Application" else "basic",
                                   "operatorApproved": False})
            require(set(listed).issubset({item["certificateSha1"] for item in candidates}),
                    "LISTED_IDENTITY_CERTIFICATE_NOT_RETURNED")
        for app in report["applicationCandidates"]:
            for installer in report["installerCandidates"]:
                if app["validIdentityListed"] and installer["validIdentityListed"] and app["teamId"] == installer["teamId"]:
                    report["sameTeamPairs"].append({
                        "teamId": app["teamId"], "applicationCertificateSha1": app["certificateSha1"],
                        "installerCertificateSha256": installer["certificateSha256"],
                        "operatorApproved": False})
        report["status"] = "PUBLIC_SIGNER_METADATA_OBSERVED_NOT_APPROVED"
        report["phase"] = "OBSERVATION_FINISHED"
    except Exception as error:
        report["reason"] = str(error) if isinstance(error, Refusal) else "PUBLIC_SIGNER_INSPECTION_FAILED"
    return report
