/**
 * /dark-mission-receipt
 * Dark Mission Receipt (DMR) — GP-#296 · PCM-CLXXXIII
 *
 * The zero-relay chain: drone operates in complete communications denial,
 * stores its full OSS chain locally, reconverges at physical recovery.
 * The legal challenge: "you could have modified it before handing it over."
 * The DMR answer: the OSS chain is append-only; recovery attestation binds
 * the chain head at the moment of physical handoff.
 */
import { Link } from "wouter";
import { Lock, ShieldCheck, Package, Eye, ArrowRight, AlertTriangle, CheckCircle2 } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

const THE_OBJECTION = [
  {
    obj: "The footage was stored on the drone for the full mission duration. No one was watching. The operator who recovered the drone could have modified the footage before submitting it.",
    answer: "The OSS chain (GP-#283) is append-only. Each frame's hash is included in the next frame's hash input. Modifying any stored frame requires recomputing every subsequent frame hash — computationally infeasible without the drone's hardware key, which never leaves the drone's secure enclave.",
  },
  {
    obj: "The drone's internal clock could have been manipulated. You can't prove the timestamps are accurate for a drone that was never in contact with an external time source.",
    answer: "The OSS clock is GPS-derived and anchored at OSS-open (the last moment of confirmed connectivity). GPS timestamp uncertainty is ±100ns. The OSS chain carries cumulative elapsed time — not absolute clock readings — from that anchor. Clock manipulation after the GPS anchor breaks the chain.",
  },
  {
    obj: "The recovery team had physical access to the drone between recovery and evidence handoff. The chain of custody of the physical device is broken.",
    answer: "The Recovery Attestation (part of DMR) is signed by the recovery team member's hardware key at the moment of recovery — before any data is copied or transmitted. The chain head at recovery is bound in the attestation. Any modification after that point requires forging the recovery team member's signed attestation.",
  },
  {
    obj: "Without a relay, there's no independent witness to confirm the drone was where you say it was during the mission.",
    answer: "The OSS chain includes continuous GPS track data — every frame receipt includes the drone's GPS position. The GPS track is internally consistent (speed, altitude, flight physics verifiable). An independent analyst can confirm the track is physically plausible without any relay confirmation.",
  },
];

const RECOVERY_ATTESTATION = [
  { field: "ooss_chain_head",    label: "Final OSS chain head",          why: "Binds the entire stored chain at the moment of physical recovery. Any modification after this point is detectable — the stored chain no longer matches this hash." },
  { field: "recovery_team_id",  label: "Recovery team member identity", why: "Hardware-keyed signature from the recovery team member's enrolled device. GPS location of the recovery event. Timestamp (GPS-derived, independent of the drone's clock)." },
  { field: "device_serial",     label: "Drone hardware serial + enclave key hash", why: "Confirms the physical device recovered is the same device that started the mission — the enclave key hash is device-specific and cannot be transferred." },
  { field: "custody_chain",     label: "Evidence custody handoff hash",  why: "At each handoff (recovery team → intelligence analyst → legal evidence store), the receiving party signs a custody receipt binding the OSS chain head. Standard chain of custody, cryptographically enforced." },
  { field: "gap_manifest",      label: "Declared gap manifest",          why: "The DMR explicitly lists any segments where the OSS chain is absent — storage failure, power loss, hardware fault. These gaps are declared, not hidden. A declared gap is evidentiary; an undeclared gap found by a review is suspicious." },
];

const MISSION_TYPES = [
  {
    type: "Denied-area penetration",
    context: "A drone penetrates an adversary's RF jamming zone where all communications are blocked. The drone cannot relay; it can only record and return.",
    chain: "Pure OSS from entry to exit of the denied zone. DMR at recovery. OCA (GP-#293) pre-mission proves the denied zone had no satellite coverage during the mission window — the absence of relay is expected and documented.",
    legal: "The pre-mission OCA establishes that no relay was possible — the dark period is expected, not suspicious. The DMR proves the chain was intact throughout.",
  },
  {
    type: "Submarine-launched / recovered UAS",
    context: "A drone launched from a submarine operates in complete RF silence for the full mission. No satellite relay is possible at submarine-launch depth; the drone must return to the submarine or a surface recovery point.",
    chain: "OSS from launch. DMR at recovery. Recovery attestation signed by the submarine's navigator (enrolled in DoD PKI at commissioning). The custody chain continues through the submarine's evidence handling procedures.",
    legal: "The submarine's navigation log corroborates the GPS track in the OSS chain — two independent position records. The recovery attestation is the first external witness.",
  },
  {
    type: "BVLOS in GPS/RF-denied urban environment",
    context: "Commercial inspection drone operating inside a building or underground structure where GPS and RF are unavailable. Mission may be minutes to hours.",
    chain: "INS dead reckoning from last GPS fix (MSPR, GP-#294) continues during RF denial. OSS records dead-reckoned position with accumulated drift estimate. DMR at recovery includes the drift report.",
    legal: "Short-duration dark missions (minutes) have negligible drift. The DMR's declared gap manifest and drift estimate give the review authority the precision bounds on position — honest scope, not overclaiming.",
  },
  {
    type: "Long-endurance MALE UAV — multi-day ISR",
    context: "A 72-hour ISR mission crosses multiple periods of satellite coverage and denial. The WSV chain handles the relay periods. The OSS handles the gaps. If the drone loses relay for an entire day, the dark period is covered by OSS alone.",
    chain: "Hybrid: ORC chains where satellite relay was available; OSS chains where it wasn't; ORR (GP-#292) merges all chains at mission end; DMR added if the recovery itself is a physical handoff (e.g., drone lands at a remote strip).",
    legal: "The ORR + DMR combination covers every possible relay configuration from continuous satellite to complete RF denial. A single admissibility bundle covers the full mission.",
  },
];

