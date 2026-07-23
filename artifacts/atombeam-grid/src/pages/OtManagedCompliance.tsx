/**
 * /ot-managed-compliance — OT/ICS Managed Compliance Evidence Service
 * Guardian Posse, LLC
 * Supercharge-a-customer spec treatment: formal instrument, strict honesty.
 */
import { Link } from "wouter";
import { Shield, CheckCircle2, AlertTriangle, ChevronRight, ExternalLink } from "lucide-react";

function Tag({ t }: { t: "BUILT" | "PROPOSED" | "MEASURED" | "SYNTHETIC" }) {
  const s = {
    BUILT:     "border-emerald-500/50 text-emerald-400 bg-emerald-500/5",
    PROPOSED:  "border-sky-500/50 text-sky-400 bg-sky-500/5",
    MEASURED:  "border-primary/50 text-primary bg-primary/5",
    SYNTHETIC: "border-amber-500/50 text-amber-400 bg-amber-500/5",
  }[t];
  return <span className={`text-[8px] font-mono font-bold border rounded px-1.5 py-0.5 ${s}`}>{t}</span>;
}

function Article({ n, title, children, tag }: { n: string; title: string; children: React.ReactNode; tag?: "BUILT" | "PROPOSED" | "MEASURED" | "SYNTHETIC" }) {
  return (
    <article className="border-l-2 border-primary/30 pl-6 mb-12">
      <div className="flex items-center gap-3 mb-2">
        <span className="text-[10px] font-mono text-primary uppercase tracking-widest">{n}</span>
        {tag && <Tag t={tag} />}
      </div>
      <h2 className="font-serif text-xl font-bold mb-4">{title}</h2>
      {children}
    </article>
  );
}

const COMPLIANCE_FAMILIES = [
  { id: "NERC-CIP", label: "NERC CIP", subs: ["CIP-005 Electronic Security Perimeters", "CIP-007 Systems Security Management", "CIP-010 Configuration Change Management", "CIP-013 Supply Chain Risk Management"], color: "border-primary/30 text-primary" },
  { id: "IEC-62443", label: "IEC 62443", subs: ["SL-1 Basic cyber-hygiene", "SL-2 Intentional violation using simple means", "SL-3 Sophisticated means", "Zone & conduit segregation evidence"], color: "border-sky-400/30 text-sky-400" },
  { id: "CMMC", label: "CMMC L1/L2/L3", subs: ["Access Control (AC)", "Audit & Accountability (AU)", "Incident Response (IR)", "Configuration Management (CM)"], color: "border-emerald-400/30 text-emerald-400" },
  { id: "NIST-800-82", label: "NIST SP 800-82r3", subs: ["ICS security controls", "OT-specific control tailoring", "Defense-in-depth evidence"], color: "border-violet-400/30 text-violet-400" },
];

const AUDIT_PACKAGE = [
  { item: "PCM receipt chain", detail: "Every control evaluation produces an HMAC-SHA-384 receipt bound to the prior receipt — the chain cannot be retroactively reordered or altered without breaking every subsequent tag.", tag: "BUILT" as const },
  { item: "Theorem assertions", detail: "Each receipt asserts domain-specific theorems (e.g., NERC CIP-007.3 patch window compliance, IEC 62443 zone conduit isolation) with PASS/FAIL verdicts bound into the tag.", tag: "BUILT" as const },
  { item: "Compliance family mapping", detail: "Every receipt carries the regulatory citation it covers — CIP clause, IEC security level, CMMC practice ID — so an auditor maps evidence to requirement without reconstruction.", tag: "BUILT" as const },
  { item: "Audit export package", detail: "Chain export: ordered JSON of all receipts + theorem results, suitable for submission to a NERC Regional Entity or CMMC C3PAO.", tag: "PROPOSED" as const },
  { item: "SCADA/historian integration API", detail: "REST endpoint: your SCADA system or historian POST a control event → receives a receipt. Requires deployment of the receipt engine on your OT network.", tag: "PROPOSED" as const },
  { item: "Customer evidence portal", detail: "Web interface for your compliance team to review receipt chains, run PASS/FAIL dashboards, and export audit packages — without logging into a developer tool.", tag: "PROPOSED" as const },
];

