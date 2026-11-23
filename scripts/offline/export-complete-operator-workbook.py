#!/usr/bin/env python3
"""Build a populated workbook from an explicitly selected, immutable operator PDF.

No installer, service, credentials, or target device is accessed. Repository
supplements remain visibly separate from the operator-selected final PDF.
"""
import argparse
import hashlib
import json
import math
import re
import textwrap
from pathlib import Path

import pymupdf
import xlsxwriter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "generated-artifacts/guardian-posse-operator-manual"
NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"

SUPPLEMENTS = {
    "Mac Install Supplement": "docs/offline-edition/FULL_HUB_INSTALL.md",
    "Nucleus Live Supplement": "scripts/offline/mac-nucleus-production-installation.md",
    "Desktop Install": "docs/offline-edition/LSOA_WINDOWS_LINUX_INSTALL.md",
    "Pi 1 Install Supplement": "docs/offline-edition/SOVEREIGN_PI1_GPRTOS_INSTALLATION.md",
    "SpiderClaw Service": "scripts/spiderclaw-service/README.md",
    "PCM4 Ceremony": "scripts/pcm4-ceremony-kit/README.md",
}

APP_CHECKS = {
    "guardian-qs": ("Guardian QS", "Create a disposable non-sensitive project with the authorized local account; save, reload and reopen it. Confirm another unauthorized account cannot read or modify it."),
    "forward-plan-engine": ("Forward Plan Engine", "In a disposable project, add activities and dependencies, save and reload the schedule, run a scoped calculation and export its result. Review assumptions; simulated results are not actual progress."),
    "guardianposse-grid": ("Guardian Posse Grid", "Open the installed Grid against its configured API; distinguish missing or stale evidence from verified evidence. Confirm private receipt views require the correct owner and role."),
    "guardian-crm": ("Guardian CRM", "Use a disposable contact, log a meeting, reload and reopen its history. Check workspace ownership and export access without changing real recruiting or customer records."),
    "verified-legal-ai": ("Verified Legal AI", "Use an approved non-sensitive test document, inspect its verification result and references, and verify a tampered copy is rejected. Retain limitations; verification is not legal advice."),
    "ai-governance-evidence": ("AI Governance Evidence", "Create a disposable non-sensitive evidence record, retain its provenance and review state, save/reload it and verify unauthorized access is denied. Mapping is not certification."),
    "kojie-tools": ("Kojie Nuclear Calculator Suite", "Open an approved calculator with known reference inputs and units; compare its result to an independently checked expected result and test export. No field release or calibration authority follows."),
    "kojie-talent-scout": ("Talent Scout", "Use a synthetic resume and test job, confirm parsed fields and job-specific candidate history survive reload, and check workspace denial. Do not email, submit candidates or contact employers in this check."),
    "sovereign-wl-composer": ("Sovereign WL Composer", "Configure a disposable customer workspace, save its branding and project binding, reopen its customer route and test allowed and denied roles. No automatic customer CUI admission or mailbox sharing."),
    "lsoa-desktop-agent": ("Sovereign Desktop Agent page", "Verify the product page and correct platform media are accessible. Separately install the approved native client and check GUI, local IPC/model and protected action denial; the web page is not the executable."),
    "autospec": ("AutoSpec", "Open the commissioned application and submit non-sensitive representative inputs only within its documented workflow. Save/reload and inspect the generated specification with a human reviewer. If media or workflow is missing, record BLOCKED rather than substitute another app."),
}

APP_PRODUCTS = {
    "guardian-qs": "guardian-qs", "kojie-suite": "kojie-tools",
    "kojie-free": "kojie-tools", "ai-governance": "ai-governance-evidence",
    "guardian-crm": "guardian-crm", "forward-plan": "forward-plan-engine",
    "sovereign-wl": "sovereign-wl-composer", "verigate": "guardianposse-grid",
}

