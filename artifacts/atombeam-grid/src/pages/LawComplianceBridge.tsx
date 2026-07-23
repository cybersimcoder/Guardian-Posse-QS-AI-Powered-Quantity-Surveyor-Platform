/**
 * /law-compliance-bridge
 * Guardian Posse — Law & Compliance Evidence Bridge
 * SOC II · JAG / UCMJ · Civil & Corporate Legal Practice
 * Supercharge-a-customer spec treatment.
 */
import { Link } from "wouter";
import { Scale, Shield, FileText, Video, AlertTriangle, CheckCircle2, ExternalLink, BookOpen } from "lucide-react";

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
    <article className="border-l-2 border-primary/30 pl-6 mb-14">
      <div className="flex items-center gap-3 mb-2">
        <span className="text-[10px] font-mono text-primary uppercase tracking-widest">{n}</span>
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

function PcmPill({ id, label }: { id: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-[8px] font-mono border border-primary/30 text-primary rounded px-1.5 py-0.5 bg-primary/5">
      <span className="opacity-60">{id}</span> {label}
    </span>
  );
}

// ── SOC II data ────────────────────────────────────────────────────────────────
const SOC2_CRITERIA = [
  {
    tsc: "CC6.1",
    label: "Logical and Physical Access Controls — Provisioning",
    problem: "Auditor asks: 'Prove that access to system X was granted on date Y by an authorized approver.' Current answer: a ticket in ServiceNow with an approver field — which can be edited. The AICPA will cite this if the record has no integrity binding.",
    solution: "FAM-IT IAM-CR (GP-#235): identity and access management receipt — HMAC-SHA-384 tag binding the grantee identifier, resource scope, authorizing approver hash, and issuance timestamp. The grant cannot be backdated without breaking the tag. Revocation produces its own RAS-CR (GP-#237) chained to the grant.",
    pcm: [{ id: "GP-#235", label: "IAM-CR" }, { id: "GP-#237", label: "RAS-CR" }],
    verdict: "PASS record is tamper-evident at provisioning time, not reconstructed for the auditor",
  },
  {
    tsc: "CC7.2",
    label: "System Operations — Incident Detection & Response",
    problem: "SOC II Type II requires continuous monitoring evidence over the audit period. MSSP weekly reports are mutable documents. An auditor cannot prove the report reflects what was detected on Tuesday, not what was reconstructed on Friday.",
    solution: "FAM-IR INC-CR (GP-#230): incident receipt binding the detection timestamp, affected system hash, severity tier, and initial responder hash — all committed in an HMAC-SHA-384 tag at the moment of detection. CTN-CR (GP-#231) chains the containment event. EVD-CR (GP-#232) chains evidence collection. RCA-CR (GP-#233) closes the chain at root cause.",
    pcm: [{ id: "GP-#230", label: "INC-CR" }, { id: "GP-#231", label: "CTN-CR" }, { id: "GP-#232", label: "EVD-CR" }, { id: "GP-#233", label: "RCA-CR" }],
    verdict: "Full incident lifecycle — detection through root cause — in an immutable, auditor-verifiable chain",
  },
  {
    tsc: "CC8.1",
    label: "Change Management — Authorization & Approval",
    problem: "One of the most frequent SOC II findings: change records that show a change was 'approved' but cannot prove the approval happened before the change was deployed. Git commits are timestamped by the committer's machine clock — trivially manipulable.",
    solution: "FAM-CM CHG-CR (GP-#227): change request receipt binding the proposed change hash, requested-by identifier, target system hash, and submission timestamp. CAB-CR (GP-#228): change advisory board approval receipt chaining the CHG-CR, binding the approver list hash and authorization timestamp — all before deployment. CFG-CR (GP-#226) records the resulting configuration state. DFT-CR (GP-#229) records any detected drift from the authorized configuration.",
    pcm: [{ id: "GP-#226", label: "CFG-CR" }, { id: "GP-#227", label: "CHG-CR" }, { id: "GP-#228", label: "CAB-CR" }, { id: "GP-#229", label: "DFT-CR" }],
    verdict: "Pre-deployment authorization is cryptographically prior to post-deployment state — provable to any auditor",
  },
  {
    tsc: "CC9.2",
    label: "Risk Mitigation — Vendor & Supply Chain Risk",
    problem: "AICPA requires evidence that third-party vendor risks are continuously monitored. Vendor risk assessment spreadsheets have no binding to when the assessment was conducted. A 'quarterly review' that was actually done in one hour two days before the audit is indistinguishable from one that ran all quarter.",
    solution: "FAM-SC SBM-CR (GP-#262): supply chain baseline receipt binding the vendor identifier hash, assessment scope, risk tier, and assessment timestamp. BLD-CR (GP-#263) chains software bill-of-materials snapshots. SIG-CR (GP-#264) chains signature verification events. DEL-CR (GP-#265) chains delivery confirmation. Every vendor touchpoint in the audit period produces a chained, timestamped receipt.",
    pcm: [{ id: "GP-#262", label: "SBM-CR" }, { id: "GP-#263", label: "BLD-CR" }, { id: "GP-#264", label: "SIG-CR" }, { id: "GP-#265", label: "DEL-CR" }],
    verdict: "Continuous vendor risk monitoring is a chain of receipts, not a quarterly document with a date field",
  },
  {
    tsc: "A1.2",
    label: "Availability — System Monitoring Continuity",
    problem: "SOC II Availability criteria require evidence that monitoring was continuous, not sampled. An uptime dashboard screenshot taken the day before the auditor arrives cannot prove the period covered was uninterrupted.",
    solution: "FAM-AU UPD-CR (GP-#258): update receipt binding the monitoring system state hash and check timestamp. VAL-CR (GP-#260): validation receipt proving the monitoring configuration has not drifted. DPU-CR (GP-#259) records dependency availability events. The chain covers the entire audit period — any gap in receipts is itself evidence that monitoring lapsed.",
    pcm: [{ id: "GP-#258", label: "UPD-CR" }, { id: "GP-#259", label: "DPU-CR" }, { id: "GP-#260", label: "VAL-CR" }, { id: "GP-#261", label: "RBK-CR" }],
    verdict: "A chain with a gap is evidence of a lapse — the absence of a receipt is as meaningful as the presence of one",
  },
];

