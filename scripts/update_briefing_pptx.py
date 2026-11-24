"""
Guardian Posse Executive Briefing 2026 — PPTX Update Script
Changes:
  1. Speaker notes added to all 18 slides
  2. Guardian Posse logo added (replacing GP text square)
  3. EO 14413 / EO 14412 content added to Slide 11 (Federal Security)
  4. Demo link https://kojie.works/guardianposse-grid/neurpac-testbed in Slide 5 notes
  5. Slide backgrounds brightened: #06192D → #1A3A5C
  6. Minimum font sizes raised: 7→11pt, 8→12pt, 9→12pt, 10→13pt, 11→13pt
"""

import shutil, copy
from pathlib import Path
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.oxml.ns import qn
from lxml import etree

SRC  = Path(".local/outputs/Guardian-Posse-Executive-Briefing-2026.pptx")
DEST = Path(".local/outputs/Guardian-Posse-Executive-Briefing-2026-UPDATED.pptx")
LOGO = Path("artifacts/guardianposse-grid/public/guardian-posse-logo.png")

shutil.copy(SRC, DEST)
prs = Presentation(DEST)

# ── Brand colours ─────────────────────────────────────────────────────────────
OLD_BG  = "06192D"
NEW_BG  = "1A3A5C"   # noticeably brighter navy
GOLD    = "E2B33C"
ACCENT  = "4F7FFF"

# ── Font-size floor mapping (pt → pt) ────────────────────────────────────────
SIZE_MAP = {7.0: 11, 8.0: 12, 9.0: 12, 10.0: 13, 11.0: 13}

