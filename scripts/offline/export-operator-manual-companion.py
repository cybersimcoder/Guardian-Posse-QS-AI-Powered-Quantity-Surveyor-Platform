#!/usr/bin/env python3
"""Export the GP-OPS-001 PDF and its installation bookmark workbook together."""
import hashlib
import importlib.util
import json
from pathlib import Path

import xlsxwriter

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("operator_pdf", HERE / "export-operator-manual-pdf.py")
pdf_export = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pdf_export)

# Navigation and short safety reminders only. The maintained PDF supplies the
# procedure and is the sole source of titles, order within each WI, and pages.
DESKTOP_ROWS = [
    ("1-identify-the-target-and-verify-the-media", "Verify release media",
     "{media}", "Wrong architecture, mismatched bytes, missing approval or required signing evidence."),
    ("2-install-and-verify-as-the-intended-user", "Use the platform-specific path",
     "{profile}", "Do not elevate, bypass policy, or switch to a network installer after failure."),
    ("3-recover-safely-on-a-stop", "Preserve the existing profile on a hold",
     "Compare the exact occupied app, shortcut or staging paths with the custodian.",
     "Do not overwrite a mismatch or remove a lock without confirming it is abandoned and getting approval."),
    ("4-record-acceptance-separately", "Witness acceptance on the target",
     "Verify GUI startup and reboot, loopback model, advisory receipt and denied unauthorized use.",
     "Installer verification is not runtime acceptance. SpiderClaw service acceptance is separate."),
]

