"""Review exact public vendor bytes against source-lock SRI; never execute/extract.

This targeted provenance review does not prove the selected native graph, allow
private markers, activate a content policy, or modify historical evidence.
"""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import tarfile
import urllib.parse
import urllib.request

PACKAGES = (
    ("@azure/msal-node", "7.1.1"), ("@clerk/backend", "3.23.1"),
    ("@google-cloud/storage", "7.19.0"), ("@img/sharp-libvips-darwin-arm64", "1.3.4"),
    ("gtoken", "7.1.0"), ("imapflow", "1.3.1"), ("jose", "6.2.4"), ("twilio", "5.3.2"),
)
MAX_ARCHIVE = 32 * 1024**2
MAX_EXPANDED = 192 * 1024**2
MARKER = re.compile(rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----")


def source_integrity(raw, name, version):
    text = raw.decode("utf8")
    if len(raw) > 16 * 1024**2 or text.count("\npackages:\n") != 1:
        raise ValueError("unsupported source lock")
    block = text.split("\npackages:\n")[1].split("\nsnapshots:\n")[0]
    key = re.escape(name + "@" + version)
    rows = re.findall(r"^  (?:'" + key + r"'|" + key +
                      r"):\n    resolution: \{integrity: (sha512-[A-Za-z0-9+/=]+)\}", block, re.M)
    if len(rows) != 1 or len(base64.b64decode(rows[0][7:], validate=True)) != 64:
        raise ValueError("exact supported source-lock integrity required")
    return rows[0]


def verify_archive(raw, integrity):
    expected = base64.b64decode(integrity.removeprefix("sha512-"), validate=True)
    if not integrity.startswith("sha512-") or len(expected) != 64 or len(raw) > MAX_ARCHIVE:
        raise ValueError("unsupported archive integrity or size")
    if hashlib.sha512(raw).digest() != expected:
        raise ValueError("source-lock archive integrity mismatch")


def scan_archive(raw, name, version):
    rows, manifests, total, seen = [], [], 0, set()
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as archive:
        for index, item in enumerate(archive):
            parts = PurePosixPath(item.name).parts
            if (index >= 50000 or not parts or parts[0] != "package" or
                    item.name.startswith("/") or "\\" in item.name or
                    any(p in (".", "..") for p in parts) or
                    any(ord(c) < 32 or ord(c) == 127 for c in item.name) or item.name in seen):
                raise ValueError("unsafe or duplicate public archive entry")
            seen.add(item.name)
            if item.isdir():
                continue
            if not item.isfile():
                raise ValueError("non-regular public archive entry requires separate review")
            total += item.size
            if item.size < 0 or item.size > 64 * 1024**2 or total > MAX_EXPANDED:
                raise ValueError("public archive expansion bound")
            stream = archive.extractfile(item)
            if stream is None:
                raise ValueError("unreadable public archive entry")
            data = stream.read(item.size + 1)
            if len(data) != item.size:
                raise ValueError("incomplete public archive entry")
            relative = item.name[len("package/"):]
            if relative == "package.json":
                manifest = json.loads(data)
                if manifest.get("name") != name or manifest.get("version") != version:
                    raise ValueError("public package identity mismatch")
                manifests.append(hashlib.sha256(data).hexdigest())
            matches = list(MARKER.finditer(data))
            if matches:
                # Public bytes only. Do not return or log any key-shaped bodies.
                normalized = data.replace(b"\\r\\n", b"\n").replace(b"\\n", b"\n")
                shaped = bool(re.search(
                    rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----\s+[A-Za-z0-9+/=\r\n]{32,}",
                    normalized))
                rows.append({"path": name + "/" + relative, "bytes": len(data),
                             "sha256": hashlib.sha256(data).hexdigest(),
                             "markerCount": len(matches),
                             "classification": "PUBLIC_PEM_SHAPED_BODY" if shaped else "PUBLIC_MARKER_LITERAL",
                             "deliveryDisposition": "DENIED_PENDING_EXACT_CONTENT_POLICY_REVIEW"})
    if len(manifests) != 1:
        raise ValueError("one exact public manifest required")
    return {"name": name, "version": version, "archiveSha256": hashlib.sha256(raw).hexdigest(),
            "manifestSha256": manifests[0], "fileCount": len(seen),
            "expandedBytes": total, "markerFiles": rows}


def registry_url(url):
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or parsed.netloc != "registry.npmjs.org" or parsed.fragment or parsed.username:
        raise ValueError("only credential-free official registry HTTPS is allowed")
    return url


class RegistryRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        registry_url(newurl)
        return super().redirect_request(request, fp, code, msg, headers, newurl)


def fetch(url, limit):
    opener = urllib.request.build_opener(RegistryRedirects())
    with opener.open(registry_url(url), timeout=60) as response:
        registry_url(response.url)
        body = response.read(limit + 1)
    if len(body) > limit:
        raise ValueError("registry response bound")
    return body


def review(lock, expected_sha256, download=fetch):
    raw = lock.read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected_sha256:
        raise ValueError("source lock pin mismatch")
    packages = []
    for name, version in PACKAGES:
        integrity = source_integrity(raw, name, version)
        metadata = json.loads(download(
            "https://registry.npmjs.org/" + urllib.parse.quote(name, safe="") + "/" + version, 2 * 1024**2))
        if metadata.get("name") != name or metadata.get("version") != version or metadata["dist"]["integrity"] != integrity:
            raise ValueError("registry metadata differs from exact source lock")
        archive = download(registry_url(metadata["dist"]["tarball"]), MAX_ARCHIVE)
        verify_archive(archive, integrity)
        item = scan_archive(archive, name, version)
        item["sourceLockIntegrity"] = integrity
        packages.append(item)
    if lock.read_bytes() != raw:
        raise ValueError("source lock changed during review")
    return {"schema": "gp.corrected-locked-public-content-review.v1", "sourceLockSha256": expected_sha256,
            "status": "TARGETED_PUBLIC_PROVENANCE_VERIFIED_NOT_NATIVE_ADMISSION",
            "packages": packages, "selectedGraphProven": False, "nativeBytesCompared": False,
            "publisherSignatureVerified": False, "contentPolicyActivated": False,
            "executionAuthorized": False, "releaseReady": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lock", type=Path, required=True)
    parser.add_argument("--lock-sha256", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    result = review(args.lock, args.lock_sha256)
    with args.output.open("x", encoding="utf8") as output:
        output.write(json.dumps(result, indent=2) + "\n")
    print("Verified exact source-lock SRI for", len(result["packages"]), "public packages; native admission remains denied.")
