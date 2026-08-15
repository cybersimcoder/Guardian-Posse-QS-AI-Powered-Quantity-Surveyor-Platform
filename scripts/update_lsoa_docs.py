#!/usr/bin/env python3
"""
Update GP Mastery Study Guide DOCX, HTML, and GTM DOCX with LSOA Sovereign Desktop Agent content.
"""

import os
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent

# ── LSOA core content blocks ───────────────────────────────────────────────────

LSOA_HEADING = "GP Sovereign Desktop Agent — LSOA (Local Sovereign Operator Agent)"

LSOA_30_SEC = (
    "The LSOA Desktop Agent is a cryptographically sealed AI operator that runs directly on the "
    "user's workstation — Windows, macOS, or Linux — and operates entirely offline-first. It brings "
    "together a local AI engine (Ollama / LM Studio / GPT4All), M365 Graph API governance, Zapier "
    "automation relay, MCP command bridge, and a Pi network scanner into a single sealed agent. "
    "Every action — before it executes — is pre-committed to a SHA-256 linked chain, producing a "
    "NIST SP 800-53 AU-compliant audit trail from the inside of the network out. Patent filing: "
    "GP-NP-134, claims GP-#2250 through GP-#2259."
)

LSOA_TWO_PERSPECTIVE = (
    "The core invention is two-perspective security. The Cloud Hub monitors Pi devices from the "
    "internet — watching external exposure and boundary integrity. The Desktop Agent sits on the "
    "same subnet as the Pi mesh, observing ARP presence, inside-facing ports, and subnet signals. "
    "A compromised Pi can appear healthy from the outside while behaving abnormally on the LAN. "
    "By cross-referencing both vantage points simultaneously, the system catches threats that "
    "neither view can detect alone."
)

LSOA_CAPABILITIES = [
    ("Local AI Engine",
     "Ollama, LM Studio, and GPT4All native integration. Cloud processing is opt-in only — never "
     "the default. Your data never leaves the chassis."),
    ("Microsoft 365 Sovereignty",
     "Complete governance of Outlook, Teams, SharePoint, OneDrive, and Calendar via Graph API. "
     "Governs your work, not just your files."),
    ("Zapier Automation Relay",
     "Natural language to Zap creation. Monitored trigger and action bridges from your local "
     "environment to the cloud. Every Zap is logged before it fires."),
    ("MCP Command Bridge",
     "Acts as both MCP server and client. Autodiscovers tools via mDNS. Every destructive action "
     "requires explicit cryptographic confirmation before execution."),
    ("Pi Network Scanner",
     "The Inside View. Monitors ARP presence, inside-facing ports, and subnet traffic — a radar "
     "sweep inside the hardened perimeter that the Cloud Hub cannot reach."),
    ("Local Machine Governance",
     "Complete oversight of filesystem, processes, clipboard, and scripts. Every action is "
     "cryptographically sealed before it executes."),
    ("Sovereign Desktop Console",
     "A dedicated sidebar that lives alongside the user's work, showing every action step-by-step "
     "with raw transparency."),
    ("Attestation Chain",
     "NIST SP 800-53 AU-compliant export. Every action pre-sealed into a SHA-256 linked chain for "
     "a legally defensible audit trail from inside the network out."),
    ("Platform Relay Bridge",
     "Syncs the inside-LAN view back to the Cluster Control Center. Dormant until activated by an "
     "authorized administrator."),
    ("Agent Qualification Receipt",
     "Self-proving posture. Verifies model provenance, tool catalog hash, and M365 scope on every "
     "launch. CRTA-signed."),
]

LSOA_STATUS = (
    "Status: Early Access / Field Deployment Candidacy. "
    "Platform: Windows x64/ARM64 · macOS Apple Silicon · Linux Debian/RHEL. "
    "Public product page: /lsoa-desktop-agent/"
)