TARGETS = {
    "Mac Hub": ("Full Apple Silicon Hub; fresh setup or separately approved migration.", [
        ("appendix-existing-mac-preservation-first-plan", "Existing working Mac: review first",
         "Identify retained runtime, identities and recovery plan.", "The preservation-first plan authorizes preparation only."),
        ("i-01-establish-the-site-card-and-change-authority", "Confirm topology and site authority",
         "Named roles, change approval, commissioned ports, owners and recovery responsibilities.",
         "No site approval, unknown ownership or unresolved native RTOS requirement."),
        ("i-02-confirm-source-and-approve-its-exact-revision", "Approve and pin the exact source",
         "Review the canonical master commit and checks. Continue to I-03 for staging only.",
         "Missing independent approval or SOURCE_PIN_VERIFIED."),
        ("i-04-prepare-recovery-and-distinguish-fresh-from-migration", "Choose fresh, migration or offline",
         "Read I-04–I-06. Existing Hub needs a consistent DB backup and witnessed isolated restore.",
         "Unknown service, no recovery evidence, or a cold offline Mac missing same-target preparation."),
        ("i-07-install-the-complete-hub-once", "Install the approved profile once",
         "Verified source; qualified native toolchain and Isabelle2024 proof gate. Read the critical-stack checklist.",
         "Do not substitute skipped proofs, overwrite a retained Hub, or start a second supervisor."),
        ("i-08-confirm-core-startup-models-identity-and-application-state", "Commission the required stack",
         "Read I-08–I-11 for startup, models, Nucleus, SpiderClaw, RTOS and the assigned Pis.",
         "Hosted RTOS evaluation is not native service acceptance. Do not rotate retained identities."),
        ("i-12-accept-every-required-capability-or-retain-a-visible-hold", "Witness acceptance and hand over",
         "Apply I-12 and I-13: retained capability evidence, recovery witness and approved daily site card.",
         "An installer exit, product page, heartbeat or CI result is not acceptance."),
    ]),
    "Pi 1": ("Existing Sovereign Pi 1; this is not an enrollment or reinstallation guide.", [
        ("i-11-verify-assigned-pi-capabilities-without-replacing-their-identities", "Confirm the Pi 1 assignment",
         "Assigned Sovereign role and preserved Ed25519 identity; use the approved console or SSH path.",
         "Wrong Pi, wrong owner or unconfirmed role. Do not reuse Pi 2 credentials."),
        ("wi-pi1-01-check-the-installed-sovereign-pi-1", "Check the installed fleet agent and identity",
         "Maintained agent and delegated local status authority; sudo only where approved.",
         "Missing key, stale replay, wrong owner or role, or full evidence storage. Do not reinstall or clear the spool."),
        ("i-12-accept-every-required-capability-or-retain-a-visible-hold", "Verify Hub receipt and recovery evidence",
         "Require fresh owner-bound signed Hub evidence, sequence continuity and witnessed recovery.",
         "Local observation or historical replay is not current Hub admission."),
    ]),
    "Pi 2": ("Assigned HaK5 Pi 2; installation and readiness reference only.", [
        ("i-11-verify-assigned-pi-capabilities-without-replacing-their-identities", "Identify the assigned role and site scope",
         "Preserve independent credentials. A fresh ARM64 installation requires separate approval.",
         "Do not replace a working Pi to clear a dashboard or substitute Pi 1 or a third collector role."),
        ("wi-pi2-01-check-assessment-readiness-without-starting-a-scan", "Review installed readiness",
         "Physical Pi 2, reviewed image and service map, and delegated readiness authority.",
         "Unknown tool ownership, missing required tools, unapproved interface or no result-return path."),
        ("i-12-accept-every-required-capability-or-retain-a-visible-hold", "Retain the acceptance hold",
         "The reviewer needs separately authorized activity and actual terminal evidence.",
         "Boot readiness is not execution authority; this workbook does not provide scan steps."),
    ]),
    "Pi Desktop": ("Optional shortcut for an existing Raspberry Pi OS Desktop session.", [
        ("wi-pi-desktop-01-add-or-remove-the-guardian-posse-pi-shortcut", "Confirm scope and approved destination",
         "Intended desktop user, Python 3.9+, default browser, xdg-open and the existing Desktop folder.",
         "Skip on headless devices. Stop if the role-specific URL is unknown or contains credentials."),
        ("wi-pi-desktop-01-add-or-remove-the-guardian-posse-pi-shortcut", "Follow the shortcut work instruction",
         "Use reviewed source without sudo. Witness browser handoff and normal sign-in and role checks.",
         "A shortcut does not prove destination reachability or grant authority. Use the same WI for removal."),
    ]),
    "Windows LSOA": ("Standalone Jacob/LSOA desktop client; Windows x86_64 only.", [
        (anchor, action, prereq.format(
            media="Approved v0.1.0 Windows x64 media and manifest; PowerShell 5.1+, WMI and Windows Script Host.",
            profile="Intended Windows user; reviewed source and the Windows PowerShell procedure.",
        ), stop) for anchor, action, prereq, stop in DESKTOP_ROWS
    ]),
    "Linux LSOA": ("Standalone Jacob/LSOA desktop client; native Linux x86_64 or aarch64.", [
        (anchor, action, prereq.format(
            media="Matching approved v0.1.0 media and manifest; Bash, Node, GNU coreutils/tar, readelf and Electron dependencies.",
            profile="Intended Linux user; reviewed source and the Linux terminal procedure. GUI needed for launch verification.",
        ), stop) for anchor, action, prereq, stop in DESKTOP_ROWS
    ]),
}


