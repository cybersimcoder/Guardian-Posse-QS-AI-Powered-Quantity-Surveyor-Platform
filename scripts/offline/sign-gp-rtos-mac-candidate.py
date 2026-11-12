#!/usr/bin/env python3
"""Sign exact approved Mac archive bytes using the existing external release key."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

SPEC = importlib.util.spec_from_file_location(
    "mac_package", Path(__file__).with_name("package-gp-rtos-mac-candidate.py"))
validation = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(validation)
LIMIT = 50_000_000


def bounded_bytes(path):
    with path.open("rb") as stream:
        data = stream.read(LIMIT + 1)
    if not data or len(data) > LIMIT:
        raise ValueError("Archive outside the reviewed size limit")
    return data


def sign(archive, signature, private_key, trust_key, expected_key_id, expected_archive_sha256, openssl):
    archive, signature, private_key, trust_key, openssl = map(
        Path, [archive, signature, private_key, trust_key, openssl])
    for source in [archive, private_key, trust_key]:
        validation.require_private(source)
    validation.require_private(signature.parent, directory=True)
    if signature.exists() or signature.is_symlink():
        raise ValueError("Signature destination must be new")
    if not openssl.is_absolute() or openssl.resolve() != openssl or not openssl.is_file() or not os.access(openssl, os.X_OK):
        raise ValueError("An approved canonical absolute OpenSSL executable is required")
    if not all(re.fullmatch(r"[a-f0-9]{64}", value)
               for value in [expected_key_id, expected_archive_sha256]):
        raise ValueError("Independently approved publisher key ID and archive digest are required")
    data = bounded_bytes(archive)
    if hashlib.sha256(data).hexdigest() != expected_archive_sha256:
        raise ValueError("Archive changed from the approved package")

    def run(*args):
        return subprocess.run([str(openssl), *map(str, args)],
                              capture_output=True, check=True, timeout=30)

    public_der = run("pkey", "-pubin", "-in", trust_key, "-outform", "DER").stdout
    if not public_der or hashlib.sha256(public_der).hexdigest() != expected_key_id:
        raise ValueError("Publisher public key differs from independently pinned identity")
    public_type = run("pkey", "-pubin", "-in", trust_key, "-text_pub", "-noout").stdout
    type_lines = public_type.splitlines()
    if not type_lines or b"ED25519" not in type_lines[0].upper():
        raise ValueError("The dedicated GP_RTOS Ed25519 authority is required")
    derived = run("pkey", "-in", private_key, "-pubout", "-outform", "DER").stdout
    if derived != public_der:
        raise ValueError("Existing private key does not match approved release authority")
    with tempfile.TemporaryDirectory(prefix=".gp-rtos-sign-", dir=signature.parent) as work:
        payload, detached = Path(work) / "approved-archive", Path(work) / "archive.sig"
        payload.write_bytes(data)
        payload.chmod(0o600)
        run("pkeyutl", "-sign", "-rawin", "-inkey", private_key, "-in", payload, "-out", detached)
        if detached.stat().st_size != 64:
            raise ValueError("Unexpected Ed25519 signature length")
        detached.chmod(0o600)
        run("pkeyutl", "-verify", "-pubin", "-inkey", trust_key,
            "-rawin", "-in", payload, "-sigfile", detached)
        if payload.read_bytes() != data or bounded_bytes(archive) != data:
            raise ValueError("Archive changed during publisher signing")
        signature_hash = hashlib.sha256(detached.read_bytes()).hexdigest()
        with detached.open("r+b") as stream:
            os.fsync(stream.fileno())
        os.link(detached, signature)
    return {
        "schema": "gp.rtos.mac-publisher-signature.v1",
        "archiveSha256": expected_archive_sha256,
        "publisherKeyId": expected_key_id,
        "signatureSha256": signature_hash,
        "archivePublisherSignature": "CREATED_AND_VERIFIED",
        "nativeServiceAcceptance": "NOT_VERIFIED",
        "readiness": "NOT_READY",
        "activation": "NOT_PERFORMED",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for argument in ["archive", "signature", "private-key", "trust-key", "expected-key-id",
                     "expected-archive-sha256", "openssl"]:
        parser.add_argument("--" + argument, required=True)
    args = parser.parse_args()
    try:
        result = sign(args.archive, args.signature, args.private_key, args.trust_key,
                      args.expected_key_id, args.expected_archive_sha256, args.openssl)
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        # Keep credentials, private paths and OpenSSL diagnostic streams local.
        parser.exit(1, "Publisher signing stopped (" + type(error).__name__ +
                    "); no installation or acceptance implied.\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