LSOA_GTM_PARA = (
    "The GP Sovereign Desktop Agent (LSOA) extends the governance chain to the analyst's own "
    "workstation. Where the Pi mesh governs the edge network from the outside, the LSOA governs it "
    "from the inside — sitting on the same LAN segment, observing ARP presence and inside-facing "
    "ports that the Cloud Hub cannot see. For federal and defense buyers operating in classified "
    "or air-gapped environments, this two-perspective architecture (cloud boundary + inside-LAN agent) "
    "is the differentiator: a compromised node that looks healthy from the perimeter shows its "
    "anomalies inside the subnet. The LSOA runs local AI (Ollama llama3.1:32b, no cloud required), "
    "governs M365 via Graph API, relays Zapier automations, and acts as both MCP server and client "
    "for tool invocations — all pre-committed to a SHA-256 attestation chain before execution. "
    "Every action produces a CRTA-signed receipt. Patent GP-NP-134 filed (GP-#2250 – #2259)."
)


# ─────────────────────────────────────────────────────────────────────────────
# 1. UPDATE GP MASTERY STUDY GUIDE DOCX
# ─────────────────────────────────────────────────────────────────────────────

def update_mastery_docx():
    from docx import Document
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from lxml import etree
    import copy

    path = ROOT / "attached_assets/GP_Mastery_Study_Guide_2026.docx"
    doc  = Document(str(path))

    def make_para(text, style_name="Normal"):
        p = doc.add_paragraph(text)
        if style_name in doc.styles:
            p.style = doc.styles[style_name]
        return p

    def insert_after(anchor_para, new_para):
        """Insert new_para immediately after anchor_para in the document XML."""
        anchor_para._p.addnext(new_para._p)

    def build_block(after_para):
        """Build all LSOA paragraphs, insert after after_para. Returns last inserted para."""
        paras_to_insert = []

        # Separator
        sep = OxmlElement("w:p")
        sep_r = OxmlElement("w:r")
        sep_t = OxmlElement("w:t")
        sep_t.text = "────────────────────────────────────────────────────────────"
        sep_r.append(sep_t)
        sep.append(sep_r)
        sep_para = doc.add_paragraph()
        sep_para._p.getparent().remove(sep_para._p)

        # Heading 3
        h = doc.add_paragraph(LSOA_HEADING)
        if "Heading 3" in doc.styles:
            h.style = doc.styles["Heading 3"]
        h._p.getparent().remove(h._p)

        # Intro
        intro = doc.add_paragraph(LSOA_30_SEC)
        intro._p.getparent().remove(intro._p)

        # Two-perspective
        two = doc.add_paragraph(LSOA_TWO_PERSPECTIVE)
        two._p.getparent().remove(two._p)

        # Heading 4: Ten Capabilities
        cap_h = doc.add_paragraph("Ten Capability Modules")
        if "Heading 4" in doc.styles:
            cap_h.style = doc.styles["Heading 4"]
        cap_h._p.getparent().remove(cap_h._p)

        # Capability bullets
        cap_paras = []
        for name, desc in LSOA_CAPABILITIES:
            cp = doc.add_paragraph(f"• {name} — {desc}")
            cp._p.getparent().remove(cp._p)
            cap_paras.append(cp)

        # Status
        status_p = doc.add_paragraph(LSOA_STATUS)
        status_p._p.getparent().remove(status_p._p)

        # Sep
        sep2 = doc.add_paragraph("────────────────────────────────────────────────────────────")
        sep2._p.getparent().remove(sep2._p)

        # Insert in order
        current = after_para
        for p in [sep_para, h, intro, two, cap_h] + cap_paras + [status_p, sep2]:
            insert_after(current, p)
            current = p

        return current

    # ── Find anchor paragraphs ──
    paras = doc.paragraphs

    # Anchor 1: Before "Module 4" paragraph → end of Module 3
    mod4_idx = None
    for i, p in enumerate(paras):
        if p.text.strip() == "Module 4":
            mod4_idx = i
            break

    # Anchor 2: Before "Module 5" → after System Architecture Flow (end of Module 4)
    mod5_idx = None
    for i, p in enumerate(paras):
        if p.text.strip() == "Module 5":
            mod5_idx = i
            break

    # Anchor 3: Before "Module 8" → end of Module 7
    mod8_idx = None
    for i, p in enumerate(paras):
        if p.text.strip() == "Module 8":
            mod8_idx = i
            break

    # Anchor 4: "What Is Live Today" heading → insert live product entry after the existing entries
    live_heading_idx = None
    for i, p in enumerate(paras):
        if "What Is Live Today" in p.text:
            live_heading_idx = i
            break

    # Anchor 5: "What the Convention Represents" heading (just before it)
    convention_idx = None
    for i, p in enumerate(paras):
        if "What the Convention Represents" in p.text:
            convention_idx = i
            break

    # ── Insert LSOA in Module 3 (before Module 4) ──
    if mod4_idx and mod4_idx >= 1:
        anchor = paras[mod4_idx - 1]  # paragraph just before "Module 4"
        build_block(anchor)
        print(f"✓ LSOA inserted in Module 3 (before para {mod4_idx})")

    # ── Insert LSOA in Module 4 (before Module 5) ──
    if mod5_idx and mod5_idx >= 1:
        anchor = doc.paragraphs[mod5_idx - 1]
        lsoa_h4 = doc.add_paragraph("LSOA Sovereign Desktop Agent — The Inside View")
        if "Heading 3" in doc.styles:
            lsoa_h4.style = doc.styles["Heading 3"]
        lsoa_h4._p.getparent().remove(lsoa_h4._p)
        insert_after(anchor, lsoa_h4)

        lsoa_body = doc.add_paragraph(
            "A third infrastructure layer sits alongside the Mac Hub and Pi Mesh: the GP Sovereign "
            "Desktop Agent (LSOA). While the Mac Hub manages the Pi mesh from the cloud boundary and "
            "each Pi node governs its local segment, the LSOA runs on the analyst's workstation and "
            "provides the inside-LAN view — observing subnet traffic, ARP presence, and inside-facing "
            "ports that the Hub cannot reach. The LSOA integrates with the Mac Hub via the Platform "
            "Relay Bridge, syncing its inside-view findings back to the Cluster Control Center. "
            "Install: available via early-access request at /lsoa-desktop-agent/"
        )
        lsoa_body._p.getparent().remove(lsoa_body._p)
        insert_after(lsoa_h4, lsoa_body)
        print(f"✓ LSOA inserted in Module 4 (before para {mod5_idx})")

    # ── Insert LSOA in Module 7 (before Module 8) ──
    if mod8_idx and mod8_idx >= 1:
        anchor = doc.paragraphs[mod8_idx - 1]
        last = build_block(anchor)
        print(f"✓ LSOA inserted in Module 7 (before para {mod8_idx})")

    # ── Insert LSOA in Module 14 "What Is Live Today" ──
    # Find the "What the Convention Represents" paragraph and insert before it
    if convention_idx:
        anchor = doc.paragraphs[convention_idx - 1]
        lsoa_live = doc.add_paragraph(
            "GP Sovereign Desktop Agent (LSOA) — Early Access: The desktop agent layer for the GP "
            "platform. Runs local AI (Ollama/LM Studio/GPT4All), governs M365 via Graph API, relays "
            "Zapier automations, acts as MCP server+client, scans the Pi subnet from inside the LAN, "
            "and seals every action into a SHA-256 audit chain before execution. CRTA-signed. "
            "Platform: Windows x64/ARM64, macOS Apple Silicon, Linux Debian/RHEL. "
            "Patent GP-NP-134 (GP-#2250–#2259). Live at: /lsoa-desktop-agent/"
        )
        lsoa_live._p.getparent().remove(lsoa_live._p)
        insert_after(anchor, lsoa_live)
        print(f"✓ LSOA inserted in Module 14 'What Is Live Today'")

    # ── Also update Module 9 terminology ──
    # Find "Sovereign AI" entry and add LSOA after it
    for i, p in enumerate(doc.paragraphs):
        if p.text.strip().startswith("Sovereign AI"):
            lsoa_term = doc.add_paragraph(
                "LSOA / GP Sovereign Desktop Agent. Local Sovereign Operator Agent. The GP workstation "
                "agent — runs locally, governs M365, local AI, Zapier, and MCP, scans the Pi subnet "
                "from inside the LAN, and seals every action into a SHA-256 attestation chain before "
                "execution. Patent GP-NP-134."
            )
            lsoa_term._p.getparent().remove(lsoa_term._p)
            insert_after(p, lsoa_term)
            print(f"✓ LSOA term inserted in Module 9 after para {i}")
            break

    doc.save(str(path))
    print(f"✓ Saved: {path}")


