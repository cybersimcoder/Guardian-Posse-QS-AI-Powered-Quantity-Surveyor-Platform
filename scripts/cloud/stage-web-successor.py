#!/usr/bin/env python3
"""Reassemble a signed successor using verified, unchanged VM archives."""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import socket
import sys
import tempfile
import zipfile

# The builder pins all inputs; the source template cannot stage a release.
MANIFEST = "BUILDER_BINDS_NEW_MANIFEST"
PREVIOUS = "BUILDER_BINDS_PREVIOUS_MANIFEST"
UPDATE_SHA = "BUILDER_BINDS_UPDATE_SHA"
PREVIOUS_CONTROL_SOURCE = ""
STAGE_CONTROL_SOURCE = ""
NODE = "/opt/guardian-posse/runtime/node-v24.22.3-linux-x64/bin/node"
RELEASES = Path("/srv/guardian-posse/cloud-releases")
CHANGED_PAYLOADS = {"controls/cloudshell-gateway-template.py"}
MAX_DELTA_BYTES = 1024 * 1024
MAX_ENTRY_BYTES = 65536
DELTA_NAMES = {"release/release-manifest.json", "release/release-signature.json"} | {
    "release/" + name for name in CHANGED_PAYLOADS
}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def reconstruct(delta, previous, output, expected, reader):
    """No application execution; explicit reader and pins enable fixture tests."""
    require(isinstance(delta, bytes) and len(delta) <= MAX_DELTA_BYTES,
            "invalid delta size")
    require(sha(delta) == expected["deltaSha256"], "delta checksum mismatch")
    previous, output = Path(previous), Path(output)
    with zipfile.ZipFile(io.BytesIO(delta)) as update:
        entries = update.infolist()
        require(len(entries) == len(DELTA_NAMES)
                and {i.filename for i in entries} == DELTA_NAMES,
                "unexpected or duplicate delta inventory")
        require(all(i.file_size <= MAX_ENTRY_BYTES and not i.flag_bits & 1
                    for i in entries), "unsafe delta entry")
        raw = update.read("release/release-manifest.json")
        require(sha(raw) == expected["manifestSha256"], "new manifest pin mismatch")
        manifest = json.loads(raw)
        require(manifest.get("schema") == "gp.cloud-release-manifest.v1"
                and manifest.get("product") == "guardian-posse-cloud-platform",
                "unexpected release")
        metadata = {
            "release-manifest.json": raw,
            "release-signature.json": update.read("release/release-signature.json"),
        }
        expected_files = {}
        for entry in manifest["files"]:
            name = entry["path"]
            require(isinstance(name, str)
                    and re.fullmatch(r"[A-Za-z0-9/_.,-]+", name)
                    and all(p not in ("", ".", "..") for p in name.split("/"))
                    and name not in expected_files and name not in metadata
                    and type(entry["size"]) is int and 0 <= entry["size"] <= 256 * 1024 * 1024
                    and re.fullmatch(r"[a-f0-9]{64}", entry["sha256"]),
                    "unsafe manifest inventory")
            expected_files[name] = entry
        require(len(expected_files) <= 60, "excessive release files")
        gateway = "controls/cloudshell-gateway-template.py"
        require(gateway in expected_files, "signed gateway missing")
        require(CHANGED_PAYLOADS <= set(expected_files), "changed payload missing from signed inventory")
        with output.open("xb") as destination:
            with zipfile.ZipFile(destination, "w", compression=zipfile.ZIP_STORED) as full:
                for name in sorted(set(expected_files) | set(metadata)):
                    if name in metadata:
                        content = metadata[name]
                    elif name in CHANGED_PAYLOADS:
                        content = update.read("release/" + name)
                    else:
                        entry = expected_files[name]
                        size, digest, content = reader(
                            previous / name, 0, entry["size"], True)
                        require(size == entry["size"] and digest == entry["sha256"],
                                "unchanged VM archive differs: " + name)
                    if name in expected_files:
                        entry = expected_files[name]
                        require(len(content) == entry["size"]
                                and sha(content) == entry["sha256"],
                                "reassembled file differs: " + name)
                    header = zipfile.ZipInfo("release/" + name, (1980, 1, 1, 0, 0, 0))
                    header.create_system = 3
                    header.external_attr = 0o100444 << 16
                    full.writestr(header, content)
    digest = hashlib.sha256()
    with output.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    require(output.stat().st_size == expected["zipSize"]
            and digest.hexdigest() == expected["zipSha256"],
            "full reassembled archive checksum mismatch")
    return {"unchangedArchivesReused": True, "manifestSha256": sha(raw)}


def main():
    require(os.geteuid() == 0 and socket.gethostname() == "gp-cloud-pilot-1"
            and os.path.ismount("/srv/guardian-posse"), "wrong target or privilege")
    require(len(sys.argv) == 2, "pass the exact uploaded delta ZIP path")
    prior = {"__name__": "verified_previous_archives"}
    exec(compile(PREVIOUS_CONTROL_SOURCE, "<pinned-previous-archive-verifier>", "exec"), prior)
    require(prior["PINS"]["manifestSha256"] == PREVIOUS, "previous verifier differs")
    prior["verify_release"]()
    stage = {"__name__": "verified_successor_staging"}
    exec(compile(STAGE_CONTROL_SOURCE, "<pinned-successor-staging>", "exec"), stage)
    require(stage["PINS"]["manifestSha256"] == MANIFEST, "staging manifest differs")
    incoming = Path(sys.argv[1])
    owner = incoming.lstat().st_uid
    _, digest, delta = prior["read_checked"](incoming, owner, MAX_DELTA_BYTES, True)
    require(digest == UPDATE_SHA, "incoming delta checksum mismatch")
    pins = dict(stage["PINS"], deltaSha256=UPDATE_SHA)
    with tempfile.TemporaryDirectory(prefix=".web-successor-", dir=RELEASES) as temporary:
        full = Path(temporary) / "release.zip"
        report = reconstruct(delta, RELEASES / PREVIOUS, full, pins, prior["read_checked"])
        report.update(stage["stage_release"](full, RELEASES, NODE, stage["PINS"]))
    print(json.dumps(report, indent=2), flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        sys.exit("WEB_SUCCESSOR_STAGING_REFUSED: " + str(error))
