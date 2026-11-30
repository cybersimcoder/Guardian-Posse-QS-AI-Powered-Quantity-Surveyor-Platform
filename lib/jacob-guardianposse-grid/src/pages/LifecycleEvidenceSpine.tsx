/**
 * Lifecycle Evidence Spine (LES) — GP-#322 · PCM-CCIX
 *
 * Invention page: a cross-module monotonic hash chain that binds
 * heterogeneous lifecycle events (CALC / PERMIT / BUDGET / FINDING / SURVEY)
 * from independent project management modules into a single sequential
 * evidence spine per project. One chain head commits the entire lifecycle.
 */

import { IPNotice } from "@/components/IPNotice";
import {
  GitMerge, Layers, Hash, FileSearch, ShieldCheck, DollarSign,
  Wrench, BarChart3, AlertTriangle, Link2, CheckCircle2,
  ChevronRight, ExternalLink, Lock, Activity,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Event taxonomy data
// ─────────────────────────────────────────────────────────────────────────────

const EVENT_TYPES = [
  {
    id: "CALC",
    label: "Calculator Provenance Receipt",
    abbr: "CPR",
    subinvention: "GP-#323 · PCM-CCX",
    icon: BarChart3,
    color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/10",
    sourceModule: "/calc/* (DCGL, ALARA, EVM, WRS Sign Test, CVSS…)",
    payloadFields: [
      "calculator_id — slug identifying the calculator and version",
      "input_hash — SHA-256 of the canonical input JSON",
      "result_hash — SHA-256 of the output JSON (numeric values + units)",
      "regulation_citation — e.g. NUREG-1575 §6.3.1, 10 CFR 835.402",
      "operator_id — badge / user identity",
    ],
    realWorldGap: "A DCGL calculation can be run twice — once failing the threshold, once passing — and only the second reported. No evidence of the first run survives in any current nuclear project management system.",
    claim: "CPR.1 — Provenance: every calculator invocation that touches a regulatory output is committed to the spine; the first run cannot be erased. CPR.2 — Input binding: result_hash chains to input_hash — recalculating with modified inputs produces a different CPR.",
    regulations: ["NUREG-1575 MARSSIM §6", "10 CFR 835.402", "10 CFR 50 App. B Criterion XVII"],
  },
  {
    id: "PERMIT",
    label: "Work Permit Receipt Chain",
    abbr: "WPR",
    subinvention: "GP-#324 · PCM-CCXI",
    icon: ShieldCheck,
    color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
    sourceModule: "/projects/:id/rwp (Radiation Work Permit)",
    payloadFields: [
      "permit_id — unique RWP identifier",
      "worker_id — badge number of authorized worker",
      "zone_id — radiation area designation and classification",
      "work_scope_hash — SHA-256 of approved work description",
      "authorized_start / authorized_end — approved time window",
      "hp_approver_id — Health Physics staff badge",
    ],
    realWorldGap: "A worker enters a radiation zone. The RWP is supposed to precede entry. With paper logs, the permit can be backdated after an unauthorized entry. The spine ordering invariant makes this cryptographically detectable — a SURVEY event in a zone during a time window without a prior PERMIT event in the spine is automatic proof of unauthorized entry.",
    claim: "WPR.1 — Temporal ordering: a SURVEY event in zone Z during T₁–T₂ without a prior PERMIT event in the spine for zone Z, worker W, T₁ is structural proof of unauthorized entry. WPR.2 — Non-repudiation: hp_approver_id bound in the HMAC — no approver can deny having authorized a permit whose chain head they hold.",
    regulations: ["10 CFR 50 App. B Criterion V", "NRC RG 1.33 Rev. 2", "10 CFR 835.502", "NUREG/CR-5569"],
  },
  {
    id: "BUDGET",
    label: "PSDAR Budget Chain",
    abbr: "PBC",
    subinvention: "GP-#323 · PCM-CCXII",
    icon: DollarSign,
    color: "text-violet-400 border-violet-500/30 bg-violet-500/10",
    sourceModule: "/psdar-builder, /funding-plan, /ltp-builder",
    payloadFields: [
      "document_version — PSDAR revision identifier",
      "cost_category — major phase (Major Decommissioning, Site Restoration, LLRW…)",
      "planned_usd — projected cost at time of this revision",
      "actual_usd — expenditure to date (null for future phases)",
      "submission_timestamp — NRC-facing document date",
      "basis_hash — SHA-256 of underlying cost basis document",
    ],
    realWorldGap: "Under 10 CFR 50.82, PSDAR cost estimates must be updated every 2 years and justified when actual costs deviate ≥10%. Without a chain binding each revision to its predecessor, a licensee can claim an earlier estimate 'was never the official figure.' Fukushima decommissioning: estimates rose from ¥2T to ¥13.5T over 12 years with no cryptographic record of revision sequence.",
    claim: "PBC.1 — Revision binding: each PSDAR cost estimate revision cryptographically commits to the prior revision — no earlier estimate can be erased from the sequence. PBC.2 — Submission traceability: submission_timestamp bound in the HMAC proves which cost figures were NRC-facing at any point in time.",
    regulations: ["10 CFR 50.82(a)(4)", "10 CFR 50.75(f)", "NUREG-1713 §4.3"],
  },
  {
    id: "FINDING",
    label: "Compliance Trail Receipt",
    abbr: "CTR",
    subinvention: "GP-#325 · PCM-CCXIII",
    icon: AlertTriangle,
    color: "text-amber-400 border-amber-500/30 bg-amber-500/10",
    sourceModule: "/projects/:id/compliance-trail, /projects/:id/controls",
    payloadFields: [
      "finding_id — unique corrective action / audit finding identifier",
      "severity — Critical / Major / Minor / Observation",
      "regulation_citation — specific clause that was found deficient",
      "corrective_action_hash — SHA-256 of the documented corrective action text",
      "closed_by / closed_at — resolution identity and timestamp",
      "verification_evidence_hash — SHA-256 of the objective evidence provided at closure",
    ],
    realWorldGap: "NRC inspection findings result in Notices of Violation when corrective actions are documented but not actually implemented. Under 10 CFR 50 App. B Criterion XVI, 'conditions adverse to quality' must be identified AND corrected. A CTR receipt binds the corrective action text and the closure evidence in the same HMAC — claiming closure without the verification_evidence_hash invalidates the chain.",
    claim: "CTR.1 — Closure integrity: a finding cannot be marked closed without a valid verification_evidence_hash in the spine — fabricating closure breaks the HMAC. CTR.2 — Finding persistence: once opened, a finding cannot be silently removed; its opening event is in the immutable spine sequence.",
    regulations: ["10 CFR 50 App. B Criterion XVI", "CMMC CA.L2-3.12.2", "NIST 800-53 CA-7", "ISO 9001 §10.2"],
  },
  {
    id: "SURVEY",
    label: "MARSSIM Survey Reading",
    abbr: "SRR",
    subinvention: "Existing VeriGate chain (Gap 2/3/5/6)",
    icon: Activity,
    color: "text-sky-400 border-sky-500/30 bg-sky-500/10",
    sourceModule: "/projects/:id/marssim (VeriGateChainTab)",
    payloadFields: [
      "survey_unit_id — MARSSIM survey unit designation",
      "reading_type — boundary / reading / calibration / cost_event",
      "instrument_serial — radiation instrument S/N",
      "measurement_value — count rate / dose rate with units",
      "surveyor_id — HP surveyor badge / certification number",
      "session_idx / frame_idx — existing VeriGate chain coordinates",
    ],
    realWorldGap: "SURVEY events already have a VeriGate chain via the live /api/verigate/nuclear/chain endpoint. LES imports the current MARSSIM chain head as a SURVEY event — the entire survey evidence stream is anchored into the cross-module spine without duplicating data.",
    claim: "SRR.1 — Chain import: the MARSSIM chain head is imported as a SURVEY event, anchoring the entire survey evidence stream into the LES spine. SRR.2 — Calibration binding: every measurement is transitively bound to the calibration anchor that preceded it (Gap 5), inheriting that provenance through the LES import.",
    regulations: ["NUREG-1575 MARSSIM", "NUREG-1757 Vol. 2", "ANSI N13.1", "10 CFR 835.501"],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Spine record schema
// ─────────────────────────────────────────────────────────────────────────────

const SPINE_RECORD_FIELDS = [
  { field: "spine_seq",       type: "uint64",    desc: "Monotonic sequence number — global across all event types for this project. Gaps are proof of missing records." },
  { field: "event_type",      type: "enum",      desc: "CALC | PERMIT | BUDGET | FINDING | SURVEY — source module category." },
  { field: "project_id",      type: "string",    desc: "Project identifier. All events for a project share the same spine — the cross-module binding key." },
  { field: "prev_spine_head", type: "hex-64",    desc: "SHA-256 of the prior spine record. Changing any prior record changes this field — spine is monotonically linked." },
  { field: "event_type_head", type: "hex-64",    desc: "The chain head of the within-type chain at time of this event. Imports the full within-type evidence without duplicating it." },
  { field: "payload_hash",    type: "hex-64",    desc: "SHA-256 of the event-specific payload (inputs, IDs, citations, actors). Payload schema is per event_type." },
  { field: "actor_id",        type: "string",    desc: "Identity of the operator submitting this event (badge, email, OIDC sub). Bound in the HMAC — non-repudiable." },
  { field: "issued_at",       type: "ISO-8601",  desc: "Server-authoritative timestamp. Spine ordering is by spine_seq, not by issued_at — seq is the tamper-evident order." },
  { field: "spine_head",      type: "hex-64",    desc: "SHA-256(event_type ∥ prev_spine_head ∥ event_type_head ∥ payload_hash ∥ spine_seq ∥ issued_at). The new chain head after this event." },
  { field: "regulation_tags", type: "string[]",  desc: "Regulatory citations bound to this event (e.g. NUREG-1575 §6.3.1). Bound via SHA-256 of the sorted tag array — altering a citation breaks the spine_head." },
];

const PROOF_CLAIMS = [
  {
    id: "LES.1",
    label: "Cross-Module Non-Insertability",
    icon: Lock,
    text: "No event can be inserted retroactively into the spine without invalidating all subsequent spine_head values. An adversary who wants to insert a PERMIT event before an existing SURVEY event must recompute every spine_head from that insertion point forward — and each one is verifiable against the independently distributed chain.",
  },
  {
    id: "LES.2",
    label: "Module Isolation Failure Detection",
    icon: AlertTriangle,
    text: "If a module's within-type chain advances (its chain head changes) but no corresponding SURVEY/CALC/etc. event appears in the spine, the discrepancy is detectable. A MARSSIM chain head that moved without a spine SURVEY event is structural evidence that module events were not committed to the shared spine — possible evidence of offline operation or tampered records.",
  },
  {
    id: "LES.3",
    label: "Temporal Ordering Across Module Types",
    icon: GitMerge,
    text: "Because all event types share a single monotonic spine_seq, the relative ordering of cross-type events is cryptographically preserved. A PERMIT event at seq=47 is provably before a SURVEY event at seq=51 — establishing that the worker was authorized before entering the survey area. This cross-type ordering is the core novel claim not present in any existing nuclear project management system.",
  },
  {
    id: "LES.4",
    label: "Single Inspector Evidence Package",
    icon: FileSearch,
    text: "At any point in time, the spine_head is the single commitment over the entire project lifecycle across all modules. An NRC inspector receives the current spine_head, re-derives it from the raw event log, and if they match — the entire lifecycle evidence package is verified in one cryptographic operation, regardless of how many events or modules contributed.",
  },
  {
    id: "LES.5",
    label: "Within-Type Chain Preservation",
    icon: Layers,
    text: "LES does not replace within-type chains. The MARSSIM VeriGate chain, the CMII CI chain, the ZTA session chain all continue to operate independently. LES imports their current head as an event — a cross-module timestamp that binds the state of each independent chain into the global spine without merging their internal semantics.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

export default function LifecycleEvidenceSpine() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-14">

        {/* ── Masthead ──────────────────────────────────────────────────────── */}
        <div className="border border-border rounded-xl bg-muted/5 p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 font-mono text-[13px] text-muted-foreground/60 uppercase tracking-widest">
            {[
              ["Doc#",    "GP-LES-001"],
              ["Rev",     "1.0"],
              ["Issued",  "2026-07-15"],
              ["GP #",    "322"],
              ["PCM",     "CCIX"],
              ["Bridges", "CPR · WPR · PBC · CTR · SRR"],
            ].map(([k, v]) => (
              <div key={k}><span className="text-muted-foreground/40">{k}: </span><span className="text-foreground/70">{v}</span></div>
            ))}
          </div>

          <div className="border-t border-border pt-4 space-y-2">
            <div className="flex items-center gap-3">
              <GitMerge className="w-5 h-5 text-primary shrink-0" />
              <h1 className="text-xl font-bold tracking-tight">
                Lifecycle Evidence Spine (LES)
              </h1>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
              A cross-module monotonic hash chain that binds heterogeneous lifecycle events
              from independent project-management modules — calculations, radiation work
              permits, regulatory cost submissions, compliance findings, and field survey
              readings — into a single sequential evidence spine per project. One chain head
              commits the entire project lifecycle across all modules. GP-#322 · PCM-CCIX.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {["NRC / 10 CFR 50", "NUREG-1757 Vol.2", "CMMC L2", "10 CFR 50.82", "NIST 800-53"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-primary/20 bg-primary/5 text-primary/80 px-2 py-0.5 rounded">
                  {r}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* ── Bridge-gap callout ────────────────────────────────────────────── */}
        <div className="border-l-2 border-red-500/40 bg-red-500/5 rounded-r-xl px-5 py-4 space-y-3">
          <p className="text-[13px] font-mono uppercase tracking-widest text-red-400">
            Bridge Gap — The Five-Silo Problem
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            Every major nuclear decommissioning project management platform stores lifecycle
            evidence in module-specific silos: field survey readings in one chain, radiation
            work permits in another log, cost estimates in a separate document system,
            compliance findings in a corrective action database, and calculator results in
            spreadsheets. No existing system cryptographically binds these five evidence
            streams into a single verifiable sequence. A regulator or auditor must manually
            reconcile across five independent sources — none of which proves ordering
            relationships between the others.
          </p>
          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div className="bg-background/50 rounded-lg border border-border p-3 space-y-1">
              <p className="text-[13px] font-mono text-red-400 uppercase tracking-widest">Before LES</p>
              <ul className="text-[13px] text-muted-foreground space-y-1 font-mono leading-relaxed">
                <li>• DCGL calculations live in spreadsheets — no provenance</li>
                <li>• RWPs are paper or siloed logs — backdating is undetectable</li>
                <li>• PSDAR cost revisions have no revision chain</li>
                <li>• Compliance findings can be silently deleted</li>
                <li>• Survey readings have a chain but no cross-module binding</li>
              </ul>
            </div>
            <div className="bg-background/50 rounded-lg border border-primary/20 p-3 space-y-1">
              <p className="text-[13px] font-mono text-primary uppercase tracking-widest">After LES</p>
              <ul className="text-[13px] text-muted-foreground space-y-1 font-mono leading-relaxed">
                <li>• Every calculation is a spine event — CPR bound to inputs + result</li>
                <li>• RWP temporal ordering is cryptographically proved — no backdating</li>
                <li>• Each PSDAR revision commits to its predecessor</li>
                <li>• Findings are append-only — deletion breaks the spine</li>
                <li>• Survey chain head imported into spine — unified evidence package</li>
              </ul>
            </div>
          </div>
        </div>

        {/* ── §1: LES Architecture ──────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§1</span>
            <h2 className="text-base font-bold">LES Architecture — The Cross-Module Spine</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            The spine is a monotonic hash chain where each record's <code className="text-[13px] bg-muted/20 px-1 rounded">spine_head</code> is
            a SHA-256 function of the prior head, the current event type, the within-type chain head
            at time of submission, the event payload hash, the spine sequence number, and the
            server-authoritative timestamp. Because the sequence number is monotonically increasing
            and bound in the hash, no event can be inserted or reordered without recomputing all
            subsequent heads.
          </p>
          <div className="font-mono text-[13px] bg-muted/10 border border-border rounded-xl p-4 space-y-2">
            <p className="text-muted-foreground/50 uppercase tracking-[0.15em] text-[8px] mb-3">Spine construction</p>
            <p className="text-foreground/80">
              <span className="text-cyan-400">spine_head</span>
              <span className="text-muted-foreground"> = </span>
              <span className="text-foreground/60">SHA-256(</span>
            </p>
            <div className="pl-4 space-y-0.5 text-foreground/60">
              <p>  event_type          <span className="text-muted-foreground/40">// CALC | PERMIT | BUDGET | FINDING | SURVEY</span></p>
              <p>  ∥ prev_spine_head  <span className="text-muted-foreground/40">// prior record's head — links the chain</span></p>
              <p>  ∥ event_type_head  <span className="text-muted-foreground/40">// within-type chain head at submission time</span></p>
              <p>  ∥ payload_hash     <span className="text-muted-foreground/40">// SHA-256 of event-specific payload fields</span></p>
              <p>  ∥ spine_seq        <span className="text-muted-foreground/40">// monotonic uint64 — prevents insertion</span></p>
              <p>  ∥ issued_at        <span className="text-muted-foreground/40">// server-authoritative ISO-8601 timestamp</span></p>
            </div>
            <p className="text-foreground/60">)</p>
            <div className="border-t border-border mt-3 pt-3 text-[13px] text-muted-foreground/50 space-y-0.5">
              <p>Genesis record: prev_spine_head = SHA-256("LES_GENESIS" ∥ project_id ∥ created_at)</p>
              <p>Ordering: by spine_seq (monotonic), not by issued_at (which could be spoofed)</p>
              <p>Inspector verification: re-derive spine_head from raw events — compare to distributed head</p>
            </div>
          </div>
        </section>

        {/* ── §2: Event Taxonomy ────────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§2</span>
            <h2 className="text-base font-bold">Event Taxonomy — Five Source Modules</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            Each of the five event types maps to a specific source module in the Guardian Posse QS
            platform. Each has its own payload schema, its own within-type chain, and its own
            sub-invention claim (GP-#323 through GP-#326). All five submit events to the same LES spine.
          </p>
          <div className="space-y-4">
            {EVENT_TYPES.map((et) => {
              const Icon = et.icon;
              return (
                <div key={et.id} className={`border rounded-xl overflow-hidden`}>
                  <div className={`px-4 py-3 border-b border-border flex items-center gap-3 ${et.color} border-current/20`}>
                    <Icon className="w-4 h-4 shrink-0" />
                    <div>
                      <p className="text-xs font-bold font-mono">{et.id} — {et.label} ({et.abbr})</p>
                      <p className="text-[13px] font-mono text-muted-foreground/60 mt-0.5">{et.subinvention} · Source: {et.sourceModule}</p>
                    </div>
                  </div>
                  <div className="px-4 py-3 bg-muted/5 grid sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <p className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/50">Real-World Gap Closed</p>
                      <p className="text-[13px] text-muted-foreground leading-relaxed">{et.realWorldGap}</p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {et.regulations.map(r => (
                          <span key={r} className="text-[8px] font-mono border border-border bg-muted/10 text-muted-foreground/60 px-1.5 py-0.5 rounded">
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <p className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/50">Payload Fields</p>
                      <ul className="space-y-0.5">
                        {et.payloadFields.map((f, i) => (
                          <li key={i} className="text-[13px] font-mono text-muted-foreground/70 flex gap-1.5">
                            <ChevronRight className="w-2.5 h-2.5 shrink-0 mt-0.5 text-muted-foreground/30" />
                            {f}
                          </li>
                        ))}
                      </ul>
                      <div className="border border-border/50 bg-background/30 rounded-lg p-2 mt-1">
                        <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-1">Patent claim</p>
                        <p className="text-[13px] font-mono text-foreground/60 leading-relaxed">{et.claim}</p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── §3: Proof Claims ──────────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§3</span>
            <h2 className="text-base font-bold">Proof Claims — What LES Proves</h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {PROOF_CLAIMS.map((c) => {
              const Icon = c.icon;
              return (
                <div key={c.id} className="border border-border rounded-xl p-4 space-y-2 bg-muted/5">
                  <div className="flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5 text-primary shrink-0" />
                    <div>
                      <span className="text-[13px] font-mono text-primary/70 mr-2">{c.id}</span>
                      <span className="text-xs font-bold">{c.label}</span>
                    </div>
                  </div>
                  <p className="text-[13px] text-muted-foreground leading-relaxed">{c.text}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── §4: Inspector Evidence Package ───────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§4</span>
            <h2 className="text-base font-bold">Inspector Evidence Package — One Hash, All Modules</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            The LES exports a self-verifying evidence bundle — the same pattern as the existing
            MARSSIM FSS bundle (Gap 3) but extended to all five module types. An NRC inspector
            receives the bundle, runs the offline verifier, and in a single cryptographic operation
            confirms that every calculation, permit, cost estimate, compliance finding, and survey
            reading in the project is authentic and unmodified.
          </p>
          <div className="font-mono text-[13px] bg-muted/10 border border-border rounded-xl p-4 space-y-2">
            <p className="text-muted-foreground/50 uppercase tracking-[0.15em] text-[8px] mb-3">LES Evidence Bundle Schema</p>
            <div className="space-y-1 text-foreground/60">
              <p><span className="text-primary/70">projectId</span>: string</p>
              <p><span className="text-primary/70">generatedAt</span>: ISO-8601</p>
              <p><span className="text-primary/70">currentSpineHead</span>: hex-64  <span className="text-muted-foreground/30">// the single verifiable commitment</span></p>
              <p><span className="text-primary/70">spineSeq</span>: uint64  <span className="text-muted-foreground/30">// total event count across all modules</span></p>
              <p><span className="text-primary/70">moduleSummary</span>: {"{"}</p>
              <div className="pl-4">
                <p>CALC: {"{"} count, typeHead {"}"}</p>
                <p>PERMIT: {"{"} count, typeHead {"}"}</p>
                <p>BUDGET: {"{"} count, typeHead {"}"}</p>
                <p>FINDING: {"{"} count, openCount, closedCount, typeHead {"}"}</p>
                <p>SURVEY: {"{"} count, lastBoundarySeq, typeHead {"}"}</p>
              </div>
              <p>{"}"}</p>
              <p><span className="text-primary/70">events</span>: SpineRecord[]  <span className="text-muted-foreground/30">// full ordered event log</span></p>
              <p><span className="text-primary/70">bundleHash</span>: hex-64  <span className="text-muted-foreground/30">// SHA-256(all events sorted by spine_seq)</span></p>
            </div>
          </div>
        </section>

        {/* ── §5: Schema reference ─────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§5</span>
            <h2 className="text-base font-bold">Spine Record Schema</h2>
          </div>
          <IPNotice context="LES spine record architecture and sub-invention payload schemas" />
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">Field</th>
                  <th className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">Type</th>
                  <th className="text-left py-2 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">Description</th>
                </tr>
              </thead>
              <tbody>
                {SPINE_RECORD_FIELDS.map(({ field, type, desc }) => (
                  <tr key={field} className="border-b border-border/40">
                    <td className="py-2 pr-4 text-primary/80 whitespace-nowrap">{field}</td>
                    <td className="py-2 pr-4 text-violet-400/70 whitespace-nowrap">{type}</td>
                    <td className="py-2 text-muted-foreground/70 leading-relaxed">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── §6: Sub-invention map ─────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§6</span>
            <h2 className="text-base font-bold">Sub-Invention Map</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            LES (GP-#322) is the spine architecture. Each event type is a separate sub-invention
            with its own payload schema and novel claims, filed separately and referenced by LES.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {["Patent #", "PCM #", "Abbr", "Name", "Source Module", "Novel Claim"].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["GP-#322", "PCM-CCIX",  "LES", "Lifecycle Evidence Spine",   "Cross-module (all)", "Cross-module monotonic spine — the binding architecture"],
                  ["GP-#323", "PCM-CCX",   "CPR", "Calculator Provenance Receipt","Calculator tools /calc/*","Input + result bound in HMAC — recalculation with modified inputs is detectable"],
                  ["GP-#324", "PCM-CCXI",  "WPR", "Work Permit Receipt Chain",   "RWP /projects/:id/rwp","Temporal ordering proof — SURVEY without prior PERMIT = unauthorized entry"],
                  ["GP-#325", "PCM-CCXII", "PBC", "PSDAR Budget Chain",          "PSDAR/LTP builders","Each revision commits to prior — no estimate can be erased from sequence"],
                  ["GP-#326", "PCM-CCXIII","CTR", "Compliance Trail Receipt",    "Compliance trail","Findings are append-only — closure without verification evidence breaks chain"],
                ].map(([gp, pcm, abbr, name, src, claim]) => (
                  <tr key={gp} className="border-b border-border/40">
                    <td className="py-2 pr-4 text-primary/80 whitespace-nowrap">{gp}</td>
                    <td className="py-2 pr-4 text-violet-400/70 whitespace-nowrap">{pcm}</td>
                    <td className="py-2 pr-4 text-emerald-400/70 font-bold whitespace-nowrap">{abbr}</td>
                    <td className="py-2 pr-4 text-foreground/80 whitespace-nowrap">{name}</td>
                    <td className="py-2 pr-4 text-muted-foreground/60">{src}</td>
                    <td className="py-2 text-muted-foreground/70 leading-relaxed">{claim}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── CTA ───────────────────────────────────────────────────────────── */}
        <div className="border border-primary/20 bg-primary/5 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
              <p className="text-sm font-bold">Procurement &amp; Licensing</p>
            </div>
            <p className="text-[13px] text-muted-foreground leading-relaxed max-w-xl">
              LES and all five sub-inventions (CPR/WPR/PBC/CTR/SRR) are available for DoD, SOCOM,
              NRC-licensed operators, and prime contractors under an executed NDA. Live demonstration
              in Guardian Posse QS including real WebCrypto spine sessions available on request.
            </p>
          </div>
          <a
            href="mailto:kojie@guardianposse.com?subject=LES%20GP-322%20Inquiry&body=Requesting%20briefing%20on%20LES%20(GP-%23322%20%C2%B7%20PCM-CCIX)%20cross-module%20evidence%20spine."
            className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-xs font-mono font-bold hover:bg-primary/90 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            kojie@guardianposse.com
          </a>
        </div>

        {/* ── Legal footnote ────────────────────────────────────────────────── */}
        <p className="text-[13px] font-mono text-muted-foreground/40 leading-relaxed border-t border-border/50 pt-6">
          GP-#322 (LES) · GP-#323 (CPR) · GP-#324 (WPR) · GP-#325 (PBC) · GP-#326 (CTR) are
          patent applications of Guardian Posse, LLC filed under 35 U.S.C. §111 and §119(e).
          All constructions described herein are proprietary. Copying or substantially reproducing
          these claim descriptions without license constitutes patent infringement. Implementation
          details, SDK interfaces, and cryptographic protocol specifics are available only under
          executed NDA to qualified procurement authorities.
          Guardian Posse, LLC — <a href="mailto:kojie@guardianposse.com" className="underline hover:text-primary transition-colors">kojie@guardianposse.com</a>
        </p>

      </div>
    </div>
  );
}
