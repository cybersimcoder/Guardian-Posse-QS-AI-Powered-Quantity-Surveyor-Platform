/**
 * Guardian Posse™ × Brown Federal Services — Pitch Deck Email
 *
 * GET  /api/partner-bfs/pitch-preview   — returns HTML (admin, browser preview)
 * POST /api/partner-bfs/pitch-send      — sends to recipient via Gmail (admin)
 *
 * This email introduces the full Guardian Posse patent portfolio
 * (1,347+ GP-numbered inventions, 90+ receipt families) and frames
 * what each domain means for BFS's nuclear, defense, and environmental
 * mission delivery work.
 */

import { Router, type Request, type Response } from "express";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { sendGmail } from "../services/gmailSend.js";

const router = Router();

// ── HTML builder ──────────────────────────────────────────────────────────────

function buildPitchHtml(previewMode = false): string {
  const today = new Date().toLocaleDateString("en-US", {
    year: "numeric", month: "long", day: "numeric",
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Guardian Posse™ Platform Overview — Brown Federal Services</title>
  <style>
    /* Reset */
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #080e1a;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
      color: #e2e8f0;
      -webkit-font-smoothing: antialiased;
    }
    a { color: #60a5fa; text-decoration: none; }

    /* Layout */
    .wrapper { max-width: 680px; margin: 0 auto; background: #080e1a; }

    /* Header */
    .header {
      padding: 40px 48px 32px;
      border-bottom: 1px solid #1e2d45;
      background: linear-gradient(135deg, #0a1628 0%, #0d1f3c 100%);
    }
    .header-eyebrow {
      font-size: 10px; font-weight: 700; letter-spacing: 3px;
      text-transform: uppercase; color: #60a5fa; font-family: monospace;
      margin-bottom: 12px;
    }
    .header-logo {
      font-size: 28px; font-weight: 900; color: #ffffff; letter-spacing: 1px;
      margin-bottom: 4px;
    }
    .header-logo span { color: #3b82f6; }
    .header-sub {
      font-size: 12px; color: #64748b; font-family: monospace;
      text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 20px;
    }
    .header-rule {
      border: none; border-top: 1px solid #1e3a5f;
      margin: 20px 0 18px;
    }
    .header-meta {
      display: flex; gap: 24px; flex-wrap: wrap;
    }
    .meta-item { font-size: 11px; color: #475569; font-family: monospace; }
    .meta-item strong { color: #94a3b8; }

    /* Classification bar */
    .classification {
      background: #0f2044;
      border-top: 2px solid #1e40af;
      border-bottom: 1px solid #1e2d45;
      padding: 8px 48px;
      font-size: 10px; font-weight: 700; letter-spacing: 3px;
      text-transform: uppercase; color: #3b82f6; font-family: monospace;
      text-align: center;
    }

    /* Body */
    .body { padding: 40px 48px; }

    /* Section headers */
    .section-label {
      font-size: 10px; font-weight: 700; color: #3b82f6; font-family: monospace;
      text-transform: uppercase; letter-spacing: 3px;
      margin: 36px 0 14px;
    }
    .section-label:first-child { margin-top: 0; }

    /* Typography */
    p {
      font-size: 14px; color: #94a3b8; line-height: 1.8;
      margin-bottom: 14px;
    }
    p strong { color: #e2e8f0; }
    p.lead {
      font-size: 15px; color: #cbd5e1; line-height: 1.9;
    }

    /* Divider */
    .rule {
      border: none; border-top: 1px solid #1e2d45;
      margin: 32px 0;
    }

    /* Stat row */
    .stats {
      display: flex; gap: 0; border: 1px solid #1e3a5f;
      border-radius: 10px; overflow: hidden; margin: 18px 0 28px;
      background: #0d1a2e;
    }
    .stat {
      flex: 1; padding: 18px 20px; text-align: center;
      border-right: 1px solid #1e3a5f;
    }
    .stat:last-child { border-right: none; }
    .stat-n {
      font-size: 26px; font-weight: 900; color: #3b82f6;
      font-family: monospace; display: block; line-height: 1;
      margin-bottom: 6px;
    }
    .stat-label {
      font-size: 10px; color: #475569; text-transform: uppercase;
      letter-spacing: 1.5px; font-family: monospace;
    }

    /* Domain table */
    .domain-table {
      border: 1px solid #1e3a5f; border-radius: 10px;
      overflow: hidden; margin: 16px 0 24px;
      background: #0d1a2e;
    }
    .domain-row {
      display: flex; align-items: flex-start;
      border-bottom: 1px solid #1e2d45; padding: 14px 18px; gap: 14px;
    }
    .domain-row:last-child { border-bottom: none; }
    .domain-badge {
      flex-shrink: 0; font-size: 9px; font-weight: 700;
      font-family: monospace; text-transform: uppercase; letter-spacing: 1px;
      padding: 3px 8px; border-radius: 4px;
      min-width: 70px; text-align: center; margin-top: 2px;
    }
    .badge-blue   { background: #1e3a5f; color: #60a5fa; border: 1px solid #2563eb30; }
    .badge-green  { background: #14291a; color: #4ade80; border: 1px solid #16a34a30; }
    .badge-amber  { background: #2a1d00; color: #fbbf24; border: 1px solid #d97706 30; }
    .badge-violet { background: #1e1040; color: #a78bfa; border: 1px solid #7c3aed30; }
    .badge-cyan   { background: #0c2231; color: #22d3ee; border: 1px solid #0891b230; }
    .badge-rose   { background: #2a0f1a; color: #fb7185; border: 1px solid #e11d4830; }
    .badge-teal   { background: #0c2421; color: #2dd4bf; border: 1px solid #0d948230; }
    .badge-orange { background: #2a1400; color: #fb923c; border: 1px solid #ea580c30; }
    .domain-name {
      font-size: 13px; font-weight: 700; color: #e2e8f0; margin-bottom: 3px;
    }
    .domain-desc {
      font-size: 12px; color: #64748b; line-height: 1.6;
    }
    .domain-meta {
      font-size: 10px; color: #3b82f6; font-family: monospace;
      margin-top: 3px;
    }

    /* BFS impact block */
    .impact-block {
      background: #0a1f3a;
      border: 1px solid #1e40af40;
      border-left: 3px solid #3b82f6;
      border-radius: 8px;
      padding: 18px 20px;
      margin: 8px 0 14px;
    }
    .impact-title {
      font-size: 11px; font-weight: 700; color: #60a5fa;
      font-family: monospace; text-transform: uppercase; letter-spacing: 2px;
      margin-bottom: 8px;
    }
    .impact-body {
      font-size: 13px; color: #94a3b8; line-height: 1.75;
      margin: 0;
    }
    .impact-body strong { color: #cbd5e1; }

    /* Bullet list */
    .bullet-list {
      margin: 10px 0 18px; padding-left: 0; list-style: none;
    }
    .bullet-list li {
      font-size: 13px; color: #94a3b8; line-height: 1.75;
      padding: 4px 0 4px 18px; position: relative;
    }
    .bullet-list li::before {
      content: "→"; position: absolute; left: 0;
      color: #3b82f6; font-weight: 700;
    }
    .bullet-list li strong { color: #e2e8f0; }

    /* CTA */
    .cta-block {
      background: linear-gradient(135deg, #0f2044 0%, #0d1f3c 100%);
      border: 1px solid #1e40af60;
      border-radius: 12px;
      padding: 28px 32px;
      text-align: center;
      margin-top: 36px;
    }
    .cta-label {
      font-size: 10px; font-weight: 700; color: #3b82f6;
      font-family: monospace; text-transform: uppercase; letter-spacing: 3px;
      margin-bottom: 10px;
    }
    .cta-headline {
      font-size: 18px; font-weight: 800; color: #ffffff;
      margin-bottom: 10px; line-height: 1.35;
    }
    .cta-sub {
      font-size: 13px; color: #64748b; line-height: 1.7;
      margin-bottom: 22px;
    }
    .cta-btn {
      display: inline-block;
      background: #2563eb; color: #ffffff;
      font-size: 12px; font-weight: 700; letter-spacing: 1.5px;
      text-transform: uppercase; padding: 12px 28px;
      border-radius: 6px; font-family: monospace;
    }
    .cta-contact {
      margin-top: 16px; font-size: 11px; color: #475569;
      font-family: monospace;
    }

    /* Footer */
    .footer {
      padding: 24px 48px 32px;
      border-top: 1px solid #1e2d45;
      background: #060c16;
    }
    .footer-text {
      font-size: 11px; color: #334155; line-height: 1.8;
      font-family: monospace; text-align: center;
    }
    .footer-text a { color: #3b82f6; }

    /* Preview banner */
    .preview-banner {
      background: #7c3aed; color: #fff;
      padding: 8px 48px; font-size: 11px;
      font-family: monospace; text-align: center; letter-spacing: 1px;
    }
  </style>
</head>
<body>
<div class="wrapper">

  ${previewMode ? `<div class="preview-banner">⚠ PREVIEW MODE — This email has not been sent</div>` : ""}

  <!-- Classification bar -->
  <div class="classification">
    Business Sensitive · Proprietary Technology Overview · Guardian Posse, LLC
  </div>

  <!-- Header -->
  <div class="header">
    <div class="header-eyebrow">Platform Briefing · July 2026</div>
    <div class="header-logo">GUARDIAN POSSE<span>™</span></div>
    <div class="header-sub">Verified AI Systems · Cryptographic Compliance Infrastructure</div>
    <hr class="header-rule" />
    <div class="header-meta">
      <div class="meta-item"><strong>To:</strong> Brown Federal Services Leadership</div>
      <div class="meta-item"><strong>From:</strong> Guardian Posse, LLC</div>
      <div class="meta-item"><strong>Date:</strong> ${today}</div>
      <div class="meta-item"><strong>Re:</strong> GP Patent Portfolio &amp; Platform Overview</div>
    </div>
  </div>

  <!-- Body -->
  <div class="body">

    <!-- Opening -->
    <div class="section-label">01 — Executive Summary</div>
    <p class="lead">
      Guardian Posse™ has built and filed the largest single-organization cryptographic compliance
      patent portfolio in the federal contractor space — <strong>1,347+ GP-numbered inventions</strong>
      across <strong>90+ receipt families</strong> — covering everything from nuclear decommissioning
      audit chains to AI-governed CMMC evidence, sovereign communications, and medical device security.
    </p>
    <p>
      This briefing summarizes the platform's technical domains, the underlying patent chain, and
      — most importantly — what each capability means for <strong>Brown Federal Services</strong>
      as it continues delivering nuclear operations, environmental remediation, and mission-critical
      professional services for DOE and DoD.
    </p>

    <!-- Stats -->
    <div class="stats">
      <div class="stat">
        <span class="stat-n">1,347+</span>
        <span class="stat-label">GP Inventions Filed</span>
      </div>
      <div class="stat">
        <span class="stat-n">90+</span>
        <span class="stat-label">Receipt Families</span>
      </div>
      <div class="stat">
        <span class="stat-n">110</span>
        <span class="stat-label">Browser-Verifiable Proofs</span>
      </div>
      <div class="stat">
        <span class="stat-n">Zero</span>
        <span class="stat-label">Cloud Dependency (SC)</span>
      </div>
    </div>

    <hr class="rule" />

    <!-- Domain: Core Platform -->
    <div class="section-label">02 — Core Platform Infrastructure</div>
    <p>
      Every downstream family is built on four foundational inventions. These are not
      software features — they are cryptographically sealed, patent-filed protocol primitives
      that produce tamper-evident audit receipts at every step.
    </p>

    <div class="domain-table">
      <div class="domain-row">
        <div class="domain-badge badge-blue">VeriGate™</div>
        <div>
          <div class="domain-name">Dual-Gate Structural + Semantic Verification</div>
          <div class="domain-desc">
            Two-stage AI verification pipeline: Gate A (7-layer structural integrity) and Gate B
            (6-layer semantic coherence). Every document, audit record, or AI output passes both
            gates before a cryptographic receipt is issued. Used in legal AI, CMMC evidence, and
            ATO packages.
          </div>
          <div class="domain-meta">FAM-VG2 · GP-#1272–#1279 · 8 inventions</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-blue">Nucleus</div>
        <div>
          <div class="domain-name">PCM^RTOS Codec Control Suite</div>
          <div class="domain-desc">
            73 Nucleus PCM inventions (PCM-I through CVIII) covering CRTA chaining, PQC
            (post-quantum cryptography) bridges, CNSA 2.0 algorithm boundaries, and real-time
            operating system compliance receipts. The arithmetic core is machine-checked by SMT (Z3).
          </div>
          <div class="domain-meta">FAM-NCCS + PCM chain · GP-#1135–#1140 core · 73 inventions</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-green">SpiderClaw™</div>
        <div>
          <div class="domain-name">Local Compliance Agent — Zero Cloud Dependency</div>
          <div class="domain-desc">
            Runs on contractor-owned hardware. Continuously monitors CMMC L1 and SOC 2 posture,
            generates cryptographically signed evidence, and produces SPRS packages automatically.
            SpiderClaw V2 (FAM-SC2) extends this to 9 cross-platform sovereignty inventions
            covering Windows, macOS, and Linux simultaneously.
          </div>
          <div class="domain-meta">FAM-SC + FAM-SC2 · GP-#1255–#1263 V2 · Linux available now</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-amber">PCM^RTOS</div>
        <div>
          <div class="domain-name">Hardware-Rooted Compliance for Real-Time Systems</div>
          <div class="domain-desc">
            37 rtosPCM inventions (FAM-S through FAM-AD) proving compliance properties directly
            on embedded hardware — FreeRTOS, VxWorks, QNX. Boot posture attestation, power-adaptive
            encoding, thermal ceiling enforcement, and SDK integrity — all sealed in CRTA chains
            at boot time, before any user-space software runs.
          </div>
          <div class="domain-meta">FAM-S/T/U/V/W/X/Y/Z/AA–AD · 37 inventions · Raspberry Pi ready</div>
        </div>
      </div>
    </div>

    <hr class="rule" />

    <!-- Domain: Federal Compliance -->
    <div class="section-label">03 — Federal Compliance Chains</div>
    <p>
      The following families map directly to the regulatory frameworks governing BFS's work
      with DOE, DoD, and federal civilian agencies. Each family produces structured, auditable
      evidence packages — not checklists, not PDFs — but cryptographically chained receipts
      that survive inspector scrutiny.
    </p>

    <div class="domain-table">
      <div class="domain-row">
        <div class="domain-badge badge-green">CMMC L1</div>
        <div>
          <div class="domain-name">CMMC Level 1 Evidence Chain — 17 Practices Auto-Monitored</div>
          <div class="domain-desc">
            FAM-L1 covers all 17 CMMC L1 practices across AC, IA, MP, PE, SC, and SI families.
            SpiderClaw generates SPRS evidence packages without a C3PAO. Designed specifically
            for the 300,000+ defense contractors who need self-attestation at zero audit cost.
          </div>
          <div class="domain-meta">FAM-L1 · GP-#1055–#1064 · 10 inventions · SPRS-ready</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-green">CMMC L2</div>
        <div>
          <div class="domain-name">110-Practice CMMC L2 Evidence Hub</div>
          <div class="domain-desc">
            Full 110-practice mapping with cryptographically signed per-practice evidence records,
            POAM generation, and audit log chaining. VeriGate CRTA binding on every evidence item
            prevents post-submission alteration.
          </div>
          <div class="domain-meta">CMMC L2 Hub · 110 practices · audit chain active</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-blue">ATO / cATO</div>
        <div>
          <div class="domain-name">Continuous ATO Assessment Package Chain</div>
          <div class="domain-desc">
            FAM-ATO + FAM-C2 + FAM-C2X produce a complete continuous ATO package — CA, AC, IA,
            AU, SI, and SC control families — with FedRAMP Moderate alignment. CA-2 evidence,
            authorization scope receipts, and ISCM artifacts all chained and exportable.
          </div>
          <div class="domain-meta">FAM-ATO/C2/C2X · GP-#995–#1054 · FedRAMP 91–92%</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-amber">NERC CIP</div>
        <div>
          <div class="domain-name">NERC CIP Evidence Extension — Nuclear Grid Compliance</div>
          <div class="domain-desc">
            FAM-NC + FAM-NE + FAM-NC2 cover CIP-002 through CIP-013, including electronic
            security perimeters, incident response, supply chain risk management, and transient
            cyber asset controls. NERC CIP 88–89% coverage with structured evidence receipts per
            standard section. Built explicitly for nuclear facility operators.
          </div>
          <div class="domain-meta">FAM-NC/NE/NC2 · GP-#895–#974 · CIP-005/009/011/013 at 97–99%</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-violet">SOC 2</div>
        <div>
          <div class="domain-name">SOC 2 Readiness — MELODY Governance Framework</div>
          <div class="domain-desc">
            FAM-MELO covers CC1, CC2.2, CC3.3, CC5.1, CC5.3, CC6.4, and CC9.1 — the
            organizational layer Trust Services Criteria that auditors examine first. Each
            control has a machine-readable governance receipt, not a narrative policy document.
          </div>
          <div class="domain-meta">FAM-MELO · GP-#885–#894 · 10 inventions · /soc2-readiness</div>
        </div>
      </div>
    </div>

    <hr class="rule" />

    <!-- Domain: Nuclear & Defense -->
    <div class="section-label">04 — Nuclear, Defense &amp; Industrial Operations</div>
    <p>
      This domain is the closest to BFS's core mission. The following families were built
      specifically for nuclear decommissioning, OT/ICS environments, and defense-grade
      real-time systems — not adapted from commercial security tools.
    </p>

    <div class="domain-table">
      <div class="domain-row">
        <div class="domain-badge badge-amber">Nuclear D&amp;D</div>
        <div>
          <div class="domain-name">Nuclear D&amp;D Regulatory Compliance Pipeline</div>
          <div class="domain-desc">
            20-pattern keyword mapper on activity names produces automatic NRC citations —
            10 CFR 20.2003, 10 CFR 50.75(g), NUREG-1757 Vol.1 §4.2 — for every schedule
            activity. DCMA schedule health sweeps feed directly into regulatory compliance
            export. Built for DOE D&D project management teams.
          </div>
          <div class="domain-meta">schedule-reg-mapper.ts · NRC citation auto-map · MARSSIM/RWP integrations</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-amber">OT / ICS</div>
        <div>
          <div class="domain-name">OT/ICS Compliance Chain — PCM-OT-I through OT-IV</div>
          <div class="domain-desc">
            Four OT-specific PCM inventions covering MODBUS/DNP3/IEC 61850 protocol integrity,
            HMI command receipt chains, field device attestation, and network segmentation proofs.
            Designed for nuclear facility operational technology — not adapted from IT security.
          </div>
          <div class="domain-meta">PCM-OT-I–IV · FAM-R · browser-verifiable proofs</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-orange">Pi Telemetry</div>
        <div>
          <div class="domain-name">Pi Cubed Live Telemetry Mesh (FAM-PCT)</div>
          <div class="domain-desc">
            8-invention family for real-time sensor data ingest, server-sent event streaming,
            node/packet management, and field install scripts. Raspberry Pi-native. BFS field
            teams can deploy lightweight telemetry nodes at D&D sites without standing up
            cloud infrastructure.
          </div>
          <div class="domain-meta">FAM-PCT · GP-#1264–#1271 · SSE + install scripts</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-orange">Data Center</div>
        <div>
          <div class="domain-name">Data Center Environmental Chain (FAM-DCE)</div>
          <div class="domain-desc">
            9 inventions covering water-cooling governance, waste heat recovery, fan redundancy,
            air-side cooling, carbon monitoring, air filtration, PUE control, and green power
            management. Relevant for nuclear site computing infrastructure and DOE data center
            compliance requirements.
          </div>
          <div class="domain-meta">FAM-DCE · GP-#1246–#1254 · 9 inventions</div>
        </div>
      </div>
    </div>

    <hr class="rule" />

    <!-- Domain: AI Governance -->
    <div class="section-label">05 — AI Governance &amp; Evidence</div>
    <p>
      As federal agencies move toward AI procurement requirements under EO 13859, NIST AI RMF,
      and the EU AI Act, contractors deploying AI tools need evidence of governance — not
      just policy documents. Guardian Posse produces machine-readable, cryptographically
      signed governance receipts for every AI inference and decision.
    </p>

    <div class="domain-table">
      <div class="domain-row">
        <div class="domain-badge badge-violet">AI Gov</div>
        <div>
          <div class="domain-name">AI Governance Evidence — NIST AI RMF + FedRAMP + CISA CPG</div>
          <div class="domain-desc">
            Per-run ABA + NIST + EU AI Act evidence bundles. Every AI inference is receipted with
            inputHash, outputHash, modelId, runId, and regulatory citations. NIST AI RMF 96–98%,
            FedRAMP AI 91–94%, CISA CPG 93–96%. Tamper-evident inference audit trail that survives
            federal auditor review.
          </div>
          <div class="domain-meta">FAM-AIPT + AI Gov Evidence artifact · GP-#1035–#1044</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-violet">PQC Bridge</div>
        <div>
          <div class="domain-name">Post-Quantum Cryptography Bridge (PCM-CVI–CVIII)</div>
          <div class="domain-desc">
            Adds ML-DSA-65 (FIPS 204) signature tier over CRTA chain tags. Algorithm transition
            timeline covers NIST FIPS 203/204/205 and CNSA 2.0. Honest self-assessment — non-FIPS,
            non-CMVP, software-only — with a precise DoD/financial/healthcare buyer transition plan.
            Dormant-until-keyed design means no algorithm lock-in.
          </div>
          <div class="domain-meta">PCM-CVI/CVII/CVIII · GP-#126–#128 · CNSA 2.0 roadmap</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-violet">Gov^rnd</div>
        <div>
          <div class="domain-name">Gov^rnd Agent Governance Attestation Chain (FAM-GGA)</div>
          <div class="domain-desc">
            First cryptographic agent-watches-agent chain. 8 inventions covering agent delegation
            receipts, verification, watchdog governance, multi-agent attestation, handoff binding,
            collective accountability, and provenance. AI systems don't just log — they produce
            legally interpretable attestation receipts about each other's behavior.
          </div>
          <div class="domain-meta">FAM-GGA · GP-#1195–#1202 · 8 inventions</div>
        </div>
      </div>
    </div>

    <hr class="rule" />

    <!-- Domain: Secure Communications -->
    <div class="section-label">06 — Secure Communications Infrastructure</div>
    <p>
      BFS field operations, remote site communications, and classified-adjacent coordination
      require communications channels that produce their own evidence of integrity. The following
      families cover the full stack — from quantum-safe messaging to meeting governance receipts.
    </p>

    <div class="domain-table">
      <div class="domain-row">
        <div class="domain-badge badge-teal">Sovereign MSG</div>
        <div>
          <div class="domain-name">Sovereign Messenger C2 Chain (FAM-SMC)</div>
          <div class="domain-desc">
            10 inventions: VeriGate-gated C2 channel, round-robin routing, agent arbitration,
            session attestation, command chain binding, channel control, key orchestration,
            identity binding, audit chain, and sovereignty declaration. Every message
            is receipted — not logged, receipted.
          </div>
          <div class="domain-meta">FAM-SMC · GP-#1161–#1170 · 10 inventions</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-teal">Freq Sov</div>
        <div>
          <div class="domain-name">Frequency Sovereignty Suite (FAM-FS)</div>
          <div class="domain-desc">
            10 inventions covering high-power transmission governance, adaptive jamming response,
            license-based power management, spectrum locking, transmit power control, EMF monitoring,
            channel normalization, noise certification, and spectrum sovereignty declaration.
            Built for the RF environments BFS field teams operate in.
          </div>
          <div class="domain-meta">FAM-FS · GP-#1151–#1160 · 10 inventions</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-teal">MINT Net</div>
        <div>
          <div class="domain-name">MINT Networking — L3 Switch Governance (FAM-MNT)</div>
          <div class="domain-desc">
            8 inventions for L3 switch governance, VLAN routing, OB connectivity, secure channels,
            relay link management, aggregate routing, firewall governance, and network sovereignty.
            Government-grade network segmentation with cryptographic binding — no vendor lock-in.
          </div>
          <div class="domain-meta">FAM-MNT · GP-#1219–#1226 · 8 inventions</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-teal">Meet Gov</div>
        <div>
          <div class="domain-name">Meeting Governance Suite (FAM-AG + FAM-CI + FAM-RC + FAM-ME)</div>
          <div class="domain-desc">
            32 inventions across four families — AI meeting governance (transcript binding,
            summary attestation), calendar invite sovereignty (invite receipts, reschedule
            chain), recording compliance (recording-start receipts, retention chain), and
            meeting email governance (inbound/outbound receipts, key-witness binding). Every
            conversation produces a compliance artifact.
          </div>
          <div class="domain-meta">FAM-AG/CI/RC/ME · GP-#820–#859 · 32 inventions</div>
        </div>
      </div>
    </div>

    <hr class="rule" />

    <!-- Domain: Medical -->
    <div class="section-label">07 — Medical Device &amp; Clinical AI Security</div>
    <p>
      BFS's workforce includes occupational health programs serving nuclear site workers.
      The medical chain families apply here — and increasingly, federal health programs
      require AI medical decision governance that produces auditable evidence, not just
      clinical notes.
    </p>

    <div class="domain-table">
      <div class="domain-row">
        <div class="domain-badge badge-rose">CIED</div>
        <div>
          <div class="domain-name">Cardiac Implantable Electronic Device Security Chain (FAM-CIED)</div>
          <div class="domain-desc">
            10 inventions — pacemaker telemetry attestation, hardware interlock binding, and
            AI medical decision receipts for implantable device commands. GP-#1288–#1297.
          </div>
          <div class="domain-meta">FAM-CIED · GP-#1288–#1297 · 10 inventions</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-rose">CGM</div>
        <div>
          <div class="domain-name">Closed-Loop Glucose/Insulin Chain (FAM-CGM)</div>
          <div class="domain-desc">
            10 inventions — first closed-loop command derivation receipt (CGMCA-CR) in the GP
            chain. Cryptographic binding of sensor readings to insulin commands prevents
            undetected actuation drift. GP-#1298–#1307.
          </div>
          <div class="domain-meta">FAM-CGM · GP-#1298–#1307 · 10 inventions</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-rose">SFX / EHR</div>
        <div>
          <div class="domain-name">Sensor Fusion + EHR Integrity Chains (FAM-SFX + FAM-EHR)</div>
          <div class="domain-desc">
            Sensor Fusion (FAM-SFX) composes CIED+CGM+BCI+PSY receipts into a single clinical
            intelligence receipt — cannulation gate, stenosis AI gate, and alert closure chain.
            EHR Integrity (FAM-EHR) provides note-body hashing, sensor coverage scoring, and
            amendment audit chain to prevent post-entry record alteration.
          </div>
          <div class="domain-meta">FAM-SFX · GP-#1328–#1337 · FAM-EHR · GP-#1338–#1343</div>
        </div>
      </div>
    </div>

    <hr class="rule" />

    <!-- Domain: Legal AI -->
    <div class="section-label">08 — Legal AI &amp; Document Verification</div>
    <p>
      Contract law, environmental compliance filings, and regulatory submissions all require
      document integrity evidence that can withstand legal scrutiny. Verified Legal AI and
      the Secure Law Infrastructure provide that evidence layer.
    </p>

    <div class="domain-table">
      <div class="domain-row">
        <div class="domain-badge badge-blue">Verified Legal</div>
        <div>
          <div class="domain-name">Verified Legal AI — Per-Run Regulatory Evidence Bundle</div>
          <div class="domain-desc">
            Every AI legal analysis run produces an ABA + NIST + EU AI Act evidence bundle
            with inputHash, runId, and grounded regulatory citations. The offline verifier
            page allows any third party to verify a run receipt without platform access —
            critical for DOE enforcement proceedings and DoD contract disputes.
          </div>
          <div class="domain-meta">Verified Legal AI artifact · VeriGate-gated · offline-verifiable</div>
        </div>
      </div>
      <div class="domain-row">
        <div class="domain-badge badge-blue">Secure Law</div>
        <div>
          <div class="domain-name">Secure Law Infrastructure (FAM-SLI)</div>
          <div class="domain-desc">
            8 inventions — SLNB (legal node binding), SLRK (receipt keying), SLVC (verification
            chain), SLSI (session integrity), SLAR (audit receipt), SLPQ (post-quantum legal),
            SLCC (chain close), and SLISD-CR (sovereignty declaration). Full legal data path
            on Nucleus+PCM^RTOS. GP-#1280–#1287.
          </div>
          <div class="domain-meta">FAM-SLI · GP-#1280–#1287 · 8 inventions</div>
        </div>
      </div>
    </div>

    <hr class="rule" />

    <!-- What this means for BFS -->
    <div class="section-label">09 — What This Means for Brown Federal Services</div>
    <p>
      Guardian Posse's platform is not a product catalog — it is a compliance infrastructure
      substrate. Here is what specific capabilities mean for BFS mission areas:
    </p>

    <div class="impact-block">
      <div class="impact-title">Nuclear D&amp;D Operations</div>
      <p class="impact-body">
        Every decommissioning activity can be <strong>cryptographically receipted, NRC-cited,
        and auditor-ready</strong> at the moment it completes — not reconstructed weeks later
        for an inspection. SpiderClaw runs on BFS-owned hardware at the D&D site, zero cloud
        dependency, fully air-gappable.
      </p>
    </div>

    <div class="impact-block">
      <div class="impact-title">CMMC Self-Attestation at Scale</div>
      <p class="impact-body">
        BFS's subcontractor ecosystem includes hundreds of small businesses that cannot afford
        C3PAO audits. <strong>SpiderClaw delivers SPRS evidence packages automatically</strong>
        — no consultant, no manual collection — for the full CMMC L1 and SOC 2 scope.
        Scales to every BFS sub without per-contractor cost.
      </p>
    </div>

    <div class="impact-block">
      <div class="impact-title">DOE / DoD ATO Acceleration</div>
      <p class="impact-body">
        The ATO chain (FAM-ATO + FAM-C2X) produces a continuous authorization package with
        CA-2 evidence, RA artifacts, and ISCM records that satisfy both FedRAMP Moderate and
        DOE Order 205.1C requirements. <strong>cATO timelines compress from 18 months to
        continuous</strong> because the evidence never goes stale.
      </p>
    </div>

    <div class="impact-block">
      <div class="impact-title">NERC CIP for Nuclear Grid Assets</div>
      <p class="impact-body">
        BFS facilities operating in the bulk electric system perimeter need CIP-005, CIP-009,
        CIP-011, and CIP-013 evidence. <strong>Our NERC CIP chain provides structured,
        auditable records for every applicable standard</strong> — not narrative reports,
        but machine-readable evidence receipts tied to specific CIP requirement IDs.
      </p>
    </div>

    <div class="impact-block">
      <div class="impact-title">Field Communications Governance</div>
      <p class="impact-body">
        Sovereign Messenger + MINT Networking give BFS field teams <strong>communications
        channels that produce their own compliance audit trail</strong>. Every C2 message,
        every meeting, every calendar event is receipted. Supports FOIA-defensible records
        for all field coordination on DOE projects.
      </p>
    </div>

    <div class="impact-block">
      <div class="impact-title">Occupational Health AI Governance</div>
      <p class="impact-body">
        Nuclear site occupational health programs using AI-assisted screening or medical
        monitoring can deploy the CIED/CGM/SFX chains for <strong>worker health device
        attestation and AI medical decision receipts</strong> that satisfy DOE radiological
        worker protection documentation requirements.
      </p>
    </div>

    <hr class="rule" />

    <!-- Patent status note -->
    <div class="section-label">10 — Patent Portfolio Status</div>
    <p>
      All 1,347+ GP-numbered inventions were submitted for filing in 2026. Guardian Posse
      maintains a four-stage disclosure model: <strong>preparing → submitted → pending →
      granted</strong>. All inventions described in this briefing are at the
      <em>submitted</em> stage — applications have been filed; examination is in process.
      Specific GP numbers and filing dates are available under NDA upon request.
    </p>
    <p>
      The platform also maintains a public cryptographic proof surface: 110 browser-runnable
      formal property proofs are available at <a href="https://gpcybersecurity.com">gpcybersecurity.com</a>
      and verify the arithmetic and chaining properties of the PCM receipt families without
      any proprietary access.
    </p>

    <hr class="rule" />

    <!-- CTA -->
    <div class="cta-block">
      <div class="cta-label">Next Step</div>
      <div class="cta-headline">
        Schedule a Technical Briefing with Guardian Posse Leadership
      </div>
      <div class="cta-sub">
        We are prepared to walk your technical team through any domain in depth —
        CMMC evidence generation, NERC CIP chain architecture, ATO package structure,
        or nuclear D&D workflow integration. A 60-minute session covers the full scope.
      </div>
      <a class="cta-btn" href="mailto:kojie@guardianposse.com?subject=BFS%20Technical%20Briefing%20Request">
        Request Briefing
      </a>
      <div class="cta-contact">
        kojie@guardianposse.com &nbsp;·&nbsp; gpcybersecurity.com &nbsp;·&nbsp; Guardian Posse, LLC
      </div>
    </div>

  </div>

  <!-- Footer -->
  <div class="footer">
    <p class="footer-text">
      Guardian Posse, LLC &nbsp;·&nbsp; Russellville, AR 72802<br />
      <a href="https://gpcybersecurity.com">gpcybersecurity.com</a>
      &nbsp;·&nbsp; <a href="mailto:kojie@guardianposse.com">kojie@guardianposse.com</a><br />
      Verified AI Systems &nbsp;·&nbsp; PCM^RTOS &nbsp;·&nbsp; VeriGate™<br /><br />
      This briefing contains proprietary and business-sensitive information.
      Distribution is limited to authorized BFS personnel. Not for public release.
    </p>
  </div>

  <!-- Classification bar (footer) -->
  <div class="classification">
    Business Sensitive · Proprietary Technology Overview · Guardian Posse, LLC
  </div>

</div>
</body>
</html>`;
}

// ── Plain-text version ────────────────────────────────────────────────────────

function buildPitchText(): string {
  return `GUARDIAN POSSE™ — PLATFORM BRIEFING
Verified AI Systems · Cryptographic Compliance Infrastructure
Brown Federal Services · July 2026
────────────────────────────────────────────────────────────

EXECUTIVE SUMMARY

Guardian Posse™ has built and filed the largest single-organization
cryptographic compliance patent portfolio in the federal contractor space —
1,347+ GP-numbered inventions across 90+ receipt families.

Portfolio stats:
  • 1,347+  GP inventions filed
  • 90+     receipt families
  • 110     browser-verifiable formal proofs
  • Zero    cloud dependency (SpiderClaw local agent)

────────────────────────────────────────────────────────────
CORE PLATFORM INFRASTRUCTURE
────────────────────────────────────────────────────────────

VeriGate™ — Dual-Gate Structural + Semantic Verification (GP-#1272–#1279)
Nucleus — PCM^RTOS Codec Control Suite, PCM-I through CVIII, 73 inventions
SpiderClaw™ — Local Compliance Agent, zero cloud dependency, Linux available now
PCM^RTOS — Hardware-rooted compliance, 37 inventions, Raspberry Pi ready

────────────────────────────────────────────────────────────
FEDERAL COMPLIANCE CHAINS
────────────────────────────────────────────────────────────

CMMC L1    — 17 practices auto-monitored, SPRS-ready (GP-#1055–#1064)
CMMC L2    — 110-practice evidence hub, VeriGate CRTA binding
ATO/cATO   — Continuous authorization package, FedRAMP Moderate (GP-#995–#1054)
NERC CIP   — CIP-002 through CIP-013, nuclear grid coverage (GP-#895–#974)
SOC 2      — MELODY governance framework, 10 inventions (GP-#885–#894)

────────────────────────────────────────────────────────────
NUCLEAR, DEFENSE & INDUSTRIAL OPERATIONS
────────────────────────────────────────────────────────────

Nuclear D&D — 20-pattern NRC citation mapper, MARSSIM/RWP integrations
OT/ICS     — PCM-OT-I through OT-IV, MODBUS/DNP3/IEC 61850
Pi Telemetry — FAM-PCT, GP-#1264–#1271, Raspberry Pi native field nodes
Data Center — FAM-DCE, GP-#1246–#1254, DOE data center compliance

────────────────────────────────────────────────────────────
AI GOVERNANCE & EVIDENCE
────────────────────────────────────────────────────────────

AI Governance — NIST AI RMF 96–98%, FedRAMP AI 91–94% (GP-#1035–#1044)
PQC Bridge  — ML-DSA-65 (FIPS 204), CNSA 2.0 roadmap (PCM-CVI–CVIII)
Gov^rnd     — Cryptographic agent-watches-agent chain (GP-#1195–#1202)

────────────────────────────────────────────────────────────
SECURE COMMUNICATIONS INFRASTRUCTURE
────────────────────────────────────────────────────────────

Sovereign Messenger — 10 inventions, every message receipted (GP-#1161–#1170)
Frequency Sovereignty — RF governance, jamming response (GP-#1151–#1160)
MINT Networking — L3 switch governance, no vendor lock-in (GP-#1219–#1226)
Meeting Governance — 32 inventions across AG/CI/RC/ME families

────────────────────────────────────────────────────────────
WHAT THIS MEANS FOR BROWN FEDERAL SERVICES
────────────────────────────────────────────────────────────

Nuclear D&D Operations
Every decommissioning activity cryptographically receipted, NRC-cited, and
auditor-ready at completion. SpiderClaw runs on BFS-owned hardware, zero cloud.

CMMC Self-Attestation at Scale
SpiderClaw delivers SPRS evidence packages automatically for BFS and its
subcontractors — no C3PAO, no consultant, no manual collection.

DOE / DoD ATO Acceleration
Continuous ATO package with CA-2, RA, and ISCM records. cATO timelines
compress from 18 months to continuous — evidence never goes stale.

NERC CIP for Nuclear Grid Assets
Structured, auditable records for CIP-005, CIP-009, CIP-011, CIP-013.
Machine-readable evidence receipts tied to specific CIP requirement IDs.

Field Communications Governance
Sovereign Messenger + MINT Networking: every C2 message and field coordination
event is receipted. FOIA-defensible records for all DOE project coordination.

────────────────────────────────────────────────────────────
NEXT STEP
────────────────────────────────────────────────────────────

Schedule a 60-minute technical briefing:
  kojie@guardianposse.com
  https://gpcybersecurity.com

Guardian Posse, LLC · Russellville, AR 72802
Verified AI Systems · PCM^RTOS · VeriGate™

This briefing contains proprietary and business-sensitive information.
Distribution is limited to authorized BFS personnel.`;
}

// ── Routes ────────────────────────────────────────────────────────────────────

/** GET /api/partner-bfs/pitch-preview — render HTML email + copyable plain-text in the browser */
router.get(
  "/partner-bfs/pitch-preview",
  requireAuth,
  requireAdmin,
  (_req: Request, res: Response) => {
    const emailHtml = buildPitchHtml(true);
    const plainText = buildPitchText();

    const page = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>BFS Pitch Email — Preview</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #060c16; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .toolbar {
      position: sticky; top: 0; z-index: 100;
      background: #0f172a; border-bottom: 1px solid #1e2d45;
      padding: 12px 32px; display: flex; align-items: center;
      justify-content: space-between; gap: 16px;
    }
    .toolbar-left { display: flex; align-items: center; gap: 12px; }
    .toolbar-label {
      font-size: 11px; font-weight: 700; color: #3b82f6;
      font-family: monospace; text-transform: uppercase; letter-spacing: 2px;
    }
    .toolbar-sub { font-size: 11px; color: #475569; font-family: monospace; }
    .btn {
      font-size: 11px; font-weight: 700; font-family: monospace;
      text-transform: uppercase; letter-spacing: 1px;
      padding: 7px 16px; border-radius: 5px; cursor: pointer; border: none;
    }
    .btn-primary { background: #2563eb; color: #fff; }
    .btn-ghost { background: transparent; color: #64748b; border: 1px solid #1e2d45; }
    .btn-ghost:hover { color: #e2e8f0; border-color: #3b82f6; }
    .btn-copy { background: #14532d; color: #4ade80; border: 1px solid #16a34a40; }
    .btn-copy.copied { background: #1e3a5f; color: #60a5fa; border-color: #2563eb40; }
    .tabs {
      display: flex; gap: 0;
      background: #060c16; border-bottom: 1px solid #1e2d45;
      padding: 0 32px;
    }
    .tab {
      font-size: 11px; font-weight: 700; font-family: monospace;
      text-transform: uppercase; letter-spacing: 1.5px;
      padding: 10px 20px; cursor: pointer; border: none;
      background: transparent; color: #475569;
      border-bottom: 2px solid transparent;
    }
    .tab.active { color: #3b82f6; border-bottom-color: #3b82f6; }
    .panel { display: none; }
    .panel.active { display: block; }
    /* Email preview */
    #preview-panel { padding: 32px; }
    /* Plain text */
    #plaintext-panel { padding: 32px; }
    .copy-header {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 16px;
    }
    .copy-header-label {
      font-size: 11px; font-weight: 700; color: #64748b;
      font-family: monospace; text-transform: uppercase; letter-spacing: 2px;
    }
    #plaintext-box {
      width: 100%; background: #0d1a2e; border: 1px solid #1e3a5f;
      border-radius: 8px; padding: 24px; color: #94a3b8;
      font-family: 'Courier New', monospace; font-size: 12px;
      line-height: 1.75; white-space: pre-wrap; word-break: break-word;
      resize: vertical; min-height: 600px;
      outline: none;
    }
    #plaintext-box:focus { border-color: #3b82f6; }
  </style>
</head>
<body>

<div class="toolbar">
  <div class="toolbar-left">
    <span class="toolbar-label">BFS Pitch Email</span>
    <span class="toolbar-sub">⚠ Preview — not yet sent</span>
  </div>
  <div style="display:flex;gap:8px;">
    <button class="btn btn-copy" id="copyBtn" onclick="copyText()">Copy Plain Text</button>
    <button class="btn btn-ghost" onclick="window.print()">Print</button>
  </div>
</div>

<div class="tabs">
  <button class="tab active" onclick="showTab('preview')">HTML Preview</button>
  <button class="tab" onclick="showTab('plaintext')">Plain Text (Copy)</button>
</div>

<div id="preview-panel" class="panel active">
  <div id="preview-panel-inner">
${emailHtml}
  </div>
</div>

<div id="plaintext-panel" class="panel">
  <div class="copy-header">
    <span class="copy-header-label">Select all → Copy, or use the button above</span>
    <button class="btn btn-copy" id="copyBtn2" onclick="copyText()">Copy Plain Text</button>
  </div>
  <textarea id="plaintext-box" spellcheck="false">${plainText.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</textarea>
</div>

<script>
  function showTab(name) {
    document.querySelectorAll('.tab').forEach((t, i) => {
      t.classList.toggle('active', (i === 0 && name === 'preview') || (i === 1 && name === 'plaintext'));
    });
    document.getElementById('preview-panel').classList.toggle('active', name === 'preview');
    document.getElementById('plaintext-panel').classList.toggle('active', name === 'plaintext');
  }

  async function copyText() {
    const box = document.getElementById('plaintext-box');
    const text = box.value;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      box.select();
      document.execCommand('copy');
    }
    ['copyBtn','copyBtn2'].forEach(id => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.textContent = '✓ Copied!';
      btn.classList.add('copied');
      setTimeout(() => { btn.textContent = 'Copy Plain Text'; btn.classList.remove('copied'); }, 2500);
    });
  }
</script>
</body>
</html>`;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(page);
  },
);

/** POST /api/partner-bfs/pitch-send — send email via Gmail SMTP */
router.post(
  "/partner-bfs/pitch-send",
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response) => {
    const { to, subject } = req.body ?? {};
    if (typeof to !== "string" || !to.includes("@")) {
      return res.status(400).json({ error: "missing_or_invalid_to" });
    }
    const emailSubject =
      typeof subject === "string" && subject.trim()
        ? subject.trim()
        : "Guardian Posse™ Platform Overview — Verified AI for Federal Mission Systems";

    try {
      const result = await sendGmail({
        to,
        subject: emailSubject,
        html: buildPitchHtml(false),
        text: buildPitchText(),
        fromName: "Guardian Posse — Kojie Collins",
        replyTo: "kojie@guardianposse.com",
      });
      return res.json({
        ok: true,
        to,
        subject: emailSubject,
        messageId: result.messageId,
      });
    } catch (err: any) {
      console.error("[partner-bfs/pitch-send] send failed:", err);
      return res.status(500).json({
        error: "send_failed",
        message: err?.message ?? "unknown",
      });
    }
  },
);

export default router;
