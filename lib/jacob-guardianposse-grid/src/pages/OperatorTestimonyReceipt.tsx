/**
 * /operator-testimony-receipt
 * Operator Testimony Receipt (OTR) — GP-#286 · PCM-CLXXIII
 *
 * What did the operator SEE at the moment of their decision?
 * The LOAC / ROE / civil-liability accountability chain.
 * Requires VFA (GP-#285) as its foundation.
 */
import { Link } from "wouter";
import { Eye, ShieldCheck, Scale, AlertTriangle, ArrowRight, Lock, User } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

const BINDING = [
  { field: "vfa_frame_hash",    label: "VFA frame hash at decision time",     why: "Cryptographically links what the operator SAW to the verified VR frame anchor. Cannot be backdated — the VFA chain is append-only." },
  { field: "operator_id",       label: "Operator identity (hardware key)",     why: "The headset's hardware security module signs the OTR. Operator identity is bound at the hardware level — not a login, not a badge, a cryptographic key enrolled at equipment issue." },
  { field: "action_descriptor", label: "Action taken + action category",       why: "Structured descriptor: (ROE_FLAG | TARGET_MARK | REPORT_FILE | SEQUENCE_INIT | HOLD). Freeform fields are not allowed — structured vocabulary prevents ambiguity in legal review." },
  { field: "decision_ts",       label: "Decision timestamp (GPS epoch)",       why: "GPS-derived timestamp from the headset's GNSS module — independent of the headset's system clock, which an adversary could manipulate. Same mechanism as OSS (GP-#283)." },
  { field: "prior_otr_head",    label: "Prior OTR chain head",                 why: "Each OTR receipt links to the prior one — the operator's decision log is a CRTA chain, not a list. Inserting, deleting, or reordering decisions would require rewriting every subsequent receipt." },
  { field: "context_srr_head",  label: "Active SRR chain head at decision",    why: "Binds which drone swarm coverage was active when the decision was made. If the SRR was not verified at decision time, the OTR is flagged — the operator acted on unanchored data." },
];

const SCENARIOS = [
  {
    org: "DoD IVAS — Army Ground Forces",
    decision_type: "ROE engagement decision",
    without_otr: "After-action review reconstructs from the soldier's account, radio logs, and video clips. The sequence of events is assembled post-hoc. No single record proves what the soldier's headset displayed at the moment of their decision.",
    with_otr: "The OTR chain is replayed at the AAR. Each decision step has a timestamped, hardware-signed receipt binding the verified VR frame. The board sees exactly what the soldier saw, in sequence, with the chain proving the frames were not fabricated for the review.",
    standard: "UCMJ Art. 92 (ROE violation review) / LOAC investigation requirements",
  },
  {
    org: "CBP Air and Marine — Predator B Operations",
    decision_type: "Vehicle or vessel intercept authorization",
    without_otr: "The operator's intercept call is logged in a text event system. The video that prompted the decision is in a separate evidence store. Connecting the two requires manual reconstruction — challengeable by defense counsel.",
    with_otr: "The OTR at intercept authorization binds: the verified drone frame (via VFA chain), the operator's hardware identity, the action (INTERCEPT_AUTH), and the GPS timestamp. A single receipt proves the decision was made by an identified operator looking at a verified unaltered feed.",
    standard: "FISA / Title 19 enforcement / U.S. v. [defendant] — admissibility of intercept basis",
  },
  {
    org: "SOCOM — Manned-Unmanned Teaming",
    decision_type: "Target nomination or strike authorization",
    without_otr: "Current targeting documentation relies on multiple manual logs, voice recordings, and video clips assembled after the fact. The connection between what an operator saw and what they authorized is inferential, not cryptographic.",
    with_otr: "The OTR provides a machine-verifiable record: this operator, with this hardware key, looking at this verified frame, made this authorization at this GPS timestamp. The chain survives classification and can be produced to SECDEF review without revealing classified mission content — only the receipt hashes travel.",
    standard: "DoD Directive 3000.09 (Autonomous Weapons) / CJCS targeting process documentation",
  },
  {
    org: "Civil aviation — UAS beyond-visual-line-of-sight operations",
    decision_type: "Emergency deviation from flight plan",
    without_otr: "The operator reports the reason for deviation in a post-flight safety report. There is no proof of what the operator's display showed that prompted the deviation. Insurance and FAA investigations are based on testimony.",
    with_otr: "The OTR at the deviation command binds the VFA-anchored display frame. The FAA investigator can verify: this operator, seeing this exact verified feed, made this deviation decision at this time. The action is provable, not reported.",
    standard: "FAA Order 8020.11 (Accident / Incident Reporting) / BVLOS waiver conditions",
  },
];

