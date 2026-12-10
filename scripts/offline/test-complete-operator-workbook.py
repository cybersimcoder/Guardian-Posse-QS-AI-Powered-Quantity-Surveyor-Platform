#!/usr/bin/env python3
"""Validate exported content without running any operator instructions."""
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import zipfile
import xml.etree.ElementTree as ET

import pymupdf

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "generated-artifacts/guardian-posse-operator-manual"
N = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
report = json.loads((OUT / "complete-workbook-verification.json").read_text())
pdf_path = ROOT / report["sourcePdf"]
xlsx_path = OUT / "Guardian-Posse-Complete-Operator-Workbook.xlsx"
assert hashlib.sha256(pdf_path.read_bytes()).hexdigest() == report["sourceSha256"]
assert hashlib.sha256(xlsx_path.read_bytes()).hexdigest() == report["workbookSha256"]
spec = importlib.util.spec_from_file_location("exporter", ROOT / "scripts/offline/export-complete-operator-workbook.py")
exporter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(exporter)

with zipfile.ZipFile(xlsx_path) as archive:
    assert archive.testzip() is None
    strings = ["".join(s.itertext()) for s in ET.fromstring(archive.read("xl/sharedStrings.xml")).findall("m:si", N)]
    workbook = ET.fromstring(archive.read("xl/workbook.xml"))
    names = [s.attrib["name"] for s in workbook.findall("m:sheets/m:sheet", N)]
    assert names == list(report["sheets"])
    records = {}
    for index, name in enumerate(names, 1):
        root = ET.fromstring(archive.read(f"xl/worksheets/sheet{index}.xml"))
        assert root.find("m:autoFilter", N) is not None
        assert root.find("m:sheetViews/m:sheetView/m:pane", N).attrib["state"] == "frozen"
        assert not root.findall(".//m:f", N), "Instructions must never become formulas"
        assert not root.findall('.//m:c[@t="e"]', N)
        rows = []
        for row in root.findall("m:sheetData/m:row", N):
            if int(row.attrib["r"]) < 5:
                continue
            cells = {}
            for cell in row.findall("m:c", N):
                value = cell.find("m:v", N)
                if value is not None:
                    cells[re.sub(r"\d", "", cell.attrib["r"])] = strings[int(value.text)] if cell.attrib.get("t") == "s" else value.text
            rows.append(cells)
        assert len(rows) == report["sheets"][name], name
        assert all(r.get("D") for r in rows), name
        records[name] = rows

    with pymupdf.open(pdf_path) as pdf:
        for number, page in enumerate(pdf, 1):
            restored = "".join(r["D"] for r in records["Final PDF Complete"] if r["B"] == f"PDF page {number}")
            assert restored == page.get_text(), f"Text missing or changed on page {number}"
    products, _ = exporter.catalogue()
    assert {p["name"] for p in products} == {r["B"] for r in records["Product Installation"]}
    assert len({r["B"] for r in records["Hub Applications"]}) == 11
    for name, path in exporter.SUPPLEMENTS.items():
        text = (ROOT / path).read_text()
        original_commands = "".join(re.findall(r"^```[^\n]*\n(.*?)^```", text, re.M | re.S))
        exported_commands = "".join(r["D"] for r in records[name] if r["C"].startswith("Exact source command"))
        assert original_commands == exported_commands, f"Command text changed: {path}"
    assert len(names) == 18
print(f"PASS: {report['pdfPages']} PDF pages preserved exactly; {len(products)} products; 11 apps; 18 sheets; supplemental commands exact.")
print("Desktop Excel rendering and target installation were not tested.")
