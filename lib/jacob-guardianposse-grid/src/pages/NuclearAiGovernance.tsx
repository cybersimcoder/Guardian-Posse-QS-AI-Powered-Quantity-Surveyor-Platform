/**
 * /nuclear-ai-governance
 * Nuclear AI Governance Receipt (NAGR) — GP-#317 · PCM-CCIV
 *
 * kojie-tools runs a 4-agent AI consensus (GPT-5 / Claude / Gemini / Grok)
 * for radiological inventory reconstruction, with Fleiss' κ ≥ 0.75 as the
 * agreement floor before results are released. SHA-256 receipts in the CMII
 * Vault seal every analytical result. Neither mechanism governs who authorized
 * these 4 AI models for this facility's isotope set and dose range under
 * 10 CFR 835/20 — and neither records the Radiation Safety Officer's
 * authorization basis for using AI in a regulated dose assessment.
 * NAGR closes that gap.
 */
import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, Radiation, Shield, Layers, AlertTriangle } from "lucide-react";
import { IPNotice } from "@/components/IPNotice";

// use a substitute icon since Radiation may not exist in lucide-react
import { Activity, BookOpen } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

/* ─── Three nuclear AI governance gaps ──────────────────────────────────────── */
const NUCLEAR_GAPS = [
  {
    gap: "The NRC/DOE authorization problem — who is the responsible authorized user?",
    detail: "AI-assisted dose calculations at NRC-licensed or DOE-operated facilities are part of the facility's Radiation Protection Program (RPP). The RPP is a licensed document — it describes the methodologies, instruments, and procedures the facility uses to comply with 10 CFR 835 (DOE) or 10 CFR 20 (NRC). When an AI system performs a dose calculation, the question is: is this AI tool an approved methodology under the RPP, and who — the Radiation Safety Officer, the Facility RSO, or the reviewing HP — is the authorized user responsible for this result? Fleiss' κ ≥ 0.75 proves the four AI agents agreed with each other. It does not prove the RSO authorized these models as an approved methodology under the facility's RPP for this isotope set.",
    nagr: "NAGR carries the rso_credential: the RSO's NRC Worker ID, Agreement State license hash, or DOE access authorization identifier. The NAGR is issued per facility-application authorization (one RSO authorization covers all AI-assisted dose assessments at that facility under that isotope set). The κ consensus receipt from kojie-tools is referenced in the NAGR as the consensus_receipt_hash — NAGR does not replace the κ consensus mechanism, it adds the authorization layer above it. The responsible user is now on record in the chain at the time of the AI inference, not as a signature on a printed report weeks later.",
  },
  {
    gap: "The isotope scope gap — κ ≥ 0.75 applies regardless of whether models are in-scope",
    detail: "A 4-agent AI consensus on Co-60 contamination at a nuclear power plant is a very different problem than a 4-agent consensus on Am-241 / Pu-239 / U-235 at a fuel fabrication facility. A model trained primarily on gamma-emitting activation products may have poor calibration for transuranic alpha emitters. The Fleiss' κ ≥ 0.75 floor measures inter-agent agreement — if all four models are poorly calibrated for transuranics, they will agree with each other at κ = 0.85, and the consensus will pass the floor. But a consensus of four poorly-scoped models is not a safe dose assessment. The SHA-256 receipt seals whatever number the consensus produced. Neither mechanism detects that the consensus was produced by models operating outside their validated isotope scope.",
    nagr: "NAGR carries authorized_isotope_set[]: the list of radionuclides and isotope groups for which these AI models are authorized under the facility's RPP. At inference time, the isotopes present in the assessment are compared against the authorized set. An inference event that involves an isotope outside the authorized set generates NAGR scope_flag: ISOTOPE_OUT_OF_SCOPE — regardless of what κ score the consensus achieved. The RSO must review ISOTOPE_OUT_OF_SCOPE inferences before results are released. This is not a rejection of the κ mechanism — it is an authorization scope check that runs before the κ result is considered valid.",
  },
  {
    gap: "Regulatory traceability for the License Termination Plan — NRC audit chain",
    detail: "When a radiological inventory reconstruction feeds a License Termination Plan (LTP) submitted to the NRC for a facility seeking decommissioning approval, the NRC reviewer asks: what methodology was used, who is responsible for this analysis, how was the AI tool validated for this application, and is this analysis traceable to the facility's licensed RPP? The CMII Vault's SHA-256 receipts prove the numbers in the LTP are the same numbers the AI produced. They do not answer: who authorized the AI methodology, under which RPP version, for which isotope set, and with what validation basis. The NRC's Standard Review Plan for License Termination (NUREG-1700) requires methodology traceability — AI-assisted analysis adds a new dimension to that requirement that current tooling does not address.",
    nagr: "NAGR's rso_credential + authorized_isotope_set + facility_license_class + rpp_version together constitute the methodology authorization record for NRC/DOE audit. When a NAGR receipt is attached to an LTP submission, the regulator can verify: (1) the RSO who authorized the AI methodology is identified by NRC Worker ID, (2) the isotope set used in the analysis was within the RSO's authorized scope, (3) the facility license class matches the analysis scope, (4) the κ consensus receipt hash links to the specific AI run, and (5) any ISOTOPE_OUT_OF_SCOPE or DOSE_RANGE_EXCEEDED flags are disclosed, not hidden. The NAGR does not replace the LTP methodology section — it provides the machine-readable authorization chain that the methodology section cites.",
  },
];

