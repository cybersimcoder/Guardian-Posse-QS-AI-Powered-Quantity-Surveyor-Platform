/**
 * /tamper-evidence-receipt
 * Tamper Evidence Receipt (TER) — GP-#304 · PCM-CXCI
 *
 * Adversary capture or coerced access — the drone is physically taken
 * by a hostile party who attempts to extract or modify the footage.
 * The enclave detects unauthorized physical access and seals the chain
 * with a TAMPER-DETECTED flag before destroying its key material.
 * The sealed chain remains admissible: it proves everything up to
 * the moment of capture, and proves the capture happened.
 */
import { Link } from "wouter";
import { ShieldOff, ShieldCheck, Zap, Cpu, Lock, AlertTriangle, CheckCircle2, ArrowRight } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

const TAMPER_SIGNALS = [
  { signal: "Voltage spike on storage bus", detail: "An adversary connecting hardware to the drone's storage interface causes a detectable voltage event. The enclave monitors power rails to the NAND flash and NVMe — any out-of-spec event outside a normal read/write cycle triggers detection.", trigger_time: "< 1ms", adversary_goal: "Direct storage dump without booting the drone's OS" },
  { signal: "Enclave boundary breach", detail: "Physical penetration of the secure enclave perimeter (drill, laser, FIB) causes the enclave's tamper mesh to open-circuit. The enclave interprets an open mesh as a tamper event and immediately enters key destruction mode.", trigger_time: "Immediate (mesh is a continuous circuit)", adversary_goal: "Die-level key extraction under SEM/FIB" },
  { signal: "Abnormal accelerometer shock", detail: "A drop, impact, or forced enclosure opening beyond the drone's normal flight envelope (calibrated per airframe type) triggers detection. The threshold is set above normal landing shock but below the force of any tool-based enclosure breach.", trigger_time: "< 5ms", adversary_goal: "Physical enclosure opening to access storage or enclave hardware" },
  { signal: "Thermal anomaly", detail: "Cooling an embedded device below -20°C (cold boot attack threshold) or above normal operating range triggers detection. The enclave monitors die temperature continuously.", trigger_time: "< 100ms", adversary_goal: "Cold boot SRAM extraction — cool the chip to slow SRAM decay, pull the key" },
  { signal: "Enclave watchdog timeout", detail: "If the enclave's main process fails to respond to its watchdog within the heartbeat interval (e.g., because the drone's OS was halted mid-exfiltration), the watchdog triggers an emergency seal.", trigger_time: "1–5 second heartbeat window", adversary_goal: "Halt the OS to freeze enclave state before extracting memory" },
  { signal: "Power removal and fast reattach", detail: "Removing power and reattaching within the 'power cycle window' (less than 200ms — the SRAM decay threshold for the enclave's key storage) triggers detection on the next power-on. The enclave's SRAM key storage is initialized with a tamper check on every boot.", trigger_time: "On next boot, sub-second detection", adversary_goal: "Remove battery, attach bench supply, attempt cold read before SRAM decays" },
];

const TER_CONSTRUCTION = [
  { step: "Continuous tamper monitoring", detail: "The enclave runs a dedicated tamper monitor thread at the highest priority. This thread polls all tamper signals at 1kHz and cannot be preempted by any user-space or kernel process. It is the only process that can initiate the TER seal sequence." },
  { step: "Pre-tamper chain sealing", detail: "On tamper detection, before any other action, the enclave signs the current OSS chain head with a TAMPER-DETECTED marker. This TER seal is the last cryptographic operation the enclave performs: it binds the final verified chain state, the tamper timestamp, the tamper signal type, the drone's GPS position, and the current OSS chain head hash into a single signed record." },
  { step: "Key destruction", detail: "Immediately after sealing, the enclave overwrites its key storage (SRAM-backed, hardware-cleared) with zeros and then random bytes in three passes. The key that signed the TER seal is destroyed in the same operation — it cannot be used again. An adversary who extracts the device after this point has no key with which to forge chain entries." },
  { step: "TER persistence", detail: "The TER seal is written to append-only storage before key destruction. The TER is written to three locations: the primary OSS chain store, the drone's secondary flash (a separate chip outside the enclave perimeter), and a burst transmission to any active relay (satellite or mesh) if connectivity exists at the time of detection. If no relay is available, the TER is stored locally and transmitted when the device is recovered." },
  { step: "Post-seal chain isolation", detail: "Everything after the TER seal timestamp is legally isolated. The review authority sees a clean boundary: chain entries before the seal are fully verified (normal CRTA chain), the seal itself declares the tamper event, and any chain entries after the seal are marked POST-TAMPER — treated as suspect without exception." },
  { step: "Cold boot resistance", detail: "The enclave's key material lives in on-chip SRAM (not off-chip Flash or NVMe) which loses state in under 200ms without power. Cold boot attacks that attempt to preserve SRAM state by rapid cooling are countered by the thermal tamper signal (detected before the chip is cold) and by the enclave's SRAM zeroization on power loss (hardware-enforced by the enclave's power management IC)." },
];

