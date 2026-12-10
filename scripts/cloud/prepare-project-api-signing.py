#!/usr/bin/env python3
"""Export exact public signing metadata after local candidate qualification.

No credentials, network access, signing, installation, or Google mutations.
"""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GEN = ROOT / "generated-artifacts"
RELEASE = GEN / "gp-cloud-project-audit-api-candidate"
EXPECTED = "a7338909369d16d916b7cd9c286ba6bc81747646d0afa8de1bc461b3bf2a737a"


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def prepare():
    assert digest(RELEASE / "release-manifest.json") == EXPECTED, "candidate differs"
    assert not (RELEASE / "release-signature.json").exists(), "already signed; do not repeat"
    report = json.loads((GEN / "workspace-governance-pr/generated-artifacts/cloud-api-cold-boot-report.json").read_text())
    assert report["status"] == "ISOLATED_CLOUD_API_COLD_BOOT_AND_RESTART_PASSED"
    assert report["manifestSha256"] == EXPECTED and report["externalRouteAbsent"] is True
    assert report["publicSchemaRelationAndColumnSnapshotUnchanged"] is True
    assert report["knownSeedTableCountsUnchanged"] is True and report["sameSyntheticIdentitiesAfterRestart"] is True
    assert report["apiAuditRowsRetained"] is True and report["localSubjectAuditReceiptsRetained"] is True
    assert len(report["cycles"]) == 2
    for cycle in report["cycles"]:
        for field in ("realRoutesLoaded", "publicSetupDenied", "loginAndRolesChecked",
                      "protectedProjectReadbackChecked", "anonymousProjectAccessDenied",
                      "subjectOwnershipIsolationChecked", "viewerWritesDenied", "localProjectLifecycleChecked"):
            assert cycle[field] is True, "candidate qualification incomplete"
    assert report["googleTargetQualified"] is False and report["auditSigningQualified"] is False
    manifest = json.loads((RELEASE / "release-manifest.json").read_text())
    prior = GEN / "gp-cloud-application-auth-candidate"
    assert digest(prior / "release-manifest.json") == "ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072"
    previous = {e["path"]: e for e in json.loads((prior / "release-manifest.json").read_text())["files"]}
    for entry in manifest["files"]:
        payload = RELEASE / entry["path"]
        assert payload.is_file() and not payload.is_symlink()
        assert payload.stat().st_size == entry["size"] and digest(payload) == entry["sha256"]
        if entry["path"].startswith("payloads/") and entry["path"] != "payloads/api-server.tar.gz":
            assert entry == previous[entry["path"]], "unexpected browser payload change"
    destination = GEN / ("gp-project-api-manifest-" + EXPECTED[:12] + ".json")
    raw = (RELEASE / "release-manifest.json").read_bytes()
    if destination.exists():
        assert not destination.is_symlink() and destination.read_bytes() == raw, "destination differs"
    else:
        with destination.open("xb") as stream:
            stream.write(raw)
    print(json.dumps({
        "status": "EXACT_PUBLIC_SIGNING_METADATA_READY_NOT_SIGNED",
        "file": str(destination.relative_to(ROOT)), "size": len(raw), "sha256": EXPECTED,
        "localQualificationOnly": True, "vmChanged": False, "googleTargetQualified": False,
        "qualifiedLocalNodeVersion": report["nodeVersion"],
        "qualifiedLocalPostgresVersion": report["postgresVersion"],
        "targetExactRuntimeAndDatabaseQualificationPending": True,
    }, indent=2))


if __name__ == "__main__":
    prepare()