/* ─── NAGR receipt fields ────────────────────────────────────────────────────── */
const NAGR_FIELDS = [
  { field: "nagr_id",                 category: "Identifier",    note: "Unique per NRC/DOE authorization scope — one NAGR covers all AI-assisted dose assessments under one RSO authorization at one facility" },
  { field: "consensus_receipt_hash",  category: "Reference",     note: "Hash of the kojie-tools CMII Vault κ consensus receipt — links NAGR to the consensus integrity record without replacing it" },
  { field: "rso_credential",          category: "Authorization", note: "RSO's NRC Worker ID, Agreement State license hash, or DOE Q-clearance identifier — the responsible authorized user under 10 CFR 835/20" },
  { field: "facility_license_class",  category: "Scope",         note: "NRC license type (10 CFR 50 power reactor / 52 combined license / 70 fuel facility / 72 ISFSI / 40 uranium recovery) or DOE facility classification" },
  { field: "rpp_version",             category: "Reference",     note: "The Radiation Protection Program version under which this AI methodology is authorized — AI tool authorization must be traceable to a specific RPP version" },
  { field: "authorized_isotope_set[]", category: "Scope",        note: "Radionuclides and isotope groups for which these AI models are authorized: common activation products / transuranic / fission products / natural / mixed — validated scope for this facility" },
  { field: "authorized_dose_range",   category: "Scope",         note: "Dose rate range within which the AI models were validated: {min_mrem_hr, max_mrem_hr} — outside this range, DOSE_RANGE_EXCEEDED flag and RSO review required" },
  { field: "consensus_k_floor",       category: "Threshold",     note: "Required Fleiss' κ floor for this authorization scope — may exceed the default 0.75 for LTP-grade analysis or high-consequence assessments" },
  { field: "scope_flags[]",           category: "Governance",    note: "ISOTOPE_OUT_OF_SCOPE / DOSE_RANGE_EXCEEDED / CONSENSUS_BELOW_FLOOR / AUTHORIZATION_EXPIRED / NRC_REPORT_REQUIRED / RSO_REVIEW_REQUIRED" },
  { field: "rso_review_record",       category: "Compliance",    note: "Log of RSO review events for flagged inferences: reviewer NRC Worker ID, review timestamp, disposition (APPROVED / REJECTED / SCOPE_EXPANDED_UNDER_LICENSE)" },
  { field: "regulatory_refs[]",       category: "Compliance",    note: "10 CFR 835 (DOE), 10 CFR 20 (NRC), NUREG-1700 (LTP SRP), MARSSIM/NUREG-1575 (final status survey), NRC RG 1.28 (GE quality assurance)" },
  { field: "nagr_signature",          category: "Integrity",     note: "Signed by the rso_credential — the responsible authorized user's authorization is on record in the chain at inference time" },
];