# ─────────────────────────────────────────────────────────────────────────────
# 2. UPDATE GP MASTERY STUDY GUIDE HTML
# ─────────────────────────────────────────────────────────────────────────────

LSOA_HTML_MODULE3 = """
      <hr class="divider">

      <!-- LSOA Sovereign Desktop Agent -->
      <div id="lsoa">
        <h3>GP Sovereign Desktop Agent — LSOA (Local Sovereign Operator Agent)</h3>

        <div class="callout callout-blue">
          <div class="callout-tag">◆ 30-Second Executive Explanation</div>
          <p>The LSOA Desktop Agent is a cryptographically sealed AI operator that runs directly on the analyst's workstation — Windows, macOS, or Linux — offline-first. It brings a local AI engine (Ollama / LM Studio / GPT4All), M365 Graph API governance, Zapier automation relay, MCP command bridge, and a Pi network scanner into one sealed agent. Every action, before it executes, is pre-committed to a SHA-256 linked chain — a NIST SP 800-53 AU-compliant trail from inside the network out. Patent filing: GP-NP-134, claims GP-#2250–#2259.</p>
        </div>

        <h4>The Core Invention: Two-Perspective Security</h4>
        <p>The Cloud Hub monitors Pi devices from the internet — watching external exposure and boundary integrity. The Desktop Agent sits on the <em>same subnet</em> as the Pi mesh, observing ARP presence, inside-facing ports, and subnet signals. A compromised Pi can look healthy from the outside while behaving abnormally on the LAN. By cross-referencing both vantage points simultaneously, the system catches threats that neither view detects alone.</p>

        <table class="compare-table">
          <thead>
            <tr>
              <th class="th-bad">Traditional Approach</th>
              <th class="th-good">GP Two-Perspective (Hub + LSOA)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="bad">Single perimeter view — no inside-LAN visibility</td>
              <td class="good">Cloud Hub (outside) + Desktop Agent (inside LAN) running simultaneously</td>
            </tr>
            <tr>
              <td class="bad">SIEM logs reviewed after breach — no pre-execution sealing</td>
              <td class="good">Every action sealed before execution — legally defensible from the moment it runs</td>
            </tr>
            <tr>
              <td class="bad">Cloud AI only — data leaves the machine</td>
              <td class="good">Local AI (Ollama / LM Studio / GPT4All) — cloud is opt-in, never the default</td>
            </tr>
            <tr>
              <td class="bad">M365 governed only at the perimeter</td>
              <td class="good">Outlook, Teams, SharePoint, OneDrive, Calendar all governed via Graph API</td>
            </tr>
          </tbody>
        </table>

        <h4>Ten Capability Modules</h4>
        <table class="inv-table">
          <thead>
            <tr><th>Module</th><th>What It Does</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>Local AI Engine</strong></td><td>Ollama, LM Studio, GPT4All — cloud is opt-in only. Your data never leaves the chassis.</td></tr>
            <tr><td><strong>Microsoft 365 Sovereignty</strong></td><td>Complete governance of Outlook, Teams, SharePoint, OneDrive, and Calendar via Graph API.</td></tr>
            <tr><td><strong>Zapier Automation Relay</strong></td><td>Natural language to Zap creation. Every trigger and action is logged before it fires.</td></tr>
            <tr><td><strong>MCP Command Bridge</strong></td><td>Acts as both MCP server and client. mDNS autodiscovery. Cryptographic confirmation for destructive actions.</td></tr>
            <tr><td><strong>Pi Network Scanner</strong></td><td>Inside-LAN radar: ARP presence, inside-facing ports, subnet traffic. The view the Hub cannot reach.</td></tr>
            <tr><td><strong>Local Machine Governance</strong></td><td>Filesystem, processes, clipboard, scripts — all sealed before execution.</td></tr>
            <tr><td><strong>Sovereign Desktop Console</strong></td><td>Dedicated sidebar showing every action step-by-step with raw transparency.</td></tr>
            <tr><td><strong>Attestation Chain</strong></td><td>NIST SP 800-53 AU-compliant SHA-256 linked chain. Legally defensible audit trail from inside the network out.</td></tr>
            <tr><td><strong>Platform Relay Bridge</strong></td><td>Syncs inside-LAN view to Cluster Control Center. Dormant until activated by an authorized administrator.</td></tr>
            <tr><td><strong>Agent Qualification Receipt</strong></td><td>CRTA-signed self-proving posture. Verifies model provenance, tool catalog hash, and M365 scope on every launch.</td></tr>
          </tbody>
        </table>

        <div class="callout callout-gold">
          <div class="callout-tag">⚡ Status &amp; Access</div>
          <p><strong>Early Access / Field Deployment Candidacy.</strong> Platform: Windows x64/ARM64 · macOS Apple Silicon · Linux Debian/RHEL. Request access at the public product page: <code>/lsoa-desktop-agent/</code>. Patent GP-NP-134 filed (GP-#2250–#2259).</p>
        </div>
      </div>

"""