// ── JAG / UCMJ data ─────────────────────────────────────────────────────────
const JAG_SCENARIOS = [
  {
    scenario: "Article 32 Preliminary Hearing — Digital Evidence Integrity",
    authority: "10 U.S.C. § 832 / UCMJ Art. 32 / RCM 405",
    problem: "Article 32 hearings increasingly involve digital evidence — communications, video recordings, system logs. Defense counsel's first motion: 'The government cannot prove this exhibit has not been altered since collection.' Without a cryptographic anchor issued at collection, there is no answer.",
    solution: "VeriGate CRTA chain (GP-#02/#28): at the moment of evidence collection, a CRTA frame-tag chain seals the digital file. Any subsequent alteration breaks every tag. The receipt is the answer to the defense motion — mathematical, not administrative. For video: all five VeriGate evidence families (codec allowlist, GOP Merkle, pHash Hamming chain, frame gap detection, CRTA chain) apply.",
    receipt: "VeriGate receipt bundle + FAM-IR EVD-CR (GP-#232) chaining the collection event",
    tag: "BUILT" as const,
  },
  {
    scenario: "Rules of Engagement (ROE) Compliance Documentation",
    authority: "CJCSI 3121.01B / Standing ROE / SROE",
    problem: "Post-engagement review requires proving that an engagement decision was made under a specific ROE approval state at a specific time. After the engagement, the ROE document may have been updated. The question: 'What ROE was in effect at the moment of engagement, and what did the commander know?'",
    solution: "FAM-ZC RoE-BR (GP-#141): Rules of Engagement bridge receipt — HMAC-SHA-384 tag binding the ROE version hash, commander authorization hash, engagement window timestamps, and applicable SROE/EXORD citation hash. The receipt is issued at decision time, not reconstructed for the review. The ROE version at the moment of engagement is permanently committed.",
    receipt: "RoE-BR chained to ZeroClaw ZCR-SR (GP-#139) — cross-domain zero-trust authorization",
    tag: "BUILT" as const,
  },
  {
    scenario: "DFARS 252.204-7012 Cyber Incident Reporting — 72-Hour Window",
    authority: "DFARS 252.204-7012(c) / DoD CIO Memorandum",
    problem: "Defense contractors must report cyber incidents to DISA within 72 hours of discovery. The failure point: proving the 72-hour clock started when discovery actually occurred, not when reporting became convenient. DCSA and DoD IG investigations routinely find that 'discovery time' in the report was adjusted.",
    solution: "FAM-IR INC-CR (GP-#230): incident receipt HMAC-bound to the detection timestamp at the moment of detection — not entered into a ticketing system later. The timestamp is inside the HMAC input. The contractor cannot move the detection timestamp after the tag is issued. CTN-CR (GP-#231) chains the 72-hour reporting window decision.",
    receipt: "INC-CR issuance timestamp is the evidentiary 'discovery time' — provable to DCSA",
    tag: "BUILT" as const,
  },
  {
    scenario: "Military Inspector General Investigation — Whistleblower Timeline",
    authority: "10 U.S.C. § 1034 / DoD IG / Military Whistleblower Protection Act",
    problem: "A whistleblower files a complaint. The command subsequently disciplines the member. The legal question is sequencing: did the protected disclosure come before the adverse action? If both records are in mutable systems, each party can argue the other's record was adjusted.",
    solution: "FAM-AU VAL-CR (GP-#260): validation receipt issued at the moment the disclosure is made — binding the disclosure content hash and submission timestamp. FAM-IR INC-CR for the subsequent adverse action event. The receipt timestamps establish sequence independent of either party's testimony. Neither can alter the other's receipt.",
    receipt: "VAL-CR disclosure receipt → INC-CR adverse action receipt — chronological chain is tamper-evident",
    tag: "BUILT" as const,
  },
  {
    scenario: "Contractor Software Delivery — CMMC Level 2 / DoD CUI",
    authority: "32 CFR Part 170 / NIST SP 800-171 / DFARS 252.204-7021",
    problem: "A CMMC Level 2 assessment requires evidence of 110 NIST 800-171 controls over the assessment period. Most contractors maintain this evidence in spreadsheets and SharePoint — mutable records that cannot prove when a control was actually implemented versus when it was documented.",
    solution: "FAM-CM + FAM-IT + FAM-IR receipt families cover the majority of NIST 800-171 control families. Each control implementation event produces a chained receipt. The C3PAO reviews receipts, not mutable documents. Gaps in the chain are visible — the absence of a receipt is evidence that a control lapsed.",
    receipt: "Multi-family chain: IAM-CR + CHG-CR + INC-CR covering Access Control, Configuration Management, and Incident Response 800-171 families",
    tag: "BUILT" as const,
  },
];