export default function OtManagedCompliance() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">OT/ICS MANAGED COMPLIANCE · GUARDIAN POSSE, LLC</span>
          <Link href="/ot-compliance-l2" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">OT Compliance L2 →</Link>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · Operational Technology Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Unclassified · Technology Built · Service Proposed</div>
          <h1 className="font-serif text-3xl font-bold mb-1">OT/ICS Managed Compliance Evidence Service</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">Technical Specification & Disclosure of Capability</p>
          <div className="flex flex-wrap gap-6 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-OT-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">STATUS: TECHNOLOGY BUILT · SERVICE ENGAGEMENT PROPOSED</span>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mt-3 leading-relaxed">This instrument is a statement of current capability and proposed service engagement, not a guarantee of fielded performance. The receipt architecture described herein exists and runs. The managed service deployment, integration API, and customer portal are design-complete proposals pending first customer engagement. Claims may require revision as operational data arrives.</p>
        </div>

        {/* Articles */}
        <Article n="§1" title="The Audit Evidence Problem" tag="BUILT">
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">NERC CIP, IEC 62443, and CMMC compliance programs share a structural weakness: the evidence they generate can be altered after the fact. Spreadsheet entries, SharePoint logs, and GRC tool records carry no cryptographic binding. A compliance manager can update a row three days after an audit finding and the record shows no indication of the change. Regional Entity auditors, CMMC C3PAOs, and DoD supply-chain reviewers cannot prove when a control was actually evaluated — only that a record exists.</p>
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">The consequences: citation findings that could have been avoided with contemporaneous records, corrective action plans that consume staff time, and — in NERC CIP — civil penalties up to $1M per violation per day.</p>
          <div className="border border-primary/20 bg-primary/5 p-4 mt-4">
            <p className="text-[10px] font-mono text-primary leading-relaxed"><strong>The Guardian Posse commitment:</strong> Every control evaluation in the FAM-SP / FAM-IT / FAM-CM receipt engine produces an HMAC-SHA-384 tag before leaving the system. Altering any receipt breaks every tag that follows. An auditor can verify the chain independently — the verification is mathematical, not administrative.</p>
          </div>
        </Article>

        <Article n="§2" title="PCM Receipt Architecture" tag="BUILT">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">The Protocol Compliance Message (PCM) receipt is the core primitive. Each receipt binds:</p>
          <div className="space-y-2 mb-6">
            {[
              ["Control event", "What happened — the specific NERC CIP clause, IEC 62443 security level, or CMMC practice evaluated"],
              ["Evaluator identity", "SHA-384 of the evaluator descriptor — bound into the tag, not stored in plaintext"],
              ["Timestamp", "Issuance time committed in the HMAC input — cannot be backdated without breaking the tag"],
              ["Theorem assertions", "Domain-specific PASS/FAIL verdicts (e.g., 'patch applied within CIP-007 35-day window') committed in the receipt"],
              ["Previous tag", "The chain link — this receipt cannot be reordered relative to the receipt that precedes it"],
              ["Algorithm", "HMAC-SHA-384 (FIPS 198-1) with HKDF-SHA-384 key derivation (SP 800-56C)"],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-3 text-[10px] font-mono">
                <span className="text-primary min-w-[140px] shrink-0">{k}</span>
                <span className="text-muted-foreground">{v}</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">The receipt engine runs today in the browser as a demonstration. Production deployment moves the HMAC key to a PKCS#11-interfaced HSM (YubiHSM 2 FIPS #3978 or SafeNet Luna 7 #3122). Receipt logic is unchanged — only the crypto provider swaps. See <Link href="/fips-readiness" className="text-primary hover:underline">/fips-readiness</Link> for the full module map.</p>
        </Article>

        <Article n="§3" title="Compliance Families Covered" tag="BUILT">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">The following regulatory frameworks have live PCM receipt families. Each family is implemented, runs in the browser demonstration, and produces theorem-verified receipts. Integration with your OT environment is a proposed deployment step.</p>
          <div className="grid md:grid-cols-2 gap-3">
            {COMPLIANCE_FAMILIES.map(f => (
              <div key={f.id} className={`border rounded p-4 ${f.color.split(" ")[0]} bg-current/5`} style={{background:"transparent"}}>
                <div className={`text-[10px] font-mono font-bold mb-2 ${f.color.split(" ")[1]}`}>{f.label}</div>
                {f.subs.map(s => <div key={s} className="text-[9px] font-mono text-muted-foreground mb-1">· {s}</div>)}
              </div>
            ))}
          </div>
        </Article>

        <Article n="§4" title="What the Audit Package Contains">
          <div className="space-y-3">
            {AUDIT_PACKAGE.map(i => (
              <div key={i.item} className="border border-border/60 rounded p-3">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-mono font-bold text-foreground">{i.item}</span>
                  <Tag t={i.tag} />
                </div>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{i.detail}</p>
              </div>
            ))}
          </div>
          <p className="text-[9px] font-mono text-muted-foreground mt-4 italic">Items tagged PROPOSED are design-complete and implementation-ready pending first customer engagement. Items tagged BUILT run today and can be demonstrated live.</p>
        </Article>

        <Article n="§5" title="Honest Disclosure" tag="PROPOSED">
          <div className="space-y-3">
            {[
              { label: "What is built and running", body: "The PCM receipt engine, all four compliance families (NERC CIP, IEC 62443, CMMC, NIST 800-82), HMAC-SHA-384 / HKDF-SHA-384 chain binding, and theorem assertions — all run in the browser today. The math is correct. The compliance mapping is accurate.", severity: "emerald" },
              { label: "What is not yet deployed", body: "The managed service hosting, SCADA/historian REST API, customer portal, and HSM integration are proposed — not running in your environment. First customer engagement drives implementation.", severity: "sky" },
              { label: "What requires your infrastructure", body: "Inserting PCM receipts into your OT workflow requires installing a lightweight receipt agent on a DMZ host with access to your control system event log or historian API. No agent runs inside the L0/L1 OT zone.", severity: "amber" },
              { label: "What this does not replace", body: "PCM receipts are audit evidence — not a security control. They prove what was evaluated and when; they do not monitor traffic, detect intrusions, or enforce policy. Complement with Claroty/Nozomi/Dragos for detection; use receipts for the compliance evidence layer.", severity: "amber" },
            ].map(d => (
              <div key={d.label} className={`border border-${d.severity}-500/30 bg-${d.severity}-500/5 rounded p-4`}>
                <div className={`text-[10px] font-mono font-bold text-${d.severity}-400 mb-1`}>{d.label}</div>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{d.body}</p>
              </div>
            ))}
          </div>
        </Article>

        <Article n="§6" title="Pilot Engagement Model" tag="PROPOSED">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">A first engagement is scoped to prove the receipt chain in your environment before committing to a full deployment. Pilot scope: one compliance family, one OT zone, 90 days.</p>
          <div className="space-y-1">
            {[
              { step: "1", label: "Scoping call (2 hrs)", detail: "Map your NERC CIP or IEC 62443 obligation, identify the highest-risk control gaps, agree on one receipt family to deploy first." },
              { step: "2", label: "Receipt agent deployment (1 week)", detail: "Deploy the PCM receipt agent on a DMZ host. Connect to your historian or control system event log via a read-only API. No OT zone penetration required." },
              { step: "3", label: "Live receipt chain (30 days)", detail: "30 days of live receipts against one control family. Every control evaluation produces a tamper-evident receipt. At day 30, export the chain and compare against your current audit evidence." },
              { step: "4", label: "Audit review (1 day)", detail: "Walk through the receipt chain with your compliance team and (if available) your auditor. Compare evidence quality against your current GRC records." },
              { step: "5", label: "Decision", detail: "Expand to additional compliance families and OT zones, or scope a managed service contract. No obligation at the pilot stage." },
            ].map((s, i, a) => (
              <div key={s.step} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-mono font-bold bg-primary/20 text-primary shrink-0">{s.step}</div>
                  {i < a.length - 1 && <div className="w-px flex-1 bg-border/40 my-1" />}
                </div>
                <div className="flex-1 border border-border/60 rounded p-3 mb-1">
                  <div className="text-[10px] font-mono font-bold text-foreground mb-0.5">{s.label}</div>
                  <p className="text-[10px] font-mono text-muted-foreground">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="font-serif text-lg font-bold mb-1">Start a scoping conversation</div>
            <p className="text-[10px] font-mono text-muted-foreground">One call. We map your NERC CIP or IEC 62443 obligation to a 90-day pilot. No commitment required.</p>
          </div>
          <div className="flex gap-3 flex-wrap">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">Contact Us</a>
            <Link href="/ot-compliance-l2" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Read the Spec →</Link>
          </div>
        </div>

        {/* Attestation */}
        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-OT-001 Rev A · 2026</div>
          <div>Receipt architecture: BUILT — runs today. Managed service: PROPOSED — pending first customer engagement.</div>
          <div>HMAC-SHA-384 / HKDF-SHA-384 receipt binding is a provable tamper-evidence property. Fielded audit outcomes depend on operational deployment and may require revision as operational data arrives.</div>
          <div>No regulatory approval, certification, or ATO is implied by this document.</div>
        </div>
      </div>
    </div>
  );
}
