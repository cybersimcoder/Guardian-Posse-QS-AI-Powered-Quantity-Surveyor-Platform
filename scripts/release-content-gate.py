#!/usr/bin/env python3
"""Inspect delivery bytes locally. Never print matched text or document names."""
import argparse
import gzip
import hashlib
import io
import pathlib
import re
import subprocess
import json
import struct
import posixpath
import sys
import tarfile
import zipfile
import zlib

MAX_BYTES = 2 * 1024 * 1024 * 1024
MAX_MEMBER_BYTES = 512 * 1024 * 1024
MAX_ENTRIES = 100000
HISTORICAL_PARTS = {".agents", ".local", ".git", "node_modules", "dist", "build",
                    "out", "releases", "release", "generated-artifacts", "attached_assets",
                    "patent-filing", "retained", "source-copies", "tmp", "backups", "research"}
RETIRED = re.compile(rb"neurpac|darpa[-_/ ](?:dso|proposal|abstract)|HR001125S0013", re.I)
RETIRED_PATH = re.compile(
    r"neurpac|darpa|"
    r"VeriGate-Bridge-Integration-Whitepaper|VG-HOW-001-VeriGate-Howto|"
    r"(?:guardian-posse-)?valuation-2026|native/atombeam-codec-harness/freertos/sow",
    re.I,
)
# Exact maintained tooling paths only, never directory-wide exemptions.
# These tools name denied strings as policy/test data, not product material.
POLICY_FILES = {
    "scripts/release-content-gate.py",
    "scripts/test-release-content-gate.py",
    "scripts/check-atombeam-brand.sh",
    "scripts/test-atombeam-brand-guard.sh",
    "scripts/offline/review-jacob-hub-update.mjs",
    "scripts/offline/test-review-jacob-hub-update.mjs",
    "scripts/offline/production-repository/export-source.test.mjs",
    "scripts/gen-gp-meza-packets.py",
    "scripts/check-gp-meza-first-twenty.py",
    "scripts/offline/production-repository/export-source.mjs",
    "scripts/publish-footprint.mjs",
    "scripts/offline/mac-isolated-build-source.cjs",
    "desktop/lsoa-agent/test/release-content-hook.test.mjs",
}
# Isolated, bounded compatibility identifiers. No blanket source exemption.
PROTOCOL = re.compile(
    rb"/neurpac/field/(?:heartbeat|receipt)|"
    rb"\bNEURPAC(?:_MODE)?\b|"
    rb"\bneurpac\b"
)
PROTOCOL_FILES = {
    "artifacts/api-server/src/routes/nucleus-field.ts",
    "artifacts/api-server/src/routes/nucleus-field.auth.test.ts",
    "artifacts/api-server/src/routes/nucleus-field.smoke.test.ts",
    "artifacts/api-server/src/app.offline-nucleus-auth.smoke.test.ts",
    "artifacts/api-server/src/middleware/nucleusFieldSignedPaths.ts",
    "artifacts/api-server/src/middleware/nucleusFieldSignedPaths.test.ts",
    "scripts/offline/audit-first-install-coverage.mjs",
    "scripts/offline/mac-nucleus-log-summary.py",
}


def prohibited_path(name):
    return bool(RETIRED_PATH.search(name.replace("\\", "/")))


def historical_path(name):
    return (bool(set(pathlib.PurePosixPath(name).parts) & HISTORICAL_PARTS) or
            name.startswith("formal/NeurPac/") or
            name in {"docs/offline-edition/macbook-review-source-inventory.json",
                     "source-manifest.json", "gpcybersecurity-relay-implementation-plan.md"})


class ContentRejected(ValueError):
    """Controlled metadata only; never contains inspected document contents."""