const PRIOR_ART = [
  { system: "Body cam + incident report", gap: "Connects video evidence to written report via manual process. No cryptographic binding between what was seen and the decision made." },
  { system: "ITSM incident ticketing (ServiceNow, Jira)", gap: "Records decisions and timestamps. Has no access to the video feed that informed the decision and no cryptographic proof of operator identity." },
  { system: "Digital cockpit voice / flight data recorders", gap: "Records audio and flight parameters — not the visual display content the operator was viewing. Covers pilot inputs, not what the pilot saw." },
  { system: "Court-admissible video logs (body cam VeriGate)", gap: "Proves the video was unaltered. Does not bind specific operator decisions to specific frames at specific times." },
];

export default function OperatorTestimonyReceipt() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <VerticalSectorHero
        title="Operator Testimony Receipt"
        accentWord="Testimony"
        subtitle="What the operator saw at the moment of decision — LOAC and ROE accountability sealed before the chain can be challenged"
        sector="Defense & ISR"
        gp="GP-#286"
        pcm="PCM-CLXXIII"
        accent="violet"
        tags={["DoD JAG", "SOCOM", "CBP Air & Marine", "LOAC Review", "ROE Accountability"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            OPERATOR TESTIMONY RECEIPT · GUARDIAN POSSE
          </span>
          <div className="flex items-center gap-4">
            <Link href="/vr-frame-anchor" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VFA →</Link>
            <Link href="/wsv-continuity"  className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">WSV →</Link>
            <Link href="/precision-evidence-protocol" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: DoD JAG / SOCOM / CBP Air & Marine / BVLOS Operators · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Operator Testimony Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            What Did the Operator See When They Made the Call? — The LOAC / ROE Accountability Chain
          </p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-OTR-001</span><span>GP-#286 · PCM-CLXXIII</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
            <span className="text-muted-foreground">REQUIRES: VFA (GP-#285)</span>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">
            The VR Frame Anchor (GP-#285) proves what appeared in the operator's headset. The Operator Testimony Receipt (OTR) closes the final gap: binding the specific verified frame the operator was viewing at the exact moment of a specific decision — ROE, target nomination, intercept authorization, or any other accountable action. The OTR is a hardware-signed, GPS-timestamped, CRTA-chained receipt. It is not a log entry, not a report, not testimony. It is cryptographic proof of what was seen when a call was made.
          </p>
        </div>

        {/* The question */}
        <div className="border-l-2 border-primary/40 pl-6 mb-12">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-2">The accountability question that existing systems cannot answer</div>
          <p className="font-serif text-xl text-foreground leading-relaxed mb-3">
            "At 14:32:07 UTC, the operator authorized the intercept. What exactly did their display show at that moment? Can you prove it?"
          </p>
          <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
            Every existing system answers this with reconstruction — video clips, event logs, and testimony assembled after the fact. OTR answers it with a receipt issued at the moment of the decision, signed by the headset hardware, bound to the verified display frame. The reconstruction problem disappears because the record is contemporaneous.
          </p>
        </div>

        {/* What the OTR binds */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — What the OTR Binds</div>
          <div className="space-y-2">
            {BINDING.map((b, i) => (
              <div key={b.field} className="border border-border/60 rounded p-4 flex gap-4 items-start">
                <div className="w-6 h-6 rounded-full bg-primary/15 flex items-center justify-center text-[8px] font-mono font-bold text-primary shrink-0 mt-0.5">{i+1}</div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[13px] font-mono font-bold text-primary">{b.field}</span>
                    <span className="text-[13px] font-mono text-foreground">{b.label}</span>
                  </div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{b.why}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Prior art gap */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — Why Existing Systems Don't Answer the Question</div>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-2 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/60 bg-primary/5">
              <span>Existing system</span><span>The gap</span>
            </div>
            {PRIOR_ART.map(p => (
              <div key={p.system} className="grid grid-cols-2 px-4 py-3 border-b border-border/40 last:border-0 gap-4 items-start">
                <div className="text-[13px] font-mono font-bold text-foreground">{p.system}</div>
                <div className="text-[13px] font-mono text-red-400/80">{p.gap}</div>
              </div>
            ))}
          </div>
          <div className="border border-primary/30 bg-primary/5 rounded p-4 mt-3">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-1">Prior art delta (35 USC 102/103)</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              OTR is the first construction that contemporaneously binds a verified visual display state to an operator decision via hardware-signed CRTA receipt with GPS timestamping and chained prior-decision linking. No prior art system combines all five binding fields in a single receipt issued at decision time.
            </p>
          </div>
        </div>

        {/* Four use cases */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — Use Cases</div>
          <div className="space-y-2">
            {SCENARIOS.map(s => (
              <div key={s.org} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-border/60 flex items-start justify-between gap-4 bg-background">
                  <div>
                    <div className="text-[13px] font-mono font-bold text-foreground">{s.org}</div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[7px] font-mono border border-primary/40 text-primary px-1.5 py-0.5 rounded">{s.decision_type}</span>
                      <span className="text-[7px] font-mono text-muted-foreground">{s.standard}</span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-border/40">
                  <div className="p-4">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-2">Without OTR</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{s.without_otr}</p>
                  </div>
                  <div className="p-4">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-2">With OTR</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{s.with_otr}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* The chain complete — where OTR sits */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Position in the Full Chain</div>
          <div className="flex flex-wrap gap-1 items-center">
            {[
              { l: "Drone capture", c: "text-emerald-400" },
              { l: "→" },
              { l: "WSV relay", c: "text-emerald-400" },
              { l: "→" },
              { l: "SRR merge", c: "text-emerald-400" },
              { l: "→" },
              { l: "VFA render", c: "text-amber-400" },
              { l: "→" },
              { l: "OTR decision ← YOU ARE HERE", c: "text-primary font-bold" },
              { l: "→" },
              { l: "PEP admission", c: "text-sky-400" },
            ].map((n, i) => (
              <span key={i} className={`text-[13px] font-mono ${n.c ?? "text-muted-foreground"}`}>{n.l}</span>
            ))}
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">
            OTR is the second-to-last link. After OTR, the Precision Evidence Protocol (PEP) provides the legal admissibility framework that carries all preceding receipts into court or a formal review board. Every link from drone capture to OTR is now cryptographically continuous — and independently verifiable by the review board without access to any operational system.
          </p>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">"I saw X when I made the call." Now that's provable.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            OTR deploys as a firmware-level agent on the VFA-enabled headset. It adds no operator workflow — decisions already generate system events; OTR wraps each event in a CRTA receipt automatically. For IVAS platforms, the HMAC signing key is provisioned at equipment issue through the DoD PKI infrastructure.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Integration Brief
            </a>
            <Link href="/vr-frame-anchor"             className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VFA (foundation) →</Link>
            <Link href="/precision-evidence-protocol" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-OTR-001 Rev A · 2026</div>
          <div>GP-#286 (OTR): preparing stage — not yet filed. Requires VFA (GP-#285) as deployed foundation. DoD Directive 3000.09, UCMJ, and LOAC references are for use-case framing only — no affiliation with DoD, SOCOM, or CBP implied or claimed.</div>
        </div>
      </div>
    </div>
  );
}
