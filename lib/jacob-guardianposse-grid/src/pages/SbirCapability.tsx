/**
 * /sbir-capability — DoD SBIR Capability Statement
 * Guardian Posse, LLC
 * Supercharge-a-customer spec treatment.
 */
import { Link } from "wouter";
import { Shield, FileText, Users, Cpu, Award } from "lucide-react";

function Tag({ t }: { t: "BUILT" | "PROPOSED" | "MEASURED" | "SUBMITTED" }) {
  const s = {
    BUILT:     "border-emerald-500/50 text-emerald-400 bg-emerald-500/5",
    PROPOSED:  "border-sky-500/50 text-sky-400 bg-sky-500/5",
    MEASURED:  "border-primary/50 text-primary bg-primary/5",
    SUBMITTED: "border-amber-500/50 text-amber-400 bg-amber-500/5",
  }[t];
  return <span className={`text-[8px] font-mono font-bold border rounded px-1.5 py-0.5 ${s}`}>{t}</span>;
}

function Article({ n, title, icon, children, tag }: { n: string; title: string; icon?: React.ReactNode; children: React.ReactNode; tag?: "BUILT" | "PROPOSED" | "MEASURED" | "SUBMITTED" }) {
  return (
    <article className="border-l-2 border-primary/30 pl-6 mb-12">
      <div className="flex items-center gap-3 mb-2">
        <span className="text-[13px] font-mono text-primary uppercase tracking-widest">{n}</span>
        {tag && <Tag t={tag} />}
      </div>
      <div className="flex items-center gap-2 mb-4">
        {icon && <span className="text-muted-foreground">{icon}</span>}
        <h2 className="font-serif text-xl font-bold">{title}</h2>
      </div>
      {children}
    </article>
  );
}

const TECH_PORTFOLIO = [
  {
    id: "Nucleus",
    label: "Nucleus",
    tag: "BUILT" as const,
    desc: "Edge compression engine with HMAC-chained integrity receipts. Formally verified lossless/bounded-loss properties (Isabelle/HOL, CryptHOL). ML-DSA-65 structural proxy for post-quantum compression authentication. 38 filed inventions in the codec chain.",
    patents: "GP-#01–#28, #34–#43",
    proofs: "Isabelle/HOL (VTS, lossless, HNDL, M2 corollary) · Z3 SMT (Trust Monoid arithmetic core)",
  },
  {
    id: "VeriGate",
    label: "VeriGate Video & Image Anchor",
    tag: "BUILT" as const,
    desc: "Five-family cryptographic provenance chain for video and image: codec lossless allowlist (A), GOP Merkle tree (B), temporal pHash Hamming chain (C), frame sequence gap detection (D), CRTA iterative frame-tag chain (E). Proves a recording has not been altered after a specific point.",
    patents: "GP-#01/#02/#28",
    proofs: "Hamming distance gate (0–25 clean, 26–45 suspect, >45 altered) — structural property, not fielded guarantee.",
  },
  {
    id: "FAM",
    label: "PCM Evidence Families (FAM-XX)",
    tag: "BUILT" as const,
    desc: "273+ receipt types across 35+ compliance families: NERC CIP, IEC 62443, CMMC, NIST 800-82, DoD 5205.07 (SAP), FIPS 140-3 posture, PQC migration (CNSA 2.0), OT network defense, configuration management, incident response, and more. Every receipt is HMAC-SHA-384 / HKDF-SHA-384 bound.",
    patents: "GP-#109–#273",
    proofs: "HMAC tamper-evidence is a provable property of the binding construction.",
  },
  {
    id: "FormalProofs",
    label: "Formal Verification Layer",
    tag: "BUILT" as const,
    desc: "Machine-checked proofs in Isabelle/HOL (CryptHOL) for core VTS, lossless, HNDL, and M2 corollary theorems. SMT machine-check (Z3) for Trust Monoid arithmetic core. Leap A / Leap B marked sorry — research frontier, not overclaimed. Source-level proofs; Isabelle not deployed in production image.",
    patents: "Underpins GP-#01–#28",
    proofs: "Source at artifacts/api-server/src/proofs/",
  },
];