class Gate:
    def __init__(self):
        self.bytes = 0
        self.entries = 0

    def fail(self, name, reason):
        # A hash locator permits local investigation without exposing filenames.
        locator = hashlib.sha256(name.encode()).hexdigest()[:16]
        raise ContentRejected(f"RELEASE_CONTENT_BLOCKED reason={reason} locator={locator}")

    def archive_link(self, name, target, members, symbolic=True):
        if target.startswith("/") or "\\" in target:
            self.fail(name, "archive-link")
        resolved = posixpath.normpath(posixpath.join(posixpath.dirname(name), target)
                                     if symbolic else target).removeprefix("./")
        if (resolved == ".." or resolved.startswith("../") or
                prohibited_path(resolved) or resolved not in members):
            self.fail(name, "archive-link")

    def inspect(self, name, data, depth=0):
        self.entries += 1
        self.bytes += len(data)
        if depth > 8 or len(data) > MAX_MEMBER_BYTES or self.bytes > MAX_BYTES or self.entries > MAX_ENTRIES:
            self.fail(name, "inspection-budget")
        normalized = name.replace("\\", "/").rsplit("!/", 1)[-1].removeprefix("./")
        protocol_name = "artifacts/" + normalized if normalized.startswith("api-server/src/") else normalized
        if prohibited_path(normalized):
            self.fail(name, "retired-path")
        if normalized in {"release-content-gate.py", "dist/release-content-gate.py",
                          "api-server/dist/release-content-gate.py", "scripts/release-content-gate.py"}:
            if hashlib.sha256(pathlib.Path(__file__).read_bytes()).digest() == hashlib.sha256(data).digest():
                return
        if normalized in POLICY_FILES:
            # Exempt only the exact maintained tool bytes, never arbitrary content
            # renamed to a policy filename. Nested retained paths remain ineligible.
            canonical = pathlib.Path(__file__).resolve().parents[1] / normalized
            if canonical.is_file() and hashlib.sha256(canonical.read_bytes()).digest() == hashlib.sha256(data).digest():
                return
        inspected = PROTOCOL.sub(b"", data) if protocol_name in PROTOCOL_FILES else data
        if re.fullmatch(r"(?:(?:api-server/)?dist/)?(?:index|chunk-[A-Za-z0-9_-]+)\.mjs", normalized):
            inspected = re.sub(rb"/neurpac/field/(?:heartbeat|receipt)|\(\?:nucleus\|neurpac\)",
                               b"", inspected)
        is_zip = zipfile.is_zipfile(io.BytesIO(data))
        is_tar = not is_zip and tarfile.is_tarfile(io.BytesIO(data))
        is_gzip = data.startswith(b"\x1f\x8b")
        # Container members receive their own exact path/byte policy. Scanning
        # an uncompressed tar first would incorrectly reject approved tools.
        if not (is_zip or is_tar or is_gzip) and (
                RETIRED.search(inspected) or RETIRED.search(inspected.replace(b"\x00", b""))):
            self.fail(name, "retired-content")
        # Inspect compressed bytes recursively without writing an extraction copy.
        stream = io.BytesIO(data)
        if is_zip:
            with zipfile.ZipFile(stream) as archive:
                for entry in archive.infolist():
                    if entry.is_dir():
                        if prohibited_path(entry.filename):
                            self.fail(name, "retired-entry")
                        continue
                    if entry.file_size > MAX_BYTES - self.bytes:
                        self.fail(name, "inspection-budget")
                    self.inspect(name + "!/" + entry.filename, archive.read(entry), depth + 1)
        elif is_tar:
            stream.seek(0)
            with tarfile.open(fileobj=stream) as archive:
                links, members = [], set()
                for entry in archive:
                    members.add(posixpath.normpath(entry.name).removeprefix("./"))
                    if prohibited_path(entry.name):
                        self.fail(name, "retired-entry")
                    if entry.isdir():
                        continue
                    if entry.issym() or entry.islnk():
                        links.append(entry)
                        continue
                    if not entry.isfile():
                        self.fail(name, "archive-special-entry")
                    if entry.size > MAX_BYTES - self.bytes:
                        self.fail(name, "inspection-budget")
                    self.inspect(name + "!/" + entry.name, archive.extractfile(entry).read(), depth + 1)
                for entry in links:
                    self.archive_link(entry.name, entry.linkname, members, entry.issym())
        elif is_gzip:
            stream.seek(0)
            with gzip.GzipFile(fileobj=stream) as archive:
                expanded = archive.read(min(MAX_MEMBER_BYTES, MAX_BYTES - self.bytes) + 1)
            self.inspect(name + "!/gzip", expanded, depth + 1)
        elif data.startswith(b"%PDF-"):
            try:
                text = subprocess.run(
                    ["pdftotext", "-", "-"], input=data, capture_output=True,
                    timeout=30, check=True,
                ).stdout
            except FileNotFoundError:
                text = self._extract_pdf_text_fallback(name, data)
            except (OSError, subprocess.SubprocessError):
                self.fail(name, "pdf-inspection-unavailable")
            if RETIRED.search(text) or RETIRED.search(text.replace(b"\x00", b"")):
                self.fail(name, "retired-document")
        elif normalized.endswith(".asar"):
            try:
                size, header_size, payload_size, json_size = struct.unpack("<4I", data[:16])
                if size != 4 or json_size > header_size or header_size > len(data) - 8:
                    self.fail(name, "asar-header")
                header = json.loads(data[16:16 + json_size])
                base = 8 + header_size

                def visit(files, prefix=""):
                    for key, entry in files.items():
                        member = prefix + key
                        if prohibited_path(member) or "link" in entry:
                            self.fail(name, "asar-entry")
                        if "files" in entry:
                            visit(entry["files"], member + "/")
                        elif entry.get("unpacked"):
                            continue  # Delivered .asar.unpacked bytes are scanned separately.
                        else:
                            offset, length = int(entry["offset"]), int(entry["size"])
                            if offset < 0 or length < 0 or base + offset + length > len(data):
                                self.fail(name, "asar-offset")
                            self.inspect(name + "!/" + member,
                                         data[base + offset:base + offset + length], depth + 1)
                visit(header["files"])
            except (KeyError, TypeError, struct.error, json.JSONDecodeError):
                self.fail(name, "asar-header")
        elif re.search(r"\.(?:zip|tar|tgz|gz|xz|bz2|zst|br|pdf|doc|docx|xlsx|pptx|7z|rar|dmg|iso)$", name, re.I):
            self.fail(name, "uninspectable-container")

    def _extract_pdf_text_fallback(self, name, data):
        """Fail-closed pure-Python PDF inspector used only when pdftotext is absent."""
        if b"%%EOF" not in data or re.search(rb"/Encrypt\b", data):
            self.fail(name, "pdf-inspection-unavailable")
        allowed_filters = {b"/FlateDecode"}
        for match in re.finditer(rb"/Filter\s*(\[[^\]]*\]|/[A-Za-z0-9]+)", data):
            filters = re.findall(rb"/[A-Za-z0-9]+", match.group(1))
            if not filters or any(flt not in allowed_filters for flt in filters):
                self.fail(name, "pdf-inspection-unavailable")
        chunks = [data]
        stream_re = re.compile(rb"(<<.*?>>)\s*stream\r?\n(.*?)\r?\n?endstream", re.S)
        budget = min(MAX_MEMBER_BYTES, MAX_BYTES - self.bytes)
        expanded_total = 0
        for match in stream_re.finditer(data):
            header, raw = match.group(1), match.group(2)
            if b"/FlateDecode" in header:
                try:
                    decomp = zlib.decompressobj()
                    body = decomp.decompress(raw, max(1, budget - expanded_total) + 1)
                    if decomp.unconsumed_tail:
                        self.fail(name, "inspection-budget")
                    body += decomp.flush()
                except zlib.error:
                    self.fail(name, "pdf-inspection-unavailable")
            else:
                body = raw
            expanded_total += len(body)
            if expanded_total > budget:
                self.fail(name, "inspection-budget")
            chunks.append(body)
            for hex_match in re.finditer(rb"<([0-9A-Fa-f\s]{4,})>", body):
                hex_digits = re.sub(rb"\s+", b"", hex_match.group(1))
                if len(hex_digits) % 2 == 0:
                    try:
                        chunks.append(bytes.fromhex(hex_digits.decode("ascii")))
                    except ValueError:
                        pass
        return b"\n".join(chunks)

    def scan(self, target):
        target = pathlib.Path(target)
        if target.is_symlink():
            self.fail("input", "symlink-input")
        if not target.exists():
            self.fail("input", "missing-input")
        if target.is_file():
            self.inspect(target.name, target.read_bytes())
            return
        for item in sorted(target.rglob("*")):
            name = item.relative_to(target).as_posix()
            if item.is_symlink():
                resolved = item.resolve()
                root = target.resolve()
                if (item.readlink().is_absolute() or not resolved.is_relative_to(root)
                        or not resolved.exists() or prohibited_path(name)
                        or prohibited_path(resolved.relative_to(root).as_posix())):
                    self.fail(name, "symlink")
                continue  # Confined target bytes are scanned at their real path.
            if item.is_dir():
                if prohibited_path(name):
                    self.fail(name, "retired-directory")
            elif item.is_file():
                if item.stat().st_size > MAX_BYTES - self.bytes:
                    self.fail(name, "inspection-budget")
                self.inspect(name, item.read_bytes())

    def tracked_source(self, target):
        root = pathlib.Path(target).resolve()
        names = subprocess.run(["git", "ls-files", "-z", "--cached", "--others",
                                "--exclude-standard"], cwd=root, check=True,
                               capture_output=True).stdout.decode().split("\0")
        for name in sorted(set(names) - {""}):
            if historical_path(name):
                continue
            item = root / name
            if not item.exists():  # current-source deletion
                continue
            if item.is_symlink():
                if name == "artifacts/guardian-qs/public/kojie-tools" and item.readlink().as_posix() == "../../kojie-tools/public":
                    continue  # Source-only alias, not a staged-delivery exemption.
                self.fail(name, "symlink")
            if item.is_file():
                if item.stat().st_size > MAX_BYTES - self.bytes:
                    self.fail(name, "inspection-budget")
                self.inspect(name, item.read_bytes())

    def selected_source(self, target, records):
        root = pathlib.Path(target).resolve()
        for record in records:
            name = record["path"]
            relative = pathlib.PurePosixPath(name)
            if relative.is_absolute() or ".." in relative.parts:
                self.fail("input", "unsafe-source-path")
            item = root / name
            if item.is_symlink() or item.resolve() != item:
                self.fail("input", "source-symlink")
            data = item.read_bytes()
            if hashlib.sha256(data).hexdigest() != record["sha256"]:
                self.fail("input", "source-changed")
            self.inspect(name, data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("targets", nargs="+")
    parser.add_argument("--tracked-source", action="store_true")
    parser.add_argument("--selected-source", action="store_true")
    parser.add_argument("--stdin-archive", action="store_true")
    args = parser.parse_args()
    try:
        for target in args.targets:
            if args.stdin_archive:
                Gate().inspect(target, sys.stdin.buffer.read(MAX_MEMBER_BYTES + 1))
            elif args.selected_source:
                Gate().selected_source(target, json.load(sys.stdin))
            elif args.tracked_source:
                Gate().tracked_source(target)
            else:
                Gate().scan(target)
    except ContentRejected as error:
        print(str(error), file=sys.stderr)
        return 1
    except Exception:
        # Do not surface library errors, which can contain document data.
        print("RELEASE_CONTENT_BLOCKED: retired material or uninspectable delivery; inspect locally.", file=sys.stderr)
        return 1
    print("RELEASE_CONTENT_PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