LSOA_HTML_MODULE4 = """
      <div id="m4-lsoa">
        <h3>LSOA Sovereign Desktop Agent — The Inside View</h3>

        <p>A third infrastructure layer completes the deployment stack: the <strong>GP Sovereign Desktop Agent (LSOA)</strong>. While the Mac Hub manages the Pi mesh from the cloud boundary and each Pi node governs its local segment, the LSOA runs on the analyst's workstation and provides the inside-LAN view — observing subnet traffic, ARP presence, and inside-facing ports that the Hub cannot reach.</p>

        <ul>
          <li><strong>Runs on the workstation</strong> — Windows x64/ARM64, macOS Apple Silicon, Linux Debian/RHEL</li>
          <li><strong>Local AI only by default</strong> — Ollama llama3.1:32b, LM Studio, or GPT4All; cloud is opt-in</li>
          <li><strong>Syncs to Hub via Platform Relay Bridge</strong> — inside-view findings appear in the Cluster Control Center</li>
          <li><strong>Every action pre-sealed</strong> — SHA-256 linked chain before execution; NIST SP 800-53 AU-compliant export</li>
        </ul>

        <div class="arch-flow" style="margin-top:16px">
          <div class="arch-node"><div class="arch-node-name">Pi Node</div><div class="arch-node-sub">SpiderClaw + Nucleus</div></div>
          <span class="arch-arrow">→</span>
          <div class="arch-node"><div class="arch-node-name">Mac Hub</div><div class="arch-node-sub">Ollama + Postgres</div></div>
          <span class="arch-arrow">→</span>
          <div class="arch-node"><div class="arch-node-name">Cluster Control</div><div class="arch-node-sub">Fleet Dashboard</div></div>
          <span class="arch-arrow">←</span>
          <div class="arch-node" style="border-color:#10b981"><div class="arch-node-name" style="color:#10b981">LSOA Agent</div><div class="arch-node-sub">Inside LAN · Workstation</div></div>
        </div>

        <div class="callout callout-navy" style="margin-top:16px">
          <div class="callout-tag">◆ Why the Inside View Matters</div>
          <p>A compromised Pi can appear healthy from the perimeter while behaving abnormally on the LAN. The LSOA sits on the same subnet as the Pi mesh — it sees the ARP presence, inside-facing ports, and subnet signals that the Cloud Hub cannot reach. Both views run simultaneously. Discrepancies between the outside view and inside view are flagged automatically.</p>
        </div>
      </div>

"""

