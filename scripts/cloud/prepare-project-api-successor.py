#!/usr/bin/env python3
"""Prepare an UNSIGNED API-only successor from an independently verified base.

Reuses the base's production dependencies (no dependency changes are supported).
Never signs, installs, connects to Google, or runs the application.
"""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "generated-artifacts/workspace-governance-pr"
PRIOR = ROOT / "generated-artifacts/gp-cloud-application-auth-candidate"
PRIOR_SHA = "ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072"
KEY = "projects/creatorvault-467515/locations/us-central1/keyRings/gp-cloud-release-signing/cryptoKeys/gp-cloud-platform/cryptoKeyVersions/1"


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def prepare(output):
    output = Path(output)
    if not output.is_absolute():
        output = ROOT / output
    assert output.parent.resolve() == ROOT / "generated-artifacts" and not output.exists(), "new owned candidate required"
    assert not output.is_symlink(), "symlink candidate denied"
    assert digest(PRIOR / "release-manifest.json") == PRIOR_SHA, "prior identity differs"
    # Existing product signature verifier and full file verification, not a
    # wrapper checksum promoted into publisher authority.
    subprocess.run(["node", str(ROOT / "scripts/cloud/verify-cloud-release.mjs"),
                    str(PRIOR), str(SOURCE / "deploy/google-cloud/publisher-trust.json"), KEY], check=True)
    manifest = json.loads((PRIOR / "release-manifest.json").read_text())
    api = next(c for c in manifest["components"] if c["directory"] == "artifacts/api-server")
    dist = SOURCE / "artifacts/api-server/dist"
    assert (dist / "index.mjs").is_file(), "build the new API first"
    freshness = ["node", str(SOURCE / "artifacts/api-server/node_modules/tsx/dist/cli.mjs"),
                 str(SOURCE / "artifacts/api-server/scripts/api-build-input-digest.ts"), "--check"]
    subprocess.run(freshness, check=True)
    policy = json.loads((dist / "cloud-boot-policy.json").read_text())
    assert policy["cloudPilotBuild"] is True and policy["automaticStartupTasksAllowed"] is False
    assert policy["governedTrainingWorkerAllowed"] is False and policy["mutableRuntimeRelayAllowed"] is False
    first = json.loads((dist / "cloud-first-admin-policy.json").read_text())
    assert first["publicSetupDenied"] is True and first["runtimeOverride"] is False
    generated = ROOT / "generated-artifacts"
    with tempfile.TemporaryDirectory(prefix=".project-api-successor-", dir=generated) as temp:
        stage = Path(temp) / "candidate"
        stage.mkdir()
        for entry in manifest["files"]:
            target = stage / entry["path"]
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(PRIOR / entry["path"], target)
        runtime = Path(temp) / "runtime"
        runtime.mkdir()
        with tarfile.open(PRIOR / api["payload"]) as archive:
            archive.extractall(runtime, filter="data")
        # Reuse is only valid for an identical dependency contract.
        current = json.loads((SOURCE / "artifacts/api-server/package.json").read_text())
        previous = json.loads((runtime / "package.json").read_text())
        for section in ("dependencies", "optionalDependencies", "peerDependencies"):
            assert current.get(section) == previous.get(section), "production dependency changes require fresh staging"
        shutil.rmtree(runtime / "dist")
        shutil.copytree(dist, runtime / "dist", symlinks=False)
        subprocess.run(freshness, check=True)
        api["regularFiles"] = sum(p.is_file() and not p.is_symlink() for p in runtime.rglob("*"))
        subprocess.run(["tar", "--sort=name", "--mtime=@0", "--owner=0", "--group=0", "--numeric-owner",
                        "--format=posix", "--pax-option=delete=atime,delete=ctime", "-I", "gzip -n",
                        "-cf", str(stage / api["payload"]), "-C", str(runtime), "."], check=True)
        inventory = json.loads((stage / "payload-inventory.json").read_text())
        inventory["components"] = manifest["components"]
        write_json(stage / "payload-inventory.json", inventory)
        write_json(stage / "build-provenance.json", {
            "schema": "gp.cloud-api-successor-observation.v1",
            "priorManifestSha256": PRIOR_SHA,
            "sourceCommit": subprocess.check_output(["git", "-C", str(SOURCE), "rev-parse", "HEAD"], text=True).strip(),
            "dirtyWorktree": bool(subprocess.check_output(["git", "-C", str(SOURCE), "status", "--porcelain"])),
            "reusedPriorDependencyTree": True,
            "sourceApprovalVerified": False, "targetQualificationVerified": False,
            "changedComponent": "artifacts/api-server",
            "apiBuildInputSha256": (dist / "build-inputs.sha256").read_text().strip(),
        })
        for entry in manifest["files"]:
            target = stage / entry["path"]
            entry.update(size=target.stat().st_size, sha256=digest(target))
        write_json(stage / "release-manifest.json", manifest)
        # Do NOT copy the prior signature onto changed bytes.
        stage.rename(output)
    print(json.dumps({
        "status": "UNSIGNED_PROJECT_API_SUCCESSOR_NOT_ADMITTED",
        "candidate": str(output.relative_to(ROOT)),
        "manifestSha256": digest(output / "release-manifest.json"),
        "priorManifestSha256": PRIOR_SHA,
        "signed": False, "vmChanged": False, "databaseChanged": False,
        "browserAcceptanceVerified": False, "productionQualified": False,
    }, indent=2))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: prepare-project-api-successor.py generated-artifacts/NEW_NAME")
    prepare(sys.argv[1])