SPECIAL = {
    "gp-rtos": (
        "Hosted POSIX proof runtime; native service acceptance is separate.",
        "Use the final PDF WI-RTOS-00 through WI-RTOS-06 in RTOS Instructions. On Mac use the Mac SDK-specific checker, not Linux package commands. On Linux/Pi the reviewed native/gp-rtos-harness Makefile supports make run.",
        "Preserve the exact source, compiler/SDK, five roundtrip results and receipt evidence. Independently verify signed media and stage only under the approved native-service gate.",
        "A Linux binary is not Mac media. Do not activate a native service until its signature, adapter and physical acceptance gates pass. Hosted success does not establish WCET or hardware isolation."),
    "pen-testing-pi": (
        "Existing Pi 2 pentesting/HaK5 identity; fresh ARM64 target only under separate approval.",
        "Preserve the installed Pi 2 and its keys. For a separately approved fresh target review scripts/spiderclaw-pi/install-pentest-pi.sh from the pinned source; the PDF identifies this installer, not a universal invocation. Complete WI-PI2-01 readiness before any campaign.",
        "Use WI-PI2-02 for exact bounded engagement registration/readback and WI-PI2-03 for execution through the accepted adapter. Verify stop, expiry and terminal evidence on the actual target.",
        "No scan on boot. No missing flags, target scope or recipient authority may be guessed. Do not run a fresh installer to clear a dashboard warning."),
    "pcm4-nucleus-edge": (
        "NC2 baseline; signed Codebook Full artifacts need separate workload acceptance.",
        "Install the reviewed Hub/Nucleus path first. For offline ceremony media build the SDK and kit using the exact commands in PCM4 Ceremony; unsigned builder output is BLOCKED_UNSIGNED, not distributable production media.",
        "Keep release signing, Codebook signing and acceptance signing separate. Verify the exact archive, pinned public trust, codebook digest, byte-exact workload record and independent acceptance before promotion.",
        "Production private keys stay offline. A successful build or compression roundtrip is not promotion approval or evidence that the installed runtime uses that book."),
    "nucleus-codebook": (
        "Exact-artifact Codebook lifecycle; no default activation.",
        "Use Nucleus Live Supplement for approved native runtime preparation and PCM4 Ceremony for the full signed-artifact procedure. Preserve the running Codebook while preparing a separate candidate.",
        "Verify strict v2 artifact identity, detached signature and pinned signer; run representative held-out exactness tests, obtain independent acceptance, then explicitly promote and verify installed artifact identity.",
        "Missing signatures, mismatched digest, stale/revoked acceptance or unknown corpus custody blocks promotion. Compression is not encryption."),
    "spiderclaw": (
        "Standalone service package, distinct from integrated Hub SpiderClaw and the separate Pi profile.",
        "Use the full SpiderClaw Service worksheet for package preparation and lifecycle scope. servicectl.sh dispatches Linux systemd/macOS launchd operations; Windows uses windows/SpiderClawService.ps1 under elevated PowerShell. Check the actual package's documented arguments before a mutating operation.",
        "Confirm target architecture, independent media trust, non-conflicting service roots/listeners and configured local model. Witness local API, Ollama version and model listing probes, then approved restart/reboot and action-adapter denial.",
        "The supplied package README does not establish one universally approved install invocation. Missing exact package configuration is a release gate, not permission to invent flags. No active scanning or remediation follows from service supervision."),
}

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def chunks(text, size=650):
    """Keep all extracted characters, while limiting wrapped row height."""
    parts, current = [], ""
    for line in text.splitlines(keepends=True):
        if current and len(current) + len(line) > size:
            parts.append(current)
            current = ""
        while len(line) > size:
            if current:
                parts.append(current)
                current = ""
            parts.append(line[:size])
            line = line[size:]
        current += line
    if current:
        parts.append(current)
    assert "".join(parts) == text
    return parts


