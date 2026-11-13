"""Exact local Acorn distribution inputs for a self-contained handoff; no installer."""
import hashlib
import json
from pathlib import Path

VERSION = "8.16.0"
SOURCE_SHA256 = "efb0124a960b34d53f9928c4926bfcfd300bb6a3d7ab64ee949b3a8bed1c7e5f"
LICENSE_SHA256 = "76a876cf886ff9be2a8b5e2e86514fed06223c8c9f0c1e9ee9606e93841e00b7"


def validate_assets(value):
    if (value.get("parserVersion") != VERSION or value.get("parserSha256") != SOURCE_SHA256 or
            hashlib.sha256(value["parserSource"].encode()).hexdigest() != SOURCE_SHA256 or
            hashlib.sha256(value["license"].encode()).hexdigest() != LICENSE_SHA256 or
            not isinstance(value.get("driverSource"), str)):
        raise ValueError("exact pinned Acorn source and license required")


def assets(parser_root):
    root = Path(parser_root)
    manifest = json.loads((root / "package.json").read_text())
    source, license_text = (root / "dist/acorn.mjs").read_bytes(), (root / "LICENSE").read_bytes()
    if (manifest.get("name") != "acorn" or manifest.get("version") != VERSION or
            hashlib.sha256(source).hexdigest() != SOURCE_SHA256 or
            hashlib.sha256(license_text).hexdigest() != LICENSE_SHA256):
        raise ValueError("exact pinned Acorn distribution required")
    return {"parserSource": source.decode(), "parserSha256": SOURCE_SHA256,
            "parserVersion": VERSION, "license": license_text.decode(),
            "driverSource": (Path(__file__).parent / "mac_api_ast_driver.mjs").read_text()}
