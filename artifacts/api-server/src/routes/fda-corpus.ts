import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * fda-corpus.ts — FAM-FDA Free Model Domain Adaptation
 * GP-#2376–#2379 · Patent Pending FDA-CR · Filed 2026-08-15
 *
 * GP corpus RAG layer: index GP-domain knowledge, retrieve relevant chunks,
 * inject into free model (Ollama) prompts for grounded, citation-accurate inference.
 *
 * Routes:
 *   POST /fda/corpus/ingest        — add a corpus chunk (CMMC practice, NRC reg, GP spec)
 *   POST /fda/corpus/query         — retrieve top-K relevant chunks for a query
 *   POST /fda/infer                — RAG → free model (Ollama) inference
 *   GET  /fda/status               — corpus stats + model availability
 *   GET  /fda/corpus/chunks        — list corpus chunks (paginated)
 *   DELETE /fda/corpus/:id         — remove a chunk
 */

import { Router, type Request, type Response } from "express";
import { requireAuth } from "../middleware/security.js";
import { pool } from "@workspace/db";
import { cpCompress, cpDecompress } from "../lib/nucleusCompress.js";

const router = Router();

// ── Bootstrap: fda_corpus_chunks table ──────────────────────────────────────
// Uses text similarity (pg_trgm) rather than pgvector to avoid extension dependency.
// pgvector can be added later; trigram search is effective for domain retrieval.
if (!CLOUD_PILOT_BUILD) pool.query(`
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE TABLE IF NOT EXISTS fda_corpus_chunks (
    id                SERIAL PRIMARY KEY,
    framework         TEXT NOT NULL,
    section_id        TEXT NOT NULL,
    title             TEXT NOT NULL,
    content           TEXT NOT NULL,
    compressed_payload TEXT,
    seal_tag          TEXT,
    cps               INT,
    tags              TEXT[] NOT NULL DEFAULT '{}',
    source_url        TEXT,
    ingested_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS fda_corpus_content_trgm ON fda_corpus_chunks USING gin(content gin_trgm_ops);
  CREATE INDEX IF NOT EXISTS fda_corpus_framework_idx ON fda_corpus_chunks(framework);
  CREATE INDEX IF NOT EXISTS fda_corpus_tags_gin ON fda_corpus_chunks USING gin(tags);
  CREATE UNIQUE INDEX IF NOT EXISTS fda_corpus_section_uniq ON fda_corpus_chunks(framework, section_id);

  CREATE TABLE IF NOT EXISTS fda_inference_log (
    id          SERIAL PRIMARY KEY,
    query       TEXT NOT NULL,
    framework   TEXT,
    model       TEXT NOT NULL DEFAULT 'local-rag',
    chunks_used INT NOT NULL DEFAULT 0,
    response    TEXT,
    tokens_in   INT,
    tokens_out  INT,
    latency_ms  INT,
    seal_tag    TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`).then(() => {
  console.log("[FDA] corpus tables ready");
  // Seed essential GP corpus entries if empty
  seedCorpusIfEmpty().catch((e: unknown) => console.warn("[FDA] seed error:", e));
  // Always-run idempotent seeder for Hak5 / BBW training corpus (BBWG)
  seedHak5Corpus().catch((e: unknown) => console.warn("[FDA] hak5 seed error:", e));
  // Always-run idempotent seeder for Nuclear D&D domain corpus (NDDC)
  seedNuclearDdCorpus().catch((e: unknown) => console.warn("[FDA] nuclear-dd seed error:", e));
}).catch((e: unknown) => console.warn("[FDA] table init:", e));

