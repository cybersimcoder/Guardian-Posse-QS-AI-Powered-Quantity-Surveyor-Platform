#!/usr/bin/env python3
"""Check native payload/source parity; this is not Apple trust acceptance."""
import argparse
import importlib.util
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--app", required=True)
args = parser.parse_args()
script = Path(__file__).resolve()
spec = importlib.util.spec_from_file_location("lsoa_qa", script.with_name("repack-macos-qa.py"))
qa = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qa)
qa.validate_payload(args.app, script.parents[3])
print("PASS: ARM64 native runtime matches current compiled source (not signing/notarization acceptance).")
