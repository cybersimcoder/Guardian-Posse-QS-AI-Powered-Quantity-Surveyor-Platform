#!/usr/bin/env python3
"""Read-only evidence inventory for the immutable GP-MEZA draft corpus."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROLES = (
    ("internal_packet_markdown", "applications/{base}.md"),
    ("internal_packet_docx", "applications/{base}.docx"),
    ("provisional_specification_markdown", "applications/{base}-provisional-specification.md"),
    ("provisional_specification_docx", "applications/{base}-provisional-specification.docx"),
    ("drawings_pdf", "applications/{base}-drawings.pdf"),
    ("drawing_source", "drawings/specs/{base}.mjs"),
)
DOCKETS = [f"GP-MEZA-{number:02d}" for number in range(1, 41)]
CRITICAL_DEMO_DOCKETS = {f"GP-MEZA-{number:02d}" for number in range(1, 5)}
REPOSITORY_ROOT = Path(__file__).resolve().parents[1]
DRAWING_PATH_OVERRIDES = {
    "GP-MEZA-13": "applications/gp-meza-13-nucleus-mode-selection-gate-drawings.pdf",
    "GP-MEZA-14": "applications/gp-meza-14-nucleus-field-sequencer-drawings.pdf",
    "GP-MEZA-15": "applications/gp-meza-15-nucleus-codebook-recovery-gate-drawings.pdf",
    "GP-MEZA-16": "applications/gp-meza-16-nucleus-quorum-acceptance-gate-drawings.pdf",
}
RELATED_LEGACY_BASES = {
    "GP-MEZA-13": "gp-meza-13-nucleus-mode-selection-gate",
    "GP-MEZA-14": "gp-meza-14-nucleus-field-sequencer",
    "GP-MEZA-15": "gp-meza-15-nucleus-codebook-recovery-gate",
    "GP-MEZA-16": "gp-meza-16-nucleus-quorum-acceptance-gate",
}


def sha256(path: Path) -> str:
    value = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            value.update(chunk)
    return value.hexdigest()


def docx_text(path: Path) -> str:
    with zipfile.ZipFile(path) as archive:
        xml = archive.read("word/document.xml").decode("utf-8", errors="strict")
    xml = re.sub(r"</w:p\s*>", "\n", xml)
    xml = re.sub(r"<w:tab\s*/>", "\t", xml)
    return re.sub(r"<[^>]+>", "", xml)


def status_ok(text: str, docket: str) -> bool:
    match = re.search(
        r"(?im)^\s*(?:\*\*)?(?:document\s+)?status:(?:\*\*)?\s*([^\r\n]+)",
        text,
    )
    if not match or docket not in text:
        return False
    value = match.group(1).strip()
    return bool(re.search(r"\b(?:in preparation|draft)\b", value, re.I)) and bool(
        re.search(r"\bnot filed\b", value, re.I)
    )


def pdf_sheets(path: Path) -> int:
    if shutil.which("pdfinfo") is None:
        raise OSError("pdfinfo is required for structural PDF page validation")
    completed = subprocess.run(
        ["pdfinfo", str(path)],
        capture_output=True,
        text=True,
        timeout=20,
        check=False,
    )
    if completed.returncode:
        raise OSError(f"pdfinfo rejected PDF (exit {completed.returncode})")
    match = re.search(r"(?m)^Pages:\s+(\d+)\s*$", completed.stdout)
    if not match:
        raise OSError("pdfinfo did not report a page count")
    return int(match.group(1))


def safe_output_path(root: Path, requested: Path) -> Path:
    """Allow generated reports only in workspace tmp/ or the OS /tmp."""
    resolved = requested.resolve()
    immutable = (REPOSITORY_ROOT / "patent-filing").resolve()
    if resolved == immutable or immutable in resolved.parents:
        raise ValueError("report output may not be inside immutable patent-filing inputs")
    allowed = ((REPOSITORY_ROOT / "tmp").resolve(), Path("/tmp").resolve())
    if not any(resolved == base or base in resolved.parents for base in allowed):
        raise ValueError("report output must be inside workspace tmp/ or /tmp")
    return resolved


def expected_from_specs(root: Path) -> tuple[dict[str, str], list[str]]:
    """Specs identify the expected GP-only basename; never rewrite them."""
    expected: dict[str, str] = {}
    errors: list[str] = []
    for path in sorted((root / "patent-filing/drawings/specs").glob("gp-meza-*.mjs")):
        match = re.match(r"gp-meza-(\d\d)-.+\.mjs$", path.name)
        if not match:
            continue
        docket = f"GP-MEZA-{match.group(1)}"
        if docket in expected:
            errors.append(f"{docket}: duplicate drawing source specifications")
        else:
            expected[docket] = path.stem
    for docket in DOCKETS:
        if docket not in expected:
            errors.append(f"{docket}: missing expected drawing source specification")
    return expected, errors


def tooling_proof(root: Path, run: bool) -> dict:
    """Report only executable proof that is actually registered in the repository."""
    engine = root / "lib/gp-meza-critical-demo/index.mjs"
    test = root / "artifacts/api-server/src/services/gpMezaCriticalDemo.test.ts"
    common = {
        "classification": "deterministic software demonstration; not patentability or filing proof",
        "engine": str(engine.relative_to(root)),
        "engineSha256": sha256(engine) if engine.is_file() else None,
        "test": str(test.relative_to(root)),
        "testPresent": test.is_file(),
    }
    execution = {"state": "NOT_RUN"}
    if run:
        if not engine.is_file():
            execution = {"state": "FAILED", "reason": "registered proof engine is missing"}
        else:
            completed = subprocess.run(
                ["node", str(engine), "--verify-self"],
                cwd=root,
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )
            execution = {
                "state": "PASSED" if completed.returncode == 0 else "FAILED",
                "exitCode": completed.returncode,
            }
    by_docket = {}
    for docket in DOCKETS:
        if docket in CRITICAL_DEMO_DOCKETS:
            by_docket[docket] = {
                **common,
                "state": (
                    "DEMONSTRATED"
                    if engine.is_file() and test.is_file() and execution["state"] == "PASSED"
                    else "REGISTERED_NOT_RUN"
                    if engine.is_file() and test.is_file() and execution["state"] == "NOT_RUN"
                    else "INCOMPLETE"
                ),
            }
        else:
            by_docket[docket] = {
                "state": "NOT_REGISTERED",
                "classification": "no executable tooling proof is registered by this verifier",
            }
    return {"execution": execution, "candidates": by_docket}


def inventory(root: Path, baseline: dict | None = None, run_tooling: bool = False) -> dict:
    patent = root / "patent-filing"
    expected, global_failures = expected_from_specs(root)
    candidates = []
    expected_paths: set[str] = set()
    for docket in DOCKETS:
        base = expected.get(docket)
        roles = []
        failures = []
        for role, template in ROLES:
            relative = (
                DRAWING_PATH_OVERRIDES[docket]
                if role == "drawings_pdf" and docket in DRAWING_PATH_OVERRIDES
                else template.format(base=base) if base else None
            )
            path = patent / relative if relative else None
            item = {"role": role, "expectedPath": f"patent-filing/{relative}" if relative else None}
            if not path or not path.is_file():
                item["state"] = "MISSING"
                failures.append(f"{role} missing")
            else:
                expected_paths.add(str(path.relative_to(root)))
                item.update({"state": "PRESENT", "sha256": sha256(path)})
                try:
                    if role.endswith("markdown") and not status_ok(path.read_text(encoding="utf-8"), docket):
                        item["state"] = "STATUS_INACCURATE"
                        failures.append(f"{role} is not explicitly draft/in preparation and not filed")
                    elif role.endswith("docx") and not status_ok(docx_text(path), docket):
                        item["state"] = "STATUS_INACCURATE"
                        failures.append(f"{role} is not explicitly draft/in preparation and not filed")
                    elif role == "drawings_pdf":
                        if docket in DRAWING_PATH_OVERRIDES:
                            item["legacyPathOverride"] = True
                        item["sheetCount"] = pdf_sheets(path)
                        if item["sheetCount"] != 3:
                            item["state"] = "SHEET_COUNT_MISMATCH"
                            failures.append(f"drawings_pdf has {item['sheetCount']} sheets, expected 3")
                except (OSError, UnicodeDecodeError, KeyError, zipfile.BadZipFile) as exc:
                    item["state"] = "UNREADABLE"
                    failures.append(f"{role} unreadable: {exc}")
            roles.append(item)

        title = None
        if base:
            spec = patent / f"drawings/specs/{base}.mjs"
            found = re.search(r"^\s*title:\s*['\"](.*?)['\"],?\s*$", spec.read_text(encoding="utf-8"), re.M)
            title = found.group(1) if found else None
        if baseline:
            prior = next((x for x in baseline.get("candidates", []) if x.get("docket") == docket), None)
            prior_files = {
                x.get("expectedPath"): x.get("sha256")
                for x in (prior or {}).get("canonicalFiles", [])
            }
            for item in roles:
                prior_digest = prior_files.get(item["expectedPath"])
                if prior_digest and item.get("sha256") != prior_digest:
                    item["state"] = "DIGEST_MISMATCH"
                    failures.append(f"{item['role']} digest differs from supplied baseline")
        related_legacy = []
        legacy_base = RELATED_LEGACY_BASES.get(docket)
        if legacy_base:
            for suffix in (".md", ".docx"):
                legacy_path = patent / f"applications/{legacy_base}{suffix}"
                if legacy_path.is_file():
                    relative_legacy = str(legacy_path.relative_to(root))
                    expected_paths.add(relative_legacy)
                    related_legacy.append({
                        "path": relative_legacy,
                        "sha256": sha256(legacy_path),
                        "classification": "explicitly retained noncanonical legacy packet",
                    })
        candidates.append({
            "docket": docket, "title": title, "expectedBase": base,
            "status": "internal draft evidence only — not filed",
            "canonicalFiles": roles,
            "relatedLegacyFiles": related_legacy,
            "materialsPosture": "VERIFIED" if not failures else "INCOMPLETE",
            "failures": failures,
        })

    observed = {
        str(path.relative_to(root))
        for directory in (patent / "applications", patent / "drawings/specs")
        for path in directory.glob("gp-meza-*") if path.is_file()
    }
    alternates = sorted(observed - expected_paths)
    for path in alternates:
        match = re.search(r"gp-meza-(\d\d)-", path)
        global_failures.append(
            f"GP-MEZA-{match.group(1) if match else 'unknown'}: unselected alternate {path}"
        )
    proof = tooling_proof(root, run_tooling)
    for candidate in candidates:
        candidate["toolingProof"] = proof["candidates"][candidate["docket"]]
    return {
        "schemaVersion": "gp-meza-evidence-verification-report/v1",
        "portfolio": "GP-MEZA",
        "provenance": {
            "validator": "scripts/validate-gp-meza-portfolio.py",
            "digestAlgorithm": "SHA-256",
            "timestamp": None,
            "mode": "read-only inventory of immutable evidence inputs",
        },
        "boundary": {"scope": "GP-only", "filingStatus": "internal drafts/in preparation — not filed"},
        "interpretation": (
            "VERIFIED materials means only that expected immutable files are present, readable, "
            "status-bounded, and digestable. It does not prove patentability, inventorship, "
            "ownership, enablement, field performance, compliance, or filing."
        ),
        "toolingProofExecution": proof["execution"],
        "candidates": candidates,
        "alternates": alternates,
        "globalFailures": global_failures,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--range", dest="selected", choices=("01-20", "21-40", "01-40"))
    parser.add_argument("--report", type=Path, help="optional observed-state JSON report path")
    parser.add_argument("--baseline", type=Path, help="prior evidence report used only for digest comparison")
    parser.add_argument(
        "--run-tooling-proof",
        action="store_true",
        help="execute registered deterministic proof tooling (currently GP-MEZA-01 through -04)",
    )
    args = parser.parse_args()
    try:
        baseline = json.loads(args.baseline.read_text(encoding="utf-8")) if args.baseline else None
    except (OSError, json.JSONDecodeError) as exc:
        parser.error(f"cannot read baseline report: {exc}")
    report = inventory(args.root.resolve(), baseline, args.run_tooling_proof)
    if args.report:
        try:
            report_path = safe_output_path(args.root.resolve(), args.report)
        except ValueError as exc:
            parser.error(str(exc))
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2, sort_keys=True))
    if args.selected:
        start, end = {"01-20": (1, 20), "21-40": (21, 40), "01-40": (1, 40)}[args.selected]
        candidates = report["candidates"][start - 1:end]
        selected_dockets = {f"GP-MEZA-{number:02d}" for number in range(start, end + 1)}
        scoped_global = [
            failure for failure in report["globalFailures"]
            if any(docket in failure for docket in selected_dockets)
        ]
        failed = scoped_global or [x["docket"] for x in candidates if x["materialsPosture"] != "VERIFIED"]
    else:
        failed = report["globalFailures"] or [x["docket"] for x in report["candidates"] if x["materialsPosture"] != "VERIFIED"]
    if args.run_tooling_proof and report["toolingProofExecution"]["state"] == "FAILED":
        failed = failed or ["registered tooling proof failed"]
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())