// ── Civil / Corporate attorney data ──────────────────────────────────────────
const ATTORNEY_CASES = [
  {
    practice: "eDiscovery — FRCP Rules 34 & 37",
    problem: "When a party produces documents in discovery, opposing counsel's first challenge: 'How do we know the produced set matches what was collected? How do we know individual documents haven't been altered?' Without a cryptographic anchor, this is a credibility contest.",
    solution: "VeriGate CRTA document chain: at collection, a CRTA receipt is issued for every file. At production, the receipt bundle accompanies the production set. Opposing counsel verifies the hashes. Any produced document that doesn't match its receipt has been altered — provable without a forensic expert. FAM-IR EVD-CR (GP-#232) chains the collection event itself.",
    who: "Litigation & eDiscovery counsel",
    tag: "BUILT" as const,
  },
  {
    practice: "Legal Hold Documentation — FRCP Rule 37 Sanctions Defense",
    problem: "A party argues spoliation: 'The defendant failed to preserve documents after their duty to preserve arose.' The defendant claims the hold was issued timely. The hold notice is a mutable email — its metadata can be manipulated. Courts have imposed adverse inference instructions on weaker fact patterns.",
    solution: "FAM-AU VAL-CR (GP-#260): a hold notice receipt issued at the moment the hold is declared — binding the hold scope hash, custodian list hash, trigger event hash, and issuance timestamp. The receipt proves the hold was issued before any alleged spoliation. RBK-CR (GP-#261) records hold releases. The chain is the spoliation defense.",
    who: "Litigation counsel, General Counsel offices",
    tag: "BUILT" as const,
  },
  {
    practice: "Contract Formation & Execution — Dispute Over Terms",
    problem: "A party claims the signed version of the contract differs from what was agreed. They allege the other party substituted a page after execution. With PDF documents, this is not as difficult as it sounds. Courts struggle with this in commercial disputes, M&A earnouts, and software licensing.",
    solution: "CRTA document anchor: at execution, a CRTA receipt is issued binding the SHA-384 hash of the exact document bytes and the execution timestamp. Either party can re-verify the receipt against their copy. A substituted page produces a different hash — the discrepancy is provable, not a credibility contest. Executed receipt accompanies the executed contract.",
    who: "Transactional counsel, contract management teams",
    tag: "BUILT" as const,
  },
  {
    practice: "Regulatory Filing Proof — Timeliness Disputes",
    problem: "A regulator claims a filing was received late. The filer claims they submitted on time. The filer's outbound timestamp is a local system clock. The regulator's receipt timestamp may not match. When filing systems go down, 'we submitted on time' becomes purely testimonial.",
    solution: "FAM-AU UPD-CR (GP-#258): update receipt issued at submission, binding the filing content hash and submission timestamp — independent of either party's system clock. The receipt pre-dates the regulatory receipt or portal acknowledgment. If the submission system was down, the receipt proves the filer's system attempted the filing at a provable time.",
    who: "Regulatory counsel, compliance officers at financial institutions, healthcare, and utilities",
    tag: "BUILT" as const,
  },
  {
    practice: "Expert Witness Foundation — Daubert / Kumho Tire Challenge",
    problem: "A cryptographic receipt system is being offered as evidence. The opposing expert says: 'The hash chain is only as reliable as the implementation.' Your expert needs to show the methodology is peer-reviewed, the math is correct, and the implementation is faithful to the math.",
    solution: "The foundation: Isabelle/HOL formal proofs (VTS, lossless, HNDL, M2 corollary) machine-check the core cryptographic properties. Z3 SMT checks the Trust Monoid arithmetic core. The proofs are source-level and open to inspection. HMAC-SHA-384 is a NIST-standard primitive (FIPS 198-1). The expert can point to: (a) the formal proof source, (b) the NIST standard, (c) the implementation's faithfulness — all independently verifiable.",
    who: "Litigation counsel, forensic expert witnesses",
    tag: "BUILT" as const,
  },
];

