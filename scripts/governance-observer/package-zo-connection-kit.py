#!/usr/bin/env python3
"""Build a self-contained reference worksheet and a whitelisted, unsigned preparation ZIP."""
import argparse
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[2]


def sha(content):
    return hashlib.sha256(content).hexdigest()


def package(out):
    if out.exists() or out.is_symlink():
        raise ValueError("Refusing an existing output path")
    folder = ROOT / "scripts/governance-observer"
    files = {}
    for name in ["zo-cloud-preflight.mjs", "zo-connection-contract.mjs"]:
        p = folder / name
        if p.is_symlink():
            raise ValueError("Linked package input")
        files[name] = p.read_bytes()
    import subprocess
    files["zo-connection-worksheet.json"] = subprocess.check_output(
        ["node", "--input-type=module", "-e",
         "import {emptyWorksheet} from './scripts/governance-observer/zo-connection-contract.mjs';"
         "console.log(JSON.stringify(emptyWorksheet(), null, 2));"], cwd=ROOT)
    files["README.txt"] = (
        "GP Zo cloud preparation only; NOT_CONNECTED; NOT_AUTHORIZED.\n"
        "Review source and verify SHA256SUMS before use. Checksums are not signatures.\n"
        "Use existing Node.js 22+. Keep both .mjs files together. No packages needed.\n"
        "node zo-cloud-preflight.mjs --help\n"
        "node zo-cloud-preflight.mjs --plan zo-connection-worksheet.json\n"
        "node zo-cloud-preflight.mjs --preflight\n"
        "Plan performs no network requests. Preflight performs one unauthenticated HTTPS GET.\n"
        "Run preflight from Zo to observe its network path; never on the air-gapped Hub.\n"
        "No tokens, authenticated reads, source admission, scheduling or device actions supported.\n"
        "A filled worksheet is only reference data. No secret or raw evidence belongs in it.\n"
    ).encode()
    files["SHA256SUMS"] = "".join(
        f"{sha(content)}  {name}\n" for name, content in sorted(files.items())).encode()
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as z:
        for name, content in sorted(files.items()):
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100600 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, content)
    archive = buffer.getvalue()
    template = ROOT / "docs/zo-cloud-connection-worksheet.html"
    if template.is_symlink():
        raise ValueError("Linked worksheet input")
    document = template.read_text().replace("__CONTRACT_SOURCE__", files["zo-connection-contract.mjs"].decode())
    for key, val in {
        "__ZIP_BASE64__": base64.b64encode(archive).decode(),
        "__ZIP_SHA__": sha(archive), "__CLIENT_SHA__": sha(files["zo-cloud-preflight.mjs"]),
    }.items():
        document = document.replace(key, val)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.mkdir(mode=0o700)
    for name, content in {
        "gp-zo-connection-worksheet.html": document.encode(),
        "gp-zo-cloud-preparation-kit.zip": archive,
        "zo-connection-worksheet.json": files["zo-connection-worksheet.json"],
        "SHA256SUMS": (f"{sha(archive)}  gp-zo-cloud-preparation-kit.zip\n"
                       f"{sha(document.encode())}  gp-zo-connection-worksheet.html\n").encode(),
    }.items():
        fd = os.open(out / name, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "wb") as f:
            f.write(content)
    return {"status": "PREPARATION_ONLY_NOT_CONNECTED", "zipSha256": sha(archive), "productionReady": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", required=True, type=Path)
    print(json.dumps(package(parser.parse_args().output_dir)))
