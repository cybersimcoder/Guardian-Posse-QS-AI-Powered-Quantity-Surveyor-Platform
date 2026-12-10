#!/usr/bin/env python3
"""Package two approved signed-candidate members; exclude private self-test evidence.

This does not validate the sibling build self-test or establish unsigned-to-signed
binary equivalence. Independent review must retain that evidence and the original
manifest. Never sign, install, activate, or upgrade NOT_READY here.
"""
import argparse
import hashlib
import io
import json
import os
import platform
import re
import stat
import subprocess
import tarfile
import tempfile
from pathlib import Path


def require_private(path, directory=False):
    if not path.is_absolute() or path.resolve() != path:
        raise ValueError("Use canonical absolute paths without symlinked ancestors")
    info = path.lstat()
    kind = stat.S_ISDIR(info.st_mode) if directory else stat.S_ISREG(info.st_mode)
    if not kind or stat.S_ISLNK(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise ValueError("Candidate and output parent must be private, regular and operator-owned")


def verify_mac_binary(binary, team):
    def run(*args):
        return subprocess.run(args, capture_output=True, text=True, check=True, timeout=30)

    if run("/usr/bin/lipo", "-archs", str(binary)).stdout.strip() != "arm64":
        raise ValueError("Candidate must be ARM64-only")
    run("/usr/bin/codesign", "--verify", "--strict", str(binary))
    metadata = run("/usr/bin/codesign", "-dvv", str(binary)).stderr.splitlines()
    if [row for row in metadata if row.startswith("TeamIdentifier=")] != ["TeamIdentifier=" + team]:
        raise ValueError("Apple Team ID differs from independently approved identity")
    if not any(row.startswith("Authority=Developer ID Application:") for row in metadata):
        raise ValueError("Developer ID Application authority is required")
    run("/usr/sbin/spctl", "--assess", "--type", "execute", str(binary))


def package(candidate, output, expected_commit, expected_signed_sha256, expected_team):
    if platform.system() != "Darwin" or platform.machine() != "arm64":
        raise ValueError("Package only on the authorized ARM64 Mac")
    if not re.fullmatch(r"[a-f0-9]{40}", expected_commit):
        raise ValueError("A full independently approved source commit is required")
    if not re.fullmatch(r"[a-f0-9]{64}", expected_signed_sha256):
        raise ValueError("An independently reviewed signed-binary SHA-256 is required")
    if not re.fullmatch(r"[A-Z0-9]{10}", expected_team):
        raise ValueError("An independently approved Apple Team ID is required")
    candidate, output = Path(candidate), Path(output)
    require_private(candidate, directory=True)
    require_private(output.parent, directory=True)
    if output.exists() or output.is_symlink():
        raise ValueError("Output must be new; never overwrite a release")
    if output.name in {"", ".", ".."} or not output.name.endswith(".tar.gz"):
        raise ValueError("Output must be a new absolute .tar.gz file")
    binary, manifest_path = candidate / "gp_rtos_service", candidate / "candidate-manifest.txt"
    require_private(binary)
    require_private(manifest_path)
    if binary.stat().st_size > 20_000_000 or manifest_path.stat().st_size > 4096:
        raise ValueError("Candidate exceeds archive member limits")
    with manifest_path.open("rb") as stream:
        original_manifest = stream.read(4097)
    if len(original_manifest) > 4096:
        raise ValueError("Candidate manifest exceeds archive limits")
    rows = original_manifest.decode("utf8").splitlines()
    if (len(rows) != 4 or rows[0] != "source_commit=" + expected_commit or
            not re.fullmatch(r"binary_sha256=[a-f0-9]{64}", rows[1]) or
            rows[2:] != ["architecture=arm64", "readiness=NOT_READY"]):
        raise ValueError("Candidate manifest does not match approved source and non-admitting scope")
    with binary.open("rb") as stream:
        data = stream.read(20_000_001)
    if len(data) > 20_000_000:
        raise ValueError("Candidate binary exceeds archive limits")
    digest = hashlib.sha256(data).hexdigest()
    if not data or digest != expected_signed_sha256:
        raise ValueError("Signed binary differs from the independently approved SHA-256")
    # The source builder records the unsigned hash. Signing changes those bytes;
    # update only the packaged manifest and preserve the original build evidence.
    manifest = (
        "source_commit=" + expected_commit + "\nbinary_sha256=" + digest +
        "\narchitecture=arm64\nreadiness=NOT_READY\n"
    ).encode()
    # Verify the exact private snapshot that will be archived, not a mutable input.
    with tempfile.TemporaryDirectory(prefix=".gp-rtos-package-", dir=output.parent) as work:
        snapshot = Path(work) / "gp_rtos_service"
        snapshot.write_bytes(data)
        snapshot.chmod(0o700)
        verify_mac_binary(snapshot, expected_team)
        if snapshot.read_bytes() != data:
            raise ValueError("Verified candidate changed during assessment")
        temporary = Path(work) / "candidate.tar.gz"
        with temporary.open("xb") as stream:
            with tarfile.open(fileobj=stream, mode="w:gz") as archive:
                for name, payload, mode in [
                    ("gp_rtos_service", data, 0o700),
                    ("candidate-manifest.txt", manifest, 0o600),
                ]:
                    entry = tarfile.TarInfo(name)
                    entry.size, entry.mode, entry.mtime = len(payload), mode, 0
                    archive.addfile(entry, io.BytesIO(payload))
            stream.flush()
            os.fsync(stream.fileno())
        temporary.chmod(0o600)
        archive_digest = hashlib.sha256(temporary.read_bytes()).hexdigest()
        # Exclusive publication: another actor creating the destination is a hold.
        os.link(temporary, output)
    return {
        "schema": "gp.rtos.mac-candidate-package.v1",
        "sourceCommitClaim": expected_commit,
        "signedBinarySha256": digest,
        "originalBuildManifestSha256": hashlib.sha256(original_manifest).hexdigest(),
        "originalUnsignedBinarySha256Claim": rows[1].split("=", 1)[1],
        "buildSelfTestEvidence": "NOT_VERIFIED_NOT_PACKAGED",
        "unsignedToSignedEquivalence": "NOT_VERIFIED",
        "archiveSha256": archive_digest,
        "appleTeamId": expected_team,
        "archivePublisherSignature": "NOT_CREATED",
        "sourceReproducibility": "NOT_VERIFIED",
        "readiness": "NOT_READY",
        "activation": "NOT_PERFORMED",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--expected-commit", required=True)
    parser.add_argument("--expected-signed-sha256", required=True)
    parser.add_argument("--expected-team-id", required=True)
    args = parser.parse_args()
    try:
        result = package(args.candidate, args.output, args.expected_commit,
                         args.expected_signed_sha256, args.expected_team_id)
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        parser.exit(1, "Packaging stopped; no acceptance implied: " + str(error) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