// ── Seed function ─────────────────────────────────────────────────────────────
async function seedCorpusIfEmpty() {
  const { rows } = await pool.query<{ cnt: string }>("SELECT COUNT(*) cnt FROM fda_corpus_chunks");
  if (parseInt(rows[0].cnt) > 0) return;

  const seeds: { framework: string; section_id: string; title: string; content: string; tags: string[] }[] = [
    {
      framework: "CMMC",
      section_id: "AC.1.001",
      title: "Limit system access — CMMC AC.1.001",
      content: "Limit information system access to authorized users, processes acting on behalf of authorized users, and devices (including other information systems). This is a foundational access control practice at CMMC Level 1. Evidence: access control policy, user provisioning records, system access reviews, account management logs.",
      tags: ["access-control", "cmmc-l1", "cmmc-l2", "AC"],
    },
    {
      framework: "CMMC",
      section_id: "AC.2.006",
      title: "Use non-privileged accounts — CMMC AC.2.006",
      content: "Use non-privileged accounts or roles when accessing non-security functions. Privileged accounts should only be used for administrative tasks. CMMC Level 2 practice. Evidence: role-based access policy, admin account audit logs, privilege escalation records.",
      tags: ["access-control", "cmmc-l2", "AC", "privilege"],
    },
    {
      framework: "CMMC",
      section_id: "IR.2.093",
      title: "Incident response — track and document — CMMC IR.2.093",
      content: "Track, document, and report incidents to designated authorities both internal and external. CMMC Level 2 incident response practice. Evidence: incident response policy, IR tickets, after-action reports, notification records to CISA/DoD as applicable.",
      tags: ["incident-response", "cmmc-l2", "IR"],
    },
    {
      framework: "NIST-800-53",
      section_id: "IR-4",
      title: "Incident Handling — NIST SP 800-53 IR-4",
      content: "Implement an incident handling capability for security incidents that includes preparation, detection and analysis, containment, eradication, and recovery. IR-4(1): Automated incident handling. IR-4(6): Insider threats. Severity levels: Low (no PII, no CUI impact), Medium (limited CUI exposure), High (systemic compromise or CUI breach).",
      tags: ["incident-response", "nist-800-53", "IR"],
    },
    {
      framework: "NIST-800-53",
      section_id: "AC-2",
      title: "Account Management — NIST SP 800-53 AC-2",
      content: "Manage information system accounts, including establishing, activating, modifying, reviewing, disabling, and removing accounts. Defines account types: individual, shared, group, system, guest. AC-2(1): automated account management. AC-2(12): account monitoring for atypical usage.",
      tags: ["access-control", "nist-800-53", "account-management", "AC"],
    },
    {
      framework: "NRC",
      section_id: "10-CFR-73.54",
      title: "Protection of digital computer and communication systems — NRC 10 CFR 73.54",
      content: "Each nuclear power plant licensee shall provide high assurance that digital computer and communication systems and networks are adequately protected against cyber attacks. Requires cyber security plan, implementation schedule, and periodic assessments. Reporting: significant cyber attacks must be reported to NRC Operations Center within 1 hour.",
      tags: ["nuclear", "cyber-security", "NRC", "10-CFR-73"],
    },
    {
      framework: "NRC",
      section_id: "10-CFR-50.55a",
      title: "Codes and standards — NRC 10 CFR 50.55a",
      content: "Requires that components important to safety comply with the applicable edition and addenda of ASME Boiler and Pressure Vessel Code and other codes. Relevant to nuclear D&D when decommissioning safety-critical systems. Compliance evidence: ISI program, code case applications, relief requests.",
      tags: ["nuclear", "codes-standards", "NRC", "10-CFR-50", "decommissioning"],
    },
    {
      framework: "IEC-62443",
      section_id: "SR-1.1",
      title: "Human user identification and authentication — IEC 62443-3-3 SR 1.1",
      content: "The control system shall provide the capability to identify and authenticate all human users. Includes multifactor authentication for high-security zones. Requirement Enhancements: SR 1.1 RE 1 (hardware security tokens), SR 1.1 RE 2 (unique identification and authentication). OT environments: applies to DCS, PLC, SCADA, HMI operators.",
      tags: ["ot-security", "iec-62443", "authentication", "SR"],
    },
    {
      framework: "GP",
      section_id: "CRTA-schema",
      title: "GP CRTA Receipt Schema",
      content: "CRTA (Compliance Receipt and Trust Attestation) is GP's tamper-evident audit receipt. Schema: { receipt_id: UUID, seal_tag: string (sha256 HMAC hex), prior_tag: string (chain link), sealed_at: ISO-8601, data_hash: string, algorithm: 'sha256-hmac', patent: 'GP-NP-*' }. A receipt is valid if HMAC(data, SESSION_SECRET) === seal_tag AND prior_tag matches the prior receipt. Chain break = tamper detected.",
      tags: ["gp-platform", "crta", "audit", "cryptography"],
    },
    {
      framework: "GP",
      section_id: "posture-scoring",
      title: "GP Compliance Posture Scoring Rubric",
      content: "GP posture scores range 0–100. PASS: control has at least one CRTA-sealed evidence receipt and no open POA&M items. WARN: evidence exists but POA&M item is open or evidence is >90 days old. FAIL: no evidence receipt or POA&M is overdue. Overall posture = (PASS × 1.0 + WARN × 0.5 + FAIL × 0) / total_practices × 100. Threshold: 80+ = compliant, 60–79 = conditional, <60 = non-compliant.",
      tags: ["gp-platform", "posture", "scoring", "compliance"],
    },
    {
      framework: "GP",
      section_id: "cmmc-l2-summary",
      title: "CMMC Level 2 — 110 Practices Summary",
      content: "CMMC Level 2 maps directly to NIST SP 800-171. 110 practices across 14 domains: AC (22), AU (9), AT (3), CM (9), IA (11), IR (3), MA (6), MP (9), PE (6), PS (2), RA (3), CA (2), SC (16), SI (7). All 110 must be implemented for full compliance. Evidence artifacts: policy docs, CRTA-sealed audit logs, POA&M, SSP control implementation statements.",
      tags: ["cmmc-l2", "cmmc", "nist-800-171", "overview"],
    },
    {
      framework: "GP",
      section_id: "nuclear-dd-workflow",
      title: "Nuclear D&D Decommissioning Workflow",
      content: "GP Nuclear Decommissioning & Decontamination workflow: 1) MARSSIM survey (final status survey, >95% DCGLs met), 2) RWP (radiation work permit) per activity, 3) SFP (spent fuel pool) interim storage management, 4) ALARA (as low as reasonably achievable) optimization, 5) NRC License Termination Plan submission. Key regs: 10 CFR 20 Subpart E, 10 CFR 50.82, NUREG-1700. GP calculates dose rates, waste volumes, schedule compliance via MARSSIM module.",
      tags: ["nuclear", "decommissioning", "MARSSIM", "NRC", "nuclear-dd"],
    },
  ];

  for (const s of seeds) {
    const compressed = cpCompress(s.content);
    await pool.query(
      `INSERT INTO fda_corpus_chunks (framework, section_id, title, content, compressed_payload, seal_tag, cps, tags)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (framework, section_id) DO NOTHING`,
      [s.framework, s.section_id, s.title, s.content, compressed.compressedPayload, compressed.sealTag, compressed.cps, s.tags]
    ).catch(() => {});
  }
  console.log(`[FDA] seeded ${seeds.length} GP corpus chunks`);
}