const ADMISSIBILITY = [
  { scenario: "Drone captured by adversary forces, footage never transmitted", claim: "The footage is intact and unmodified up to capture", ter_answer: "The TER seal proves the last verified chain head before capture. Everything before the seal is chain-verified. The capture itself is timestamped and positioned by GPS. The review authority has a cryptographic 'this is what the drone saw, and this is when it was taken'." },
  { scenario: "Adversary drills into the enclosure and accesses storage", claim: "We don't know if the footage was modified after extraction", ter_answer: "Enclave boundary breach is detected before storage access completes. The TER seal pre-dates any successful storage extraction — the enclave seals and destroys its key before an adversary can mount the storage. Post-seal data (any modified frames) is isolated in the POST-TAMPER zone." },
  { scenario: "Coerced operator who is forced to hand over the drone intact without triggering recovery protocols", claim: "The operator might have disabled the chain before handover", ter_answer: "The tamper monitor runs at enclave-hardware level, not OS level. An operator cannot disable it through any software interface. Physical handover under duress triggers the mechanical shock or voltage tamper signal, producing a TER seal regardless of the operator's intent." },
  { scenario: "Drone recovered after long-term adversary possession — months later", claim: "We can't know what was done to it during that time", ter_answer: "The TER seal timestamp is the authoritative boundary. An examiner verifying the TER seal sees: all chain entries before the seal are cryptographically continuous and verified; the seal declares the tamper event; all time after the seal is a gap. The examiner can state: 'the drone's footage was intact and unmodified until [TER timestamp]'." },
];

const HONEST_SCOPE = [
  { point: "The TER does not prevent extraction — it proves it happened", detail: "A sufficiently resourced adversary with a lab can extract NAND flash without triggering some tamper signals (e.g., using JTAG without voltage spikes if the JTAG debug port was not disabled). The TER's value is evidentiary: it creates a tamper-evidence record that will be present or absent when the drone is recovered. Its presence proves the enclave detected something. Its absence (if an adversary managed an undetected extraction) is a gap in the adversary's exfiltration — they cannot forge the CRTA chain without the key, so the extracted footage is still cryptographically disconnected from the original chain." },
  { point: "SRAM cold boot resistance depends on hardware configuration", detail: "The on-chip SRAM cold boot resistance described here requires specific enclave hardware that implements hardware-enforced SRAM zeroization on power loss. Standard MCUs do not do this. The TER architecture specifies this as a required hardware feature — it is not a software guarantee." },
  { point: "GPS position at tamper time requires active GPS fix", detail: "If the drone has lost GPS lock (common in denied/urban canyons) when tamper occurs, the TER position field will contain the last known GPS position with a timestamp delta, or NO-FIX if no valid position was ever acquired. The tamper timestamp is still GPS-synchronized from the last valid fix." },
];

