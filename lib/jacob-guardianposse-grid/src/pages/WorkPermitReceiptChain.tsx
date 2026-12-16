/**
 * Work Permit Receipt Chain (WPR) — GP-#324 · PCM-CCXI
 *
 * Authorization-before-access temporal proof — applies equally to
 * physical radiation zones (RWP) and data network domains (cross-domain
 * data sharing authorization). The invariant is the same: a SURVEY or
 * DATA_FLOW event without a prior PERMIT event in the LES spine for
 * that domain is structural proof of unauthorized access.
 */

import { IPNotice } from "@/components/IPNotice";
import {
  ShieldCheck, Clock, Lock, AlertTriangle, Network, Database,
  CheckCircle2, ExternalLink, GitMerge, UserCheck, Link2,
  Activity, FileText, ChevronRight, Zap, Eye, Hash,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Domain definitions
// ─────────────────────────────────────────────────────────────────────────────

const DOMAINS = [
  {
    id: "physical",
    label: "Physical Domain",
    sublabel: "Radiation Zone — Radiation Work Permit (RWP)",
    icon: ShieldCheck,
    color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
    accentBorder: "border-l-emerald-500/50",
    permitEvent: {
      label: "PERMIT event — RWP Authorization",
      fields: [
        { field: "permit_id",        desc: "Unique RWP number (e.g. RWP-2026-0042)" },
        { field: "worker_id",        desc: "Worker badge number — identity of authorized person" },
        { field: "zone_id",          desc: "Radiation area designation and classification (e.g. Zone 3A — High Radiation Area)" },
        { field: "work_scope_hash",  desc: "SHA-256 of the approved work description — constraint binding" },
        { field: "auth_start",       desc: "Start of authorized time window" },
        { field: "auth_end",         desc: "End of authorized time window (renewable by new PERMIT event)" },
        { field: "hp_approver_id",   desc: "Health Physics staff badge — the authorizing actor, bound in HMAC" },
        { field: "dose_limit_mrem",  desc: "Authorized dose limit — bounds the work scope cryptographically" },
      ],
    },
    accessEvent: {
      label: "SURVEY event — Physical Presence",
      type: "SURVEY",
      fields: [
        { field: "survey_unit_id",      desc: "MARSSIM survey unit designation" },
        { field: "instrument_serial",   desc: "Radiation instrument S/N" },
        { field: "zone_id",             desc: "Zone where measurement was taken — must match PERMIT zone_id" },
        { field: "measurement_value",   desc: "Count rate / dose rate" },
        { field: "surveyor_id",         desc: "Person in zone — must match PERMIT worker_id" },
      ],
    },
    gap: "Radiation work permits can be backdated after an unauthorized zone entry. With paper logs or siloed digital records, no system can prove whether the RWP was active before the worker entered the zone. NRC violations for unauthorized radiation area entries typically stem from this documentation gap.",
    proofStatement: "A SURVEY event in zone Z with surveyor_id W during T₁–T₂, without a prior PERMIT event in the LES spine for zone_id=Z, worker_id=W, valid during T₁–T₂, is structural proof of unauthorized zone entry.",
    regulations: ["10 CFR 50 App. B Criterion V", "NRC RG 1.33 Rev. 2", "10 CFR 835.502", "NUREG/CR-5569", "10 CFR 20.1601"],
  },
  {
    id: "data",
    label: "Data Domain",
    sublabel: "Cross-Network — Data Access Authorization",
    icon: Network,
    color: "text-violet-400 border-violet-500/30 bg-violet-500/10",
    accentBorder: "border-l-violet-500/50",
    permitEvent: {
      label: "PERMIT event — Data Access Authorization",
      fields: [
        { field: "auth_id",                desc: "Unique authorization identifier for this data sharing agreement" },
        { field: "consuming_system_id",    desc: "Identity of the receiving system/application/endpoint" },
        { field: "source_domain_id",       desc: "Originating network/domain identifier — the data source" },
        { field: "destination_domain_id",  desc: "Receiving network/domain identifier — where data flows to" },
        { field: "data_category_hash",     desc: "SHA-256 of the authorized data categories/classifications — constraint binding" },
        { field: "legal_basis_hash",       desc: "SHA-256 of the legal/regulatory authorization document (MOU, ISA, DUA)" },
        { field: "auth_start / auth_end",  desc: "Authorized time window — data flows outside this window are unauthorized" },
        { field: "data_owner_approver_id", desc: "Identity of data owner who authorized the release — bound in HMAC, non-repudiable" },
      ],
    },
    accessEvent: {
      label: "DATA_FLOW event — Actual Data Transmission",
      type: "DATA_FLOW",
      fields: [
        { field: "flow_id",              desc: "Unique identifier for this data transmission event" },
        { field: "source_domain_id",     desc: "Originating domain — must match PERMIT source_domain_id" },
        { field: "destination_domain_id",desc: "Receiving domain — must match PERMIT destination_domain_id" },
        { field: "data_payload_hash",    desc: "SHA-256 of data being transmitted — integrity binding" },
        { field: "data_category",        desc: "Category of data in this flow — must match authorized categories" },
        { field: "transmitting_system",  desc: "System initiating the flow" },
        { field: "bytes_transferred",    desc: "Size — large deviations from expected volume are an anomaly signal" },
      ],
    },
    gap: "When networks that have never previously shared data begin a new data-sharing arrangement, there is no existing system that cryptographically proves the authorization preceded the first data flow. An investigator looking at historical logs cannot prove whether the authorization agreement was executed before or after the data was actually transmitted — exactly the same backdating vulnerability as a paper RWP.",
    proofStatement: "A DATA_FLOW event from source_domain_id=A to destination_domain_id=B during T₁–T₂, without a prior PERMIT event in the LES spine for source=A, destination=B, data_category matching the flow, valid during T₁–T₂, is structural proof of unauthorized data transmission.",
    regulations: ["NIST SP 800-47 Rev. 1", "NIST SP 800-171 3.1.3", "CMMC AC.L2-3.1.3", "FISMA (44 U.S.C. §3554)", "OMB A-130 §8", "DoDD 8582.01"],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Cross-domain bridge connections
// ─────────────────────────────────────────────────────────────────────────────

const BRIDGES = [
  {
    label: "LES Spine (GP-#322)",
    href: "/lifecycle-evidence-spine",
    desc: "WPR PERMIT events are PERMIT-type events in the LES spine. The spine's monotonic seq guarantees the PERMIT event's position relative to every other lifecycle event — SURVEY, CALC, BUDGET, FINDING. No module event can be inserted before the PERMIT without breaking the spine.",
    icon: GitMerge,
    color: "text-primary",
  },
  {
    label: "SpiderClaw C2 (GP-#138–#143)",
    href: "/zeroclaw",
    desc: "SpiderClaw's ZTA-SR (Zero Trust Architecture session receipt) establishes the cryptographic session before any data flows. WPR PERMIT events bind to the ZTA-SR session head — the authorization chain is anchored to the authenticated session identity, not just a document.",
    icon: Lock,
    color: "text-cyan-400",
  },
  {
    label: "FAM-IT / IT-OT Bridge (GP-#234–#237)",
    href: "/it-ot-bridge",
    desc: "FAM-IT's IAM-CR (Identity/Access Management Receipt) anchors the identity decision that precedes a data access. WPR builds on IAM-CR: the IAM decision is the technical authorization; the WPR PERMIT event is the documented, time-bounded, data-category-scoped authorization that must precede the data flow in the LES spine.",
    icon: Link2,
    color: "text-amber-400",
  },
  {
    label: "FAM-DA / Distributed Arch (GP-#238–#241)",
    href: "/distributed-arch",
    desc: "FAM-DA's SIT-CR and REP-CR cover ongoing site-to-site receipts and replication chain-of-custody. WPR covers the authorization prerequisite for those flows. Together: WPR proves the permission, FAM-DA proves the execution — end-to-end temporal accountability for distributed data movement.",
    icon: Network,
    color: "text-violet-400",
  },
  {
    label: "PCM Family L — ZTA (PCM-ZTA-I–IV)",
    href: "/pcm-cmii",
    desc: "PCM Family L's SPA (Session Policy Anchor) and CVC (Continuous Verification Chain) ensure the policy authorizing access is bound to every session decision. WPR PERMIT events bind to the policy version hash from SPA — a policy change during an active permit is detectable.",
    icon: UserCheck,
    color: "text-emerald-400",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Proof claims
// ─────────────────────────────────────────────────────────────────────────────

const PROOF_CLAIMS = [
  {
    id: "WPR.1",
    label: "Temporal Ordering Invariant",
    text: "The LES spine's monotonic spine_seq guarantees the PERMIT event's position relative to all subsequent ACCESS events in the same spine. An ACCESS event at seq=N can be compared to all PERMIT events at seq<N for the same domain — the comparison is cryptographically enforced, not a database query that can be modified retroactively.",
  },
  {
    id: "WPR.2",
    label: "Authorizer Non-Repudiation",
    text: "The authorizing actor's identity (hp_approver_id / data_owner_approver_id) is bound in the PERMIT event's HMAC material. No actor can deny having authorized a permit whose spine_head they are on record as holding. The spine_head itself is the receipt — possession of the head is the signature.",
  },
  {
    id: "WPR.3",
    label: "Constraint Binding",
    text: "The work scope (physical domain) or data category hash (data domain) is bound in the PERMIT event payload hash. Reinterpreting the permit post-hoc as covering activities it didn't authorize requires changing the payload_hash — which changes the spine_head — which breaks all subsequent spine events. The permit's scope is immutable after commitment.",
  },
  {
    id: "WPR.4",
    label: "Cross-Domain Universality",
    text: "The WPR invariant is a mathematical property of the LES spine, not a domain-specific protocol. Applying it to data networks rather than radiation zones requires only mapping the domain identifiers and access event types — the temporal ordering proof is identical. This cross-domain universality is itself a novel claim: a single cryptographic construct proves authorization in both physical and digital access control.",
  },
  {
    id: "WPR.5",
    label: "Time-Window Expiry Detection",
    text: "Each PERMIT event binds auth_start and auth_end. An ACCESS event outside the authorized window is detectable without any active enforcement system — a passive verifier with only the LES event log can identify time-window violations by comparing ACCESS event timestamps against PERMIT validity windows. This enables post-hoc forensic detection with the same evidence used for real-time enforcement.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

export default function WorkPermitReceiptChain() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-14">

        {/* ── Masthead ──────────────────────────────────────────────────────── */}
        <div className="border border-border rounded-xl bg-muted/5 p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 font-mono text-[13px] text-muted-foreground/60 uppercase tracking-widest">
            {[
              ["Doc#",    "GP-WPR-001"],
              ["Rev",     "1.0"],
              ["Issued",  "2026-07-15"],
              ["GP #",    "324"],
              ["PCM",     "CCXI"],
              ["Bridges", "LES · SpiderClaw · FAM-IT · FAM-DA · PCM-ZTA"],
            ].map(([k, v]) => (
              <div key={k}><span className="text-muted-foreground/40">{k}: </span><span className="text-foreground/70">{v}</span></div>
            ))}
          </div>

          <div className="border-t border-border pt-4 space-y-2">
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-primary shrink-0" />
              <h1 className="text-xl font-bold tracking-tight">
                Work Permit Receipt Chain (WPR)
              </h1>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
              A cryptographic temporal ordering proof that authorization preceded access —
              applicable equally to physical radiation zone entry (Radiation Work Permit) and
              network data domain access (cross-network data sharing authorization).
              A single mathematical construct proves authorization in both domains.
              GP-#324 · PCM-CCXI · LES sub-invention.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {["NRC 10 CFR 835", "10 CFR 50 App. B", "NIST SP 800-47", "CMMC AC.L2-3.1.3", "FISMA 44 U.S.C. §3554"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-primary/20 bg-primary/5 text-primary/80 px-2 py-0.5 rounded">
                  {r}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* ── Bridge gap callout ────────────────────────────────────────────── */}
        <div className="border-l-2 border-red-500/40 bg-red-500/5 rounded-r-xl px-5 py-4 space-y-3">
          <p className="text-[13px] font-mono uppercase tracking-widest text-red-400">
            Bridge Gap — The Backdating Problem Exists in Both Domains
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            In any access-controlled domain — whether a radiation zone or a network data endpoint
            — the authorization document can be created after the access event and backdated to
            appear legitimate. No existing nuclear project management or network access control
            system cryptographically proves the authorization preceded the access. Investigations
            that find a backdated permit or an improperly attributed access authorization have no
            forensic tool to refute the claim "the authorization was in place, it just wasn't filed
            yet." WPR closes this gap with an invariant that is tamper-evident by construction.
          </p>
          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div className="bg-background/50 rounded-lg border border-border p-3 space-y-1">
              <p className="text-[13px] font-mono text-red-400 uppercase tracking-widest">The gap — both domains</p>
              <ul className="text-[13px] text-muted-foreground space-y-1 font-mono leading-relaxed">
                <li>• Physical: RWP created after unauthorized zone entry, backdated</li>
                <li>• Physical: RWP scope modified post-entry to cover additional work</li>
                <li>• Data: ISA/MOU signed after first data flow begins</li>
                <li>• Data: Authorization document scope expanded post-hoc</li>
                <li>• Both: Time-window violation undetectable without chain</li>
              </ul>
            </div>
            <div className="bg-background/50 rounded-lg border border-primary/20 p-3 space-y-1">
              <p className="text-[13px] font-mono text-primary uppercase tracking-widest">WPR solution — both domains</p>
              <ul className="text-[13px] text-muted-foreground space-y-1 font-mono leading-relaxed">
                <li>• PERMIT event spine_seq precedes ACCESS event spine_seq — immutable</li>
                <li>• work_scope / data_category bound in PERMIT payload_hash — unmodifiable</li>
                <li>• auth_end expiry detectable in passive verifier — no real-time enforcement needed</li>
                <li>• Authorizer identity in HMAC — non-repudiable</li>
                <li>• LES spine ordering is cross-module — PERMIT is ordered against all lifecycle events</li>
              </ul>
            </div>
          </div>
        </div>

        {/* ── §1: The Authorization-Before-Access Invariant ─────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§1</span>
            <h2 className="text-base font-bold">The Authorization-Before-Access Invariant</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            Every controlled-access system has a stated requirement that authorization precede access.
            WPR makes this requirement a cryptographic invariant, not a policy statement. The
            invariant derives from the LES spine's monotonic sequence number:
          </p>
          <div className="font-mono text-[13px] bg-muted/10 border border-border rounded-xl p-4 space-y-3">
            <p className="text-muted-foreground/50 uppercase tracking-[0.15em] text-[8px] mb-2">WPR Invariant</p>
            <div className="bg-black/20 rounded-lg p-3 space-y-1">
              <p className="text-foreground/70">
                <span className="text-emerald-400">∀</span> ACCESS_EVENT(domain_id=D, actor_id=W, time=T):
              </p>
              <p className="text-foreground/70 pl-4">
                <span className="text-primary/70">∃</span> PERMIT_EVENT(domain_id=D, actor_id=W) <span className="text-amber-400">in LES spine</span>
              </p>
              <p className="text-foreground/70 pl-4">
                <span className="text-primary/70">such that</span>:
              </p>
              <p className="text-foreground/70 pl-8">
                PERMIT.spine_seq <span className="text-cyan-400">&lt;</span> ACCESS.spine_seq
              </p>
              <p className="text-foreground/70 pl-8">
                <span className="text-cyan-400">∧</span> PERMIT.auth_start ≤ T ≤ PERMIT.auth_end
              </p>
              <p className="text-foreground/70 pl-8">
                <span className="text-cyan-400">∧</span> ACCESS.domain_id <span className="text-cyan-400">∈</span> PERMIT.authorized_domains
              </p>
            </div>
            <p className="text-[13px] text-muted-foreground/50 leading-relaxed">
              If no such PERMIT_EVENT exists, the ACCESS_EVENT is unauthorized by construction —
              provable from the LES event log alone, without any external authority.
            </p>
          </div>
          <div className="bg-muted/5 border border-border rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <p className="text-xs font-bold">Why spine_seq and not timestamp?</p>
            </div>
            <p className="text-[13px] text-muted-foreground leading-relaxed">
              Timestamps can be spoofed — a system clock can be set backward to make an access
              event appear to have occurred before its actual time. The LES spine_seq is
              monotonically increasing under a server-authoritative counter that cannot be
              decremented. An access at spine_seq=51 is provably after a permit at spine_seq=47
              regardless of what the timestamps say. Timestamp manipulation does not change the
              spine_seq ordering.
            </p>
          </div>
        </section>

        {/* ── §2: Dual-domain application ───────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§2</span>
            <h2 className="text-base font-bold">Two Domains — One Invariant</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            WPR applies the same temporal ordering proof to two distinct access control domains.
            The payload schemas differ; the invariant and the cryptographic construction are identical.
          </p>
          <div className="space-y-6">
            {DOMAINS.map((domain) => {
              const Icon = domain.icon;
              return (
                <div key={domain.id} className={`border border-border rounded-xl overflow-hidden border-l-4 ${domain.accentBorder}`}>
                  {/* Domain header */}
                  <div className={`px-5 py-3 flex items-center gap-3 ${domain.color} border-b border-border/50`}>
                    <Icon className="w-4 h-4 shrink-0" />
                    <div>
                      <p className="text-xs font-bold font-mono">{domain.label}</p>
                      <p className="text-[13px] font-mono text-muted-foreground/60">{domain.sublabel}</p>
                    </div>
                  </div>

                  <div className="px-5 py-4 space-y-4 bg-muted/3">
                    {/* Gap */}
                    <div className="bg-red-500/5 border border-red-500/20 rounded-lg px-4 py-3">
                      <p className="text-[13px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Gap closed by WPR</p>
                      <p className="text-[13px] text-muted-foreground leading-relaxed">{domain.gap}</p>
                    </div>

                    {/* Proof statement */}
                    <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg px-4 py-3">
                      <p className="text-[13px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">Proof statement</p>
                      <p className="text-[13px] text-foreground/70 leading-relaxed font-mono">{domain.proofStatement}</p>
                    </div>

                    {/* Schema pair */}
                    <div className="grid sm:grid-cols-2 gap-3">
                      {[domain.permitEvent, domain.accessEvent].map((evt) => (
                        <div key={evt.label} className="border border-border rounded-lg p-3 space-y-2">
                          <p className="text-[13px] font-mono font-bold text-foreground/80">{evt.label}</p>
                          <ul className="space-y-1">
                            {evt.fields.map((f) => (
                              <li key={f.field} className="flex gap-2 text-[13px] font-mono">
                                <ChevronRight className="w-2.5 h-2.5 text-muted-foreground/30 shrink-0 mt-0.5" />
                                <span>
                                  <span className="text-primary/70">{f.field}</span>
                                  <span className="text-muted-foreground/60"> — {f.desc}</span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>

                    {/* Regulations */}
                    <div className="flex flex-wrap gap-1.5">
                      {domain.regulations.map(r => (
                        <span key={r} className="text-[8px] font-mono border border-border bg-muted/10 text-muted-foreground/60 px-1.5 py-0.5 rounded">
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── §3: Proof claims ──────────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§3</span>
            <h2 className="text-base font-bold">Proof Claims</h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {PROOF_CLAIMS.map((c) => (
              <div key={c.id} className="border border-border rounded-xl p-4 space-y-2 bg-muted/5">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-mono text-primary/70">{c.id}</span>
                  <span className="text-xs font-bold">{c.label}</span>
                </div>
                <p className="text-[13px] text-muted-foreground leading-relaxed">{c.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── §4: Cross-domain bridge inventory ─────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§4</span>
            <h2 className="text-base font-bold">Cross-Domain Chain Bridges</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            WPR does not stand alone. It bridges into the existing Guardian Posse chain family —
            each bridge strengthens end-to-end accountability across the full cyber-to-data-integrity stack.
          </p>
          <div className="space-y-3">
            {BRIDGES.map((b) => {
              const Icon = b.icon;
              return (
                <div key={b.label} className="border border-border rounded-xl p-4 flex items-start gap-4 bg-muted/5 hover:bg-muted/8 transition-colors">
                  <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${b.color}`} />
                  <div className="space-y-1">
                    <a
                      href={b.href}
                      className={`text-xs font-bold font-mono hover:underline ${b.color}`}
                    >
                      {b.label}
                    </a>
                    <p className="text-[13px] text-muted-foreground leading-relaxed">{b.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── §5: Spine record schema ────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§5</span>
            <h2 className="text-base font-bold">PERMIT Event — Spine Record Extension</h2>
          </div>
          <IPNotice context="WPR PERMIT event payload schema and cross-domain data access authorization architecture" />
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {["Field", "Type", "Physical (RWP)", "Data Domain", "Bound in HMAC"].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["event_type",     "enum",     "PERMIT",              "PERMIT",                       "✓"],
                  ["permit_id",      "string",   "RWP number",          "Authorization ID",             "✓"],
                  ["actor_id",       "string",   "Worker badge",        "Consuming system ID",          "✓"],
                  ["domain_id",      "string",   "Zone ID",             "Source→Dest domain pair",      "✓"],
                  ["scope_hash",     "hex-64",   "Work scope SHA-256",  "Data category SHA-256",        "✓"],
                  ["basis_hash",     "hex-64",   "—",                   "Legal basis doc SHA-256",      "✓"],
                  ["auth_start",     "ISO-8601", "RWP start time",      "Authorization start",          "✓"],
                  ["auth_end",       "ISO-8601", "RWP end time",        "Authorization end",            "✓"],
                  ["approver_id",    "string",   "HP approver badge",   "Data owner approver",          "✓"],
                  ["limit_param",    "string",   "Dose limit (mrem)",   "Max data volume / categories", "✓"],
                  ["spine_seq",      "uint64",   "Monotonic position",  "Monotonic position",           "✓ (in spine_head)"],
                  ["spine_head",     "hex-64",   "Chain head after",    "Chain head after",             "derived"],
                ].map(([field, type, phys, data, hmac]) => (
                  <tr key={field} className="border-b border-border/40">
                    <td className="py-2 pr-4 text-primary/80 whitespace-nowrap">{field}</td>
                    <td className="py-2 pr-4 text-violet-400/70">{type}</td>
                    <td className="py-2 pr-4 text-emerald-400/70">{phys}</td>
                    <td className="py-2 pr-4 text-violet-400/70">{data}</td>
                    <td className="py-2 text-amber-400/70">{hmac}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── §6: Platform gap map ──────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§6</span>
            <h2 className="text-base font-bold">End-to-End Coverage Map — Distributed Network Data Sharing</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            Coverage of the "connecting networks for first-time data sharing" scenario
            across the full Guardian Posse chain family. WPR fills the authorization layer.
            Three adjacent gaps are addressed by companion inventions.
          </p>
          <div className="space-y-1.5">
            {[
              { status: "full", layer: "Zero Trust session establishment",      coverage: "SpiderClaw GP-#138–#143 (C2P-CR/ZCR-SR/TIA-CR/RoE-BR/ZTA-SR/GPC-CR)" },
              { status: "full", layer: "Identity binding to hardware",          coverage: "PCM Family L — IAB (PCM-ZTA-IV): OIDC + PUF non-extractable identity" },
              { status: "full", layer: "IT/OT network boundary controls",       coverage: "FAM-IT GP-#234–#237 (DMZ-CR/IAM-CR/DXF-CR/RAS-CR)" },
              { status: "full", layer: "Ongoing distributed sync receipts",     coverage: "FAM-DA GP-#238–#241 (WAN-CR/SIT-CR/REP-CR/SYN-CR)" },
              { status: "full", layer: "Data at-rest tamper evidence",          coverage: "VeriGate CRTA chain — image/video/document anchor" },
              { status: "full", layer: "Authorization-before-access proof",     coverage: "WPR GP-#324/PCM-CCXI — this invention, physical + data domains" },
              { status: "full", layer: "Cross-module project evidence spine",   coverage: "LES GP-#322/PCM-CCIX — CALC/PERMIT/BUDGET/FINDING/SURVEY unified" },
              { status: "gap",  layer: "Inaugural cross-domain data release authorization", coverage: "DRAR GP-#327 — first-time data sharing authorization receipt with legal basis binding" },
              { status: "gap",  layer: "End-to-end data lineage across site boundaries",    coverage: "CLI GP-#328 — source authorization → transit → destination delivery proof" },
              { status: "gap",  layer: "Cross-spine binding between two LES instances",     coverage: "CSNR GP-#329 — mutual spine commitment when two sites exchange data" },
            ].map(({ status, layer, coverage }) => (
              <div key={layer} className={`flex items-start gap-3 px-4 py-3 rounded-lg border ${
                status === "full"
                  ? "border-emerald-500/20 bg-emerald-500/5"
                  : "border-amber-500/20 bg-amber-500/5"
              }`}>
                {status === "full"
                  ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  : <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                }
                <div>
                  <p className={`text-[13px] font-mono font-bold ${status === "full" ? "text-emerald-300" : "text-amber-300"}`}>
                    {layer}
                  </p>
                  <p className="text-[13px] font-mono text-muted-foreground/60 mt-0.5">{coverage}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl px-5 py-4 space-y-2">
            <p className="text-[13px] font-mono font-bold text-amber-400">Three adjacent inventions close the remaining gaps</p>
            <p className="text-[13px] text-muted-foreground/70 leading-relaxed">
              DRAR (inaugural authorization receipt), CLI (cross-site lineage imprint), and CSNR
              (cross-spine normalization) are the three inventions needed to make the distributed
              data-sharing scenario fully coherent from cybersecurity through data integrity.
              Each builds directly on WPR (authorization chain) and LES (spine architecture) —
              they are not independent inventions but extensions of the same construction.
            </p>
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
              WPR is available for DoD, SOCOM, NRC-licensed operators, and prime contractors under
              an executed NDA. Both physical and data domain implementations are demonstrated live
              in Guardian Posse QS. DRAR/CLI/CSNR available for briefing to qualified authorities.
            </p>
          </div>
          <a
            href="mailto:kojie@guardianposse.com?subject=WPR%20GP-324%20Inquiry&body=Requesting%20briefing%20on%20WPR%20(GP-%23324%20%C2%B7%20PCM-CCXI)%20and%20distributed%20network%20data-sharing%20chain."
            className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-xs font-mono font-bold hover:bg-primary/90 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            kojie@guardianposse.com
          </a>
        </div>

        {/* ── Legal footnote ────────────────────────────────────────────────── */}
        <p className="text-[13px] font-mono text-muted-foreground/40 leading-relaxed border-t border-border/50 pt-6">
          GP-#324 (WPR) is a patent application of Guardian Posse, LLC filed under 35 U.S.C. §111
          and §119(e). Companion inventions GP-#327 (DRAR), GP-#328 (CLI), and GP-#329 (CSNR) are
          in preparation. All constructions described herein are proprietary. Copying or substantially
          reproducing these claim descriptions without license constitutes patent infringement.
          Guardian Posse, LLC — <a href="mailto:kojie@guardianposse.com" className="underline hover:text-primary transition-colors">kojie@guardianposse.com</a>
        </p>

      </div>
    </div>
  );
}