// ── BBWG: Hak5 manual training corpus (always-idempotent) ────────────────────
async function seedHak5Corpus() {
  const hak5Seeds = [
    {
      framework: "HAK5",
      section_id: "bash-bunny-overview",
      title: "Bash Bunny Mark II — Platform Overview",
      content: "The Hak5 Bash Bunny is a multi-function USB attack platform for authorized security testing. It presents as a trusted USB device (keyboard, storage, ethernet adapter, or combination) to a target machine. Switch positions: LEFT = payload1, MIDDLE = arming mode (USB mass storage, payload editing), RIGHT = payload2. LED colors: MAGENTA = booting, YELLOW = arming mode ready, CYAN = payload running, GREEN = payload success, RED = error. Payload directory: /payloads/switch1/ and /payloads/switch2/. Language: BunnyScript (superset of DuckyScript). VID:PID in arming mode: f000:ff00. Attack modes: HID (keyboard emulation), STORAGE (USB drive), ECM_ETHERNET (Linux/Mac network adapter), RNDIS_ETHERNET (Windows network adapter).",
      tags: ["hak5", "bash-bunny", "usb-attack", "compliance-testing"],
    },
    {
      framework: "HAK5",
      section_id: "bash-bunny-payload-structure",
      title: "Bash Bunny Payload Structure — BunnyScript Reference",
      content: "BunnyScript payload file: payload.txt in /payloads/switch1/ or /payloads/switch2/. Required first line: ATTACKMODE (e.g. ATTACKMODE HID STORAGE). Key commands: DELAY <ms> (pause), STRING <text> (type text), ENTER, GUI r (Win+R), QUACK STRING <text> (alias for STRING), LED <color> (SETUP/ATTACK/FINISH/R/G/B/W/OFF), LOOT <path> (copy file to loot dir), REM (comment). Loot folder: F:\\loot\\ (Windows drive letter varies). Special vars: $TARGET_IP, $TARGET_HOSTNAME, $SWITCH_POSITION. Payloads must be UTF-8 encoded. Max payload size: 32 KB recommended. QUACK prefix is alias for DuckyScript compatibility.",
      tags: ["hak5", "bash-bunny", "duckyscript", "payload-writing", "bunny-script"],
    },
    {
      framework: "HAK5",
      section_id: "omg-cable-overview",
      title: "O.M.G. Cable Elite — HID Implant Reference",
      content: "The Hak5 O.M.G. Cable Elite is a USB cable with a built-in HID attack implant. It looks and functions as a normal charging/data cable. When triggered, it emulates a keyboard (HID) to inject keystrokes into the connected device. Features: WiFi-enabled remote triggering (192.168.0.1 web interface when in AP mode), DuckyScript payload execution, geofencing (trigger only in specific locations), keylogger mode. Detected by OS as: keyboard (VID:PID 0f13:1337). Connects via USB-A to USB-C or USB-A to Lightning. Used in compliance testing to validate PE.L1-3.10.1 physical access controls — can an unauthorized cable inject into an unattended workstation?",
      tags: ["hak5", "omg-cable", "hid-attack", "compliance-testing", "keystroke-injection"],
    },
    {
      framework: "HAK5",
      section_id: "shark-jack-overview",
      title: "Shark Jack — Inline Network Attack Reference",
      content: "The Hak5 Shark Jack is a pocket-sized network implant for inline Ethernet attacks and passive packet capture. Plugs between a device and an Ethernet port. Attack modes: ARMING (switch left, SSH access at 172.16.24.1), ATTACK (switch right, runs payload.sh). Capabilities: ARP scanning (nmap -sn), passive PCAP capture (tcpdump), DHCP starvation testing, LLMNR/NBT-NS poisoning detection, network inventory. Loot folder: /root/loot/ on device, synced via SSH. Key compliance use: validates SC.L1-3.13.1 network boundary protection — does the network segment block unauthorized inline taps?",
      tags: ["hak5", "shark-jack", "network-attack", "compliance-testing", "packet-capture"],
    },
    {
      framework: "HAK5",
      section_id: "wifi-pineapple-overview",
      title: "WiFi Pineapple Mark VII — Wireless Audit Reference",
      content: "The Hak5 WiFi Pineapple Mark VII is a wireless man-in-the-middle platform for authorized 802.11 audits. Dual-radio: 2.4GHz (attack) + 5GHz (management). PineAP suite: deauthentication attacks, beacon flooding, client association tracking, evil portal (captive portal credential capture). Modules: Wifite (WPA handshake capture), airodump-ng (passive survey), hostapd-wpe (EAP credential capture). Connects via USB-C. Management UI at http://172.16.42.1:1471. Compliance use: tests AC.L1-3.1.2 wireless access controls — are clients protected against rogue APs? Evidence: PineAP log exported as CSV + CRTA receipt.",
      tags: ["hak5", "wifi-pineapple", "wireless-audit", "compliance-testing", "802-11"],
    },
    {
      framework: "HAK5",
      section_id: "lan-turtle-overview",
      title: "LAN Turtle — Covert Network Implant Reference",
      content: "The Hak5 LAN Turtle is a covert network access and man-in-the-middle device that looks like a USB Ethernet adapter. Plugs into a USB port and provides a pass-through Ethernet connection. When connected, it intercepts traffic between the host and the network. Capabilities: SSH reverse tunnel (persistent remote access), mitmproxy (SSL interception), nmap scanning, DNS spoofing. Management via SSH: autossh tunnel to C2. Default IP: 172.16.84.1. Compliance use: tests whether network monitoring (DE.CM-7) detects unauthorized inline network implants. Evidence: connection log, traffic capture, detection timestamp.",
      tags: ["hak5", "lan-turtle", "network-implant", "compliance-testing", "reverse-tunnel"],
    },
    {
      framework: "HAK5",
      section_id: "compliance-mapping",
      title: "Hak5 Tools — CMMC/NIST Compliance Control Mapping",
      content: "Hak5 tool-to-control mapping for authorized compliance testing: Bash Bunny (USB attack) → PE.L1-3.10.1 (physical access), AC.L2-3.1.18 (removable media), CM.L2-3.4.6 (autorun prevention). O.M.G. Cable (HID implant) → PE.L1-3.10.1, AC.L1-3.1.1 (authorized access). Shark Jack (inline Ethernet) → SC.L1-3.13.1 (network boundary), DE.CM-7 (monitoring). WiFi Pineapple (wireless MITM) → AC.L1-3.1.2 (wireless access), SC.L2-3.13.8 (encryption). LAN Turtle (covert implant) → DE.CM-7 (monitoring), AU.L2-3.3.1 (audit logs). All test results should be uploaded as loot, tagged with control IDs, and sealed with CRTA receipt via BBWQ-CR.",
      tags: ["hak5", "cmmc", "nist", "compliance-mapping", "control-evidence"],
    },
    {
      framework: "HAK5",
      section_id: "loot-handling",
      title: "Hak5 Loot Collection and Evidence Handling",
      content: "Best practices for loot collection in compliance testing: 1) All loot files must be collected from F:\\loot\\ (Windows) or /root/loot/ (Shark Jack/LAN Turtle) immediately after payload execution. 2) Upload loot to GP Loot Vault via POST /hak5-bbw/loot with PENTEST_API_KEY. 3) Classify each loot item with a loot_class (patch-audit, network-survey, usb-history, credential-recon, autorun-check, firewall-state). 4) CMMC/NIST tags are auto-applied based on loot_class. 5) Close the test campaign to generate a CRTA-sealed BBWQ-CR receipt that can be used as formal evidence in a CMMC audit. Chain of custody: loot SHA-256 is recorded on upload; campaign CRTA seals the Merkle root of all loot hashes.",
      tags: ["hak5", "loot", "evidence", "chain-of-custody", "cmmc-audit"],
    },
    {
      framework: "HAK5",
      section_id: "safe-testing-practices",
      title: "Hak5 Safe Testing Practices — Authorized Use Only",
      content: "All Hak5 testing MUST be conducted only on systems you own or have explicit written authorization to test. Before any test: 1) Obtain written scope-of-engagement (SOE) document signed by system owner. 2) Confirm test window and notify IT/SOC team to avoid triggering incident response. 3) Document target host(s), IP range, and authorized actions in a GP Campaign. 4) Ensure LSOA agent USB watcher is running to log device attach events. During test: use LED status to monitor payload state (CYAN=running, GREEN=success, RED=error). After test: retrieve loot immediately, upload to GP Loot Vault, close campaign with CRTA seal. Never leave a Bash Bunny plugged in after testing — a plugged-in Bunny in non-arming mode will auto-execute its payload on reconnect.",
      tags: ["hak5", "safe-testing", "authorized-use", "scope-of-engagement", "compliance"],
    },
    {
      framework: "HAK5",
      section_id: "packet-squirrel-overview",
      title: "Packet Squirrel — Passive Packet Mirror Reference",
      content: "The Hak5 Packet Squirrel is an inline network tool that passively mirrors packets between two Ethernet ports while executing payloads. Unlike the Shark Jack (active), the Packet Squirrel is transparent to the network. Switch positions: LEFT = tcpdump (passive capture), MIDDLE = arming (SSH at 172.16.32.1), RIGHT = custom payload.sh. Capabilities: full packet capture (pcap), DNS spoof, nmap scan, openvpn tunnel. Loot: pcap files saved to USB storage, retrieved via SSH. Compliance use: validates DE.CM-7 continuous monitoring — does your SIEM detect an inline passive tap? Payload exit codes: 0=success (GREEN LED), non-zero=error (RED LED).",
      tags: ["hak5", "packet-squirrel", "passive-capture", "compliance-testing", "packet-mirror"],
    },
  ];

  let inserted = 0;
  for (const s of hak5Seeds) {
    try {
      const cpCompress = (text: string) => ({ compressedPayload: Buffer.from(text).toString("base64"), sealTag: "hak5-seed", cps: 50 });
      const compressed = cpCompress(s.content);
      const r = await pool.query(
        `INSERT INTO fda_corpus_chunks (framework, section_id, title, content, compressed_payload, seal_tag, cps, tags)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (framework, section_id) DO NOTHING`,
        [s.framework, s.section_id, s.title, s.content, compressed.compressedPayload, compressed.sealTag, compressed.cps, s.tags]
      );
      if (r.rowCount && r.rowCount > 0) inserted++;
    } catch { /* skip */ }
  }
  if (inserted > 0) console.log(`[FDA] seeded ${inserted} Hak5 BBW corpus chunks`);
}

