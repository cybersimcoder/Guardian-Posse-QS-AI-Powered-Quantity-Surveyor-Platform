/**
 * /special-access-programs — FAM-SP: Special Access Program Evidence
 * Guardian Posse, LLC · GP-#270–#273
 */
import { useState } from "react";
import { Link } from "wouter";
import { ShieldAlert, CheckCircle2, XCircle, ChevronDown, ChevronRight, AlertTriangle, ExternalLink, AlertOctagon, Lock } from "lucide-react";
import {
  issueParReceipt, issueIndReceipt, issueNtkReceipt, issueDebReceipt,
  type ParReceipt, type IndReceipt, type NtkReceipt, type DebReceipt,
} from "@/lib/pcmSpecialAccess";

function ThBadge({ id, verdict, note }: { id: string; verdict: "PASS" | "FAIL"; note: string }) {
  return (
    <div className={`flex items-start gap-2 py-1 px-2 rounded text-[10px] font-mono ${verdict === "PASS" ? "bg-primary/10 text-primary" : "bg-red-500/10 text-red-400"}`}>
      {verdict === "PASS" ? <CheckCircle2 className="w-3 h-3 mt-0.5 shrink-0" /> : <XCircle className="w-3 h-3 mt-0.5 shrink-0" />}
      <span><span className="font-bold">{id}</span> — {note}</span>
    </div>
  );
}

function ReceiptCard({ label, tag, flagged, children }: { label: string; tag: string; flagged?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`border rounded ${flagged ? "border-red-500/40 bg-red-500/5" : "border-border bg-background/60"}`}>
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-primary/5 transition-colors">
        <div className="flex items-center gap-2">
          {flagged ? <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
          <span className="text-[11px] font-mono uppercase tracking-widest">{label}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-mono text-primary truncate max-w-[120px]">{tag}</span>
          {open ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />}
        </div>
      </button>
      {open && <div className="px-3 pb-3 space-y-1 border-t border-border/60 pt-2.5">{children}</div>}
    </div>
  );
}

type SpScenario = "clean_access" | "ce_adverse" | "no_ntk_justification" | "open_window_deb";
const SP_SCENARIOS: Record<SpScenario, { label: string; color: string; desc: string }> = {
  clean_access:         { label: "Clean full SAP access lifecycle", color: "border-primary/40 text-primary",       desc: "PAR approved with OCA delegation → clean CE indoctrination → SSO NTK justified → clean debriefing with all windows closed" },
  ce_adverse:           { label: "CE adverse items at indoctrination", color: "border-red-500/40 text-red-400",   desc: "IND.4 fails — individual has open adverse CE items at time of indoctrination (SEAD 6 §II.B — indoctrination should have been held)" },
  no_ntk_justification: { label: "NTK not affirmatively justified", color: "border-orange-500/40 text-orange-400", desc: "NTK.4 fails — SSO did not affirmatively determine need-to-know for this specific access event (EO 13526 §4.1(e))" },
  open_window_deb:      { label: "Debriefing with active NTK window", color: "border-violet-500/40 text-violet-400", desc: "DEB.4 fails — individual debriefed while 2 NTK-CR access events still open (individual was in active access during termination)" },
};

interface SpResult { par: ParReceipt; ind: IndReceipt; ntk: NtkReceipt; deb: DebReceipt; totalMs: number; }