LSOA_HTML_MODULE7 = """
      <hr class="divider">

      <h3>GP Sovereign Desktop Agent — LSOA (Local Sovereign Operator Agent)</h3>
      <p>The LSOA extends the GP governance chain from the Pi mesh to the analyst's own workstation. It is a cryptographically sealed AI operator running offline-first on Windows, macOS, or Linux — every action sealed before execution, every event logged to a SHA-256 attestation chain.</p>

      <ul>
        <li><strong>Two-perspective architecture</strong> — Cloud Hub watches from the perimeter; LSOA watches from inside the LAN. Discrepancies between views flag threats neither sees alone.</li>
        <li><strong>Local AI engine</strong> — Ollama / LM Studio / GPT4All. Cloud processing is opt-in. Data never leaves the chassis by default.</li>
        <li><strong>M365 governance</strong> — Outlook, Teams, SharePoint, OneDrive, and Calendar governed via Graph API. Every action is receipted.</li>
        <li><strong>Zapier automation relay</strong> — Natural language to Zap creation. Every trigger logged before it fires.</li>
        <li><strong>MCP command bridge</strong> — Acts as both MCP server and client. Autodiscovers tools via mDNS. Cryptographic confirmation required for destructive actions.</li>
        <li><strong>NIST SP 800-53 AU-compliant attestation chain</strong> — Legally defensible audit trail from inside the network out. CRTA-signed on every launch.</li>
      </ul>

      <div class="callout callout-gold">
        <div class="callout-tag">⚡ Sales Positioning</div>
        <p>For federal and defense buyers: this is the capability that closes the perimeter-only gap. Every other AI governance tool watches from outside. The LSOA is the inside-LAN view — the view that catches what looks clean at the boundary but is anomalous inside the subnet. Early access at <code>/lsoa-desktop-agent/</code>. Patent GP-NP-134 (GP-#2250–#2259).</p>
      </div>

"""