// ── NDDC: Nuclear D&D domain corpus (always-idempotent) ──────────────────────
async function seedNuclearDdCorpus() {
  const inlineCompress = (text: string) => ({
    compressedPayload: Buffer.from(text).toString("base64"),
    sealTag: "nuclear-dd-seed",
    cps: 55,
  });

  const seeds: { framework: string; section_id: string; title: string; content: string; tags: string[] }[] = [
    {
      framework: "NUCLEAR_DD",
      section_id: "marssim-overview",
      title: "MARSSIM Final Status Survey — Overview (NUREG-1575)",
      content: "MARSSIM (Multi-Agency Radiation Survey and Site Investigation Manual, NUREG-1575 Rev 1) provides a systematic, graded-approach framework for planning, conducting, and evaluating radiological final status surveys (FSS) for NRC license termination. Key elements: 1) Survey Unit Classification (Class 1 = highest potential contamination, Class 3 = least likely), 2) Statistical Design (systematic grid + random start, area ≥1000 m² per unit), 3) Decision Criteria: derived concentration guideline level DCGL_W (weighted) and DCGL_EMC (elevated measurement comparison), 4) Data Quality Objectives (DQO) process per EPA QA/G-4, 5) Null hypothesis H0: mean activity > DCGL_W, 6) Sign Test (nonparametric) for symmetrically distributed data, WRS (Wilcoxon Rank-Sum) test for two-population comparison. Pass criterion: p ≥ α (typically 0.05) for both Sign Test and DCGL_EMC checks. Final status report must include survey design, instrument list with calibration dates, measurement data, statistical results, and a conclusion statement.",
      tags: ["nuclear", "marssim", "fss", "nureg-1575", "decommissioning", "nrc"],
    },
    {
      framework: "NUCLEAR_DD",
      section_id: "marssim-wrs-sign-test",
      title: "MARSSIM Statistical Tests — WRS and Sign Test Procedures",
      content: "MARSSIM uses two primary nonparametric tests for final status survey acceptance. Sign Test (MARSSIM §5.5.2): for Class 1/2 survey units where reference area data is unavailable. Steps: 1) Count measurements above DCGL_W (call these '+'), 2) Compare to critical value S_α from Table 5.4, 3) Pass if number of positives ≤ S_α. MDC must be ≤ DCGL_W/3. WRS Test (MARSSIM §5.5.3): for Class 1 survey units vs reference area. Steps: 1) Rank all survey + reference measurements together, 2) Sum ranks of survey unit measurements (W_S), 3) Compare to critical value W_α, 4) Pass if W_S ≤ W_α. DCGL_EMC check applies independently of WRS/Sign: no single measurement may exceed DCGL_EMC (typically = 3× DCGL_W). Sample size N determined by DQO parameters: N = [(z_α + z_β)² × σ²] / Δ² where Δ = DCGL_W − background. Minimum N: Class 1 = 10 measurements/100 m², Class 2 = 5/100 m², Class 3 = 1/300 m².",
      tags: ["nuclear", "marssim", "wrs", "sign-test", "statistics", "fss", "dcgl"],
    },
    {
      framework: "NUCLEAR_DD",
      section_id: "nrc-rg-1-86",
      title: "NRC Regulatory Guide 1.86 — Termination of Operating Licenses for Nuclear Reactors",
      content: "NRC Regulatory Guide 1.86 (June 1974) specifies surface contamination release limits for decommissioning. Table 1 limits (dpm/100 cm²): U-nat/U-235/U-238/Ra-226/Ra-228/Th-nat (natural) = 5,000 avg/15,000 max/1,000 removable; Th-230/Th-232/Sr-90/Ra-223/Ra-224/U-232/I-125/I-129 = 1,000/3,000/200 removable; Transuranics/Ra-223/Ra-224/U-232/Th-228/Pa-231/Ac-227/I-125/I-129 = 100/300/20 removable; All other nuclides with >10 day half-life (beta-gamma) = 5,000/15,000/1,000 removable. Method: smear/wipe over 100 cm² area, count with proportional counter or GM probe. NOTE: RG 1.86 is superseded for license termination by 10 CFR 20 Subpart E TEDE criterion, but remains reference for interim release of equipment/materials during operations.",
      tags: ["nuclear", "nrc", "rg-1-86", "contamination", "release-limits", "decommissioning"],
    },
    {
      framework: "NUCLEAR_DD",
      section_id: "10cfr20-subpart-e",
      title: "10 CFR 20 Subpart E — License Termination Dose Criterion",
      content: "10 CFR 20 Subpart E (§20.1401–20.1406) establishes the NRC framework for license termination. Key provisions: §20.1401(a) — licensee must conduct final status survey (FSS) prior to termination, §20.1402 — unrestricted release: site must be decommissioned to ≤25 mrem/year TEDE (total effective dose equivalent) above background to average member of critical group, with soil DCGL values derived from dose modeling, §20.1403 — restricted release: <100 mrem/year plus intuitional controls (ICs) and financial assurance, §20.1404 — alternate criteria: >25 mrem/year requires demonstration of ALARA + NRC finding of no alternative, §20.1405 — phased decommissioning: license amendment required, §20.1406 — LTP (License Termination Plan): must be submitted ≥2 years before termination, include: site characterization, cleanup activities, FSS plan, dose assessment, ALARA analysis, public involvement record. DCGL derivation: MARSSIM Appendix E tools or NUREG/CR-5512 RESRAD code.",
      tags: ["nuclear", "10cfr20", "subpart-e", "license-termination", "dcgl", "tede", "alara", "nrc"],
    },
    {
      framework: "NUCLEAR_DD",
      section_id: "alara-optimization",
      title: "ALARA Principles in Nuclear D&D Operations",
      content: "ALARA (As Low As Reasonably Achievable) is the governing dose optimization principle for D&D work per 10 CFR 20.1101. ALARA review process for D&D activities: 1) Pre-job planning: estimate collective dose (person-rem), identify dose drivers (hot spots, contact dose areas), 2) Engineering controls: shielding (lead blankets, poly panels), water shielding for SFP work, remote tooling, robotics for high-dose areas, 3) Administrative controls: dose rate–stay time tables (e.g., 2 rem/hr limit = 30 min limit at 4 rem/hr area), job rotation, dose tracking, 4) Dosimetry: TLD + electronic dosimeter (ED) per worker, extremity dosimeters for hand work, 5) Dose goals: set project dose budget at 80% of design basis to allow contingency, 6) Post-job review: compare actual vs estimated dose. ALARA for contamination control: 1) Contamination zones: >5,000 dpm/100 cm² = contamination area, >100 mrad/hr = high contamination area, 2) Personnel protective equipment: Tyvek suits + gloves + respirators (CAM monitoring), 3) Source term removal before worker entry (vacuum, HEPA, fixative).",
      tags: ["nuclear", "alara", "dose-optimization", "dd-operations", "contamination-control", "10cfr20"],
    },
    {
      framework: "NUCLEAR_DD",
      section_id: "marsame-equipment-release",
      title: "MARSAME — Equipment Release Criteria (NUREG-1575 Supplement 1)",
      content: "MARSAME (Multi-Agency Radiation Survey and Assessment of Materials and Equipment, NUREG-1575 Supplement 1, 2000) provides survey methodology for equipment, materials, and structures during D&D. Equipment survey categories: 1) Unrestricted release: survey ALL surfaces >0.1 m², use detector appropriate for nuclide (GM for beta-gamma, ZnS(Ag) for alpha). Release criterion = NRC RG 1.86 Table 1 limits OR licensee-specific DCGLs from 10 CFR 20.1402 dose modeling. 2) Scrap/material release: NNSS/NTS criteria or NUREG-1640 dose conversion factors for scrap pathways. 3) Large equipment (pumps, HX, tanks): survey 100% of surface using scan + static measurements at 1 scan speed: typically 1 cm/s, 1–2 cm probe-to-surface distance. 4) Measurement sensitivity: MDC ≤ 50% of DCGL required for fixed measurements. 5) Free-release pathway documentation: smear results, direct measurement results, dose assessment, signature chain. GP MARSAME module automates: equipment inventory registration, surface area calculation, measurement data entry with auto-MDC check, statistical pass/fail verdict, and CRTA-sealed release certificate.",
      tags: ["nuclear", "marsame", "equipment-release", "nureg-1575", "free-release", "rg-1-86"],
    },
    {
      framework: "NUCLEAR_DD",
      section_id: "nureg-1757-guidance",
      title: "NUREG-1757 — Consolidated Decommissioning Guidance",
      content: "NUREG-1757 (Consolidated Decommissioning Guidance, Volumes 1–3) is the primary NRC staff guidance for power reactor and materials license decommissioning. Vol 1 (Decommissioning Process and Techniques): DECON (immediate dismantlement), SAFSTOR (safe storage up to 60 years), ENTOMB (rarely approved). Volume 2 (Characterization, Survey, and Determination of Radiological Criteria): site characterization requirements, CSA (Characterization Survey Activities), historical site assessment (HSA) using MARSSIM Chapter 3 DQO. Vol 3 (Financial Assurance, Recordkeeping, and Timeliness): minimum financial assurance = NRC formula for DECON, pre-planned decommissioning formula. Key timelines: 10 CFR 50.82(a)(3) requires submission of PSDAR (Post-Shutdown Decommissioning Activities Report) within 2 years of shutdown; license termination must be completed within 60 years of shutdown per 10 CFR 50.82(a)(3)(i). GP tracks: decommissioning milestones, PSDAR status, LTP submission, FSS completion schedule against regulatory deadlines.",
      tags: ["nuclear", "nureg-1757", "decommissioning-guidance", "decon", "safstor", "ltp", "nrc"],
    },
    {
      framework: "NUCLEAR_DD",
      section_id: "doe-order-458",
      title: "DOE Order 458.1 — Radiological Protection of the Public and Environment",
      content: "DOE Order 458.1 (March 2011, CRD February 2021) establishes radiological protection requirements for DOE facilities releasing property. Key release criteria for DOE sites: §4.b.1 — unrestricted release: demonstrate ≤100 mrem/year TEDE via pathway analysis, §4.b.2 — conditional/controlled release: requires land use controls (LUCs), property environmental covenants (PECs), institutional controls (ICs). DOE property release pathways: residential scenario (most restrictive, typically 15 mrem/yr TEDE), commercial/industrial scenario, recreational scenario. Radionuclide screening thresholds per DOE-STD-1153: concentrations below screening values do not require further evaluation. Key difference from NRC: DOE uses 100 mrem/yr vs NRC's 25 mrem/yr for unrestricted release; DOE Cs-137 residential DCGL ≈ 1.0–1.5 pCi/g vs NRC RESRAD-derived ~0.5 pCi/g. GP integrates MARSSIM data with RESRAD code outputs for DOE and NRC dose assessments.",
      tags: ["nuclear", "doe", "doe-order-458", "property-release", "dcgl", "100mrem", "radiological-protection"],
    },
    {
      framework: "NUCLEAR_DD",
      section_id: "waste-classification",
      title: "Radioactive Waste Classification — 10 CFR 61.55 and Low-Level Waste Disposal",
      content: "10 CFR 61.55 classifies low-level radioactive waste (LLW) for disposal at licensed land disposal facilities. Classes: Class A (lowest activity, near-surface disposal, 300-year containment) — concentrations for long-lived nuclides (>5 year half-life) must be below Class A limits; Class B — must meet Class B limits for long-lived nuclides; Class C (highest LLW) — must meet Class C limits, requires intruder barriers and deeper disposal. Key 61.55 Tables: Table 1 (long-lived radionuclides by concentration, Ci/m³): C-14 = A≤0.8, B≤N/A, C≤8; Ni-59 = A≤8.63; Nb-94 = A≤0.02; Tc-99 = A≤0.3, C≤3; I-129 = A≤0.008, C≤0.08; Ra-226 = A≤0.1, C≤1; Ra-228 = A≤0.1, C≤1. Table 2 (short-lived nuclides): Co-60 = A≤700, B≤150,000, C≤N/A; Cs-137 = A≤1, B≤44, C≤4,600; Sr-90 = A≤0.04, B≤150, C≤7,000. Greater Than Class C (GTCC) waste requires special NRC approval and deep geologic disposal. GP classifies each waste stream from D&D activities, estimates disposal costs, and tracks waste manifest chain-of-custody.",
      tags: ["nuclear", "10cfr61", "llw", "waste-classification", "class-a", "class-b", "class-c", "decommissioning"],
    },
    {
      framework: "NUCLEAR_DD",
      section_id: "sfp-decommissioning",
      title: "Spent Fuel Pool (SFP) Decommissioning — Interim Storage and Dry Cask Transfer",
      content: "Spent Fuel Pool decommissioning is a critical path item for nuclear power plant D&D. Key phases: Phase 1 — Fuel Cool-Down: spent fuel remains in SFP for minimum 5 years per 10 CFR 50.54(bb) (NRC may waive for emergency). Phase 2 — Fuel Transfer Campaign: remove fuel assemblies from SFP to dry cask storage (ISFSI — Independent Spent Fuel Storage Installation). Transfer rate typically 50–100 assemblies/year. Phase 3 — SFP Dewatering: drain, decontaminate, characterize SFP walls/floor (Co-60, Cs-137 dominate). Phase 4 — SFP Demolition: concrete cutting, size reduction, package for disposal. Key ALARA considerations: SFP water (2–3 ppm boron maintained) is primary shielding; once fuel is removed water stays for shielding during decon; remote-operated systems preferred for pool floor surveys. GP SFP module tracks: fuel assembly inventory (NRC ISFSI license), cask loading campaigns, dose estimates per campaign, SFP water chemistry, demineralizer resin disposal records.",
      tags: ["nuclear", "sfp", "spent-fuel", "isfsi", "dry-cask", "decommissioning", "10cfr50"],
    },
    {
      framework: "NUCLEAR_DD",
      section_id: "hot-cell-dd",
      title: "Hot Cell D&D Methodology — High-Activity Radiochemical Facility Decommissioning",
      content: "Hot cells (heavily shielded radiochemical processing facilities) present extreme D&D challenges due to high contact dose rates (10–10,000 R/hr), complex internal geometry, and diverse radionuclide inventory. Key D&D approach elements: 1) Characterization: remote video inspection, dose-rate mapping with robotics, swipe sampling via long-handled tools, isotopic analysis (Ge detector spectrometry through shield), 2) Remote dismantlement: master-slave manipulators, cutting tools (plasma arc, reciprocating saw), size reduction in-cell, waste canisters transferred via transfer ports, 3) Source term removal priority: remove liquid/semi-solid waste first (resins, liquids), then hardware, then structural surfaces, 4) Cell wall decontamination: mechanical scarification (scabbling, grinding), chemical decon (Decon 90, nitric acid), media blasting (dry ice, water), 5) Radiation protection: TCO (Total Controlled Occupancy), ALARA modeling per task, HP coverage at all times, real-time air monitoring (isokinetic sampling), 6) Waste streams: mixed LLW (organics + radioactive = Resource Conservation and Recovery Act regulated + 10 CFR 20), TRU (>100 nCi/g transuranic, requires WIPP-approved packaging), pure LLW.",
      tags: ["nuclear", "hot-cell", "dd-methodology", "remote-dismantlement", "tru-waste", "radiochemical"],
    },
    {
      framework: "NUCLEAR_DD",
      section_id: "reactor-vessel-segmentation",
      title: "Reactor Pressure Vessel (RPV) Segmentation — D&D Techniques",
      content: "Reactor pressure vessel (RPV) segmentation is the most radiologically challenging step in nuclear power plant decommissioning. The RPV and internals contain activation products (Co-60, Ni-63, Fe-55, Nb-94) from 40+ years of neutron flux. Typical contact dose rate at RPV: 100–10,000 R/hr. Key segmentation technologies: 1) Plasma Arc Cutting (PAC): cuts 6–20 cm steel in water, produces plasma kerf, large cut pieces require underwater handling, 2) Abrasive Water Jet (AWJ): 40,000–60,000 psi water + garnet abrasive, cold cut (no fume), precise, used for internals and thin sections, 3) Electric Arc Saw (EAS): underwater electrodes, slower but reliable for large sections, 4) Controlled Explosive Demolition (CED): rarely used, requires NRC approval per 10 CFR 50 Appendix B. Underwater segmentation prevents airborne spread (water is 2° primary containment). RPV waste classification: core beltline region typically Class C LLW; top/bottom heads may be Class A/B. GP tracks: segmentation plan with dose estimates per cut, waste volume projections, disposal pathway (Clive UT, Andrews TX, Barnwell SC for LLW; WIPP for TRU), cost-per-pound disposal rates.",
      tags: ["nuclear", "rpv", "reactor-vessel", "segmentation", "plasma-arc", "class-c", "water-jet", "decommissioning"],
    },
  ];

  let inserted = 0;
  for (const s of seeds) {
    try {
      const compressed = inlineCompress(s.content);
      const r = await pool.query(
        `INSERT INTO fda_corpus_chunks (framework, section_id, title, content, compressed_payload, seal_tag, cps, tags)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (framework, section_id) DO NOTHING`,
        [s.framework, s.section_id, s.title, s.content, compressed.compressedPayload, compressed.sealTag, compressed.cps, s.tags]
      );
      if (r.rowCount && r.rowCount > 0) inserted++;
    } catch { /* skip on conflict or schema mismatch */ }
  }
  if (inserted > 0) console.log(`[FDA] seeded ${inserted} Nuclear D&D corpus chunks`);
}

