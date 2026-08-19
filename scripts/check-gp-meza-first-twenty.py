#!/usr/bin/env python3
"""Fail when GP-MEZA-01 through GP-MEZA-20 drift from their generator source."""

from __future__ import annotations

import importlib.util
import re
import sys
import zipfile
from collections import Counter
from pathlib import Path
from xml.etree import ElementTree


ROOT = Path(__file__).resolve().parents[1]
GENERATOR_PATH = ROOT / "scripts/gen-gp-meza-packets.py"
APPLICATIONS_DIR = ROOT / "patent-filing/applications"
DRAWING_SPECS_DIR = ROOT / "patent-filing/drawings/specs"
PORTFOLIO_DIR = ROOT / "patent-filing/portfolio"


def load_generator():
    spec = importlib.util.spec_from_file_location("gp_meza_generator", GENERATOR_PATH)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Unable to load {GENERATOR_PATH}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def require(condition: bool, message: str, failures: list[str]) -> None:
    if not condition:
        failures.append(message)


def docx_text(path: Path) -> str:
    with zipfile.ZipFile(path) as archive:
        corrupt_member = archive.testzip()
        if corrupt_member:
            raise ValueError(f"corrupt DOCX member: {corrupt_member}")
        xml = archive.read("word/document.xml")
    root = ElementTree.fromstring(xml)
    return " ".join(node.text or "" for node in root.iter() if node.tag.endswith("}t"))


