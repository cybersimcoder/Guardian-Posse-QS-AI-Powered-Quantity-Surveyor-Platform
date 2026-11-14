#!/usr/bin/env python3
"""Reproduce a public build-tool byte review; never execute or install pnpm."""
import hashlib
import io
import json
import pathlib
import re
import sys
import tarfile


def review(archive, verifier):
    reference = verifier.read_text()
    expected = re.search(r'archiveSha256: "([a-f0-9]{64})"', reference)[1]
    expected_count = int(re.search(r"files: (\d+)", reference)[1])
    data = archive.read_bytes()
    if len(data) > 16 * 1024**2 or hashlib.sha256(data).hexdigest() != expected:
        raise ValueError("PINNED_VENDOR_ARCHIVE_REQUIRED")
    files, names, total = [], set(), 0
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as package:
        for member in package:
            parts = member.name.split("/")
            if parts[0] != "package" or any(p in (".", "..") for p in parts):
                raise ValueError("UNSAFE_VENDOR_MEMBER")
            if member.isdir():
                continue
            if not member.isfile() or any(not p for p in parts[1:]):
                raise ValueError("REGULAR_VENDOR_FILES_REQUIRED")
            name = "/".join(parts[1:])
            if not name or name in names or member.size > 24 * 1024**2:
                raise ValueError("VENDOR_MEMBER_REFUSED")
            names.add(name)
            total += member.size
            if total > 24 * 1024**2 or len(names) > expected_count:
                raise ValueError("VENDOR_LIMIT")
            content = package.extractfile(member).read(member.size + 1)
            if len(content) != member.size:
                raise ValueError("VENDOR_MEMBER_SIZE")
            files.append(dict(path=name, size=len(content),
                              sha256=hashlib.sha256(content).hexdigest(),
                              mode=0o755 if member.mode & 0o111 else 0o644))
    if len(files) != expected_count:
        raise ValueError("VENDOR_FILE_COUNT")
    files.sort(key=lambda row: row["path"].split("/"))
    return dict(schema="gp.pnpm-tool-review.v1", version="10.26.1",
                entry="bin/pnpm.cjs", files=files,
                basis=dict(scope="BUILD_TOOL_VENDOR_BYTES_ONLY",
                           archiveSha256=expected, files=expected_count,
                           verification="EXACT_PREVIOUSLY_PINNED_ARCHIVE",
                           publisherSignatureVerified=False,
                           securityAuditPerformed=False,
                           nativeCompatibility="NOT_ESTABLISHED",
                           releaseReady=False))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: review-pnpm-archive.py ARCHIVE NEW_REVIEW_JSON")
    here = pathlib.Path(__file__).resolve().parent
    result = review(pathlib.Path(sys.argv[1]), here.parent / "verify-cached-pnpm.cjs")
    with open(sys.argv[2], "x", encoding="utf-8") as output:
        json.dump(result, output, indent=2)
        output.write("\n")
    print(json.dumps(dict(status="PINNED_VENDOR_BYTES_REVIEWED_NOT_NATIVE_QUALIFIED",
                          files=len(result["files"]),
                          sha256=hashlib.sha256(pathlib.Path(sys.argv[2]).read_bytes()).hexdigest())))