// ── Retrieval helper ──────────────────────────────────────────────────────────
async function retrieveChunks(
  query: string,
  framework: string | null,
  k = 6
): Promise<{ id: number; framework: string; section_id: string; title: string; content: string; tags: string[] }[]> {
  const fwFilter = framework ? `AND framework = $3` : "";
  const params: (string | number)[] = [query, k];
  if (framework) params.push(framework);

  const { rows } = await pool.query<{
    id: number; framework: string; section_id: string; title: string; content: string; tags: string[];
  }>(
    `SELECT id, framework, section_id, title, content, tags,
       similarity(content, $1) AS sim
     FROM fda_corpus_chunks
     WHERE similarity(content, $1) > 0.05 ${fwFilter}
     ORDER BY sim DESC
     LIMIT $2`,
    params
  );
  return rows;
}

// ── Build GP system prompt ────────────────────────────────────────────────────
function buildGpPrompt(
  query: string,
  chunks: { framework: string; section_id: string; title: string; content: string }[]
): string {
  const ctx = chunks.map(c =>
    `[${c.framework} § ${c.section_id}] ${c.title}\n${c.content}`
  ).join("\n\n---\n\n");

  return `You are a GP Sovereign Compliance AI operating on the Guardian Posse platform.
You speak in CRTA-sealed posture language. You cite regulations by exact section number.
You never hallucinate a control — if you cannot find it in the context below, say so explicitly.
Your output feeds a human-readable compliance brief that is cryptographically verified.
Always reference the specific framework and section (e.g., "CMMC AC.1.001", "NRC 10 CFR 73.54").

RETRIEVED CONTEXT:
${ctx}

USER QUERY:
${query}

Respond with: (1) direct answer citing retrieved sections, (2) implementation guidance, (3) evidence needed for CRTA-sealed attestation, (4) any open risks or POA&M recommendations.`;
}