export default function LawComplianceBridge() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">LAW & COMPLIANCE EVIDENCE BRIDGE · GUARDIAN POSSE, LLC</span>
          <div className="flex items-center gap-4">
            <Link href="/verigate-law-enforcement" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VeriGate LE →</Link>
            <a href="https://verified-legal-ai.replit.app" target="_blank" rel="noopener noreferrer" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Verified Legal AI ↗</a>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division · Verified Legal AI</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Unclassified · For Legal Counsel / Compliance Officers / Auditors</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Law & Compliance Evidence Bridge</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">Tamper-Evident Receipt Architecture for SOC II Audits, JAG / UCMJ Proceedings, and Civil Legal Practice</p>
          <div className="flex flex-wrap gap-6 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-LAW-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-emerald-400 font-bold">STATUS: TECHNOLOGY BUILT · LEGAL DEPLOYMENT PROPOSED</span>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mt-3 leading-relaxed">This instrument maps real-world legal and compliance evidence failures to specific Guardian Posse PCM receipt families and VeriGate evidence chains that address each one. Receipt architecture: BUILT and demonstrable. Operational deployment in each context: PROPOSED — requiring engagement with the relevant legal or compliance team. Nothing in this document constitutes legal advice. Consult qualified counsel for jurisdiction-specific requirements.</p>
        </div>

        {/* Three-domain overview */}
        <div className="grid md:grid-cols-3 gap-3 mb-14">
          {[
            { icon: <Shield className="w-5 h-5" />, label: "SOC II Type II", desc: "Trust Service Criteria CC6, CC7, CC8, CC9, A1 — tamper-evident evidence for AICPA audits", color: "primary" },
            { icon: <Scale className="w-5 h-5" />, label: "JAG / UCMJ", desc: "Article 32, ROE compliance, DFARS incident reporting, DoD IG investigations, CMMC", color: "sky" },
            { icon: <BookOpen className="w-5 h-5" />, label: "Legal Practice", desc: "eDiscovery, legal hold, contract formation, regulatory filing proof, Daubert foundation", color: "emerald" },
          ].map(d => (
            <div key={d.label} className={`border border-${d.color === "primary" ? "primary" : `${d.color}-500`}/30 rounded p-4`}>
              <div className={`text-${d.color === "primary" ? "primary" : `${d.color}-400`} mb-2`}>{d.icon}</div>
              <div className={`text-[11px] font-mono font-bold text-${d.color === "primary" ? "primary" : `${d.color}-400`} mb-1`}>{d.label}</div>
              <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{d.desc}</p>
            </div>
          ))}
        </div>

        {/* SOC II */}
        <Article n="§1" title="SOC II Type II — Trust Service Criteria Evidence Mapping" icon={<Shield className="w-5 h-5" />} tag="BUILT">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">SOC II Type II audits require evidence of control effectiveness over a period of time — typically 6 or 12 months. The structural weakness of current SOC II evidence is that every record in the evidence set is mutable after the fact. A Big Four auditor cannot distinguish between evidence that was contemporaneous and evidence that was reconstructed for the audit. The five most frequently cited Trust Service Criteria map directly to PCM evidence families.</p>
          <div className="space-y-4">
            {SOC2_CRITERIA.map(c => (
              <div key={c.tsc} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-2.5 border-b border-border/60 bg-primary/5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold text-primary">{c.tsc}</span>
                    <span className="text-[10px] font-mono text-foreground">{c.label}</span>
                  </div>
                </div>
                <div className="p-4 space-y-3">
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-1">The evidence gap</div>
                    <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{c.problem}</p>
                  </div>
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-1">PCM receipt solution</div>
                    <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{c.solution}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {c.pcm.map(p => <PcmPill key={p.id} id={p.id} label={p.label} />)}
                  </div>
                  <div className="border-l-2 border-emerald-500/30 pl-3">
                    <p className="text-[10px] font-mono text-emerald-400/80 italic">{c.verdict}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="border border-amber-500/20 bg-amber-500/5 rounded p-4 mt-4">
            <div className="text-[9px] font-mono uppercase tracking-widest text-amber-400 mb-1">SOC II Honest Disclosure</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">PCM receipts change the nature of the evidence — from mutable documentation to immutable proof. They do not replace the controls themselves. A tamper-evident record of a failed control review is still a failed control review. SOC II auditors evaluate control design and effectiveness; PCM receipts prove the evidence of operation is genuine. The assessment of whether a control is effective remains with the auditor.</p>
          </div>
        </Article>

        {/* JAG / UCMJ */}
        <Article n="§2" title="JAG / UCMJ — Military Justice Scenarios" icon={<Scale className="w-5 h-5" />} tag="BUILT">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">Military justice proceedings under the UCMJ, DFARS, and DoD IG authority share a common evidentiary problem: digital records in mutable systems cannot prove the sequence of events when that sequence is disputed. The following five scenarios each have a specific PCM or VeriGate receipt that provides a tamper-evident alternative to mutable records.</p>
          <div className="space-y-4">
            {JAG_SCENARIOS.map(s => (
              <div key={s.scenario} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-2.5 border-b border-border/60 flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono font-bold text-foreground mb-0.5">{s.scenario}</div>
                    <div className="text-[8px] font-mono text-sky-400/80">{s.authority}</div>
                  </div>
                  <Tag t={s.tag} />
                </div>
                <div className="p-4 space-y-3">
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-1">The evidentiary problem</div>
                    <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{s.problem}</p>
                  </div>
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-1">Receipt solution</div>
                    <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{s.solution}</p>
                  </div>
                  <div className="border-l-2 border-primary/20 pl-3">
                    <p className="text-[10px] font-mono text-primary/80 italic">{s.receipt}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* Civil / Corporate */}
        <Article n="§3" title="Civil & Corporate Legal Practice" icon={<BookOpen className="w-5 h-5" />} tag="BUILT">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">Civil litigation, transactional practice, and regulatory compliance share the same structural evidence weakness: the parties control their own records and both parties know that records can be altered. The following five practice areas each have a specific PCM or VeriGate receipt that converts a credibility contest into a verifiable fact.</p>
          <div className="space-y-4">
            {ATTORNEY_CASES.map(c => (
              <div key={c.practice} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-2.5 border-b border-border/60 flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono font-bold text-foreground mb-0.5">{c.practice}</div>
                    <div className="text-[8px] font-mono text-emerald-400/80">{c.who}</div>
                  </div>
                  <Tag t={c.tag} />
                </div>
                <div className="p-4 space-y-3">
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-1">The evidence problem</div>
                    <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{c.problem}</p>
                  </div>
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-1">Receipt solution</div>
                    <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{c.solution}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* VeriGate ↔ Verified Legal AI bridge */}
        <Article n="§4" title="The VeriGate ↔ Verified Legal AI Bridge" tag="BUILT">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">VeriGate proves the evidence is unaltered. Verified Legal AI answers the legal questions about that evidence. Together they close both sides of the admissibility question — authenticity and legal standard — with a traceable, auditable chain on both legs.</p>

          <div className="border border-border/60 rounded overflow-hidden mb-6">
            <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border/60">
              <div className="p-4">
                <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">VeriGate</div>
                <div className="text-[10px] font-mono text-foreground font-bold mb-2">Proves the evidence</div>
                <ul className="space-y-1">
                  {["Codec lossless allowlist (A)", "GOP Merkle tree (B)", "Temporal pHash chain (C)", "Frame sequence gap detection (D)", "CRTA frame-tag chain (E)"].map(f => (
                    <li key={f} className="text-[10px] font-mono text-muted-foreground flex items-start gap-1"><span className="text-primary shrink-0">·</span>{f}</li>
                  ))}
                </ul>
              </div>
              <div className="p-4 flex flex-col items-center justify-center text-center">
                <div className="text-[9px] font-mono text-muted-foreground mb-2">Receipt bundle anchors the file</div>
                <div className="text-xl text-primary font-bold">→</div>
                <div className="text-[9px] font-mono text-muted-foreground mt-2">Legal AI answers questions about it</div>
              </div>
              <div className="p-4">
                <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">Verified Legal AI</div>
                <div className="text-[10px] font-mono text-foreground font-bold mb-2">Answers the legal question</div>
                <ul className="space-y-1">
                  {["Admissibility standards (FRE 901, 902)", "Authentication requirements by jurisdiction", "Chain-of-custody case law", "Daubert/Kumho foundation analysis", "UCMJ vs FRCP evidentiary standard delta"].map(f => (
                    <li key={f} className="text-[10px] font-mono text-muted-foreground flex items-start gap-1"><span className="text-emerald-400 shrink-0">·</span>{f}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-[10px] font-mono font-bold text-foreground mb-3">Concrete workflow — video evidence in a court-martial</div>
            {[
              { step: "1", label: "Collection", body: "At the moment the investigator copies the video, VeriGate issues a CRTA chain receipt. The receipt is bound to the investigator's identifier hash, the evidence case number hash, and the collection timestamp. The file and receipt are stored together." },
              { step: "2", label: "Legal research", body: "JAG counsel queries Verified Legal AI: 'What are the authentication requirements for video evidence in a general court-martial under MRE 901?' The engine returns the Military Rules of Evidence standard, relevant case law (United States v. Lubich; United States v. Ryne), and the specific foundation elements required." },
              { step: "3", label: "Foundation at trial", body: "Trial counsel presents: (a) the VeriGate receipt bundle proving the recording is unaltered since collection, (b) the Verified Legal AI research grounding the authentication standard, (c) the collecting agent's testimony on collection circumstances. The receipt answers the 'how do we know it's unaltered' question with math, not testimony." },
              { step: "4", label: "Defense challenge", body: "Defense counsel runs the VeriGate verification against the same file. If the hashes match: the challenge fails. If a hash breaks: the prosecution cannot explain the discrepancy — which is exactly the system working as intended. VeriGate is designed to fail loudly when evidence has been altered, including by the prosecution." },
            ].map((s, i, a) => (
              <div key={s.step} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-mono font-bold bg-primary/20 text-primary shrink-0">{s.step}</div>
                  {i < a.length - 1 && <div className="w-px flex-1 bg-border/40 my-1" />}
                </div>
                <div className="flex-1 border border-border/60 rounded p-3 mb-1">
                  <div className="text-[10px] font-mono font-bold text-foreground mb-0.5">{s.label}</div>
                  <p className="text-[10px] font-mono text-muted-foreground">{s.body}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="border border-amber-500/20 bg-amber-500/5 rounded p-4 mt-6">
            <div className="text-[9px] font-mono uppercase tracking-widest text-amber-400 mb-1">Honest disclosure on the AI legal research layer</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">Verified Legal AI answers general questions of law. It does not provide jurisdiction-specific legal advice, it does not replace qualified counsel, and its answers require attorney review before reliance. The receipts are cryptographic facts; the legal analysis is general-law research that must be grounded to specific facts and jurisdiction by a licensed attorney. The combination is a research aid, not a legal opinion.</p>
          </div>
        </Article>

        {/* Receipt Reference Table */}
        <Article n="§5" title="Complete PCM Receipt Reference" tag="SUBMITTED">
          <p className="text-[10px] font-mono text-muted-foreground mb-6">All patents listed are in submitted stage — filed 2026-07-07. None are granted. The receipt architecture is built and runs today; patent prosecution is ongoing.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-[9px] font-mono border-collapse">
              <thead>
                <tr className="border-b border-border/60">
                  <th className="text-left py-2 pr-3 text-muted-foreground uppercase tracking-widest">Receipt</th>
                  <th className="text-left py-2 pr-3 text-muted-foreground uppercase tracking-widest">Patent</th>
                  <th className="text-left py-2 pr-3 text-muted-foreground uppercase tracking-widest">Domain</th>
                  <th className="text-left py-2 text-muted-foreground uppercase tracking-widest">Primary legal context</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["IAM-CR", "GP-#235", "FAM-IT", "SOC II CC6.1 · CMMC AC · eDiscovery access logs"],
                  ["RAS-CR", "GP-#237", "FAM-IT", "SOC II CC6.3 · CMMC AC.1.002 · Access revocation proof"],
                  ["CHG-CR", "GP-#227", "FAM-CM", "SOC II CC8.1 · CMMC CM · Change authorization pre-deployment"],
                  ["CAB-CR", "GP-#228", "FAM-CM", "SOC II CC8.1 · Change advisory board pre-authorization"],
                  ["CFG-CR", "GP-#226", "FAM-CM", "SOC II CC8 · CMMC CM.2.061 · Configuration state proof"],
                  ["DFT-CR", "GP-#229", "FAM-CM", "SOC II CC8 · Configuration drift evidence"],
                  ["INC-CR", "GP-#230", "FAM-IR", "SOC II CC7.2 · DFARS 252.204-7012 · 72-hour clock anchor"],
                  ["CTN-CR", "GP-#231", "FAM-IR", "SOC II CC7.3 · Containment timeline proof"],
                  ["EVD-CR", "GP-#232", "FAM-IR", "UCMJ Art. 32 · eDiscovery collection anchor"],
                  ["RCA-CR", "GP-#233", "FAM-IR", "SOC II CC7 · DFARS · Root cause chain closure"],
                  ["UPD-CR", "GP-#258", "FAM-AU", "SOC II A1.2 · Regulatory filing timestamp"],
                  ["DPU-CR", "GP-#259", "FAM-AU", "SOC II A1.2 · Dependency availability monitoring"],
                  ["VAL-CR", "GP-#260", "FAM-AU", "Legal hold issuance · Whistleblower disclosure anchor"],
                  ["RBK-CR", "GP-#261", "FAM-AU", "Legal hold release · Rollback event proof"],
                  ["SBM-CR", "GP-#262", "FAM-SC", "SOC II CC9.2 · Vendor risk assessment anchor"],
                  ["RoE-BR", "GP-#141", "FAM-ZC", "UCMJ ROE compliance · CJCSI 3121.01B"],
                  ["VeriGate CRTA", "GP-#02/#28", "VeriGate", "UCMJ Art. 32 · eDiscovery · Daubert foundation · FRCP 34"],
                ].map(([r, p, f, ctx]) => (
                  <tr key={r} className="border-b border-border/40 hover:bg-primary/5 transition-colors">
                    <td className="py-2 pr-3 text-primary font-bold">{r}</td>
                    <td className="py-2 pr-3 text-amber-400/80">{p}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{f}</td>
                    <td className="py-2 text-muted-foreground">{ctx}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Article>

        {/* Engagement */}
        <Article n="§6" title="Pilot Engagement — Which Context First?" tag="PROPOSED">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">The fastest path to a working pilot depends on your context. Each of the three domains has a different entry point:</p>
          <div className="space-y-3">
            {[
              { audience: "SOC II Compliance Manager", entry: "Your next SOC II audit period hasn't started yet. We deploy FAM-CM + FAM-IT + FAM-IR receipts in parallel with your existing GRC tool for one audit cycle. At audit time, you have two evidence sets — the mutable one you've always used, and the receipt chain. Your auditor reviews both.", cta: "Contact us 90 days before your audit period begins." },
              { audience: "JAG Officer / Military Attorney", entry: "Identify one active or anticipated matter involving digital evidence authenticity. We issue a VeriGate receipt on the target file in your presence and walk through what independent verification looks like. Takes one hour. No classified systems required for the proof-of-concept.", cta: "Contact us with a non-sensitive sample file." },
              { audience: "Litigation Counsel / eDiscovery Lead", entry: "Identify a production set in an active matter where opposing counsel has raised or might raise authenticity challenges. We issue CRTA receipts on the production set and prepare a declaration supporting the authentication foundation.", cta: "Contact us before the next production deadline." },
              { audience: "SAPCO / Security Officer", entry: "One active inspection cycle with an anticipated finding in the SAP access lifecycle. Run FAM-SP receipts in parallel with your existing process for 30 days.", cta: "See the SAP Inspection Brief for details." },
            ].map(e => (
              <div key={e.audience} className="border border-border/60 rounded p-4">
                <div className="text-[10px] font-mono font-bold text-primary mb-1">{e.audience}</div>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-2">{e.entry}</p>
                <p className="text-[10px] font-mono text-emerald-400/80 italic">{e.cta}</p>
              </div>
            ))}
          </div>
        </Article>

        {/* CTA strip */}
        <div className="grid md:grid-cols-3 gap-3 mb-10">
          <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-4 py-3 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.12)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)] text-center">Contact Us</a>
          <Link href="/verigate-law-enforcement" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-4 py-3 rounded hover:border-primary hover:text-primary transition-colors text-center">VeriGate LE Brief →</Link>
          <Link href="/sap-capability-brief" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-4 py-3 rounded hover:border-primary hover:text-primary transition-colors text-center">SAP Brief →</Link>
        </div>

        {/* Attestation */}
        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-LAW-001 Rev A · 2026</div>
          <div>PCM receipt architecture: BUILT — all families run today. Legal deployment in each context: PROPOSED — requires qualified counsel engagement and context-specific authorization.</div>
          <div>Nothing in this document constitutes legal advice. Legal standards referenced (AICPA TSC, UCMJ, FRCP, FRE, MRE, DFARS) are cited for context only and must be applied by qualified counsel to specific facts and jurisdiction.</div>
          <div>Patents GP-#141, GP-#226–#235, GP-#237, GP-#258–#265: submitted stage — not granted. VeriGate: GP-#01/#02/#28 submitted — not granted.</div>
        </div>
      </div>
    </div>
  );
}