def catalogue():
    path = ROOT / "artifacts/guardian-qs/src/pages/Products.tsx"
    text = path.read_text()
    text = text[text.index("export const PRODUCTS:"):text.index("export const PRODUCTS:") + 40000]
    products = []
    for block in re.split(r'(?=^    id: ")', text, flags=re.M)[1:]:
        get = lambda key: re.search(r'^    ' + key + r': "([^"]+)"', block, re.M)
        if not all(get(k) for k in ("id", "name", "group", "ctaHref")):
            continue
        products.append({key: get(key)[1] for key in ("id", "name", "group", "ctaHref")})
    if len(products) < 20 or len({p["id"] for p in products}) != len(products):
        raise ValueError("Review catalogue parser before issuing workbook")
    return products, path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", required=True)
    args = parser.parse_args()
    source = (ROOT / args.pdf).resolve()
    original_hash = sha(source)
    pdf = pymupdf.open(source)
    products, product_source = catalogue()
    pages = [page.get_text() for page in pdf]
    edition_match = re.search(r"Revision:\s*([\d.]+)", "\n".join(pages[:5]))
    edition = "GP-OPS-001 Rev. " + edition_match[1] if edition_match else "Edition as printed in attached PDF"
    OUT.mkdir(parents=True, exist_ok=True)
    destination = OUT / "Guardian-Posse-Complete-Operator-Workbook.xlsx"
    book = xlsxwriter.Workbook(destination, {"strings_to_formulas": False, "strings_to_urls": False})
    book.set_properties({"title": "Guardian Posse Complete Operator Workbook", "subject": edition,
                         "comments": "Uploaded final PDF baseline; separately attributed repository supplements. No target acceptance claimed."})
    title = book.add_format({"bold": True, "font_size": 19, "font_color": "white", "bg_color": "#0C1812", "valign": "vcenter"})
    header = book.add_format({"bold": True, "font_color": "white", "bg_color": "#234C37", "text_wrap": True})
    note = book.add_format({"text_wrap": True, "font_color": "#192820", "bg_color": "#FFF3C8", "valign": "top", "font_size": 10})
    body = [book.add_format({"text_wrap": True, "valign": "top", "font_size": 11, "bg_color": c}) for c in ("#EFF5EF", "#FFFFFF")]
    code = book.add_format({"font_name": "Consolas", "font_size": 10, "text_wrap": True, "valign": "top", "bg_color": "#E8EDF0"})
    link = book.add_format({"font_color": "#234C37", "bold": True, "underline": 1})
    sheets = {}
    counts = {}

    def sheet(name, description):
        ws = book.add_worksheet(name)
        sheets[name] = ws
        counts[name] = 0
        ws.hide_gridlines(2)
        ws.set_tab_color("#234C37")
        ws.set_column("A:A", 7)
        ws.set_column("B:B", 29)
        ws.set_column("C:C", 24)
        ws.set_column("D:D", 95)
        ws.set_column("E:E", 27)
        ws.merge_range("A1:E1", name, title)
        ws.set_row(0, 36)
        ws.merge_range("A2:E2", description, note)
        ws.set_row(1, 45)
        ws.write_url("A3", "internal:'Start Here'!A1", link, "Home")
        ws.write_row("A4", ["Order", "Procedure / product", "Step / evidence type", "Full instruction / content", "Source / scope"], header)
        ws.set_row(3, 30)
        ws.freeze_panes(4, 3)
        ws.set_landscape()
        ws.set_paper(9)
        ws.fit_to_pages(1, 0)
        ws.repeat_rows(0, 3)
        ws.set_footer("&LGuardian Posse | " + edition + "&RPage &P of &N")
        ws.set_margins(.25, .25, .4, .4)
        return ws

    def row(name, subject, kind, content, origin, monospace=False):
        for part in chunks(content):
            ws = sheets[name]
            index = counts[name] + 4
            counts[name] += 1
            fmt = body[index % 2]
            ws.write_number(index, 0, counts[name], fmt)
            ws.write_string(index, 1, subject, fmt)
            ws.write_string(index, 2, kind, fmt)
            ws.write_string(index, 3, part, code if monospace else fmt)
            ws.write_string(index, 4, origin, fmt)
            lines = sum(max(1, math.ceil(len(s) / (83 if monospace else 92))) for s in part.splitlines())
            side = max(math.ceil(len(subject)/27), math.ceil(len(origin)/25))
            ws.set_row(index, min(390, max(48, (max(lines, side)+1)*15)))

    sheet("Start Here", "Populated installation and operating workbook. Attached final PDF is authoritative; supplements are not silently substituted revisions. No commands have been executed.")
    sheet("Product Installation", "Every catalogue product is accounted for. Product-specific setup/acceptance steps are planning instructions, not observed target results. Proposed products remain explicitly gated.")
    sheet("Hub Applications", "All eleven application destinations from the maintained checker. Defaults are not discovered customer ports. Shared Hub installation happens once, not once per application.")
    sheet("Final PDF Complete", f"Complete text from all {len(pdf)} pages of the uploaded final PDF, in reading order. PDF line wraps in commands are preserved: use source-verified command blocks, not reconstructed terminal text.")
    for name in ("Mac Installation", "Daily Operations", "Nucleus Compression", "RTOS Instructions", "Pi Role Instructions", "Recovery", "Work Instructions"):
        sheet(name, "Full relevant text from the uploaded final PDF, including prerequisites, authority, expected evidence and stop conditions. PDF-wrapped commands are reference text, not copy/paste-certified.")
    # Preserve every page byte of extracted text independently of topic routing.
    for page_number, text in enumerate(pages, 1):
        row("Final PDF Complete", f"PDF page {page_number}", "Authoritative source text", text, f"Uploaded final PDF · p. {page_number}")
    # Route PDF text by printed section headings; continuation pages retain context.
    heading, category = "Front matter", "Mac Installation"
    section_titles = []
    for number, page in enumerate(pdf, 1):
        if number < 3:
            continue
        pending = []
        pending_key = None
        def flush_pdf():
            nonlocal pending
            if pending and pending_key:
                target, subject, is_code = pending_key
                row(target, subject, "PDF code reference" if is_code else "Final PDF instruction",
                    "".join(pending), f"Uploaded final PDF · p. {number}", is_code)
                pending = []
        for block in page.get_text("dict")["blocks"]:
            if "lines" not in block:
                continue
            text = "\n".join("".join(span["text"] for span in line["spans"]) for line in block["lines"]) + "\n"
            spans = [s for line in block["lines"] for s in line["spans"]]
            if spans and all(s["size"] >= 14 for s in spans):
                heading = text.strip()
                section_titles.append((heading, number))
                if heading.startswith("Part II "): category = "Daily Operations"
                elif heading.startswith("Part III "): category = "Work Instructions"
                elif heading.startswith("I-"): category = "Mac Installation"
                elif heading.startswith("WI-NUC-"): category = "Nucleus Compression"
                elif heading.startswith("WI-RTOS-"): category = "RTOS Instructions"
                elif re.match(r"WI-PI[12]-", heading): category = "Pi Role Instructions"
                elif heading.startswith("WI-REC-") or "preservation-first" in heading.lower(): category = "Recovery"
                elif heading.startswith("WI-"): category = "Work Instructions"
            is_code = any("mono" in s["font"].lower() for s in spans)
            key = (category, heading, is_code)
            if key != pending_key:
                flush_pdf()
                pending_key = key
            pending.append(text)
        flush_pdf()

    # Repository supplements include the actual prose and exact fenced commands.
    sources = [(str(source.relative_to(ROOT)), original_hash, "Operator-selected final PDF", len(pdf))]
    for name, relative in SUPPLEMENTS.items():
        path = ROOT / relative
        text = path.read_text()
        sources.append((relative, sha(path), "Repository supplement; not part of selected PDF", "Text"))
        sheet(name, f"Repository supplement, separately sourced from {relative}. Verify against the approved target release. Exact command blocks are preserved across numbered rows.")
        current, fenced, buffer = "Scope", False, []
        def flush():
            nonlocal buffer
            if buffer:
                row(name, current, "Exact source command — continued in order" if fenced else "Supplement instruction",
                    "".join(buffer), relative, fenced)
                buffer = []
        for line in text.splitlines(keepends=True):
            if line.startswith("```"):
                flush()
                fenced = not fenced
                continue
            if not fenced and re.match(r"^#{1,6} ", line):
                flush()
                current = line.lstrip("# ").strip()
            else:
                buffer.append(line)
        flush()

    master = (ROOT / "docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md").read_text()
    install = re.search(r"## I-07\..*?(?=\n## I-08)", master, re.S)[0]
    install_commands = re.findall(r"```sh\n(.*?)```", install, re.S)
    if len(install_commands) < 2:
        raise ValueError("Reviewed fresh and migration commands unavailable")
    # These commands are supplements; they are never silently substituted into the PDF.
    row("Mac Installation", "Current reviewed installer command", "Supplement — fresh target only", install_commands[0],
        "Repository operations manual I-07; explicit target approval required", True)
    row("Mac Installation", "Current reviewed installer command", "Supplement — migration only", install_commands[1],
        "Repository operations manual I-07; witnessed restore required", True)
    sources.append(("docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md",
                    sha(ROOT / "docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md"), "Only I-07 commands imported as supplement", "Text"))
    checker = ROOT / "scripts/offline/check-full-hub-links.mjs"
    apps = re.findall(r'\["([^"]+)", (\d+), "([^"]+)"\]', checker.read_text())
    assert len(apps) == 11
    sources.extend([(str(checker.relative_to(ROOT)), sha(checker), "Hub inventory", "11 applications"),
                    (str(product_source.relative_to(ROOT)), sha(product_source), "Catalogue coverage, not readiness proof", len(products))])
    for app, port, route in apps:
        display, acceptance = APP_CHECKS[app]
        instructions = [
            ("Installation path", "Included in the full Hub production-baseline profile. Complete site authority, source pinning, recovery, prerequisites and the one-time Mac installation before opening this application. Do not reinstall the whole Hub for a single application failure."),
            ("One-time fresh Hub command", install_commands[0]),
            ("Commission destination", f"Checker default: port {port}, base path {route}. Record the actual commissioned origin and gateway mapping; do not assume the checker default overrides existing listeners. Sign in with the correct local or customer identity."),
            ("Configure and verify", acceptance),
            ("Governance evidence", "Record the approved source/release, actor/workspace/project, representative input/output and actual retained receipt or audit result. Missing adapters or unverifiable evidence remain NOT_VERIFIED. Menu presence and HTTP 200 are not workflow acceptance."),
            ("Failure and recovery", "Preserve records and report the specific application/HTTP error. Check its approved API origin, role and actual listener before changing anything. Do not reset identities, erase data, widen access or start a second supervisor. Use the accepted backup/rollback procedure for authorized changes."),
        ]
        for kind, content in instructions:
            row("Hub Applications", display, kind, content, f"Checker {app}; operator acceptance procedure", "command" in kind.lower())

    for product in products:
        ident, name = product["id"], product["name"]
        row("Product Installation", name, "Catalogue identity",
            f"Catalogue category: {product['group']}. Application entry: {product['ctaHref']}. A catalogue category is not a deployed qualification result.",
            "Current /products source")
        if ident in APP_PRODUCTS:
            app = APP_PRODUCTS[ident]
            port, route = next((p, r) for a, p, r in apps if a == app)
            rows = [
                ("Prerequisites", "Approved Mac Hub site card; canonical pinned source; independent release/media approval; qualified toolchain; model and database configuration; accepted backup/restore for migration; approved local account. No secrets belong in this workbook."),
                ("Install once with Hub", install_commands[0]),
                ("Migration distinction", "Use the separate approved migration command in Mac Installation only after preserving old runtime custody and witnessing isolated restore. Never run the fresh path over a working customer installation."),
                ("Product configuration", f"Open {product['ctaHref']} on the commissioned host. Parent application: {app}, checker port {port}, base path {route}. Confirm actual listener and project/customer identity before creating or importing records."),
                ("Functional acceptance", APP_CHECKS[app][1]),
                ("Recovery and release", "Preserve affected records and error evidence; do not replace keys or rerun the whole installer. Reconcile database and code compatibility before approved rollback. Have the responsible reviewer accept the actual installed workflow; no certification claim."),
            ]
        elif ident in SPECIAL:
            scope, action, checks, stop = SPECIAL[ident]
            rows = [("Target and prerequisites", scope), ("Installation procedure", action),
                    ("Commissioning and acceptance", checks), ("Stop / recovery condition", stop)]
        else:
            rows = [
                ("Release gate", "This catalogue entry is marked proposed. No production installation procedure is established by the selected final PDF. Do not treat its page or API namespace as installable release media."),
                ("Required preparation", f"Identify the exact {name} release, supported OS/architecture, dependency versions, signed media, target network/data boundary, service identity and responsible operator before installation."),
                ("Installation hold", "Keep the current working Hub/Pi identity and runtime unchanged. Obtain a reviewed, version-bound installer with explicit configuration, occupied-path protection and rollback. No fabricated package URL, executable, service label or command is supplied."),
                ("Acceptance required", "Before release, witness installer success, intended-user startup, approved identity/role denial, representative input/output, retained evidence, restart/reboot, backup recovery and approved removal on the specified target."),
                ("Current disposition", "BLOCKED FOR PRODUCTION INSTALLATION — missing qualified release procedure. This is a documented product coverage gap, not an empty placeholder or a claim the product is installed."),
            ]
        for kind, content in rows:
            row("Product Installation", name, kind, content, "Operator synthesis from cited source; not executed", kind == "Install once with Hub")

    # Practical Nucleus procedure beyond bookmarks, with measurements never invented.
    nucleus_steps = [
        ("1 · Declare the path", "Nucleus compresses; PCM governs. Identify the actual approved input stream, encoder host, decoder host, destination owner/workspace, policy and permitted retention. Keep Pi 1 and Pi 2 identities distinct. Do not route all traffic or activate a Codebook merely because the cable is connected."),
        ("2 · Preserve identity", "Inspect retained public bindings under WI-NUC-01. Create missing fresh identities only under WI-NUC-02 authority. Verify independent enrollment of both encoder and decoder; matching email addresses never join local/cloud ownership."),
        ("3 · Commission runtime", "Install the full Hub once through the approved path. Confirm actual encoder/decoder loopback endpoints and service ownership. Health responses show availability only; do not replace retained runtime with a fresh stage just to satisfy a probe."),
        ("4 · Separate manual from live checks", "For an approved manual test, use Encode Payload on the supported API-host NC2 path and Verify Integrity. For native qualification, use Encode live Mac host telemetry with the authorized local identity and actual field services. Manual input must not be presented as live collection."),
        ("5 · Start bounded live observation", "After an accepted one-shot native check, Start live Mac telemetry flow requests one capture every 30 seconds while the page is active. Stop, identity changes and page exit invalidate browser results; reconcile server-side work separately because a stopped page cannot recall a dispatched operation."),
        ("6 · Prove recovery and custody", "Compare exact original/restored bytes and SHA-256; retain actual codec and receiver references. Independently verify owner, policy, signatures, receipt continuity, freshness and final PCM disposition. Codec integrity or a 200 response is not PCM approval."),
        ("7 · Measure actual benefit", "Record input bytes, encoded bytes, full envelope bytes, actual wire bytes, encode/decode duration and end-to-end duration separately. Savings = 100 × (1 − output/input). Report expansion as negative savings. Throughput MiB/s = input bytes / 1,048,576 / elapsed seconds. No measured figures are prefilled."),
        ("8 · Qualify Codebooks separately", "NC2 is the baseline. For Codebook operation retain exact artifact digest, independently pinned signer and detached signature, held-out byte-exact acceptance and separate promotion approval. Never train or activate a new book as an automatic repair. Keep private authority keys offline."),
        ("9 · Handle failures", "On hash mismatch, unknown receiver identity, stale/revoked authority or incomplete receipt evidence: stop the affected transfer, retain sanitized diagnostic evidence and preserve the prior accepted runtime/book. Do not resend an uncertain action blindly, switch to synthetic data or label unknown savings successful."),
        ("10 · Handover", "Have the responsible reviewer accept the witnessed stream and recovery behavior. Record the source/release, device roles, configured endpoints, codec/book identity, approved policy, actual net savings and unresolved restrictions. Approval for one stream never certifies every product."),
    ]
    for kind, content in nucleus_steps:
        row("Nucleus Compression", "Nucleus + PCM commissioning", kind, content,
            "Operator synthesis; PDF WI-NUC + Nucleus Live Supplement")

    sheet("Sources and Limits", "Source identity and explicit coverage limits. Checksums identify bytes; they are not publisher signatures or customer acceptance.")
    for path, digest, role, extent in sources:
        row("Sources and Limits", path, role, f"SHA-256: {digest}\nExtent: {extent}", path)
    for subject, content in [
        ("Final versus supplemental", f"The operator-selected PDF is {edition}, {len(pdf)} pages. Repository supplements can be newer. Conflicts require source/target review; the workbook does not silently revise the selected PDF."),
        ("Command copying", "Final PDF text preserves print wrapping; do not paste reconstructed PDF commands into a terminal. Supplement command rows preserve exact source text; join consecutive continuation rows without adding characters. Site-specific paths, identities and authority remain required inputs, not invented values."),
        ("All-product scope", f"All {len(products)} current catalogue entries and all eleven Hub applications are included. Proposed products have explicit release gates. A missing approved installer cannot be honestly replaced with made-up commands."),
        ("Physical acceptance", "No installation, restart, scan, remote send, enrollment, key generation or device acceptance was performed. Workbook navigation and content verification are not a target qualification."),
    ]:
        row("Sources and Limits", subject, "Boundary", content, "Workbook delivery scope")

    for subject, kind, content in [
        ("Purpose", "Fully populated reference", "This workbook contains the entire uploaded PDF text plus topic-specific instructions, product installation/acceptance steps, all eleven application destinations and exact separately sourced supplemental command blocks. It is not just a bookmark directory."),
        ("Source of truth", "Final PDF", f"{source.name}\n{edition} · {len(pdf)} pages\nSHA-256: {original_hash}\nKeep this exact PDF; no replacement PDF is issued."),
        ("Read in order", "Installation sequence", "1. Read site authority and recovery requirements in Mac Installation.\n2. Select the product and target in Product Installation / Hub Applications.\n3. Use the corresponding full procedure, including Nucleus, RTOS and Pi commissioning.\n4. Witness acceptance, then use Daily Operations.\n5. Preserve evidence and follow Recovery on failure."),
        ("Authority", "Before any command", "Document actual target, approved source, media trust, operator, scope and rollback. Do not place secrets in the workbook. Unknown site values remain required operator inputs; nothing here grants new installation, scanning, production signing or CUI authority."),
    ]:
        row("Start Here", subject, kind, content, "Workbook instructions")
    for name in list(sheets):
        if name == "Start Here":
            continue
        row("Start Here", name, "Open full worksheet", f"{counts[name]} populated instruction/content rows. Use the link in the Source column to open this sheet.", "Internal worksheet")
        sheets["Start Here"].write_url(counts["Start Here"]+3, 4, f"internal:'{name}'!A1", link, "Open " + name)
    for name, ws in sheets.items():
        ws.autofilter(3, 0, counts[name]+3, 4)
        ws.print_area(0, 0, counts[name]+3, 4)
    book.close()
    assert sha(source) == original_hash, "Authoritative PDF changed unexpectedly"
    report = {"sourcePdf": str(source.relative_to(ROOT)), "sourceSha256": original_hash,
              "edition": edition, "pdfPages": len(pdf), "catalogueProducts": len(products),
              "hubApplications": len(apps), "sheets": counts, "workbookSha256": sha(destination),
              "scope": "Document export only; no target commands executed."}
    (OUT / "complete-workbook-verification.json").write_text(json.dumps(report, indent=2)+"\n")
    print(json.dumps(report, indent=2))
    print(destination.relative_to(ROOT))


if __name__ == "__main__":
    main()