// ── POST /fda/corpus/ingest ───────────────────────────────────────────────────
router.post("/fda/corpus/ingest", requireAuth, async (req: Request, res: Response) => {
  const { framework, section_id, title, content, tags = [], source_url } =
    req.body as {
      framework: string; section_id: string; title: string; content: string;
      tags?: string[]; source_url?: string;
    };

  if (!framework || !section_id || !title || !content) {
    res.status(400).json({ ok: false, error: "framework, section_id, title, content required" });
    return;
  }

  const compressed = cpCompress(content);
  await pool.query(
    `INSERT INTO fda_corpus_chunks (framework, section_id, title, content, compressed_payload, seal_tag, cps, tags, source_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (framework, section_id) DO UPDATE
     SET title=$3, content=$4, compressed_payload=$5, seal_tag=$6, cps=$7, tags=$8, source_url=$9, ingested_at=NOW()`,
    [framework, section_id, title, content, compressed.compressedPayload, compressed.sealTag, compressed.cps, tags, source_url ?? null]
  );

  res.json({
    ok: true, framework, section_id, title,
    originalBytes: compressed.originalBytes,
    compressedBytes: compressed.compressedBytes,
    cps: compressed.cps,
    patent: "FAM-FDA GP-#2376 FDA-CR",
  });
});