const SBIR_MATCHES = [
  {
    area: "Assured / Trusted Computing",
    sponsors: "DARPA I2O · AFRL Information Directorate · Army DEVCOM C5ISR",
    match: "Nucleus codec with Isabelle/HOL formal proofs and HMAC-chained receipts. Provable integrity at the edge, zero-trust receipt architecture, post-quantum structural proxy.",
    why: "DoD programs in this area ask for mathematical assurance of software behavior — not testing, not audits. Isabelle proofs + the PCM receipt chain are precisely that kind of evidence.",
    strength: "STRONG",
  },
  {
    area: "OT/ICS Cybersecurity — Critical Infrastructure",
    sponsors: "DHS S&T · DoD OSD · Army DEVCOM",
    match: "FAM-IT / FAM-CM / FAM-IR / FAM-ND OT evidence families covering NERC CIP, IEC 62443, NIST 800-82, OT network defense, configuration management, and incident response with tamper-evident receipts.",
    why: "Small businesses with operational technology security IP and cleared personnel are underrepresented in this space. Travis's 20-yr USAF + eMASS/ATO/SCIF background is the operational credential that distinguishes us from purely academic proposals.",
    strength: "STRONG",
  },
  {
    area: "Post-Quantum Cryptography (PQC) Migration Tools",
    sponsors: "NSA / CISA · NIST NCCoE · DoD CIO",
    match: "FAM-PQ: KRT-CR (key rotation receipts), EPO-CR (epoch receipts), ALG-CR (algorithm manifest receipts), PQV-CR (PQC validation receipts). CNSA 2.0 / ML-DSA-65 transition receipts with HMAC-SHA-384 structural proxy.",
    why: "NSA's CNSA 2.0 transition deadline is 2030 for most NSS. Migration tooling that produces auditable, tamper-evident evidence of algorithm transition events is a direct match for current NCCoE and DoD CIO priorities.",
    strength: "STRONG",
  },
  {
    area: "Special Programs / SAP Lifecycle Security",
    sponsors: "USAF SAF/AQ · OSD SAPCO · Classified SBIR topics",
    match: "FAM-SP: PAR-CR, IND-CR, NTK-CR, DEB-CR — HMAC-chained receipts for the full DoD 5205.07 (Vol 1–4) SAP access lifecycle with EO 13526, SEAD 6, and PIV/CAC certificate binding.",
    why: "Travis's active TS clearance and DoD PRP, combined with James's Lockheed Martin DoD delivery background, makes this a credentialed team for SAP-adjacent work. Most SBIR applicants in this space lack cleared personnel.",
    strength: "STRONG — requires cleared submission channel",
  },
  {
    area: "Digital Forensics & Evidence Integrity",
    sponsors: "DoD IG · AFOSI · Army CID · DHS CISA",
    match: "VeriGate: 5-family video provenance chain proving a recording has not been altered after capture. GOP Merkle tree, pHash Hamming temporal chain, CRTA frame-tag chain. Weapon systems video, body cam, UAV feed use cases.",
    why: "James's 16-year military background includes weapon systems video and broadcasting — a domain-specific credential that most digital forensics vendors lack. VeriGate's architecture was designed from that operational context.",
    strength: "MODERATE — integration with existing systems required for full deployment",
  },
];

const TEAM = [
  {
    name: "Travis A. Taylor",
    role: "Chief Executive Officer & Managing Partner",
    clearance: "Active TS · DoD PRP",
    creds: ["CISM (ISACA)", "CRISC (ISACA)", "SecurityX (CompTIA)", "Security+ (CompTIA)", "RMF Assessor", "CPM (USAF)", "IT PM (USAF)"],
    background: "20-year USAF veteran. 26 years total in cybersecurity and IT. Led eMASS-based RMF securing a $24M network accreditation (6.5K assets). First organization in his command to earn a full two-year ATO. Ran COMSEC account of 20 sub-accounts / 105 personnel / 1K cryptographic materials / 33K transfers. Managed 8 SCIFs. Led teams up to 45.",
    edu: "M.S. Management — Information Systems Security (Colorado Technical University) · B.S. Security Management (Bellevue University)",
  },
  {
    name: "James (Kojie) Collins",
    role: "Founder & Managing Partner · Platform Architect",
    clearance: "DoD PRP · 16-yr Military Veteran",
    creds: ["7 industry certifications (security, networking, Linux, virtualization)", "75+ AI applications shipped to working SaaS deployment"],
    background: "13 years at Lockheed Martin RMS (2008–2021) — graphics programmer through software configuration management. DoD software delivery and compliance. Architect of the full Guardian Posse platform: 273+ patent applications filed, Isabelle/HOL formal proofs, VeriGate, Verified Legal AI, Talent Scout, AutoSpec, and this compliance engine. 16-year military veteran — weapon systems video, broadcasting.",
    edu: "B.A. Computer Programming Software Technologies (Southwestern College) · A.A.S. Video Production (CCAF)",
  },
  {
    name: "Greg Hyatt",
    role: "Chief Operating Officer & Managing Partner",
    clearance: "N/A",
    creds: ["20+ years web & application development"],
    background: "Chief Operating Officer. Moves products from idea to implementation. Web hosting architecture, semantic design, corporate branding, application stack development, and deployment planning.",
    edu: "20+ years applied experience",
  },
];

