/**
 * /sap-capability-brief — SAP Inspection Capability Brief
 * Audience: SAPCO / SSO / FSO / Facility Security Officer
 * Guardian Posse, LLC · Supercharge-a-customer spec treatment.
 */
import { Link } from "wouter";
import { Shield, AlertTriangle, CheckCircle2, ChevronRight, FileText } from "lucide-react";

function Tag({ t }: { t: "BUILT" | "PROPOSED" | "STRUCTURAL PROXY" }) {
  const s = {
    "BUILT":            "border-emerald-500/50 text-emerald-400 bg-emerald-500/5",
    "PROPOSED":         "border-sky-500/50 text-sky-400 bg-sky-500/5",
    "STRUCTURAL PROXY": "border-amber-500/50 text-amber-400 bg-amber-500/5",
  }[t];
  return <span className={`text-[8px] font-mono font-bold border rounded px-1.5 py-0.5 ${s}`}>{t}</span>;
}

function Article({ n, title, children, tag }: { n: string; title: string; children: React.ReactNode; tag?: "BUILT" | "PROPOSED" | "STRUCTURAL PROXY" }) {
  return (
    <article className="border-l-2 border-primary/30 pl-6 mb-12">
      <div className="flex items-center gap-3 mb-2">
        <span className="text-[13px] font-mono text-primary uppercase tracking-widest">{n}</span>
        {tag && <Tag t={tag} />}
      </div>
      <h2 className="font-serif text-xl font-bold mb-4">{title}</h2>
      {children}
    </article>
  );
}

const FINDINGS = [
  { finding: "Missing PAR documentation", reg: "DoD 5205.07 Vol 1 §3.2", current: "Paper DA Form or SharePoint entry — no date-stamp integrity; can be created post-inspection", solution: "PAR-CR receipt: HMAC-SHA-384 tag bound to approving authority's PIV certificate fingerprint, program compartment hash, OCA delegation, and issuedAt timestamp — unalterable after issuance" },
  { finding: "Undated or unsigned indoctrination record", reg: "DoD 5205.07 Vol 1 §3.3 / SEAD 6", current: "SF-312 photocopy in a physical file — date is self-reported, CE status at time of briefing is not recorded", solution: "IND-CR receipt: SSO's CAC certificate fingerprint, individual's PIV certificate fingerprint, CE adjudication date and adverse-item status, NDA content hash — all bound into the HMAC tag at the moment of issuance" },
  { finding: "No per-access NTK event record", reg: "EO 13526 §4.1(e)", current: "Monthly access log in a spreadsheet — does not capture SSO affirmative determination per access event", solution: "NTK-CR receipt: SSO verification hash, access event descriptor hash, specific purpose hash, access window timestamps — one receipt per access event, chained to the IND-CR" },
  { finding: "Debriefing with open access windows", reg: "DoD 5205.07 Vol 1 Chapter 6", current: "Debriefing form signed but NTK event log not reconciled — open windows undetected", solution: "DEB-CR theorem DEB.4: if openNtkWindowCount > 0 at debriefing, theorem FAILS and is committed in the receipt — the discrepancy is permanently recorded" },
  { finding: "CE lapsed before debriefing", reg: "SEAD 6 §II.B maximum PR interval", current: "Manual CE tracking in a spreadsheet — interval not systematically enforced at debriefing", solution: "DEB-CR theorem DEB.5: ceWithinPrInterval verified at debriefing and committed in the HMAC tag — a lapsed CE at debriefing time is permanently recorded as FAIL" },
];

const LIFECYCLE = [
  { receipt: "PAR-CR", title: "Program Access Requirement", theorems: 7, ref: "DoD 5205.07 Vol 1–4 §3.2", key: "OCA delegation (EO 13526 §1.3) + PIV cert fingerprint of approving authority" },
  { receipt: "IND-CR", title: "Indoctrination", theorems: 7, ref: "SEAD 6 §II.B / SF-312", key: "CE adverse-item status + SSO CAC cert + individual PIV cert + NDA hash" },
  { receipt: "NTK-CR", title: "Need-to-Know (per access event)", theorems: 6, ref: "EO 13526 §4.1(e)", key: "SSO affirmative determination + specific purpose hash + access window timestamps" },
  { receipt: "DEB-CR", title: "Debriefing", theorems: 7, ref: "DoD 5205.07 Vol 1 Ch 6 / SEAD 6", key: "Open NTK window count + CE PR interval verification + post-term obligation hash" },
];