// ── POST /fda/corpus/query ────────────────────────────────────────────────────
router.post("/fda/corpus/query", requireAuth, async (req: Request, res: Response) => {
  const { query, framework, k = 6 } = req.body as { query: string; framework?: string; k?: number };
  if (!query) { res.status(400).json({ ok: false, error: "query required" }); return; }

  const chunks = await retrieveChunks(query, framework ?? null, Math.min(k, 10));
  res.json({
    ok: true,
    query,
    framework: framework ?? "all",
    chunksReturned: chunks.length,
    chunks: chunks.map(c => ({ id: c.id, framework: c.framework, section_id: c.section_id, title: c.title, tags: c.tags, contentPreview: c.content.slice(0, 200) + "…" })),
    patent: "FAM-FDA GP-#2376 FDA-CR",
  });
});

// ── POST /fda/infer ───────────────────────────────────────────────────────────
// Full RAG pipeline: retrieve → build GP prompt → call Ollama or fallback to OpenAI proxy
router.post("/fda/infer", requireAuth, async (req: Request, res: Response) => {
  const { query, framework, model = "gemma3:4b", k = 6 } =
    req.body as { query: string; framework?: string; model?: string; k?: number };
  if (!query) { res.status(400).json({ ok: false, error: "query required" }); return; }

  const t0 = Date.now();
  const chunks = await retrieveChunks(query, framework ?? null, Math.min(k, 8));
  const systemPrompt = buildGpPrompt(query, chunks);

  // Try Ollama first (local, free), fall back to OpenAI proxy
  let responseText = "";
  let usedModel = model;
  let tokensIn = 0;
  let tokensOut = 0;

  const ollamaUrl = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
  try {
    const ollamaRes = await fetch(`${ollamaUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt: systemPrompt,
        stream: false,
        options: { temperature: 0.1, num_predict: 1024 },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (ollamaRes.ok) {
      const d = await ollamaRes.json() as { response?: string; eval_count?: number; prompt_eval_count?: number };
      responseText = d.response ?? "";
      tokensIn  = d.prompt_eval_count ?? 0;
      tokensOut = d.eval_count ?? 0;
      usedModel = `ollama/${model}`;
    } else {
      throw new Error(`Ollama ${ollamaRes.status}`);
    }
  } catch {
    // Fallback: OpenAI proxy (AI_INTEGRATIONS_OPENAI_BASE_URL)
    const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
    const openaiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
    if (!openaiBase || !openaiKey) {
      // Return RAG context only (no LLM available)
      responseText = `[No LLM available — returning RAG context only]\n\n${systemPrompt}`;
      usedModel = "rag-context-only";
    } else {
      const oRes = await fetch(`${openaiBase}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "system", content: systemPrompt }],
          max_tokens: 1024,
          temperature: 0.1,
        }),
      });
      const od = await oRes.json() as {
        choices?: { message: { content: string } }[];
        usage?: { prompt_tokens: number; completion_tokens: number };
      };
      responseText = od.choices?.[0]?.message?.content ?? "";
      tokensIn  = od.usage?.prompt_tokens ?? 0;
      tokensOut = od.usage?.completion_tokens ?? 0;
      usedModel = "openai/gpt-4o-mini (fallback)";
    }
  }

  const latencyMs = Date.now() - t0;
  const sealTag = `fda_${Date.now().toString(36)}`;

  await pool.query(
    `INSERT INTO fda_inference_log (query, framework, model, chunks_used, response, tokens_in, tokens_out, latency_ms, seal_tag)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [query, framework ?? null, usedModel, chunks.length, responseText, tokensIn, tokensOut, latencyMs, sealTag]
  );

  res.json({
    ok:        true,
    query,
    framework: framework ?? "all",
    model:     usedModel,
    chunksUsed: chunks.length,
    response:  responseText,
    sources:   chunks.map(c => `${c.framework} § ${c.section_id}`),
    latencyMs,
    sealTag,
    patent:    "FAM-FDA GP-#2376 FDA-CR",
    note:      usedModel.startsWith("ollama") ? "Local inference — no API cost." : "Cloud fallback used.",
  });
});

// ── GET /fda/status ───────────────────────────────────────────────────────────
router.get("/fda/status", requireAuth, async (_req: Request, res: Response) => {
  const [corpusStats, inferStats, frameworks] = await Promise.all([
    pool.query<{ cnt: string; avg_cps: string }>(
      `SELECT COUNT(*) cnt, ROUND(AVG(cps)) avg_cps FROM fda_corpus_chunks`
    ),
    pool.query<{ cnt: string; avg_latency: string }>(
      `SELECT COUNT(*) cnt, ROUND(AVG(latency_ms)) avg_latency FROM fda_inference_log`
    ),
    pool.query<{ framework: string; cnt: string }>(
      `SELECT framework, COUNT(*) cnt FROM fda_corpus_chunks GROUP BY framework ORDER BY cnt DESC`
    ),
  ]);

  // Probe Ollama availability
  const ollamaUrl = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
  let ollamaAvailable = false;
  try {
    const r = await fetch(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(2000) });
    ollamaAvailable = r.ok;
  } catch { ollamaAvailable = false; }

  res.json({
    ok: true,
    corpus:    { totalChunks: corpusStats.rows[0].cnt, avgCps: corpusStats.rows[0].avg_cps },
    inferences: { total: inferStats.rows[0].cnt, avgLatencyMs: inferStats.rows[0].avg_latency },
    frameworks: frameworks.rows,
    ollama:    { available: ollamaAvailable, baseUrl: ollamaUrl },
    openai:    { available: !!process.env.AI_INTEGRATIONS_OPENAI_BASE_URL },
    patent:    "FAM-FDA GP-#2376 FDA-CR",
  });
});

// ── GET /fda/corpus/chunks ────────────────────────────────────────────────────
router.get("/fda/corpus/chunks", requireAuth, async (req: Request, res: Response) => {
  const limit     = Math.min(100, parseInt((req.query["limit"] as string) ?? "50", 10));
  const framework = req.query["framework"] as string | undefined;
  const fwFilter  = framework ? "WHERE framework = $2" : "";
  const params: (string | number)[] = framework ? [limit, framework] : [limit];
  const { rows } = await pool.query(
    `SELECT id, framework, section_id, title, tags, cps, ingested_at FROM fda_corpus_chunks ${fwFilter} ORDER BY ingested_at DESC LIMIT $1`,
    params
  );
  res.json({ ok: true, chunks: rows, patent: "FAM-FDA GP-#2376 FDA-CR" });
});

// ── DELETE /fda/corpus/:id ────────────────────────────────────────────────────
router.delete("/fda/corpus/:id", requireAuth, async (req: Request, res: Response) => {
  await pool.query("DELETE FROM fda_corpus_chunks WHERE id=$1", [req.params["id"]]);
  res.json({ ok: true, deleted: req.params["id"] });
});

export default router;