def write_workbook(destination, record):
    forest, green, yellow, ink = "#0C1812", "#234C37", "#FFD23F", "#192820"
    with xlsxwriter.Workbook(destination) as book:
        book.set_properties({"title": "Guardian Posse Installation Bookmarks", "subject": record["edition"]})
        formats = {
            "title": book.add_format({"bold": True, "font_size": 22, "bg_color": forest, "font_color": "white", "valign": "vcenter"}),
            "bar": book.add_format({"bold": True, "bg_color": green, "font_color": "white", "valign": "vcenter", "text_wrap": True}),
            "note": book.add_format({"bold": True, "bg_color": "#FFF3C8", "font_color": ink, "valign": "vcenter", "text_wrap": True}),
            "selector": book.add_format({"bold": True, "bg_color": yellow, "font_color": ink, "valign": "vcenter"}),
            "plain": book.add_format({"font_color": ink, "valign": "vcenter", "text_wrap": True}),
            "link": book.add_format({"font_color": green, "bold": True, "underline": 1, "valign": "vcenter"}),
            "hash": book.add_format({"font_color": green, "font_name": "Consolas", "font_size": 10, "valign": "vcenter"}),
        }
        bands = [book.add_format({"bg_color": bg, "font_color": ink, "valign": "top", "text_wrap": True})
                 for bg in ("#EFF5EF", "#FFFFFF")]
        start = book.add_worksheet("Start Here")
        start.hide_gridlines(2)
        start.set_tab_color(yellow)
        start.set_column("A:A", 22)
        start.set_column("B:B", 25)
        start.set_column("C:D", 26)
        start.merge_range("A1:D1", "Guardian Posse | Installation Bookmarks", formats["title"])
        start.set_row(0, 42)
        start.merge_range("A2:D2", record["edition"] + "  /  Assembly " + record["assembly"], formats["bar"])
        start.set_row(1, 24)
        start.merge_range("A4:D4", "QUICK REFERENCE ONLY — Read the full PDF procedure before acting. This workbook grants no approval or acceptance.", formats["note"])
        start.set_row(3, 30)
        start.write("A6", "Choose a target", formats["plain"])
        first = next(iter(TARGETS))
        start.write("B6", first, formats["selector"])
        start.data_validation("B6", {"validate": "list", "source": list(TARGETS),
                                     "error_title": "Choose a listed target", "error_message": "Use the target dropdown."})
        start.write_formula("C6", """=HYPERLINK("#'"&B6&"'!A1","Open selected tab")""", formats["link"], "Open selected tab")
        start.set_row(5, 26)
        start.merge_range("A8:D8", "Target directory · direct links also work without the selector", formats["bar"])
        start.set_row(7, 24)
        for index, (name, (scope, rows)) in enumerate(TARGETS.items(), 8):
            start.write_url(index, 0, f"internal:'{name}'!A1", formats["link"], name)
            start.merge_range(index, 1, index, 3, scope, formats["plain"])
            start.set_row(index, 26)
            sheet = book.add_worksheet(name)
            sheet.hide_gridlines(2)
            sheet.set_tab_color(green)
            for col, width in enumerate((7, 29, 41, 9, 43, 45)):
                sheet.set_column(col, col, width)
            sheet.merge_range("A1:F1", name + " | Installation bookmarks", formats["title"])
            sheet.set_row(0, 38)
            sheet.merge_range("A2:F2", scope, formats["bar"])
            sheet.set_row(1, 25)
            sheet.merge_range("A3:F3", f'Quick reference only · {record["edition"]} / {record["assembly"]} · Pages refer to the companion PDF.', formats["note"])
            sheet.set_row(2, 25)
            sheet.write_url("B4", "internal:'Start Here'!A1", formats["link"], "Back to Start Here")
            sheet.write_row("A5", ("Step", "Bookmark", "PDF section", "Page", "Prerequisites / check", "Stop / acceptance limit"), formats["bar"])
            sheet.set_row(4, 27)
            for step, (anchor, label, prerequisite, stop) in enumerate(rows, 1):
                section = record["sections"][anchor]  # Fail if the current PDF lost a required section.
                sheet.write_row(step + 4, 0, (step, label, section["title"], section["page"], prerequisite, stop), bands[(step - 1) % 2])
                sheet.set_row(step + 4, 52)
            sheet.freeze_panes(5, 2)
            sheet.autofilter(4, 0, 4 + len(rows), 5)
            sheet.set_landscape()
            sheet.fit_to_pages(1, 1)
            sheet.repeat_rows(0, 4)
            sheet.print_area(0, 0, 4 + len(rows), 5)
        start.merge_range("A16:D16", "Match this exact PDF edition", formats["bar"])
        start.set_row(15, 24)
        start.merge_range("A17:D17", record["pdf"] + " · Use the printed page number or PDF bookmarks.", formats["plain"])
        start.merge_range("A18:D18", "SHA-256: " + record["pdfSha256"], formats["hash"])
        start.set_row(17, 22)
        start.merge_range("A20:D20", "Page references apply only to the matched PDF. An installer exit or health check is not target acceptance.", formats["note"])
        start.set_row(19, 32)
        start.set_landscape()
        start.fit_to_pages(1, 1)
        start.print_area("A1:D20")


def main():
    pdf = pdf_export.export_pdf()
    record = json.loads((pdf.parent / "manual-pdf-export.json").read_text())
    if hashlib.sha256(pdf.read_bytes()).hexdigest() != record["pdfSha256"]:
        raise ValueError("PDF did not match its page-reference record")
    destination = pdf.parent / "Guardian-Posse-Installation-Bookmarks.xlsx"
    write_workbook(destination, record)
    print(destination.relative_to(pdf_export.ROOT))


if __name__ == "__main__":
    main()