export default function SapCapabilityBrief() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">SAP INSPECTION CAPABILITY BRIEF · GUARDIAN POSSE, LLC</span>
          <Link href="/special-access-programs" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">FAM-SP Technical Demo →</Link>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · Special Programs Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Unclassified · For SSO / SAPCO / FSO Review</div>
          <h1 className="font-serif text-3xl font-bold mb-1">SAP Lifecycle Audit — Capability Brief</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">Tamper-Evident Receipt Architecture for DoD 5205.07 SAP Inspection Findings</p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-SAP-BRIEF-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">STATUS: TECHNOLOGY BUILT · OPERATIONAL DEPLOYMENT PROPOSED</span>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">This document is directed at Special Security Officers, SAPCO program managers, and Facility Security Officers who have experienced or anticipate DoD IG or SAPCO inspection findings related to SAP access lifecycle documentation. The FAM-SP receipt architecture exists and can be demonstrated live. Operational deployment within a classified facility requires ISSM review and appropriate authorization. This document does not claim FIPS 140-3 validation — see /fips-readiness for the full gap map.</p>
        </div>

        {/* Audience callout */}
        <div className="border border-amber-500/30 bg-amber-500/5 rounded p-4 mb-12">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span className="text-[13px] font-mono uppercase tracking-widest text-amber-400">If you have received any of these findings</span>
          </div>
          <div className="grid md:grid-cols-2 gap-1">
            {["Missing or incomplete PAR documentation", "Undated indoctrination records", "No per-access NTK event log", "Debriefings with unreconciled access windows", "CE interval lapse at debriefing time"].map(f => (
              <div key={f} className="text-[13px] font-mono text-amber-300/80 flex items-center gap-1.5"><span className="text-amber-400">·</span> {f}</div>
            ))}
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-2">...this architecture directly addresses each one. Read §3 for the before/after comparison.</p>
        </div>

        <Article n="§1" title="The Inspection Finding Pattern">
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">DoD IG and SAPCO inspections consistently identify the same documentation failures across SAP facilities. The root cause is not negligence — it is that the current documentation infrastructure (paper forms, SharePoint, Excel) has no mechanism to prove when a record was created or that it has not been altered since creation.</p>
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">An inspector cannot distinguish between a PAR that was signed on the day access was granted and one that was reconstructed the week before inspection. The record looks identical. The only difference is the date typed into a field — which anyone with edit access can change.</p>
          <div className="border border-primary/20 bg-primary/5 p-4 mt-4">
            <p className="text-[13px] font-mono text-primary leading-relaxed"><strong>The structural problem:</strong> Mutable records cannot prove immutable facts. The DoD 5205.07 lifecycle requires proving that specific events happened at specific times with specific authorizations. A mutable record cannot prove that.</p>
          </div>
        </Article>

        <Article n="§2" title="The FAM-SP Receipt Solution" tag="BUILT">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">FAM-SP replaces mutable records with HMAC-SHA-384 receipts. Each receipt is produced at the moment the lifecycle event occurs — not reconstructed afterward. Once produced, the tag cannot be altered without breaking every subsequent tag in the chain.</p>
          <div className="space-y-3">
            {LIFECYCLE.map(r => (
              <div key={r.receipt} className="border border-border/60 rounded p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <span className="text-[13px] font-mono font-bold text-primary mr-2">{r.receipt}</span>
                    <span className="text-[13px] font-mono font-bold text-foreground">{r.title}</span>
                  </div>
                  <span className="text-[8px] font-mono border border-primary/30 text-primary rounded px-1.5 py-0.5 shrink-0">{r.theorems} theorems</span>
                </div>
                <div className="text-[13px] font-mono text-muted-foreground mb-1"><span className="text-primary">Regulatory reference:</span> {r.ref}</div>
                <div className="text-[13px] font-mono text-muted-foreground"><span className="text-primary">Key bindings:</span> {r.key}</div>
              </div>
            ))}
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-4">All four receipts run live in the browser demonstration at <Link href="/special-access-programs" className="text-primary hover:underline">/special-access-programs</Link>. Run the demo to see real HMAC-SHA-384 tags generated in your browser against the four lifecycle scenarios.</p>
        </Article>

        <Article n="§3" title="Before vs After — Inspection Finding Comparison">
          <p className="text-[13px] font-mono text-muted-foreground mb-6">The following table maps the five most common DoD 5205.07 inspection findings to the FAM-SP receipt that addresses each one.</p>
          <div className="space-y-4">
            {FINDINGS.map(f => (
              <div key={f.finding} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-2 border-b border-border/60 flex items-center justify-between gap-2">
                  <span className="text-[13px] font-mono font-bold text-foreground">{f.finding}</span>
                  <span className="text-[8px] font-mono border border-muted-foreground/30 text-muted-foreground rounded px-1.5 py-0.5 shrink-0">{f.reg}</span>
                </div>
                <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border/40">
                  <div className="p-4">
                    <div className="flex items-center gap-1.5 mb-2"><AlertTriangle className="w-3 h-3 text-red-400" /><span className="text-[13px] font-mono text-red-400 uppercase tracking-widest">Current state</span></div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{f.current}</p>
                  </div>
                  <div className="p-4">
                    <div className="flex items-center gap-1.5 mb-2"><CheckCircle2 className="w-3 h-3 text-emerald-400" /><span className="text-[13px] font-mono text-emerald-400 uppercase tracking-widest">With FAM-SP</span></div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{f.solution}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Article>

        <Article n="§4" title="FIPS 140-3 Honest Disclosure">
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">SAP systems are U.S. Government classified systems. NIST SP 800-53r5 SC-13 requires FIPS-validated cryptography for all National Security Systems. This is the honest posture of the current FAM-SP implementation:</p>
          <div className="space-y-2">
            {[
              { label: "Algorithm", status: "CLOSED", detail: "HMAC-SHA-384 (FIPS 198-1 approved; CNSA 2.0 preferred). Closed in code.", color: "emerald" },
              { label: "Key derivation", status: "CLOSED", detail: "HKDF-SHA-384 (NIST SP 800-56C). Per-receipt key derivation. Closed in code.", color: "emerald" },
              { label: "PIV/CAC binding", status: "CLOSED", detail: "SHA-384 cert fingerprint in PAR-CR and IND-CR. Closed in code.", color: "emerald" },
              { label: "Crypto module", status: "OPEN", detail: "WebCrypto API (browser) is not a FIPS 140-3 CMVP-validated module. Close with SafeNet Luna 7 #3122, YubiHSM 2 FIPS #3978, or OpenSSL FIPS #4282 via PKCS#11 interface.", color: "red" },
              { label: "Physical boundary", status: "OPEN", detail: "Operational SAP deployment requires SCIF/SCF. Browser demo has no physical boundary.", color: "red" },
              { label: "ATO", status: "OPEN", detail: "DoD 8500.01 ATO + ISSM/ISSDO review required for any classified system deployment. Process gap — not code.", color: "orange" },
            ].map(g => (
              <div key={g.label} className={`flex items-center gap-3 border border-${g.color}-500/20 bg-${g.color}-500/5 rounded p-3`}>
                <span className={`text-[8px] font-mono border border-${g.color}-500/40 text-${g.color}-400 rounded px-1.5 py-0.5 shrink-0`}>{g.status}</span>
                <div className="flex-1">
                  <span className="text-[13px] font-mono font-bold text-foreground mr-2">{g.label}</span>
                  <span className="text-[13px] font-mono text-muted-foreground">{g.detail}</span>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3">Full FIPS 140-3 readiness map: <Link href="/fips-readiness" className="text-primary hover:underline">/fips-readiness</Link></p>
        </Article>

        <Article n="§5" title="Team Credentials Relevant to SAP Programs">
          <div className="space-y-3">
            {[
              { name: "Travis A. Taylor", role: "Chief Executive Officer & Managing Partner", creds: ["Active TS", "CISM", "CRISC", "SecurityX", "Security+", "DoD Nuclear PRP", "Managed 8 SCIFs to NSA/DIA standards", "Vetted 356 personnel caveats/security clearances", "Ran Special Security Program across 8 facilities", "COMSEC account management — 20 sub-accounts / 105 personnel"], note: "Travis has operated within the same DoD access control infrastructure FAM-SP is designed to document. He has been on both sides of inspections." },
              { name: "James (Kojie) Collins", role: "Founder & Managing Partner · Platform Architect", creds: ["DoD Nuclear PRP", "16-year military veteran", "13 years Lockheed Martin RMS — DoD software delivery", "Architect of PAR/IND/NTK/DEB receipt engine"], note: "James designed FAM-SP from knowledge of how DoD access lifecycle events are actually documented — not from the regulation alone." },
            ].map(m => (
              <div key={m.name} className="border border-border/60 rounded p-4">
                <div className="text-[13px] font-mono font-bold text-foreground mb-0.5">{m.name} — {m.role}</div>
                <div className="flex flex-wrap gap-1 mb-2">
                  {m.creds.map(c => <span key={c} className="text-[8px] font-mono border border-emerald-500/30 text-emerald-400/80 rounded px-1.5 py-0.5">{c}</span>)}
                </div>
                <p className="text-[13px] font-mono text-muted-foreground italic">{m.note}</p>
              </div>
            ))}
          </div>
        </Article>

        <Article n="§6" title="Pilot Engagement — What We're Asking For" tag="PROPOSED">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">We are looking for one SSO or FSO who has received a DoD IG or SAPCO inspection finding in any of the five areas above, has authority to evaluate a new documentation tool, and is willing to run a 90-day pilot alongside their current paper process.</p>
          <div className="border border-primary/20 bg-primary/5 p-5">
            <div className="text-[13px] font-mono uppercase tracking-widest text-primary mb-3">What the pilot looks like</div>
            <div className="space-y-2">
              {[
                "Run FAM-SP receipts in parallel with your existing paper/SharePoint process — no replacement during pilot",
                "30–90 days of live receipts against your actual PAR, IND, NTK, and DEB events",
                "At the end: compare receipt chain against paper record — we walk through the audit posture difference together",
                "No classified data enters the receipt engine — all plaintext identifiers are SHA-384 hashed before the tag",
                "Pilot is conducted on unclassified systems; SCIF deployment is a follow-on step after pilot validates the approach",
              ].map(s => (
                <div key={s} className="text-[13px] font-mono text-muted-foreground flex items-start gap-2">
                  <span className="text-primary mt-0.5">·</span>{s}
                </div>
              ))}
            </div>
          </div>
        </Article>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="font-serif text-lg font-bold mb-1">Start a conversation with an SSO who's lived the finding</div>
            <p className="text-[13px] font-mono text-muted-foreground">Travis Taylor — 20 years USAF, 8 SCIFs managed, Special Security Program across 8 facilities. He's been the inspector and the inspected.</p>
          </div>
          <div className="flex gap-3 flex-wrap">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">Contact Us</a>
            <Link href="/special-access-programs" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Live Demo →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-SAP-BRIEF-001 Rev A · 2026</div>
          <div>FAM-SP receipt architecture: BUILT — runs today. Operational deployment within classified facilities: PROPOSED — requires ISSM review and DoD 8500.01 ATO.</div>
          <div>FIPS 140-3 CMVP module gap is openly disclosed. This document does not imply regulatory approval, ATO, or NSS authorization.</div>
        </div>
      </div>
    </div>
  );
}