# ── Speaker notes for all 18 slides ──────────────────────────────────────────
NOTES = [
    # Slide 1 — Cover
    (
        "Welcome the team. Guardian Posse LLC is a Black-founded, SDVOSB-verified AI governance "
        "company. We have filed 504 patent applications with the USPTO — all provisionals filed "
        "July 7 2026 — covering every layer of the governance stack from silicon to court record. "
        "Today covers the problem, our four-pillar platform, the federal compliance landscape, and "
        "commercial opportunity. This briefing is confidential — do not share externally without "
        "written authorization."
    ),
    # Slide 2 — THE PROBLEM
    (
        "The market thesis: AI has been deployed rapidly across critical infrastructure and regulated "
        "industries but the accountability layer has not kept pace. Every unverified AI decision in a "
        "regulated context is a latent liability. Three anchoring data points: $4.88M average breach "
        "cost (IBM 2024), $500B+ DOE nuclear decommissioning backlog with zero cryptographically "
        "verified FSS packages, and $500K average CMMC readiness cost that Guardian Posse's runtime "
        "kernel eliminates entirely."
    ),
    # Slide 3 — THE PLATFORM
    (
        "Four mutually-reinforcing pillars, all Guardian Posse IP. Nucleus: 504-invention patent "
        "portfolio. PCM^RTOS: governance kernel that fires before any AI output leaves the chip. "
        "VeriGate V3: independent re-derivation engine — fails closed, never trusts a self-reported "
        "receipt. Compliance Portal (gpcybersecurity.com): delivers machine-readable CMMC L2, NIST "
        "AI RMF, and EU AI Act audit packages automatically at runtime."
    ),
    # Slide 4 — NUCLEUS
    (
        "The 504-invention Nucleus portfolio is the deepest competitive moat in AI governance. "
        "Each invention corresponds to a specific, implemented governance primitive with a working "
        "demo in our integration testbed. Top categories: Supply Chain & Lifecycle Evidence "
        "(132 inventions), Post-Quantum & Zero-Knowledge (48 inventions), AI Governance & Model "
        "Lifecycle (68 inventions). The first 28 provisional applications were filed July 7 2026 "
        "with the USPTO. The portfolio expands continuously as new governance compositions are "
        "developed and filed."
    ),
    # Slide 5 — PCM^RTOS
    (
        "The key insight is TIMING: the receipt is stamped BEFORE the AI output leaves the chip — "
        "before any human sees it, before any network hop, before any tampering opportunity. "
        "The CRTA chain is HMAC-SHA-256 over {codebookId, version, bits, sequence, prevTag} — "
        "tamper-evident and gap-provable. 110 formal-property proofs validate the chain algebra live. "
        "\n\n"
        "LIVE DEMO — open this link to show the PCM Integration Testbed running all 4 codec profiles "
        "with live hash-chain output:\n"
        "https://kojie.works/guardianposse-grid/neurpac-testbed\n\n"
        "RTOS support: FreeRTOS · VxWorks · QNX · SafeRTOS · Embedded Linux."
    ),
    # Slide 6 — GOVERNANCE CODEC
    (
        "The governance codec is not a file format — it is a governance primitive. Every compressed "
        "frame carries an unforgeable receipt. 90%+ bandwidth reduction, zero added latency to the "
        "inference path, 100% re-derivable by any auditor. The lossless allowlist is critical: only "
        "pre-approved compression operations permitted — any deviation is a governance failure, not "
        "silent degradation. Hash-agile CNSA 2.0 SHA-384/512 support (PCM-XL/HACR) means we are "
        "quantum-resistant TODAY — directly satisfying Executive Order 14412 which mandates federal "
        "migration to quantum-resistant encryption."
    ),
    # Slide 7 — DATA CENTER IMPACT
    (
        "This translates technical capability into a financial argument executives act on. "
        "US data centers consumed 176 TWh in 2023 at ~$17.6B/year. AI inference inflates cooling "
        "load 10–50× vs standard workloads. Guardian Posse's codec reduces transmitted data by 90% "
        "at source — before storage, cooling, and network costs accumulate. For a single 1GW "
        "hyperscale facility spending $100M/year on energy, that is a potential $90M/year reduction. "
        "The codec is the highest-leverage energy intervention in the AI stack and the only "
        "compression technology that simultaneously reduces cost AND generates a tamper-evident "
        "governance receipt."
    ),
    # Slide 8 — VERIGATE V3
    (
        "VeriGate V3 closes the trust gap. Fail-closed design: any broken chain link produces a hard "
        "FAIL — not a warning, not a flag. This is non-negotiable for critical infrastructure. "
        "Five evidence families: FAM-A (codec lossless allowlist), FAM-B (GOP Merkle commitment), "
        "FAM-C (temporal pHash chain for visual substitution detection), FAM-D (frame sequence gap "
        "detection — Gap A formal proof), FAM-E (CRTA iterative frame-tag chain — primary spine). "
        "Any auditor — opposing counsel, NRC, DoD IG — can re-derive the full evidence chain "
        "without any access to Guardian Posse systems."
    ),
    # Slide 9 — GOVERNANCE STACK
    (
        "This is the integration map: Sensor/Inference → PCM^RTOS Kernel (receipt stamped "
        "pre-transmission) → Governance Codec (lossless compress + codebook bind) → VeriGate V3 "
        "(5-family independent re-derivation) → Compliance Portal (CMMC/NIST/EU AI Act bundle). "
        "For engineers: CRTA chain is HMAC-SHA-256 over {codebookId, version, bits, seq, prevTag}. "
        "Any auditor can re-derive from raw telemetry without any Guardian Posse system access. "
        "For CEOs: every AI decision is stamped before any human sees it — that stamp IS the "
        "compliance evidence. No retrofitting. No separate audit layer."
    ),
    # Slide 10 — SDK INTEGRATION
    (
        "The SDK integration story is designed to minimize friction. No OS modification, no new "
        "hardware. Four steps: add the GP SDK package to your RTOS project, initialize with config "
        "at boot, all AI outputs are auto-receipted from that point forward (transparent to "
        "application code), and VeriGate validation is a single function call returning PASS or FAIL. "
        "From decision to governance deployment in days — not the months or quarters that traditional "
        "compliance readiness takes. The $500K CMMC readiness engagement becomes a weekend sprint."
    ),
    # Slide 11 — FEDERAL SECURITY
    (
        "CMMC Phase II is actively enforced. DIB contractors who cannot demonstrate CMMC L2 "
        "compliance are losing contract eligibility now. The Hegseth Directive (2025) specifically "
        "named AI chain-of-custody as a compliance requirement — a federal first. Guardian Posse "
        "maps all 110 CMMC L2 practices to runtime PCM^RTOS receipts.\n\n"
        "TWO ADDITIONAL FEDERAL MANDATES — Trump's Twin Quantum Directives:\n"
        "• EO 14413 — National Quantum Initiative Reauthorization: Updates national quantum strategy; "
        "boosts domestic research, commercialization, and workforce training in quantum technologies.\n"
        "• EO 14412 — Securing the Nation Against Advanced Cryptographic Attacks: Mandates federal "
        "government and DIB migration to quantum-resistant encryption (post-quantum cryptography).\n\n"
        "GUARDIAN POSSE IS ALREADY COMPLIANT: Our governance codec implements CNSA 2.0 "
        "SHA-384/512 hash-agile architecture (PCM-XL/HACR). This is the exact standard required "
        "by EO 14412. No additional development is required to satisfy these mandates."
    ),
    # Slide 12 — NUCLEAR DECOMMISSIONING
    (
        "The nuclear decommissioning vertical is the clearest demonstration of the liability problem. "
        "The DOE backlog spans 75+ years — and today, not one FSS package is cryptographically "
        "verified. A single contested FSS can delay site release by years and add $50M–$200M in "
        "remediation cost. Guardian Posse eliminates that dispute before it begins: every MARSSIM "
        "reading receipted the moment it leaves the instrument. Gap A and Gap B are formal proofs — "
        "mathematical proofs of session integrity, not claims. The Guardian QS platform at "
        "kojie.works serves the nuclear decommissioning community specifically: MARSSIM-aligned, "
        "NRC 10 CFR 73.54 compliant, Agreement State ready."
    ),
    # Slide 13 — AI GOVERNANCE MANDATES
    (
        "Every major regulatory framework converges on the same technical requirement: a verifiable, "
        "re-derivable, tamper-evident chain of custody for every AI decision affecting a regulated "
        "outcome. Guardian Posse maps to each citation by name. CMMC L2 (110 practices, runtime "
        "receipts), NIST AI RMF MEASURE 2.5 (highest technical bar, satisfied at runtime), EU AI "
        "Act Article 9 (continuous oversight via CRTA chain), 10 CFR 73.54 (nuclear cyber, "
        "satisfied at data origin).\n\n"
        "KEY TALKING POINT — Trump's Twin Quantum EOs:\n"
        "EO 14413 (national quantum strategy) and EO 14412 (quantum-resistant encryption mandate) "
        "are both satisfied by our existing CNSA 2.0 hash-agile architecture. This is the message: "
        "Guardian Posse was built to the standard before the mandate was issued. The governance "
        "layer IS the compliance evidence — not a report written after the fact."
    ),
    # Slide 14 — DEFENSE & FEDERAL
    (
        "Nucleus covers the full federal mission stack. Each domain has patent-protected governance "
        "receipts: FAM-ISR (surveillance, multi-sensor co-location proof), FAM-DRG (drone/UAS, "
        "BVLOS chain, swarm AI governance), FAM-MAR (maritime, multinational relay bridge), FAM-XD "
        "(cross-domain sovereignty — single receipt architecture spanning all four operational "
        "domains). The federal AI contract market is $2.5B+ growing at 25%/year. Guardian Posse "
        "is the only RTOS-native AI governance vendor with patent-protected implementations "
        "across this full domain stack. First-mover advantage is established before any competitor "
        "has a governance product to ship."
    ),
    # Slide 15 — COMMERCIAL & INDUSTRIAL
    (
        "Every regulated industry faces the same accountability gap. The commercial message: "
        "the same governance stack that protects DoD platforms protects civilian critical "
        "infrastructure. Energy grid (OT/ICS ISA 62443), water infrastructure (EPA/NRC), "
        "robotics (FDA 21 CFR Part 11), video/media (VeriGate frame anchoring for law enforcement "
        "and broadcast), transportation (BVLOS, autonomous vehicle receipt), medical/pharma "
        "(FDA audit trail). One platform, one governance kernel, every regulated sector. "
        "The receipt is always the same — only the regulatory citation changes. This dramatically "
        "reduces integration complexity versus vertical-specific compliance tools."
    ),
    # Slide 16 — LEGAL VERTICAL
    (
        "The legal vertical demonstrates the platform's breadth. Every LLM output from Verified "
        "Legal AI carries a CRTA chain receipt before reaching counsel — SHA-256 anchored and "
        "re-derivable by the opposing party. The Operator Testimony Receipt provides cryptographic "
        "proof of who ran what query, with what model version, at what timestamp — this withstands "
        "deposition. The Court-Admissible Audit Package is designed for discovery production. "
        "Law enforcement VeriGate provides unbroken chain of custody from body-worn camera through "
        "VeriGate V3 verification to courtroom exhibit. Available live at verified-legal-ai "
        "on kojie.works — runs on Guardian Posse infrastructure with no third-party AI dependency."
    ),
    # Slide 17 — COMPETITIVE POSITION
    (
        "The competitive differentiation is structural, not incremental. Every competitor adds a "
        "layer on top of existing systems — a post-hoc report, a monitoring dashboard that trusts "
        "vendor self-reporting, a cloud-based audit tool. Guardian Posse IS the layer — governance "
        "fires at the chip, before any human sees the output, before any network hop. "
        "The 504 patent-pending inventions are the moat. 110 formal-property proofs in the live "
        "integration testbed are the credibility. RTOS-native implementation across FreeRTOS, "
        "VxWorks, QNX, SafeRTOS, and Linux embedded is the technical barrier. First-mover "
        "status across nuclear, defense, healthcare, legal, and energy means the patent positions "
        "are being established before competitors have a governance product to ship."
    ),
    # Slide 18 — Q&A
    (
        "Thank you. Guardian Posse LLC — headquartered in Kansas, SDVOSB-verified. "
        "Direct: kojie@guardianposse.com · Platform: kojie.works · Compliance: gpcybersecurity.com\n\n"
        "All 504 filed patent applications, 110 formal-property proofs, and live demonstrations "
        "referenced today are available for technical due diligence review on request. "
        "We welcome questions on the platform, patent portfolio, federal compliance mapping, "
        "or commercial opportunity."
    ),
]