/* ─── The four-agent consensus governance map ────────────────────────────────── */
const AGENT_MAP = [
  { agent: "GPT-5 (OpenAI)", role: "Primary inference agent — radiological inventory reconstruction from fragmented historical records (purchase orders, anecdotal interviews, operational logs).", nagr: "NAGR sub-receipt: model_id (GPT-5 version hash), authorized_isotope_set compliance check, inference confidence score." },
  { agent: "Claude (Anthropic)", role: "Cross-validation agent — independently derives inventory estimates from the same source documents without access to GPT-5's output.", nagr: "NAGR sub-receipt: model_id (Claude version hash), isotope scope check. If Claude is operating on a different model version than at authorization, MODEL_VERSION_CHANGE flag." },
  { agent: "Gemini (Google)", role: "Regulatory mapping agent — maps inventory estimates to 10 CFR 61.55 waste classification thresholds and 10 CFR 835 contamination area limits.", nagr: "NAGR sub-receipt: model_id (Gemini version hash), isotope scope + dose range check. Regulatory mapping agent has tighter scope constraints — the dose range must exactly match the authorized_dose_range." },
  { agent: "Grok (xAI)", role: "Adversarial review agent — challenges the other agents' estimates, surfaces missing isotopes, flags underestimated source terms.", nagr: "NAGR sub-receipt: model_id (Grok version hash). Adversarial agent has widest scope — it is explicitly authorized to identify out-of-scope isotopes. Its ISOTOPE_OUT_OF_SCOPE flags are informational, not blocking — they indicate gaps the other agents missed." },
  { agent: "Fleiss' κ ≥ 0.75 consensus floor", role: "The inter-agent agreement measure. κ is computed across all four agents' numerical outputs for each isotope in the inventory.", nagr: "The κ score and the NAGR's consensus_k_floor work together: κ must meet the floor AND all four agents must be operating within their authorized isotope scope. A κ = 0.85 run where one agent flagged ISOTOPE_OUT_OF_SCOPE is not a clean authorization." },
];

/* ─── Application domains ────────────────────────────────────────────────────── */
const DOMAINS = [
  {
    domain: "Radiological Inventory Reconstruction for License Termination Plans",
    reg: "NRC Standard Review Plan for License Termination (NUREG-1700), 10 CFR 50.82",
    nagr: "NAGR establishes the RSO's authorization basis for using AI in LTP-level inventory reconstruction. The facility_license_class (10 CFR 50) and rpp_version bind the AI methodology to the specific licensed RPP version the NRC will review.",
  },
  {
    domain: "MARSSIM Final Status Survey — Dose Assessment for Release",
    reg: "NUREG-1575 (MARSSIM), NUREG-1507, NRC RG 4.21",
    nagr: "The MARSSIM statistical framework (WRS/Sign Test) proves the survey data supports release. NAGR governs the AI components that assist with scan survey analysis, Class 3 area classification, and DCGL_EMC elevated measurement comparison. The RSO's authorized isotope scope must cover all isotopes present in the survey units.",
  },
  {
    domain: "Contamination Area Mapping and Posting Classification",
    reg: "10 CFR 835.603–835.606 (DOE), 10 CFR 20.1901–20.1902 (NRC), ICRP Publication 103",
    nagr: "AI-assisted classification of radiation areas, high-radiation areas, and airborne radioactivity areas requires the same authorization scope as dose calculation — the AI model must be authorized for the isotopes present at the dose rates encountered. The authorized_dose_range bounds the AI's classification authority.",
  },
  {
    domain: "Hot Cell Decommissioning — Activation Inventory from Operational History",
    reg: "10 CFR 50 Appendix B, NRC RG 1.28, ASME NQA-1",
    nagr: "Back-calculating activation inventory (Co-60, Eu-152/154, Nb-94) from operational neutron flux history requires isotope-specific model calibration. NAGR's authorized_isotope_set must explicitly list each activation product, not just the primary gamma emitters. The NQA-1 quality assurance record is the rpp_version reference for hot cell decommissioning work.",
  },
];