export default function TamperEvidenceReceipt() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            TAMPER EVIDENCE RECEIPT · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/emergency-recovery-receipt" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">ERR →</Link>
            <Link href="/dark-mission-receipt"        className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">DMR →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: SOCOM / DoD Legal / NCIS / Counterintelligence · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Tamper Evidence Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Adversary Capture — The Chain Seals Itself Before the Key Is Destroyed
          </p>
          <div className="flex flex-wrap gap-6 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-TER-001</span>
            <span>GP-#304 TER · PCM-CXCI</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
            <span className="text-muted-foreground">BUILDS ON: DMR (GP-#296) · ERR (GP-#300) · OSS (GP-#283)</span>
          </div>
          <div className="border border-red-500/40 bg-red-500/5 rounded p-4 mt-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-2">The adversary capture problem</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              The Emergency Recovery Receipt (GP-#300) covers unplanned recovery by a friendly or neutral party — degraded trust, but the chain stays intact. The TER covers the harder case: the drone is physically taken by a hostile party who intends to tamper with the footage. No relay is available; no friendly party recovers the drone. The enclave is the last line of defense. The TER construction ensures that the enclave seals the chain before any adversary can extract or modify the key material — producing a tamper-evidence receipt that remains admissible even after the drone has been in adversary possession for months.
            </p>
          </div>
        </div>

        {/* Distinguished from ERR */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§1 — TER vs. ERR: Two Different Threats</div>
          <div className="grid grid-cols-2 gap-3">
            <div className="border border-sky-500/40 bg-sky-500/5 rounded p-4">
              <div className="text-[9px] font-mono font-bold text-sky-400 mb-2">Emergency Recovery Receipt (ERR)</div>
              <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">The recovering party is a third party with no prior enrollment — allied forces, civilian, or humanitarian organization. Their intent is to return the drone to its operators. The chain question: how do we verify who first touched the drone? The ERR answers via trust tier hierarchy.</p>
            </div>
            <div className="border border-red-500/40 bg-red-500/5 rounded p-4">
              <div className="text-[9px] font-mono font-bold text-red-400 mb-2">Tamper Evidence Receipt (TER)</div>
              <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">The recovering party is hostile. Their intent is to extract or modify the footage before it reaches its operators. The chain question: how do we prove the chain was intact before they touched it, and detect that they did? The TER answers via hardware-enforced tamper detection and pre-tamper sealing.</p>
            </div>
          </div>
        </div>

        {/* Tamper signals */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — Tamper Detection Signals</div>
          <div className="space-y-1.5">
            {TAMPER_SIGNALS.map(s => (
              <div key={s.signal} className="border border-border/60 rounded overflow-hidden">
                <div className="grid grid-cols-[1fr_auto] gap-3 px-4 py-3 border-b border-border/40">
                  <div className="text-[10px] font-mono font-bold text-foreground">{s.signal}</div>
                  <span className="text-[8px] font-mono text-primary border border-primary/30 px-2 py-0.5 rounded">{s.trigger_time}</span>
                </div>
                <div className="grid grid-cols-2 divide-x divide-border/40 px-0">
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Detection mechanism</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.detail}</p>
                  </div>
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-1">Adversary goal this counters</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.adversary_goal}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Construction */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — TER Construction (GP-#304 · PCM-CXCI)</div>
          <div className="space-y-2">
            {TER_CONSTRUCTION.map((s, i) => (
              <div key={s.step} className="border border-border/60 rounded p-4 flex gap-4 items-start">
                <div className="w-6 h-6 rounded-full bg-primary/15 flex items-center justify-center text-[8px] font-mono font-bold text-primary shrink-0 mt-0.5">{i+1}</div>
                <div>
                  <div className="text-[10px] font-mono font-bold text-foreground mb-1">{s.step}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Admissibility table */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Admissibility Scenarios</div>
          <div className="space-y-2">
            {ADMISSIBILITY.map(a => (
              <div key={a.scenario} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-3 bg-background border-b border-border/60">
                  <div className="text-[10px] font-mono font-bold text-foreground">{a.scenario}</div>
                  <div className="text-[8px] font-mono text-amber-400 mt-0.5">Challenge: {a.claim}</div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">TER answer</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{a.ter_answer}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Chain timeline visualization */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Chain State at Review</div>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-3 divide-x divide-border/40">
              <div className="p-4 border-b border-border/40 col-span-3 bg-background">
                <div className="text-[9px] font-mono font-bold text-foreground">What the review authority sees</div>
              </div>
              <div className="p-4 bg-emerald-500/5 border-r border-border/40">
                <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">Pre-tamper zone</div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">All OSS chain entries from mission start to TER seal timestamp. Fully verified CRTA chain. Every frame provably intact. This is the admissible evidence.</p>
              </div>
              <div className="p-4 bg-red-500/5 border-r border-border/40">
                <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-2">TER seal (boundary)</div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">Signed by the enclave key. Contains: final chain head hash, tamper signal type, GPS position, timestamp. This is the cryptographic boundary marker.</p>
              </div>
              <div className="p-4 bg-background">
                <div className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Post-tamper zone</div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">All data after the TER seal. No valid enclave signature (key destroyed). Contents may be modified by adversary. Inadmissible without independent corroboration.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Honest scope */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§6 — Honest Scope</div>
          <div className="space-y-2">
            {HONEST_SCOPE.map(p => (
              <div key={p.point} className="border border-amber-500/40 bg-amber-500/5 rounded p-4">
                <div className="text-[9px] font-mono font-bold text-amber-400 mb-1.5">{p.point}</div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{p.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The chain seals before the key is gone. What the adversary captures is evidence of their own capture.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The TER is a hardware-software co-design requirement, not a software-only feature. Implementation requires an enclave-class secure processor with hardware-enforced SRAM zeroization and a tamper mesh. Guardian Posse provides architecture specifications, SDK integration, and evidence chain wiring. Hardware qualification is the integrator's responsibility.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Tamper Evidence Architecture Brief
            </a>
            <Link href="/emergency-recovery-receipt" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">ERR (unplanned recovery) →</Link>
            <Link href="/dark-mission-receipt"        className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">DMR (zero-relay chain) →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-TER-001 Rev A · 2026</div>
          <div>GP-#304 (TER): preparing stage — not yet filed. Tamper detection specifications (voltage thresholds, thermal limits, shock g-values) are design parameters that vary by airframe and enclave hardware implementation. Cold boot resistance claims require hardware-enforced SRAM zeroization; not all enclave-class processors provide this feature. Verify with hardware vendor before fielding.</div>
        </div>
      </div>
    </div>
  );
}