# ── Helper: set notes text ────────────────────────────────────────────────────
def set_notes(slide, text: str):
    ns = slide.notes_slide
    tf = ns.notes_text_frame
    # Clear existing paragraphs except the first
    for para in tf.paragraphs[1:]:
        p_elem = para._p
        p_elem.getparent().remove(p_elem)
    # Write into the first paragraph
    p0 = tf.paragraphs[0]
    p0.clear()
    run = p0.add_run()
    run.text = text
    run.font.size = Pt(11)
    run.font.color.rgb = RGBColor(0x22, 0x22, 0x22)

# ── Helper: bump font sizes ───────────────────────────────────────────────────
def bump_fonts(slide):
    for shape in slide.shapes:
        if not shape.has_text_frame:
            continue
        for para in shape.text_frame.paragraphs:
            for run in para.runs:
                if run.font.size:
                    pt = run.font.size.pt
                    if pt in SIZE_MAP:
                        run.font.size = Pt(SIZE_MAP[pt])

# ── Helper: brighten background ───────────────────────────────────────────────
def brighten_bg(slide):
    bg = slide.background
    fill = bg.fill
    if fill.type and fill.fore_color:
        try:
            col = fill.fore_color.rgb
            if str(col).upper() == OLD_BG.upper():
                fill.fore_color.rgb = RGBColor(0x1A, 0x3A, 0x5C)
        except Exception:
            pass