function GapCard({ g, open, toggle }: { g: typeof NUCLEAR_GAPS[0]; open: boolean; toggle: () => void }) {
  return (
    <div className="border border-border/60 rounded overflow-hidden">
      <button onClick={toggle} className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors">
        <div className="text-[13px] font-mono font-bold text-foreground">{g.gap}</div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border/40 grid grid-cols-2 gap-4">
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Gap today</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{g.detail}</p>
          </div>
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">NAGR answer</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{g.nagr}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function NuclearAiGovernance() {
  const [openGap, setOpenGap] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <VerticalSectorHero
        title="Nuclear AI Governance Receipt"
        accentWord="AI Governance"
        subtitle="Every AI model decision in a nuclear workflow sealed and receipted — model actions are regulated governance events under 10 CFR 835"
        sector="Nuclear & Energy"
        gp="GP-#317"
        pcm="PCM-CCIV"
        accent="emerald"
        tags={["NRC 10 CFR 73.54", "DOE 10 CFR 835", "IAEA", "EU AI Act Art. 9", "NIST AI RMF"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            Nuclear AI Governance · Guardian Posse × Kojie Tools
          </span>
          <div className="flex items-center gap-4">
            <a href="https://kojie.works/kojie-tools/" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Kojie Tools ↗</a>
            <Link href="/ai-inference-governance"      className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/infrastructure-ai-governance" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">IAGR →</Link>
            <Link href="/legal-ai-governance"          className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">LAGR →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC × Kojie Tools · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: NRC / DOE / IAEA / RSOs / Radiation Protection Managers / Facility License Holders · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Nuclear AI Governance Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            The CMII Vault Seals What the 4-Agent Consensus Produced. NAGR Governs Who Authorized the Agents to Assess — Bridging 10 CFR 835/20, NRC License Termination Plans, and the AIGR Chain Model to Radiological AI Inference
          </p>
          <div className="flex flex-wrap gap-4 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-NAGR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#317 NAGR · PCM-CCIV — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BRIDGES: Kojie Tools (CMII Vault / κ consensus) → AIGR (GP-#310) · 10 CFR 835/20 · NUREG-1700</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The bridge this page closes</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              Kojie Tools' 4-agent consensus framework proves <em>the agents agreed</em>: Fleiss' κ ≥ 0.75 is a validated inter-agent agreement floor. The CMII Vault proves <em>the numbers are authentic</em>: SHA-256 receipts link every analytical result to its computation. What neither mechanism addresses: <span className="text-foreground font-bold">which RSO authorized these four AI models for this facility's specific isotope set and dose range under 10 CFR 835/20, and whether that authorization is traceable to a licensed Radiation Protection Program version that the NRC can verify.</span> NAGR is the regulatory authorization layer that makes AI-assisted dose assessment defensible before the NRC.
            </p>
          </div>
        </div>

        {/* Three nuclear AI governance gaps */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — Three Nuclear AI Governance Gaps That Consensus Floors Cannot Address</div>
          <div className="space-y-1.5">
            {NUCLEAR_GAPS.map((g, i) => (
              <GapCard key={g.gap} g={g} open={openGap === i} toggle={() => setOpenGap(openGap === i ? null : i)} />
            ))}
          </div>
        </div>

        {/* The four-agent consensus governance map */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Activity className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§2 — Four Agents, One Consensus, Four NAGR Sub-Receipts</div>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">Each of the four AI agents in the κ consensus generates its own NAGR sub-receipt alongside the consensus κ computation. The four sub-receipts are bound into the engagement-level NAGR. The κ floor is applied only after all four sub-receipts pass their isotope scope check — a κ = 0.85 run where any agent flagged ISOTOPE_OUT_OF_SCOPE requires RSO review before release.</p>
          <div className="space-y-1.5">
            {AGENT_MAP.map((a, i) => (
              <div key={a.agent} className={`border rounded p-3 flex gap-4 ${i === AGENT_MAP.length - 1 ? 'border-primary/30 bg-primary/5' : 'border-border/40'}`}>
                <div className="text-[13px] font-mono font-bold shrink-0 w-40 leading-tight text-foreground">{a.agent}</div>
                <div className="flex-1">
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed mb-1.5">{a.role}</p>
                  <div className="border-l-2 border-emerald-500/50 pl-2">
                    <p className="text-[8px] font-mono text-muted-foreground/70 leading-relaxed">{a.nagr}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* NAGR receipt structure */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§3 — NAGR Receipt Structure (GP-#317 · PCM-CCIV)</div>
          <IPNotice context="NAGR receipt field architecture" />
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">The NAGR is issued per RSO authorization scope (facility × isotope set × RPP version). Per-run sub-receipts for each agent's inference event reference the engagement NAGR. The RSO credential signature makes the 10 CFR 835/20 authorization basis traceable at inference time — the methodology authorization is in the chain, not in a narrative section of a printed report.</p>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-12 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/40 bg-muted/5">
              <span className="col-span-4">Field</span><span className="col-span-2">Category</span><span className="col-span-6">Capability</span>
            </div>
            {NAGR_FIELDS.map((f, i) => (
              <div key={f.field} className={`grid grid-cols-12 px-4 py-2.5 text-[13px] font-mono items-start gap-2 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                <span className="col-span-4 text-primary font-bold break-all">{f.field}</span>
                <span className="col-span-2 text-muted-foreground/70">{f.category}</span>
                <span className="col-span-6 text-muted-foreground leading-relaxed">{f.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Application domains */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <BookOpen className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§4 — Four Nuclear Domain Applications — One NAGR Authorization Framework</div>
          </div>
          <div className="space-y-1.5">
            {DOMAINS.map((d, i) => (
              <div key={d.domain} className="border border-border/40 rounded p-3">
                <div className="text-[13px] font-mono font-bold text-foreground mb-1">{d.domain}</div>
                <div className="text-[8px] font-mono text-sky-400 mb-1.5">{d.reg}</div>
                <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{d.nagr}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Cross-platform chain */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Cross-Platform Chain — How NAGR Connects Kojie Tools to the AIGR Stack</div>
          <div className="space-y-1.5">
            {[
              { layer: "Kojie Tools — CMII Vault (SHA-256 receipts)", role: "Seals every analytical result at computation time. SHA-256 receipt hash proves the dose calculation number in the LTP submission is the exact number the AI consensus produced — no post-analysis modification. This is the output integrity layer." },
              { layer: "Kojie Tools — Fleiss' κ ≥ 0.75 consensus floor", role: "Measures inter-agent agreement across all four models for each isotope in the inventory. Proves the consensus is genuine — not one model's output presented as four-model agreement. This is the consensus integrity layer." },
              { layer: "AIGR (GP-#310) — per-inference governance", role: "The base AI governance receipt. Model identity, policy binding, confidence score, anomaly flags. NAGR's per-agent sub-receipts are built on AIGR's construction, specialized for the nuclear regulatory domain." },
              { layer: "IAGR (GP-#315) — infrastructure AI governance bridge", role: "NAGR is a domain-specific instance of the IAGR framework applied to NRC/DOE regulated facilities. The IAGR's multi-regulatory conflict framework (§3) applies when a nuclear facility also has OSHA, EPA, or state radiological control authority obligations on the same AI inference event." },
              { layer: "NAGR (GP-#317 · PCM-CCIV) — nuclear authorization layer", role: "Sits above AIGR and IAGR for nuclear AI. Adds: RSO credential authorization (10 CFR 835/20), isotope scope enforcement, dose range validation, RPP version binding, κ floor under authorization-scope conditions, NRC-traceable review records. The NAGR binds the CMII Vault receipt and κ consensus receipt into one complete regulatory chain package." },
            ].map((c, i, arr) => (
              <div key={c.layer} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <div className="flex flex-col items-center w-6 shrink-0 mt-1">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[13px] font-mono font-bold ${i === arr.length - 1 ? 'bg-primary/20 text-primary' : 'bg-muted/30 text-muted-foreground'}`}>{i + 1}</div>
                  {i < arr.length - 1 && <div className="w-px h-3 bg-border/40 my-0.5" />}
                </div>
                <div>
                  <div className={`text-[13px] font-mono font-bold mb-1 ${i === arr.length - 1 ? 'text-primary' : 'text-foreground'}`}>{c.layer}</div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{c.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The CMII Vault proves the numbers are authentic. NAGR proves the RSO authorized the AI that produced them.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            NAGR integrates with Kojie Tools at the consensus event level — each agent's inference event in the 4-agent κ consensus generates a NAGR sub-receipt alongside the existing SHA-256 CMII Vault seal. The RSO authorization is captured once per facility-scope authorization; per-run receipts record isotope scope compliance automatically. Integration scope is a software interface between Kojie Tools' consensus pipeline and the NAGR issuance agent — no changes to the κ consensus mechanism or CMII Vault are required.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Nuclear AI Governance Integration Scope
            </a>
            <a href="https://kojie.works/kojie-tools/" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Kojie Tools ↗</a>
            <Link href="/ai-inference-governance"      className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/infrastructure-ai-governance" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">IAGR →</Link>
            <Link href="/legal-ai-governance"          className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">LAGR →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC × Kojie Tools · GP-NAGR-001 Rev A · 2026</div>
          <div>GP-#317 (NAGR): preparing stage — not yet filed. 10 CFR 835 (DOE), 10 CFR 20 (NRC), NUREG-1700, NUREG-1575, MARSSIM cited as the regulatory frameworks within which AI-assisted dose assessment operates — NAGR does not claim compliance with these frameworks or regulatory approval of any AI methodology, it provides a governance chain mechanism applicable within them. "Fleiss' κ ≥ 0.75 consensus floor" is the existing Kojie Tools design cited from its implementation — NAGR does not modify the κ consensus mechanism. PCM-CCIV = PCM Roman numeral 204.</div>
          <div>The 2003 Northeast blackout and I-35W citations appeared in IAGR (GP-#315) for context on infrastructure stakes. Historical nuclear incidents (e.g., Fernald, Rocky Flats contamination assessment gaps) exist in public NRC/EPA records but are not cited here — the page establishes the regulatory stakes from the applicable CFR/NUREG framework directly.</div>
        </div>
      </div>
    </div>
  );
}