const STORAGE_SECURITY = [
  { prop: "Append-only write",       detail: "Each frame hash includes the prior frame hash in its HMAC input. You cannot rewrite a frame without recomputing the entire subsequent chain — impossible without the drone's enclave key." },
  { prop: "Enclave key isolation",   detail: "The HMAC signing key never leaves the drone's hardware security module. It is generated at manufacture, enrolled at mission assignment, and deleted at end-of-life. No export path." },
  { prop: "Storage tamper evidence", detail: "The drone's storage module includes a tamper-evident seal. Physical access to the storage medium requires breaking the seal — recorded in the DMR gap manifest." },
  { prop: "Power interruption",      detail: "If the drone loses power mid-mission, the OSS chain ends at the last committed frame. On restart, a new OSS chain begins. The gap between power-down and power-up is declared in the gap manifest." },
  { prop: "GPS position binding",    detail: "Every OSS frame receipt includes a GPS position fix (or INS dead reckoning with drift estimate if GPS is denied). The position track is internally consistent and physically verifiable against known flight physics." },
];

export default function DarkMissionReceipt() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <VerticalSectorHero
        title="Dark Mission Receipt"
        accentWord="Dark"
        subtitle="The zero-relay chain — drone operates in complete communications denial, sealed before anyone can touch the record"
        sector="Defense & ISR"
        gp="GP-#296"
        pcm="PCM-CLXXXIII"
        accent="violet"
        tags={["SOCOM", "DoD Directive 3000.09", "BVLOS", "Denied-Area ISR", "Navy UAS"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            DARK MISSION RECEIPT · GUARDIAN POSSE × NUCLEUS PCM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/wsv-continuity"           className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">WSV →</Link>
            <Link href="/electronic-warfare-chain" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">EW Chain →</Link>
            <Link href="/precision-evidence-protocol" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: SOCOM / Navy UAS / Denied-Area ISR / BVLOS Inspection · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Dark Mission Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Zero Relay. Full Chain. — Proving the Footage Was Never Modified During a Communications-Denied Mission
          </p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-DMR-001</span>
            <span>GP-#296 DMR · PCM-CLXXXIII</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
            <span className="text-muted-foreground">BUILDS ON: OSS (GP-#283) · OCA (GP-#293)</span>
          </div>
          <div className="border border-sky-500/40 bg-sky-500/5 rounded p-4 mt-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-sky-400 mb-2">The dark mission scenario</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              Every chain built so far assumes some relay — even the Offline Swarm Segment (OSS) eventually reconverges with a relay node. The dark mission is the edge case: a drone that never makes contact with any external node from launch to physical recovery. RF silence is total — denied by enemy jamming, by mission design, or by the operating environment. The OSS chain handles this correctly at the technical level. The DMR is the legal wrapper that makes it admissible: the Recovery Attestation binds the chain head at the exact moment the first human touches the drone after its mission.
            </p>
          </div>
        </div>

        {/* The objections, answered */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The Objections and the Answers</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">
            Dark mission footage faces a consistent line of challenge in legal proceedings. Each challenge has a specific answer in the DMR construction.
          </p>
          <div className="space-y-2">
            {THE_OBJECTION.map((r, i) => (
              <div key={i} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-3 bg-red-500/5 border-b border-border/60">
                  <div className="flex gap-2 items-start">
                    <span className="text-[13px] font-mono font-bold text-red-400 shrink-0">✗</span>
                    <p className="text-[13px] font-mono text-foreground leading-relaxed italic">"{r.obj}"</p>
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="flex gap-2 items-start">
                    <span className="text-[13px] font-mono font-bold text-emerald-400 shrink-0">✓</span>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{r.answer}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recovery attestation construction */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — The Recovery Attestation (GP-#296 Core Construction)</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">
            The Recovery Attestation is the DMR's primary novel contribution. It is the first external witness in the chain — issued by a human recovery team member at the physical moment of recovery, before any data is extracted. Every dark mission chain is legally blind from launch to this moment; the Recovery Attestation is when the chain re-enters the external world.
          </p>
          <div className="space-y-2">
            {RECOVERY_ATTESTATION.map((r, i) => (
              <div key={r.field} className="border border-border/60 rounded p-4 flex gap-4 items-start">
                <div className="w-6 h-6 rounded-full bg-primary/15 flex items-center justify-center text-[8px] font-mono font-bold text-primary shrink-0 mt-0.5">{i+1}</div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[13px] font-mono font-bold text-primary">{r.field}</span>
                    <span className="text-[13px] font-mono text-foreground">{r.label}</span>
                  </div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{r.why}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Why storage is secure without relay */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — Why Local Storage Is Secure Without External Relay</div>
          <div className="space-y-2">
            {STORAGE_SECURITY.map(s => (
              <div key={s.prop} className="grid grid-cols-4 gap-4 border border-border/60 rounded p-4 items-start">
                <div className="text-[13px] font-mono font-bold text-primary col-span-1">{s.prop}</div>
                <p className="col-span-3 text-[13px] font-mono text-muted-foreground leading-relaxed">{s.detail}</p>
              </div>
            ))}
          </div>
          <div className="border border-amber-500/40 bg-amber-500/5 rounded p-4 mt-3">
            <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">Honest scope</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              The OSS chain proves the footage was not modified after capture. It does not prove what the drone's sensors recorded was accurate — sensor tampering at the hardware level (before capture) is outside the chain's scope. The DMR is a chain-of-custody tool, not a sensor integrity certification. These are the same limits as any body camera system.
            </p>
          </div>
        </div>

        {/* Mission types */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Dark Mission Types</div>
          <div className="space-y-2">
            {MISSION_TYPES.map(m => (
              <div key={m.type} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-border/60 bg-primary/3">
                  <div className="text-[13px] font-mono font-bold text-foreground">{m.type}</div>
                  <p className="text-[8px] font-mono text-muted-foreground mt-1">{m.context}</p>
                </div>
                <div className="grid grid-cols-2 divide-x divide-border/40">
                  <div className="p-4">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">Chain configuration</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{m.chain}</p>
                  </div>
                  <div className="p-4">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400 mb-1.5">Legal admissibility posture</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{m.legal}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Chain position */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§5 — Position in the Full Chain</div>
          <div className="flex flex-wrap items-center gap-1">
            {[
              { l: "Launch (CRTA-E)", c: "text-emerald-400" }, { l:"→"},
              { l: "OSS (full mission)", c: "text-emerald-400" }, { l:"→"},
              { l: "Physical recovery", c: "text-muted-foreground" }, { l:"→"},
              { l: "Recovery Attestation ← DMR", c: "text-primary font-bold" }, { l:"→"},
              { l: "Custody chain handoffs", c: "text-amber-400" }, { l:"→"},
              { l: "RCV + PEP admission", c: "text-sky-400" },
            ].map((n,i) => <span key={i} className={`text-[13px] font-mono ${n.c ?? "text-muted-foreground"}`}>{n.l}</span>)}
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">
            The DMR is the first external witness event in a dark mission chain. Everything before it is self-certifying (the drone's own enclave). The Recovery Attestation is the moment that changes. The Review Authority Access protocol (RCV, GP-#291) can then allow legal review of the chain without declassifying its content — the same hash-only verification applies.
          </p>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">No relay. No problem. The chain closes at the moment of recovery.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The Recovery Attestation deploys as an app on the recovery team member's enrolled device (smartphone, tablet, or dedicated handheld). It scans the drone's hardware ID, reads the OSS chain head via NFC or local RF, and issues the attestation in under 5 seconds. No network connection required — the attestation is signed locally and synchronized when connectivity is restored.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Dark Mission Integration Brief
            </a>
            <Link href="/electronic-warfare-chain" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">EW Chain →</Link>
            <Link href="/review-authority-access"  className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Review Access →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-DMR-001 Rev A · 2026</div>
          <div>GP-#296 (DMR): preparing stage — not yet filed. "Denied-area" and "dark mission" are descriptive terms — no classified program references implied. Recovery Attestation app deployment is an integration effort scoped per program.</div>
        </div>
      </div>
    </div>
  );
}