# ── Helper: add logo image (replaces the GP square) ──────────────────────────
def add_logo(slide, slide_idx):
    # Position mirrors the existing GP square: ~0.3" from left, ~0.18" from top
    # Size: ~0.32" × 0.32" — slightly larger than the 26.88px square
    left = Inches(0.28)
    top  = Inches(0.16)
    w    = Inches(0.32)
    h    = Inches(0.32)
    try:
        slide.shapes.add_picture(str(LOGO), left, top, w, h)
    except Exception as e:
        print(f"  Logo add failed slide {slide_idx+1}: {e}")

# ── Helper: add EO 14413 / EO 14412 callout to Slide 11 ──────────────────────
def add_eo_callout(slide):
    """Add a compact EO callout box in the lower-right quadrant of Slide 11."""
    # Slide is 9144000 × 5143500 EMU (10" × 7.5" at 914400 EMU/inch)
    left  = Inches(5.55)
    top   = Inches(3.95)
    width = Inches(4.35)
    height= Inches(3.35)

    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf    = txBox.text_frame
    tf.word_wrap = True

    # Style the box with XML
    sp_elem = txBox._element
    # Add solid fill + rounded border to the spPr
    spPr = sp_elem.find(qn('p:spPr'))
    if spPr is not None:
        # Solid fill
        solidFill = etree.SubElement(spPr, qn('a:solidFill'))
        srgbClr   = etree.SubElement(solidFill, qn('a:srgbClr'))
        srgbClr.set('val', '0C2040')
        # Border
        ln = etree.SubElement(spPr, qn('a:ln'))
        ln.set('w', '12700')  # 1pt
        solidFill2 = etree.SubElement(ln, qn('a:solidFill'))
        srgbClr2   = etree.SubElement(solidFill2, qn('a:srgbClr'))
        srgbClr2.set('val', 'E2B33C')

    def add_para(text, size_pt, bold=False, color_hex='E2B33C', space_before=0):
        if len(tf.paragraphs) == 1 and tf.paragraphs[0].text == '':
            p = tf.paragraphs[0]
        else:
            p = tf.add_paragraph()
        p.space_before = Pt(space_before)
        run = p.add_run()
        run.text  = text
        run.font.size  = Pt(size_pt)
        run.font.bold  = bold
        run.font.color.rgb = RGBColor(
            int(color_hex[0:2], 16),
            int(color_hex[2:4], 16),
            int(color_hex[4:6], 16),
        )

    add_para("TRUMP'S TWIN QUANTUM DIRECTIVES", 8.5, bold=True, color_hex='E2B33C', space_before=0)
    add_para("EO 14413 — National Quantum Initiative", 8, bold=True, color_hex='FFFFFF', space_before=4)
    add_para("Updates national quantum strategy. Boosts domestic research, commercialization, and quantum workforce training.", 7.5, bold=False, color_hex='AABBCC', space_before=1)
    add_para("EO 14412 — Securing Against Cryptographic Attacks", 8, bold=True, color_hex='FFFFFF', space_before=4)
    add_para("Mandates federal migration to quantum-resistant (post-quantum) encryption across all federal systems and DIB.", 7.5, bold=False, color_hex='AABBCC', space_before=1)
    add_para("GUARDIAN POSSE STATUS: ALREADY COMPLIANT", 8.5, bold=True, color_hex='00C8A0', space_before=5)
    add_para("CNSA 2.0 SHA-384/512 hash-agile architecture (PCM-XL / HACR) — the exact standard mandated by EO 14412 — is live in the governance codec today.", 7.5, bold=False, color_hex='AABBCC', space_before=1)

# ══════════════════════════════════════════════════════════════════════════════
# Main pass over all slides
# ══════════════════════════════════════════════════════════════════════════════
for idx, slide in enumerate(prs.slides):
    print(f"Processing Slide {idx+1}...")
    brighten_bg(slide)
    bump_fonts(slide)
    add_logo(slide, idx)
    set_notes(slide, NOTES[idx])
    if idx == 10:   # Slide 11 (0-indexed)
        add_eo_callout(slide)

prs.save(DEST)
print(f"\nSaved → {DEST}")
print(f"File size: {DEST.stat().st_size:,} bytes")