export default function SbirCapability() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">SBIR CAPABILITY STATEMENT · GUARDIAN POSSE, LLC</span>
          <Link href="/" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">← Home</Link>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · Small Business · kojie.works</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Unclassified // For Official Use</div>
          <h1 className="font-serif text-3xl font-bold mb-1">SBIR/STTR Capability Statement</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">Technology, Team Qualifications & Topic Category Matches</p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-SBIR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">STATUS: ACTIVE — SEEKING PHASE I ENGAGEMENT</span>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">This document is a statement of current capability and team qualification, not a claim of past SBIR award. Patent applications are submitted stage — not granted. SBIR topic matches are assessed against current solicitation areas; specific open topics change each cycle and must be verified at sam.gov. Technology is built and demonstrable. Fielded government deployment requires appropriate contracting vehicle.</p>
        </div>

        <Article n="§1" title="Company Profile" icon={<Shield className="w-5 h-5" />}>
          <div className="grid md:grid-cols-2 gap-4 mb-4">
            {[
              ["Legal name", "Guardian Posse, LLC"],
              ["Primary NAICS", "541512 (Computer Systems Design) · 541519 (IT Services) · 541690 (Scientific & Technical Consulting)"],
              ["Business type", "Small Business · Limited Liability Company"],
              ["Website", "kojie.works · gpcybersecurity.com"],
              ["Contact", "kojie@guardianposse.com"],
              ["SAM.gov registration", "Required prior to Phase I award — pending first solicitation match"],
            ].map(([k, v]) => (
              <div key={k} className="text-[13px] font-mono">
                <span className="text-muted-foreground block">{k}</span>
                <span className="text-foreground">{v}</span>
              </div>
            ))}
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">Guardian Posse, LLC is a cybersecurity and AI systems company built around three connected capabilities: tamper-evident compliance evidence chains (PCM receipt engine), cryptographic video/image provenance (VeriGate), and formal verification of codec properties (Nucleus). The platform is designed from the ground up for DoD, critical infrastructure, and national security use cases — not adapted from commercial tooling.</p>
        </Article>

        <Article n="§2" title="Core Technology Portfolio" icon={<Cpu className="w-5 h-5" />}>
          <div className="space-y-4">
            {TECH_PORTFOLIO.map(t => (
              <div key={t.id} className="border border-border/60 rounded p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[13px] font-mono font-bold text-foreground">{t.label}</span>
                  <Tag t={t.tag} />
                </div>
                <p className="text-[13px] font-mono text-muted-foreground leading-relaxed mb-2">{t.desc}</p>
                <div className="flex flex-wrap gap-4 text-[13px] font-mono text-muted-foreground">
                  <span><span className="text-primary">Patents:</span> {t.patents} (submitted — not granted)</span>
                  <span><span className="text-primary">Proofs:</span> {t.proofs}</span>
                </div>
              </div>
            ))}
          </div>
        </Article>

        <Article n="§3" title="SBIR Topic Category Matches" icon={<FileText className="w-5 h-5" />}>
          <p className="text-[13px] font-mono text-muted-foreground mb-6 leading-relaxed">Categories below reflect current DoD/DHS/DARPA solicitation areas. Specific open topic numbers change each cycle — verify current solicitations at sam.gov before submission. Strength ratings reflect honest assessment of technology-to-topic fit, not probability of award.</p>
          <div className="space-y-4">
            {SBIR_MATCHES.map(m => (
              <div key={m.area} className="border border-border/60 rounded p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-[13px] font-mono font-bold text-foreground">{m.area}</span>
                  <span className={`text-[8px] font-mono border rounded px-1.5 py-0.5 shrink-0 ${m.strength.startsWith("STRONG") ? "border-emerald-500/40 text-emerald-400" : "border-amber-500/40 text-amber-400"}`}>{m.strength}</span>
                </div>
                <div className="text-[13px] font-mono text-muted-foreground mb-1"><span className="text-primary">Sponsors:</span> {m.sponsors}</div>
                <p className="text-[13px] font-mono text-muted-foreground leading-relaxed mb-2">{m.match}</p>
                <p className="text-[13px] font-mono text-sky-400/80 leading-relaxed italic">{m.why}</p>
              </div>
            ))}
          </div>
        </Article>

        <Article n="§4" title="Team Qualifications" icon={<Users className="w-5 h-5" />}>
          <div className="space-y-4">
            {TEAM.map(m => (
              <div key={m.name} className="border border-border/60 rounded p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="text-[13px] font-mono font-bold text-foreground">{m.name}</div>
                    <div className="text-[13px] font-mono text-muted-foreground">{m.role}</div>
                  </div>
                  {m.clearance !== "N/A" && <span className="text-[8px] font-mono border border-emerald-500/40 text-emerald-400 rounded px-1.5 py-0.5 shrink-0">{m.clearance}</span>}
                </div>
                <p className="text-[13px] font-mono text-muted-foreground leading-relaxed mb-2">{m.background}</p>
                <div className="text-[13px] font-mono text-muted-foreground mb-1"><span className="text-primary">Education:</span> {m.edu}</div>
                <div className="flex flex-wrap gap-1 mt-2">
                  {m.creds.map(c => <span key={c} className="text-[8px] font-mono border border-border/40 text-muted-foreground rounded px-1.5 py-0.5">{c}</span>)}
                </div>
              </div>
            ))}
          </div>
        </Article>

        <Article n="§5" title="IP Portfolio & Formal Methods" icon={<Award className="w-5 h-5" />} tag="SUBMITTED">
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">All 273 patent applications are in submitted stage — filed 2026-07-07. No patents are granted. The portfolio is coherent (each PCM receipt invention cites and depends on prior receipts) and can be characterized as a system, not a collection of independent claims. IP prosecution is ongoing.</p>
          <div className="grid md:grid-cols-3 gap-3">
            {[
              { label: "Patent applications", value: "273", note: "Submitted stage — not granted" },
              { label: "Isabelle/HOL theorems", value: "4 proved", note: "VTS, lossless, HNDL, M2 corollary" },
              { label: "SMT (Z3) checks", value: "Trust Monoid", note: "Arithmetic core machine-checked" },
            ].map(s => (
              <div key={s.label} className="border border-border/60 rounded p-3 text-center">
                <div className="text-2xl font-bold text-primary mb-1">{s.value}</div>
                <div className="text-[13px] font-mono text-foreground mb-0.5">{s.label}</div>
                <div className="text-[8px] font-mono text-muted-foreground">{s.note}</div>
              </div>
            ))}
          </div>
        </Article>

        <Article n="§6" title="Contracting Path" tag="PROPOSED">
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">Guardian Posse is a small business. The following contracting paths are the most direct routes to a first DoD engagement:</p>
          <div className="space-y-2">
            {[
              { path: "SBIR Phase I", detail: "6-month, $50–$275K non-dilutive R&D grant. Submit to a matched topic. Primary target for first government engagement.", status: "TARGET" },
              { path: "SBIR Phase II", detail: "2-year, up to $1.7M. Follows a successful Phase I. Typically includes prototype development and government testing.", status: "FOLLOW-ON" },
              { path: "OTA (Other Transaction Authority)", detail: "Faster than FAR contracts. Used by DIU, AFWERX, and Army Futures Command for prototype agreements. Good for demonstrated technology.", status: "PARALLEL PATH" },
              { path: "GSA Schedule 70 (IT)", detail: "Allows direct procurement by federal agencies. SAM.gov registration required first. Suitable for recurring compliance evidence services.", status: "PROPOSED" },
            ].map(c => (
              <div key={c.path} className="flex items-start gap-3 border border-border/60 rounded p-3">
                <span className={`text-[8px] font-mono border rounded px-1.5 py-0.5 shrink-0 mt-0.5 ${c.status === "TARGET" ? "border-primary/50 text-primary" : c.status === "FOLLOW-ON" ? "border-emerald-500/40 text-emerald-400" : "border-muted-foreground/30 text-muted-foreground"}`}>{c.status}</span>
                <div>
                  <div className="text-[13px] font-mono font-bold text-foreground mb-0.5">{c.path}</div>
                  <p className="text-[13px] font-mono text-muted-foreground">{c.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="font-serif text-lg font-bold mb-1">Ready to match a solicitation</div>
            <p className="text-[13px] font-mono text-muted-foreground">We review open SBIR/STTR topics each cycle. If you are a DoD program manager or SBIR point of contact with a relevant topic, contact us directly.</p>
          </div>
          <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)] shrink-0">Contact Us</a>
        </div>

        {/* Attestation */}
        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-SBIR-001 Rev A · 2026</div>
          <div>All technology claims are Built (runs today) unless marked Proposed or Submitted. Patent applications are submitted stage — not granted. SBIR topic matches are current assessment only — verify open solicitations at sam.gov each cycle.</div>
          <div>No past SBIR award is claimed. Fielded government deployment requires appropriate contracting vehicle and agency authorization.</div>
        </div>
      </div>
    </div>
  );
}