LSOA_HTML_LIVE_CARD = """          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:14px;">
            <div style="font-size:13px; font-weight:700; color:#0a1628; margin-bottom:6px;">GP Sovereign Desktop Agent (LSOA) — Early Access</div>
            <div style="font-size:12px; color:#64748b; line-height:1.65;">The inside-LAN layer of the GP platform. Runs local AI (Ollama / LM Studio / GPT4All), governs M365 via Graph API, relays Zapier automations, acts as MCP server+client, scans the Pi subnet from inside the LAN, and seals every action into a SHA-256 attestation chain before execution. CRTA-signed. Windows / macOS / Linux. Patent GP-NP-134 (GP-#2250–#2259).</div>
          </div>
"""

LSOA_HTML_TERM = """        <div style="margin-bottom:12px">
          <strong>LSOA / GP Sovereign Desktop Agent.</strong> Local Sovereign Operator Agent. The GP workstation agent — runs local AI offline-first, governs M365 via Graph API, acts as MCP server+client, scans the Pi subnet from inside the LAN, and pre-seals every action into a SHA-256 attestation chain. Produces a NIST SP 800-53 AU-compliant audit trail. CRTA-signed. Patent GP-NP-134.
        </div>
"""


def update_mastery_html():
    path = ROOT / "downloads/GP_Mastery_Study_Guide.html"
    html = path.read_text(encoding="utf-8")

    # ── 1. Module 3: Insert LSOA section before Module 4 comment ──
    m3_target = "      <!-- ══════════════════════════════════════\n           MODULE 4 — INFRASTRUCTURE\n      ══════════════════════════════════════ -->"
    if m3_target in html:
        html = html.replace(m3_target, LSOA_HTML_MODULE3 + m3_target)
        print("✓ LSOA inserted in HTML Module 3")
    else:
        print("⚠ Module 3 insert point not found")

    # ── 2. Module 4: Insert LSOA subsection after System Architecture Flow, before Module 5 comment ──
    m4_target = "      <!-- ══════════════════════════════════════\n           MODULE 5 — ROI & FINANCIAL VALUE\n      ══════════════════════════════════════ -->"
    if m4_target in html:
        html = html.replace(m4_target, LSOA_HTML_MODULE4 + m4_target)
        print("✓ LSOA inserted in HTML Module 4")
    else:
        print("⚠ Module 4 insert point not found")

    # ── 3. Module 7: Insert after Schedule Pattern Intelligence, before Module 8 comment ──
    m7_target = "      <!-- ══════════════════════════════════════\n           MODULE 8 — THE DEMO WALKTHROUGH\n      ══════════════════════════════════════ -->"
    if m7_target in html:
        html = html.replace(m7_target, LSOA_HTML_MODULE7 + m7_target)
        print("✓ LSOA inserted in HTML Module 7")
    else:
        print("⚠ Module 7 insert point not found")

    # ── 4. Module 14 "What Is Live Today": Add LSOA card to the domain-grid ──
    # The grid ends with GP Mastery Platform card; insert after it, before the closing </div> of the domain-grid
    live_target = '        </div>\n\n        <h3 style="margin-top:32px">What the Convention Represents</h3>'
    if live_target in html:
        html = html.replace(live_target, LSOA_HTML_LIVE_CARD + live_target)
        print("✓ LSOA card inserted in HTML Module 14 'What Is Live Today'")
    else:
        print("⚠ Module 14 live card insert point not found")

    # ── 5. Module 9 terminology: Add LSOA definition after "Sovereign AI" entry ──
    # Find the Sovereign AI definition paragraph
    term_target = "Sovereign AI"
    term_idx = html.find(term_target)
    if term_idx != -1:
        # Find the end of that paragraph (next closing </p> or similar)
        end_idx = html.find("</p>", term_idx)
        if end_idx != -1:
            # Insert after this definition block
            insert_pt = end_idx + 4  # after </p>
            html = html[:insert_pt] + "\n" + LSOA_HTML_TERM + html[insert_pt:]
            print("✓ LSOA term inserted in HTML Module 9")
    else:
        print("⚠ Module 9 term insert point not found")

    path.write_text(html, encoding="utf-8")
    print(f"✓ Saved: {path}")