function LiveDemo() {
  const [result, setResult] = useState<SpResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<SpScenario>("clean_access");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-sp-demo-key-2026";
    const isCeAdverse     = scenario === "ce_adverse";
    const isNoNtk         = scenario === "no_ntk_justification";
    const isOpenWindow    = scenario === "open_window_deb";

    const par = await issueParReceipt(key, {
      parId: "PAR-2026-07-14-WS001-NEURPAC-CODEC",
      requestingOfficialDescription: "LTC-REQUESTING-OFFICIAL|SQ-ID:WS001|UNIT:556TH-WS|RANK:LTC|AUTH:SPECIAL-PROGRAMS-OFFICER",
      programCompartmentDescription: "PROGRAM-COMPARTMENT-NEURPAC-CODEC-ACQUISITION|VOL3-ACQUISITION-SAP|WEAPONS-SQUADRON-001",
      approvingAuthorityDescription: "USAF-SAP-CENTRAL-OFFICE|OCA-DELEGATION:EO13526-SEC1.3|AUTH:SAPCO-DELEGATE-2026",
      approvingPivCertDescription: "PIV-CERT|ISSUER:DOD-CA-63|SUBJECT:SAPCO-DELEGATE-2026|SERIAL:4A2F8C1D|ALG:RSA-4096|FIPS201-3",
      ocaDelegated: true,
      programType: "ACQUISITION",
      accessGrantedDate: "2026-07-14",
      accessExpiresDate: "2028-07-13",
      classificationLevel: "SAP",
      prevParTag: "existing-sap-program-anchor-ws001-2026",
    });

    const ind = await issueIndReceipt(key, {
      parReceiptTag: par.parTag,
      ssoIdDescription: "SSO-WS001|UNIT:556TH-WS|AUTHORIZED-BY:SAPCO-2026|CLEARANCE:TS-SCI",
      ssoPivCertDescription: "PIV-CERT|ISSUER:DOD-CA-63|SUBJECT:SSO-WS001-556TH|SERIAL:7B3E9D2A|ALG:RSA-4096|FIPS201-3",
      individualPivCertDescription: "PIV-CERT|ISSUER:DOD-CA-63|SUBJECT:WS001-PERSONNEL-LTC|SERIAL:2C6F1A8E|ALG:RSA-4096|FIPS201-3",
      programElementsDescription: "NEURPAC-CODEC-ELEM:acquisition-details|NEURPAC-CODEC-ELEM:deployment-specs|NEURPAC-CODEC-ELEM:performance-params",
      ndaAcknowledgmentContent: "SF312-ACKNOWLEDGMENT|PROGRAM:NEURPAC-CODEC-ACQ|INDIV:WS001-PERSONNEL|OBLIGATION:LIFETIME-NON-DISCLOSURE|CRIMINAL-PENALTY:10USC-798",
      indoctrinationDate: "2026-07-14",
      ceAdjudicationDate: isCeAdverse ? "2026-05-01" : "2026-07-01",
      ceHasOpenAdverseItems: isCeAdverse,
      briefingType: "INITIAL",
      prevIndTag: par.parTag,
    });

    const ntk = await issueNtkReceipt(key, {
      indReceiptTag: ind.indTag,
      ssoVerificationDescription: "SSO-WS001|NTK-DETERMINATION|ACCESS-EVENT:NEURPAC-CODEC-DEPLOY-REVIEW-2026-07-14",
      accessEventDescription: "ACCESS-EVENT:NEURPAC-CODEC-DEPLOY-REVIEW|MISSION:ACQUISITION-PROGRAM-REVIEW|DATE:2026-07-14",
      programElementAccessedDescription: "NEURPAC-CODEC-ELEM:acquisition-details|NEURPAC-CODEC-ELEM:deployment-specs",
      accessPurposeDescription: "ACQUISITION-PROGRAM-REVIEW|SPECIFIC-PURPOSE:EVALUATE-NEURPAC-CODEC-DEPLOYMENT-PARAMS-FOR-WS001-INTEGRATION",
      accessWindowStart: "2026-07-14T14:00:00Z",
      accessWindowEnd: "2026-07-14T16:30:00Z",
      needToKnowJustified: !isNoNtk,
      prevNtkTag: ind.indTag,
    });

    const deb = await issueDebReceipt(key, {
      indReceiptTag: ind.indTag,
      ssoIdDescription: "SSO-WS001|UNIT:556TH-WS|AUTHORIZED-BY:SAPCO-2026|CLEARANCE:TS-SCI",
      programElementsTerminatedDescription: "NEURPAC-CODEC-ELEM:acquisition-details|NEURPAC-CODEC-ELEM:deployment-specs|NEURPAC-CODEC-ELEM:performance-params",
      terminationReason: "PCS",
      ceAdjudicationDate: isCeAdverse ? "2026-05-01" : "2026-07-01",
      ceWithinPrInterval: !isCeAdverse,
      openNtkWindowCount: isOpenWindow ? 2 : 0,
      postTermObligationContent: "SF312-POST-TERM|LIFETIME-NON-DISCLOSURE|REPORT-CONTACTS|NO-FOREIGN-DISCLOSURE|CONTINUED-OBLIGATION|CLASSIFIED-MATERIAL-RETURNED",
      prevDebTag: ntk.ntkTag,
    });

    setResult({ par, ind, ntk, deb, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const allThms = result ? [...result.par.theorems, ...result.ind.theorems, ...result.ntk.theorems, ...result.deb.theorems] : [];
  const failCount = allThms.filter(t => t.verdict === "FAIL").length;

  return (
    <div className="space-y-4">
      <div className="border border-amber-500/30 bg-amber-500/5 rounded p-3">
        <div className="flex items-start gap-2">
          <Lock className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
          <div className="text-[9px] font-mono text-amber-400 leading-relaxed">
            <span className="font-bold">FIPS 140-3 GAP — STRUCTURAL PROXY ONLY.</span> Browser WebCrypto is not a CMVP-validated module. This demo proves the receipt structure; operational SAP deployment requires a FIPS 140-3 validated module within an accredited SCIF.
          </div>
        </div>
      </div>
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(SP_SCENARIOS) as [SpScenario, typeof SP_SCENARIOS[SpScenario]][]).map(([k, s]) => (
            <button key={k} onClick={() => { setScenario(k); setResult(null); }}
              className={`border rounded px-3 py-2 text-left transition-all ${scenario === k ? s.color + " bg-primary/5" : "border-border/40 text-muted-foreground hover:border-border"}`}>
              <div className="text-[9px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
              <div className="text-[9px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
            </button>
          ))}
        </div>
      </div>
      <button onClick={run} disabled={running} className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-sm px-6 py-3 rounded hover:bg-primary/10 transition-colors disabled:opacity-50">
        {running ? "Running SAP access lifecycle chain…" : "▶ Run FAM-SP SAP Lifecycle Chain"}
      </button>
      {result && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 4 receipts</span>
            {failCount > 0 ? <span className="text-red-400">⚠ {failCount} THEOREM{failCount > 1 ? "S" : ""} FAILED</span> : <span className="text-primary">ALL THEOREMS PASS</span>}
          </div>
          <ReceiptCard label="PAR-CR · Program Access Req." tag={result.par.parTag} flagged={result.par.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>PAR ID: <span className="text-foreground">{result.par.parId}</span></div>
              <div>Requestor: <span className="text-primary">{result.par.requestingOfficialHash}</span></div>
              <div>Compartment: <span className="text-primary">{result.par.programCompartmentHash}</span> <span className="text-muted-foreground/50">(hash only — no plaintext)</span></div>
              <div>Approving auth: <span className="text-primary">{result.par.approvingAuthorityHash}</span></div>
              <div>Approving PIV cert: <span className="text-primary">{result.par.approvingPivCertFingerprint}</span> <span className="text-muted-foreground/50">(SHA-384)</span></div>
              <div>Algorithm: <span className="text-emerald-400">{result.par.hashAlgorithm} / {result.par.kdfAlgorithm}</span></div>
              <div>OCA delegated: <span className={result.par.ocaDelegated ? "text-primary" : "text-red-400 font-bold"}>{result.par.ocaDelegated ? "YES (EO 13526 §1.3)" : "NO — unapproved"}</span></div>
              <div>Program type: <span className="text-primary">{result.par.programType}</span> (DoD 5205.07 Vol 3 Acquisition)</div>
              <div>Access window: <span className="text-primary">{result.par.accessGrantedDate} → {result.par.accessExpiresDate}</span></div>
              <div>Level: <span className="text-amber-400 font-bold">{result.par.classificationLevel}</span></div>
            </div>
            {result.par.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="IND-CR · Indoctrination" tag={result.ind.indTag} flagged={result.ind.ceHasOpenAdverseItems}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>SSO PIV cert: <span className="text-primary">{result.ind.ssoPivCertFingerprint}</span> <span className="text-muted-foreground/50">(SHA-384)</span></div>
              <div>Individual PIV cert: <span className="text-primary">{result.ind.individualPivCertFingerprint}</span> <span className="text-muted-foreground/50">(SHA-384)</span></div>
              <div>Program elements briefed: <span className="text-primary">{result.ind.programElementsHash}</span></div>
              <div>NDA acknowledged: <span className="text-primary">{result.ind.ndaAcknowledgmentHash}</span></div>
              <div>CE adjudication: <span className="text-primary">{result.ind.ceAdjudicationDate}</span></div>
              <div>CE adverse items: <span className={result.ind.ceHasOpenAdverseItems ? "text-red-400 font-bold" : "text-primary"}>{result.ind.ceHasOpenAdverseItems ? "OPEN — indoctrination should have been held" : "NONE"}</span></div>
              <div>Briefing type: <span className="text-foreground">{result.ind.briefingType}</span></div>
              <div>Algorithm: <span className="text-emerald-400">{result.ind.hashAlgorithm} / {result.ind.kdfAlgorithm}</span></div>
            </div>
            {result.ind.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="NTK-CR · Need-to-Know" tag={result.ntk.ntkTag} flagged={!result.ntk.needToKnowJustified}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>IND chain: <span className="text-primary">{result.ntk.indReceiptTag.slice(0,16)}</span></div>
              <div>SSO verification: <span className="text-primary">{result.ntk.ssoVerificationHash}</span></div>
              <div>Access event: <span className="text-primary">{result.ntk.accessEventHash}</span></div>
              <div>Purpose: <span className="text-primary">{result.ntk.accessPurposeHash}</span></div>
              <div>Window: <span className="text-foreground">{result.ntk.accessWindowStart.slice(11,16)} → {result.ntk.accessWindowEnd.slice(11,16)} ({Math.floor(result.ntk.accessDurationSeconds/3600)}h {Math.floor((result.ntk.accessDurationSeconds%3600)/60)}m)</span></div>
              <div>NTK justified: <span className={result.ntk.needToKnowJustified ? "text-primary font-bold" : "text-red-400 font-bold"}>{result.ntk.needToKnowJustified ? "YES (EO 13526 §4.1(e))" : "NO — EO 13526 §4.1(e) requires affirmative SSO determination"}</span></div>
            </div>
            {result.ntk.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="DEB-CR · Debriefing" tag={result.deb.debTag} flagged={result.deb.openNtkWindowCount > 0 || !result.deb.ceWithinPrInterval}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>SSO: <span className="text-primary">{result.deb.ssoIdHash}</span></div>
              <div>Elements terminated: <span className="text-primary">{result.deb.programElementsTerminatedHash}</span></div>
              <div>Reason: <span className="text-foreground">{result.deb.terminationReason}</span></div>
              <div>CE adjudication: <span className={result.deb.ceWithinPrInterval ? "text-primary" : "text-red-400 font-bold"}>{result.deb.ceAdjudicationDate} — {result.deb.ceWithinPrInterval ? "within PR interval" : "LAPSED"}</span></div>
              <div>Open NTK windows: <span className={result.deb.openNtkWindowCount === 0 ? "text-primary" : "text-red-400 font-bold"}>{result.deb.openNtkWindowCount === 0 ? "NONE — all access closed" : `${result.deb.openNtkWindowCount} STILL OPEN`}</span></div>
              <div>Post-term obligations: <span className="text-primary">{result.deb.postTermObligationHash}</span></div>
            </div>
            {result.deb.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

const FIPS_GAPS = [
  { label: "Crypto module",           current: "WebCrypto API (browser — non-CMVP)", required: "FIPS 140-3 CMVP-validated module",          severity: "CRITICAL", closed: false },
  { label: "Algorithm",               current: "✓ HMAC-SHA-384 (FIPS 198-1, CNSA 2.0)", required: "Closed — FIPS-approved algorithm",         severity: "CLOSED",   closed: true  },
  { label: "Key derivation (KDF)",    current: "✓ HKDF-SHA-384 (SP 800-56C)",        required: "Closed — SP 800-56C KDF",                  severity: "CLOSED",   closed: true  },
  { label: "PIV/CAC binding",         current: "✓ SHA-384 cert fingerprint (PAR+IND)", required: "Closed — FIPS 201-3 identity bound",       severity: "CLOSED",   closed: true  },
  { label: "Physical boundary",       current: "Browser JS execution context",       required: "Accredited SCIF / Sensitive Compartmented Facility", severity: "CRITICAL", closed: false },
  { label: "Key storage",             current: "In-memory (session only)",           required: "FIPS 140-3 validated HSM or PIV smart card", severity: "HIGH",     closed: false },
  { label: "System authorization",    current: "None (demo)",                        required: "DoD 8500.01 ATO + ISSM/ISSDO approval",     severity: "HIGH",     closed: false },
  { label: "PQC readiness",           current: "FAM-PQ structural proxy",            required: "ML-DSA-65 in FIPS-validated module",         severity: "MEDIUM",   closed: false },
  { label: "Cross-domain guard",      current: "Not implemented",                    required: "NSA-approved CDS for SAP↔non-SAP flow",     severity: "MEDIUM",   closed: false },
];

const DOD_5205_MAP = [
  { vol: "Vol 1", title: "General SAP Procedures",           receipts: ["PAR-CR","IND-CR","NTK-CR","DEB-CR"], color: "text-primary border-primary/30",     sections: "§3.2 PAR · §3.4 Access Review · §4.1 NTK · Ch 6 Debriefing" },
  { vol: "Vol 2", title: "Intelligence SAP",                 receipts: ["NTK-CR"],                           color: "text-amber-400 border-amber-500/30",  sections: "§2.1 Intelligence access NTK per-compartment · ongoing access events" },
  { vol: "Vol 3", title: "Acquisition SAP",                  receipts: ["PAR-CR","NTK-CR"],                  color: "text-sky-400 border-sky-500/30",      sections: "§3.1 Acquisition program access · programType=ACQUISITION in PAR.5" },
  { vol: "Vol 4", title: "Counterintelligence / Security",   receipts: ["IND-CR","DEB-CR"],                  color: "text-rose-400 border-rose-500/30",    sections: "§2.1 CI access vetting → IND.4 CE binding · §4.2 Termination with CI review" },
];

const EO_13526_MAP = [
  { section: "§1.1", title: "Classification Standards",         receipt: "PAR-CR", note: "programCompartmentHash commits classification basis; no over/under-classification possible without changing the hash" },
  { section: "§1.3", title: "Classification Authority",         receipt: "PAR-CR", note: "PAR.3 — OCA delegation must be affirmatively true; approving authority without EO 13526 §1.3 authority diverges" },
  { section: "§3.7", title: "Automatic Declassification",       receipt: "PAR-CR", note: "accessExpiresDate binds the review cycle; PAR.4 flags INDEFINITE access (no declassification schedule)" },
  { section: "§4.1(e)", title: "Need-to-Know Requirement",      receipt: "NTK-CR", note: "NTK.4 — the entire NTK-CR is the §4.1(e) implementation; unjustified NTK diverges permanently" },
  { section: "§4.2", title: "Access Requirements",              receipt: "IND-CR", note: "IND.3 binds the specific program elements briefed; IND.5 binds NDA acknowledgment under §4.2" },
  { section: "§4.3", title: "Termination of Access",            receipt: "DEB-CR", note: "DEB.3 commits all terminated elements; DEB.4 — open NTK windows at termination permanently flagged" },
];

const SEAD6_MAP = [
  { section: "§II.B", title: "Indoctrination Requirements",    receipt: "IND-CR", note: "IND.4 — CE must have no open adverse items at time of indoctrination. IND.2 seals SSO who conducted the briefing." },
  { section: "§III.C", title: "CE at Termination",             receipt: "DEB-CR", note: "DEB.5 — CE adjudication date must be within the SEAD 6 maximum PR interval at time of debriefing." },
  { section: "§IV.A", title: "Adverse Information Reporting",  receipt: "IND-CR", note: "IND.4 diverges (FAIL) if CE adverse items are open — creates a permanent immutable record of the violation." },
];

const CHAIN_STEPS = [
  { code: "PAR-CR", fam: "PCM-CLXV",   color: "text-amber-400 border-amber-500/40 bg-amber-500/5",      q: "Program access requirement — OCA delegation, compartment hash, program type (Vol 1/2/3/4), access window", maps: "#270 · DoD 5205.07 Vol 1 §3.2 · EO 13526 §1.3" },
  { code: "IND-CR", fam: "PCM-CLXVI",  color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/5", q: "Indoctrination receipt — SSO identity, elements briefed hash, NDA hash, SEAD 6 CE clean binding", maps: "#271 · DoD 5205.07 Vol 1 Ch 3 · SEAD 6 §II.B" },
  { code: "NTK-CR", fam: "PCM-CLXVII", color: "text-sky-400 border-sky-500/40 bg-sky-500/5",             q: "Per-access need-to-know — SSO affirmative determination, access event hash, purpose hash, window", maps: "#272 · EO 13526 §4.1(e) · DoD 5205.07 Vol 1 §4.1" },
  { code: "DEB-CR", fam: "PCM-CLXVIII",color: "text-rose-400 border-rose-500/40 bg-rose-500/5",          q: "Debriefing — elements terminated, CE within PR interval, no open NTK windows, post-term obligations", maps: "#273 · DoD 5205.07 Vol 1 Ch 6 · SEAD 6 §III.C · EO 13526 §4.3" },
];

const INNOVATIONS = [
  { code: "PAR-CR", pcm: "PCM-CLXV",   gp: "#270", color: "text-amber-400",   title: "Program Access Requirement Receipt",
    math: "parTag = HMAC(key, parId ∥ requestingOfficialHash ∥ programCompartmentHash ∥ approvingAuthorityHash ∥ ocaDelegated ∥ programType ∥ accessGrantedDate ∥ accessExpiresDate ∥ classificationLevel ∥ issuedAt ∥ prevParTag)",
    ths: ["PAR.1 requesting official binding","PAR.2 compartment hash binding (no plaintext)","PAR.3 OCA delegation binding (EO 13526 §1.3)","PAR.4 access window binding (indefinite access flagged)","PAR.5 program type binding (cross-volume diverges)","PAR.6 chain integrity"],
    regs: ["DoD 5205.07 Vol 1 §3.2","DoD 5205.07 Vol 3 §3.1","EO 13526 §1.3","NIST SP 800-53r5 AC-3","CNSSI 1253F §2"] },
  { code: "IND-CR", pcm: "PCM-CLXVI",  gp: "#271", color: "text-emerald-400", title: "Indoctrination Receipt",
    math: "indTag = HMAC(key, parReceiptTag ∥ ssoIdHash ∥ programElementsHash ∥ ndaAcknowledgmentHash ∥ indoctrinationDate ∥ ceAdjudicationDate ∥ ceHasOpenAdverseItems ∥ briefingType ∥ issuedAt ∥ prevIndTag)",
    ths: ["IND.1 PAR chain binding","IND.2 SSO identity binding","IND.3 program elements hash binding","IND.4 CE clean at indoctrination (SEAD 6 §II.B)","IND.5 NDA acknowledgment binding","IND.6 chain integrity"],
    regs: ["DoD 5205.07 Vol 1 Ch 3","SEAD 6 §II.B","EO 13526 §4.2","NIST SP 800-53r5 AC-6","DoD 5205.07 Vol 4 §2.1"] },
  { code: "NTK-CR", pcm: "PCM-CLXVII", gp: "#272", color: "text-sky-400",     title: "Need-to-Know Receipt",
    math: "ntkTag = HMAC(key, indReceiptTag ∥ ssoVerificationHash ∥ accessEventHash ∥ programElementAccessedHash ∥ accessPurposeHash ∥ accessWindowStart ∥ accessWindowEnd ∥ needToKnowJustified ∥ issuedAt ∥ prevNtkTag)",
    ths: ["NTK.1 IND chain binding","NTK.2 indoctrination verification (access without IND-CR diverges)","NTK.3 SSO affirmative determination binding","NTK.4 need-to-know justification binding (EO 13526 §4.1(e))","NTK.5 access purpose binding","NTK.6 chain integrity"],
    regs: ["EO 13526 §4.1(e)","DoD 5205.07 Vol 1 §4.1","DoD 5205.07 Vol 2 §2.1","NIST SP 800-53r5 AC-3","DoD 5205.07 Vol 4 §2.1"] },
  { code: "DEB-CR", pcm: "PCM-CLXVIII",gp: "#273", color: "text-rose-400",    title: "Debriefing Receipt",
    math: "debTag = HMAC(key, indReceiptTag ∥ ssoIdHash ∥ programElementsTerminatedHash ∥ terminationReason ∥ ceAdjudicationDate ∥ ceWithinPrInterval ∥ openNtkWindowCount ∥ postTermObligationHash ∥ issuedAt ∥ prevDebTag)",
    ths: ["DEB.1 IND chain binding","DEB.2 SSO identity binding","DEB.3 complete termination binding (partial diverges)","DEB.4 no open NTK windows at debriefing","DEB.5 CE within SEAD 6 PR interval","DEB.6 post-term obligations binding","DEB.7 chain integrity"],
    regs: ["DoD 5205.07 Vol 1 Ch 6","SEAD 6 §III.C","EO 13526 §4.3","NIST SP 800-53r5 AC-2","DoD 5205.07 Vol 4 §4.2"] },
];

export default function SpecialAccessPrograms() {
  const [openInv, setOpenInv] = useState<string | null>(null);
  const [openGap, setOpenGap] = useState(true);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">FAM-SP · GP-#270–#273 · GUARDIAN POSSE, LLC</span>
          <Link href="/pqc-migration-evidence" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">← PQC Migration (FAM-PQ)</Link>
        </div>
      </div>
      <div className="container mx-auto px-6 py-16 max-w-5xl">
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <ShieldAlert className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FAM-SP · GP-#270–#273 · Proposed</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            Special Access Program<br /><span className="text-primary">Evidence</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            DoD 5205.07 Volumes 1–4, Executive Order 13526, and SEAD 6 define the SAP lifecycle for TS-cleared weapons squadrons. The Nucleus chain had no receipts for any of it. FAM-SP provides the HMAC-chained structure — with a mandatory FIPS 140-3 gap disclosure baked in.
          </p>
        </div>

        {/* FIPS GAP — always expanded by default */}
        <section className="mb-10">
          <div className="border border-amber-500/40 bg-amber-500/5 rounded-lg overflow-hidden">
            <button onClick={() => setOpenGap(o => !o)} className="w-full flex items-center justify-between px-5 py-4 text-left">
              <div className="flex items-center gap-3">
                <AlertOctagon className="w-5 h-5 text-amber-400 shrink-0" />
                <span className="text-sm font-mono uppercase tracking-widest text-amber-400 font-bold">FIPS 140-3 Gap Analysis — Mandatory Disclosure</span>
              </div>
              {openGap ? <ChevronDown className="w-4 h-4 text-amber-400" /> : <ChevronRight className="w-4 h-4 text-amber-400" />}
            </button>
            {openGap && (
              <div className="px-5 pb-5 border-t border-amber-500/30 pt-4">
                <p className="text-[11px] font-mono text-amber-400/90 leading-relaxed mb-4">
                  SAP systems are U.S. Government classified systems. NIST SP 800-53r5 SC-13 (Cryptographic Protection) requires FIPS-validated cryptography for all NSS. The current Nucleus chain uses WebCrypto HMAC-SHA-256 in the browser — which is structurally correct but cryptographically non-compliant for operational SAP deployment. The table below identifies every gap between current posture and what DoD 8500.01 + CNSSI 1253F require.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-[9px] font-mono">
                    <thead><tr className="border-b border-amber-500/20">
                      <th className="text-left py-1.5 pr-4 text-amber-400 uppercase tracking-widest">Requirement</th>
                      <th className="text-left py-1.5 pr-4 text-muted-foreground uppercase tracking-widest">Current</th>
                      <th className="text-left py-1.5 pr-4 text-muted-foreground uppercase tracking-widest">Required</th>
                      <th className="text-left py-1.5 text-muted-foreground uppercase tracking-widest">Status</th>
                    </tr></thead>
                    <tbody>{FIPS_GAPS.map(g => (
                      <tr key={g.label} className={`border-b ${g.closed ? "border-emerald-500/10 bg-emerald-500/3" : "border-amber-500/10"}`}>
                        <td className="py-1.5 pr-4 text-foreground font-bold">{g.label}</td>
                        <td className={`py-1.5 pr-4 ${g.closed ? "text-emerald-400" : "text-red-400"}`}>{g.current}</td>
                        <td className="py-1.5 pr-4 text-primary">{g.required}</td>
                        <td className={`py-1.5 font-bold ${g.closed ? "text-emerald-400" : g.severity === "CRITICAL" ? "text-red-400" : g.severity === "HIGH" ? "text-orange-400" : "text-amber-400"}`}>{g.closed ? "✓ CLOSED" : g.severity}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
                <p className="text-[9px] font-mono text-muted-foreground mt-4 leading-relaxed">Algorithm, KDF, and PIV binding are closed. The critical remaining gap is the <span className="text-amber-400">crypto module</span> — WebCrypto is not CMVP-validated. The receipt engine exposes a PKCS#11 pluggable interface: any CMVP-listed module (SafeNet Luna 7 #3122, YubiHSM 2 FIPS #3978, OpenSSL FIPS #4282) drops in without changing receipt logic.</p>
                <Link href="/fips-readiness" className="inline-flex items-center gap-1.5 text-[9px] font-mono text-primary hover:text-primary/80 transition-colors mt-2">View full FIPS readiness architecture →</Link>
              </div>
            )}
          </div>
        </section>

        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40">
            <p className="text-base font-medium mb-3">What the Nucleus chain was missing for SAP compliance</p>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              {[
                { label: "No PAR chain binding", desc: "Nucleus codec deployed at a weapons squadron — there was no receipt proving the program access request was formally approved, by the right authority, under the right DoD 5205.07 volume. Anyone could claim access was authorized." },
                { label: "No indoctrination receipt", desc: "SEAD 6 §II.B requires formal indoctrination. Without IND-CR, there is no immutable record of which SSO conducted the briefing, which compartments were briefed, or whether the individual's CE was clean at the time." },
                { label: "No NTK per access event", desc: "EO 13526 §4.1(e) requires a specific need-to-know determination for each access event — not a standing authorization. Without NTK-CR, every access is treated as equally authorized regardless of purpose." },
                { label: "No debriefing audit", desc: "DoD 5205.07 Vol 1 Ch 6 requires a formal debriefing when access terminates. Without DEB-CR, there is no record of whether open NTK windows were closed, whether CE was current, or whether post-termination obligations were acknowledged." },
              ].map(item => (
                <div key={item.label} className="border border-border/40 rounded p-3">
                  <div className="text-xs font-mono uppercase tracking-widest text-primary font-bold mb-1.5">{item.label}</div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="grid lg:grid-cols-2 gap-10 mb-14">
          <section className="space-y-6">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">SAP access lifecycle chain</p>
              <div className="space-y-0">
                {CHAIN_STEPS.map((s, i) => (
                  <div key={s.code} className="flex gap-3 items-stretch">
                    <div className="flex flex-col items-center w-5 shrink-0">
                      <div className={`w-2.5 h-2.5 rounded-full mt-3 shrink-0 ${s.color.split(" ")[0].replace("text-","bg-")}`} />
                      {i < CHAIN_STEPS.length - 1 && <div className="w-px flex-1 bg-border/40 mt-1" />}
                    </div>
                    <div className={`flex-1 border rounded p-2.5 mb-1.5 ${s.color}`}>
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-[9px] font-mono uppercase tracking-widest font-bold">{s.code}</span>
                        <span className="text-[8px] font-mono opacity-70">{s.fam}</span>
                      </div>
                      <p className="text-[10px] font-medium leading-snug mb-0.5">{s.q}</p>
                      <p className="text-[9px] font-mono opacity-60 leading-snug">{s.maps}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Live browser demo — structural proxy (see FIPS gap above)</p>
            <LiveDemo />
          </section>
        </div>

        {/* DoD 5205.07 Coverage Map */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">DoD 5205.07 Volume coverage</p>
          <div className="grid md:grid-cols-2 gap-3">
            {DOD_5205_MAP.map(v => (
              <div key={v.vol} className={`border rounded-lg p-4 ${v.color}`}>
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <span className="text-[9px] font-mono uppercase tracking-widest font-bold">{v.vol}</span>
                    <span className="text-xs font-medium ml-2">{v.title}</span>
                  </div>
                  <div className="flex gap-1 flex-wrap justify-end">{v.receipts.map(r => <span key={r} className="text-[8px] font-mono border border-current rounded px-1.5 py-0.5 opacity-70">{r}</span>)}</div>
                </div>
                <p className="text-[9px] font-mono opacity-70 leading-relaxed">{v.sections}</p>
              </div>
            ))}
          </div>
        </section>

        {/* EO 13526 + SEAD 6 */}
        <section className="mb-14">
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-3">Executive Order 13526 mapping</p>
              <div className="space-y-2">
                {EO_13526_MAP.map(e => (
                  <div key={e.section} className="border border-border/40 rounded p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-mono text-primary font-bold">{e.section}</span>
                      <span className="text-[9px] font-mono text-foreground">{e.title}</span>
                      <span className="ml-auto text-[8px] font-mono border border-sky-500/40 text-sky-400 rounded px-1.5 py-0.5">{e.receipt}</span>
                    </div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{e.note}</p>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-3">SEAD 6 mapping</p>
              <div className="space-y-2">
                {SEAD6_MAP.map(s => (
                  <div key={s.section} className="border border-border/40 rounded p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-mono text-primary font-bold">{s.section}</span>
                      <span className="text-[9px] font-mono text-foreground">{s.title}</span>
                      <span className="ml-auto text-[8px] font-mono border border-emerald-500/40 text-emerald-400 rounded px-1.5 py-0.5">{s.receipt}</span>
                    </div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.note}</p>
                  </div>
                ))}
                <div className="border border-amber-500/20 bg-amber-500/5 rounded p-3 mt-3">
                  <div className="text-[9px] font-mono text-amber-400 font-bold mb-1">SEAD 6 CE / Continuous Vetting Integration</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">Both IND.4 and DEB.5 bind the CE adjudication date. If the DCSA Continuous Vetting program flags an adverse item between a re-adjudication date and an indoctrination event, the indoctrination should be held — IND.4 makes this an immutable, verifiable constraint. The FAM-CM chain (CHG-CR/CFT-CR) should be invoked if CE status changes mid-access-period.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Innovations */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-SP (4 receipts)</p>
          <div className="space-y-2">
            {INNOVATIONS.map(inv => (
              <div key={inv.code} className="border border-border/60 rounded-lg overflow-hidden">
                <button onClick={() => setOpenInv(openInv === inv.code ? null : inv.code)}
                  className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-primary/5 transition-colors">
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono text-muted-foreground">{inv.pcm}</span>
                    <span className={`text-sm font-mono uppercase tracking-widest font-bold ${inv.color}`}>{inv.code}</span>
                    <span className="text-sm text-foreground">{inv.title}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono text-muted-foreground">GP-{inv.gp} · Proposed</span>
                    {openInv === inv.code ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </div>
                </button>
                {openInv === inv.code && (
                  <div className="px-5 pb-4 border-t border-border/60 pt-3 space-y-3">
                    <pre className="bg-background/60 border border-border/40 rounded p-3 text-[11px] font-mono text-primary whitespace-pre-wrap leading-relaxed">{inv.math}</pre>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div>{inv.ths.map(th => <div key={th} className="flex items-center gap-2 text-[10px] font-mono text-primary mb-1"><CheckCircle2 className="w-3 h-3 shrink-0" />{th}</div>)}</div>
                      <div>{inv.regs.map(s => <div key={s} className="text-[10px] font-mono text-muted-foreground mb-1">{s}</div>)}</div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Cross-artifact bridge */}
        <section className="mb-14">
          <div className="border-t border-border/40 pt-8">
            <div className="flex items-center gap-2 mb-4">
              <a href="/kojie-tools/pcm-evidence-connector" className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-primary hover:text-primary/80 transition-colors">Kojie-Tools Engineering Calculators <ExternalLink className="w-3 h-3" /></a>
              <span className="text-[10px] font-mono text-muted-foreground">— Security posture inputs for SAP program parameters</span>
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: "IEC 62443 SL Assessor",       href: "/kojie-tools/iec62443-sl-assessor",   receipt: "PAR-CR", desc: "SL requirement maps to SAP program type — SL 3 acquisition programs require Vol 3 PAR-CR; SL 4 intelligence programs require Vol 2 scope" },
                { label: "RTOS SDK Validator",          href: "/kojie-tools/rtos-sdk-validator",     receipt: "PAR-CR", desc: "RTOS platform classification boundary — whether the codec runs on a SAP-accredited system determines the PAR program type and compartment scope" },
                { label: "MTBF / MTTR / Availability",  href: "/kojie-tools/mtbf-calculator",        receipt: "NTK-CR", desc: "Access window duration calibrated to mission MTTR — NTK.5 purpose binding requires specific mission identification, not standing availability" },
                { label: "SCADA Tag Bandwidth",         href: "/kojie-tools/scada-tag-bandwidth",    receipt: "NTK-CR", desc: "SAP system bandwidth within SCIF — NTK-CR access window aligned to communication session parameters for classified Nucleus traffic" },
                { label: "Industrial Ethernet",         href: "/kojie-tools/industrial-ethernet",    receipt: "DEB-CR", desc: "Network topology at termination — DEB.4 requires all NTK windows closed; open SCIF sessions must be enumerated before debriefing" },
                { label: "Loop Performance Log",        href: "/kojie-tools/loop-performance-log",   receipt: "IND-CR", desc: "Pre-indoctrination performance baseline — IND.3 program elements briefed include codec performance parameters that require compartment-level discussion" },
              ].map(t => (
                <a key={t.href} href={t.href} className="group border border-border/40 rounded-lg p-4 hover:border-primary/30 hover:bg-primary/5 transition-all block">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">{t.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] font-mono border border-primary/40 text-primary rounded px-1.5 py-0.5">{t.receipt}</span>
                      <ExternalLink className="w-3 h-3 text-muted-foreground" />
                    </div>
                  </div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{t.desc}</p>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <Link href="/pqc-migration-evidence" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">← PQC Migration (FAM-PQ)</Link>
          <Link href="/recovery-verification" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Recovery Verification (FAM-RV)</Link>
          <Link href="/neurpac-testbed" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PCM Testbed →</Link>
          <a href="/kojie-tools/pcm-evidence-connector" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors inline-flex items-center gap-1.5">PCM Evidence Connector <ExternalLink className="w-3 h-3" /></a>
        </section>
      </div>
    </div>
  );
}