def main() -> int:
    generator = load_generator()
    failures: list[str] = []

    require(len(generator.PACKETS) == 40, "generator must define exactly 40 candidates", failures)
    require(
        len(generator.FIRST_TWENTY_ARCHITECTURE) == 20,
        "first-twenty architecture table must define exactly 20 candidates",
        failures,
    )
    first_twenty_architectures = [generator.architecture_for(item) for item in generator.PACKETS[:20]]
    require(
        len({architecture["boundary"] for architecture in first_twenty_architectures}) == 20,
        "each first-twenty candidate must have a unique technical decision boundary",
        failures,
    )
    require(
        [architecture["target"] for architecture in first_twenty_architectures]
        == [f"GP-MEZA-{i:02d}" for i in range(2, 22)],
        "canonical first-twenty successors must be GP-MEZA-01→02 through GP-MEZA-20→21",
        failures,
    )
    require(
        [item[0] for item in generator.PACKETS] == [f"{i:02d}" for i in range(1, 41)],
        "candidate identifiers must be the contiguous range GP-MEZA-01 through GP-MEZA-40",
        failures,
    )

    chain_counts = Counter(item[3] for item in generator.PACKETS)
    require(
        len(chain_counts) == 10 and all(count == 4 for count in chain_counts.values()),
        f"portfolio must contain ten four-candidate chains; found {dict(chain_counts)}",
        failures,
    )

    for item in generator.PACKETS[:20]:
        num, slug, title, _chain, *_ = item
        docket = f"GP-MEZA-{num}"
        base = f"gp-meza-{num}-{slug}"
        architecture = generator.architecture_for(item)

        packet_path = APPLICATIONS_DIR / f"{base}.md"
        provisional_path = APPLICATIONS_DIR / f"{base}-provisional-specification.md"
        packet_docx = APPLICATIONS_DIR / f"{base}.docx"
        provisional_docx = APPLICATIONS_DIR / f"{base}-provisional-specification.docx"
        drawing_spec_path = DRAWING_SPECS_DIR / f"{base}.mjs"
        drawing_pdf = APPLICATIONS_DIR / f"{base}-drawings.pdf"

        expected_packet = generator.packet_markdown(item)
        expected_provisional = generator.filing_specification_markdown(item)
        expected_drawing_spec = generator.drawing_spec(item)

        require(packet_path.is_file(), f"{docket}: missing internal Markdown packet", failures)
        require(provisional_path.is_file(), f"{docket}: missing provisional Markdown", failures)
        require(packet_docx.is_file(), f"{docket}: missing internal DOCX packet", failures)
        require(provisional_docx.is_file(), f"{docket}: missing provisional DOCX", failures)
        require(drawing_spec_path.is_file(), f"{docket}: missing drawing source spec", failures)
        require(
            drawing_pdf.is_file() and drawing_pdf.stat().st_size > 10_000,
            f"{docket}: missing or implausibly small drawing PDF",
            failures,
        )

        if packet_path.is_file():
            packet = packet_path.read_text(encoding="utf-8")
            require(packet == expected_packet, f"{docket}: internal Markdown drifted from generator", failures)
            require("**Status:** In preparation — not filed" in packet, f"{docket}: draft status missing", failures)
            require("Portfolio relationship without claim merger" in packet, f"{docket}: handoff section missing", failures)
            require("#### Worked embodiment" in packet, f"{docket}: worked embodiment missing", failures)
            require("#### Scope limits and honest posture" in packet, f"{docket}: honesty boundary missing", failures)
            for field in ("input", "boundary", "states", "receipt", "handoff", "embodiment", "scope"):
                require(
                    architecture[field] in packet,
                    f"{docket}: candidate-specific {field} text missing",
                    failures,
                )
            require(
                not re.search(r"\*\*Status:\*\*\s*(Patent Pending|Filed|Granted)", packet, re.IGNORECASE),
                f"{docket}: unsupported filing status",
                failures,
            )
            require(
                not re.search(r"(application|filing)\s+(number|date):\s*\S+", packet, re.IGNORECASE),
                f"{docket}: unsupported application number or filing date",
                failures,
            )
            expected_method = (
                f"A computer-implemented method for {title}, comprising: "
                + "; ".join(generator.gerund_step(step) for step in item[8])
                + "."
            )
            require(expected_method in packet, f"{docket}: grammatically complete method concept missing", failures)
            method_line = next(
                (line for line in packet.splitlines() if line.startswith("2. A computer-implemented method")),
                "",
            )
            require(method_line, f"{docket}: method claim-concept line missing", failures)
            if method_line:
                method_body = method_line.split("comprising:", 1)[-1].lstrip()
                require(
                    not method_body.startswith(item[8][0]),
                    f"{docket}: method concept begins with an uninflected imperative clause",
                    failures,
                )
                require(
                    not re.search(
                        r"(?:\band\b|\bor\b|,)\s+(?:explicitly\s+)?"
                        r"(?:authorize|cancel|escalate|deny|reject|defer|transmit|replay|"
                        r"invalidate|classify|retain|return|annotate|verify|mark|preserve|"
                        r"downgrade|bind)\b",
                        method_line,
                    ),
                    f"{docket}: method concept contains a bare coordinated verb",
                    failures,
                )

        if provisional_path.is_file():
            provisional = provisional_path.read_text(encoding="utf-8")
            require(
                provisional == expected_provisional,
                f"{docket}: provisional Markdown drifted from internal source",
                failures,
            )
            require(title in provisional and docket in provisional, f"{docket}: provisional metadata mismatch", failures)

        if drawing_spec_path.is_file():
            drawing_spec = drawing_spec_path.read_text(encoding="utf-8")
            require(
                drawing_spec == expected_drawing_spec,
                f"{docket}: drawing source spec drifted from generator",
                failures,
            )
            for component in (part.strip() for part in item[7].split(";")):
                require(component in drawing_spec, f"{docket}: drawing label missing: {component}", failures)
            require(
                architecture["target"] in drawing_spec,
                f"{docket}: drawing handoff target missing",
                failures,
            )

        for docx_path in (packet_docx, provisional_docx):
            if not docx_path.is_file():
                continue
            try:
                text = docx_text(docx_path)
                require(title in text and docket in text, f"{docket}: DOCX metadata mismatch in {docx_path.name}", failures)
            except (KeyError, ValueError, zipfile.BadZipFile) as exc:
                failures.append(f"{docket}: invalid DOCX {docx_path.name}: {exc}")

    manifest_entries = [
        {
            "docket": f"GP-MEZA-{item[0]}",
            "title": item[2],
            "slug": f"gp-meza-{generator.slug_num(item)}",
            "chain": item[3],
            "boundary": generator.architecture_for(item)["boundary"],
        }
        for item in generator.PACKETS
    ]
    manifest_path = PORTFOLIO_DIR / "GP-MEZA-PORTFOLIO-MANIFEST.md"
    expected_manifest = generator.portfolio_manifest_markdown(manifest_entries)
    require(manifest_path.is_file(), "portfolio manifest is missing", failures)
    if manifest_path.is_file():
        manifest = manifest_path.read_text(encoding="utf-8")
        require(manifest == expected_manifest, "portfolio manifest drifted from generator", failures)
        require(
            len(re.findall(r"^- \*\*GP-MEZA-\d{2}\*\*", manifest, re.MULTILINE)) == 40,
            "portfolio manifest must list exactly 40 candidate register entries",
            failures,
        )

    first_map_path = PORTFOLIO_DIR / "GP-MEZA-01-20-CONNECTION-MAP.md"
    full_map_path = PORTFOLIO_DIR / "GP-MEZA-01-40-CONNECTION-MAP.md"
    require(first_map_path.is_file(), "first-twenty connection map is missing", failures)
    require(full_map_path.is_file(), "full forty-candidate connection map is missing", failures)
    if first_map_path.is_file():
        first_map = first_map_path.read_text(encoding="utf-8")
        for number in range(1, 21):
            require(f"GP-MEZA-{number:02d}" in first_map, f"first-twenty map omits GP-MEZA-{number:02d}", failures)
        require("not a patentability determination" in first_map, "first-twenty map honesty notice missing", failures)
        require("role, authority" in first_map and "receipt state" in first_map, "agent-alignment definition missing", failures)
        expected_ledger = generator.first_twenty_architecture_ledger_markdown()
        first_map_ledger = first_map.split(generator.CANONICAL_LEDGER_START, 1)[-1].split(
            generator.CANONICAL_LEDGER_END, 1
        )[0].strip()
        require(
            first_map_ledger == expected_ledger,
            "first-twenty map architecture ledger drifted from generator",
            failures,
        )
        require(
            "Authorized action proceeds to GP-MEZA-07" not in first_map,
            "first-twenty map bypasses the canonical GP-MEZA-05→06 successor",
            failures,
        )
    if full_map_path.is_file():
        full_map = full_map_path.read_text(encoding="utf-8")
        for number in range(1, 41):
            require(f"GP-MEZA-{number:02d}" in full_map, f"full map omits GP-MEZA-{number:02d}", failures)
        require("not a patentability determination" in full_map, "full map honesty notice missing", failures)
        require("No AtomBeam or NeurPac" in full_map, "full map GP-only boundary missing", failures)
        expected_ledger = generator.first_twenty_architecture_ledger_markdown()
        full_map_ledger = full_map.split(generator.CANONICAL_LEDGER_START, 1)[-1].split(
            generator.CANONICAL_LEDGER_END, 1
        )[0].strip()
        require(
            full_map_ledger == expected_ledger,
            "full map first-twenty architecture ledger drifted from generator",
            failures,
        )
        require(
            "SoD check (GP-MEZA-07)" not in full_map,
            "full map bypasses the canonical GP-MEZA-05→06 successor",
            failures,
        )

    if failures:
        print("GP-MEZA first-twenty consistency check: FAIL", file=sys.stderr)
        for failure in failures:
            print(f"- {failure}", file=sys.stderr)
        return 1

    print("GP-MEZA first-twenty consistency check: PASS")
    print("40 candidates; 10 four-candidate chains; 20 candidate-specific packet/drawing sets verified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())