# ─────────────────────────────────────────────────────────────────────────────
# 3. UPDATE GTM DOCX
# ─────────────────────────────────────────────────────────────────────────────

def update_gtm_docx():
    from docx import Document
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    path = ROOT / "attached_assets/GP_AI_Governor_Executive_GTM_Plan_EXPANDED_2026.docx"
    doc  = Document(str(path))

    def insert_after(anchor_para, new_para):
        anchor_para._p.addnext(new_para._p)

    def make_and_detach(text, style_name=None):
        p = doc.add_paragraph(text)
        if style_name and style_name in doc.styles:
            p.style = doc.styles[style_name]
        p._p.getparent().remove(p._p)
        return p

    paras = doc.paragraphs

    # ── Anchor 1: Section 3.1 — insert LSOA after the 14-stage chain description ──
    # Find "3.1  The 14-Stage Governed Chain"
    s3_idx = None
    for i, p in enumerate(paras):
        if "14-Stage Governed Chain" in p.text:
            s3_idx = i
            break

    if s3_idx is not None:
        anchor = paras[s3_idx]
        lsoa_h = make_and_detach("3.2  GP Sovereign Desktop Agent (LSOA) — Inside-LAN Governance", "Heading 2")
        lsoa_p = make_and_detach(LSOA_GTM_PARA)
        insert_after(anchor, lsoa_h)
        insert_after(lsoa_h, lsoa_p)
        print(f"✓ LSOA inserted in GTM Section 3 after para {s3_idx}")

    # ── Anchor 2: Section 4 — Federal/Defense market — add LSOA differentiator ──
    # Find the DoD/Federal section headers
    inserted_4 = False
    for i, p in enumerate(doc.paragraphs):
        if "4.1" in p.text or ("Federal" in p.text and "4." in p.text):
            anchor = p
            fed_note = make_and_detach(
                "LSOA Differentiator for Federal / Defense: The GP Sovereign Desktop Agent provides "
                "the inside-LAN governance layer critical for classified and air-gapped environments. "
                "Where the Pi mesh governs from the perimeter, the LSOA sits on the same subnet as "
                "the governed devices — catching anomalies that look clean at the boundary. For DoD "
                "buyers under DoDI 5000.89 and NRC 10 CFR 73.54, this two-perspective architecture "
                "(Cloud Hub + inside-LAN Desktop Agent) is a unique differentiator: no other AI "
                "governance platform provides provable inside-subnet monitoring alongside perimeter "
                "governance. LSOA also runs fully offline with local AI (Ollama llama3.1:32b) — "
                "critical for SCIF environments and air-gapped nuclear facilities."
            )
            insert_after(anchor, fed_note)
            inserted_4 = True
            print(f"✓ LSOA inserted in GTM Section 4 (Federal) after para {i}")
            break

    # ── Anchor 3: Section 6 Pricing — Add LSOA tier ──
    for i, p in enumerate(doc.paragraphs):
        if "6.1" in p.text and "Pricing" in p.text or ("Recommended Model" in p.text):
            anchor = p
            price_note = make_and_detach(
                "LSOA Desktop Agent Licensing: The GP Sovereign Desktop Agent is licensed per workstation "
                "as an add-on to the Hub + Node deployment. Early access pricing available on request. "
                "Applies to Windows x64/ARM64, macOS Apple Silicon, and Linux Debian/RHEL deployments. "
                "Each licensed seat includes: local AI integration (Ollama/LM Studio/GPT4All), M365 "
                "Graph API governance, Zapier automation relay, MCP command bridge, and attestation "
                "chain export. CRTA-signed on every launch."
            )
            insert_after(anchor, price_note)
            print(f"✓ LSOA pricing note inserted in GTM Section 6 after para {i}")
            break

    # ── Anchor 4: Section 10 Roadmap — Add LSOA ──
    for i, p in enumerate(doc.paragraphs):
        if "10." in p.text and "Roadmap" in p.text:
            anchor = p
            roadmap_note = make_and_detach(
                "GP Sovereign Desktop Agent (LSOA) — Current Phase: Early Access / Field Deployment "
                "Candidacy. The desktop agent layer is in active field evaluation with early-access "
                "participants. GA release targeting Q1 2027. Key milestone: integration with the "
                "Cluster Control Center Platform Relay Bridge for unified inside-LAN + perimeter "
                "governance dashboarding. Patent GP-NP-134 (GP-#2250–#2259) — prepared/submitted."
            )
            insert_after(anchor, roadmap_note)
            print(f"✓ LSOA roadmap entry inserted in GTM Section 10 after para {i}")
            break

    # ── Anchor 5: Contact section — Add LSOA product page ──
    for i, p in enumerate(doc.paragraphs):
        if "gpcybersecurity.com" in p.text or "Enterprise ROI" in p.text:
            anchor = p
            contact_note = make_and_detach(
                "LSOA Sovereign Desktop Agent (Early Access):  /lsoa-desktop-agent/  — "
                "Request field deployment candidacy. Windows · macOS · Linux."
            )
            insert_after(anchor, contact_note)
            print(f"✓ LSOA contact entry inserted in GTM after para {i}")
            break

    doc.save(str(path))
    print(f"✓ Saved: {path}")


# ─────────────────────────────────────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print("\n── GP Mastery DOCX ──────────────────────────────────────")
    update_mastery_docx()

    print("\n── GP Mastery HTML ──────────────────────────────────────")
    update_mastery_html()

    print("\n── GTM DOCX ─────────────────────────────────────────────")
    update_gtm_docx()

    print("\n✓ All three documents updated.")
