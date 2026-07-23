/**
 * /emergency-recovery-receipt
 * Emergency Recovery Receipt (ERR) — GP-#300 · PCM-CLXXXVII
 *
 * Unplanned recovery — the drone lands off-route and is recovered by a
 * party that was NOT pre-enrolled before the operation.
 * The challenge: without a pre-enrolled hardware key, the Recovery Attestation
 * (DMR, GP-#296) cannot be issued. The ERR provides a graceful degradation path:
 * trust tier hierarchy from ENROLLED down to CIVILIAN-UNAUTHENTICATED,
 * all still binding the OSS chain head at the moment of physical contact.
 */
import { Link } from "wouter";
import { ShieldCheck, AlertTriangle, User, Fingerprint, Globe, Package, ArrowRight } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

const RECOVERY_SCENARIOS = [
  {
    scenario: "Allied SOF unit — NATO PKI enrolled but not pre-registered for this operation",
    problem: "A British SAS team on the ground recovers a U.S. drone that landed in their sector. Each operator has a hardware key enrolled in UK Defence PKI (NATO framework). They were not pre-registered in the mission's evidence key list — there was no pre-mission key exchange for this specific operation.",
    err_path: "ALLIED-PKI tier. The drone issues an ERR challenge. The SAS operator signs with their NATO PKI key. The collection node verifies the signature against the NATO PKI root certificate (pre-enrolled at the node via MNRB framework, GP-#298). ERR issued at trust tier ALLIED-PKI. Chain is intact; trust slightly lower than ENROLLED but higher than provisional.",
    tier: "ALLIED-PKI",
    legal_weight: "High — NATO PKI chain of trust is equivalent to DoD PKI for Five Eyes operational purposes.",
  },
  {
    scenario: "USCG cutter — maritime vessel with enrolled ship's officer but unscheduled recovery",
    problem: "A cutter recovers a drone that ditched in their patrol area. The ship's commanding officer has a CAC enrolled in DoD PKI. However, the cutter was not part of the original mission plan and holds no mission-specific key registration.",
    err_path: "ENROLLED-UNREGISTERED tier. The drone verifies the CAC against DoD PKI (same root, available via any DoD-connected node). The ERR is issued at ENROLLED-UNREGISTERED — full PKI chain of trust, but the recovering party was not in the original mission key list. The collection node flags the unregistered recovery for human review.",
    tier: "ENROLLED-UNREGISTERED",
    legal_weight: "High — full DoD PKI verification. Flag prompts standard investigation of the unexpected recovery event, not chain invalidation.",
  },
  {
    scenario: "Commercial vessel crew — no military enrollment",
    problem: "A container ship crew recovers a floating drone package. No crew member has any military PKI enrollment. The ship's captain has a smartphone with the ERR app (publicly available, deployed in the ops area as a contingency).",
    err_path: "PROVISIONAL-BIOMETRIC tier. The ERR app captures: the captain's fingerprint hash (on-device, never transmitted), a photo of the drone with GPS-tagged timestamp, the vessel's AIS MMSI (verified against live AIS feed), and the drone's hardware ID via NFC. The ERR is issued at PROVISIONAL-BIOMETRIC. The OSS chain head is bound at recovery time. The human review burden is higher; the chain integrity is preserved.",
    tier: "PROVISIONAL-BIOMETRIC",
    legal_weight: "Medium — biometric is device-local, not externally verified. MMSI + AIS provides independent vessel identity corroboration. Usable as supporting evidence with reduced reliance.",
  },
  {
    scenario: "Civilian beachcomber — no app, no enrollment, no vessel identity",
    problem: "A civilian finds a drone on a beach in a conflict-adjacent area. They have no ERR app and no military enrollment. The drone is in their physical possession and will be handed to local authorities.",
    err_path: "CIVILIAN-UNAUTHENTICATED tier. The drone's enclave generates a time-stamped self-sealing receipt: 'physical recovery event detected at [GPS coordinates] at [timestamp]. OSS chain head at recovery: [hash]. Recovery party identity: UNKNOWN.' The drone stores this receipt locally until it can be transmitted. When the drone reaches a known collection point, the ERR is extracted and included in the chain record. The recovery event is documented; the recovering party is unknown.",
    tier: "CIVILIAN-UNAUTHENTICATED",
    legal_weight: "Low for recovering party identity — but chain integrity is fully preserved. The OSS chain head at recovery is still binding. The review authority knows exactly when and where the drone was first physically accessed.",
  },
];

const TRUST_TIERS = [
  { tier: "ENROLLED",               color: "text-emerald-400", border: "border-emerald-500/50 bg-emerald-500/5", definition: "Recovery party was pre-registered in the mission's evidence key list before departure. Hardware key verified against DoD/NATO PKI.", weight: "Maximum — equivalent to body camera standard." },
  { tier: "ENROLLED-UNREGISTERED",  color: "text-primary",     border: "border-primary/30 bg-primary/5",         definition: "Recovery party holds a valid DoD/NATO PKI key but was not pre-registered for this specific mission. Key is verified against PKI root; mission registration was not done.", weight: "High — full PKI verification, unscheduled recovery flagged for review." },
  { tier: "ALLIED-PKI",             color: "text-sky-400",     border: "border-sky-500/50 bg-sky-500/5",         definition: "Recovery party holds a key enrolled in a recognized allied PKI (NATO, Five Eyes). Key verified against the allied PKI root certificate via MNRB framework.", weight: "High — allied PKI equivalence established under MNRB bilateral agreement." },
  { tier: "PROVISIONAL-BIOMETRIC",  color: "text-amber-400",   border: "border-amber-500/50 bg-amber-500/5",     definition: "Recovery party verified via smartphone biometric (on-device fingerprint hash) + independent vessel identity (AIS/MMSI). No PKI enrollment.", weight: "Medium — biometric is device-local, MMSI provides corroboration. Admissible as supporting evidence." },
  { tier: "CIVILIAN-UNAUTHENTICATED", color: "text-orange-400", border: "border-orange-500/50 bg-orange-500/5",  definition: "Recovery party identity unknown. Physical recovery event detected by drone sensors (accelerometer/IR/power). GPS, timestamp, and OSS chain head recorded automatically.", weight: "Low for party identity — chain integrity fully preserved. Review authority knows the drone's location and state at first contact." },
];

const ERR_CONSTRUCTION = [
  { step: "Recovery detection", detail: "The drone's enclave continuously monitors for physical recovery signals: extended stationary GPS (drone has landed and stopped moving), power connection event (recovery crew plugging in a charger), NFC proximity (ERR app within range), or IR sensor trigger. Detection is passive — the drone doesn't broadcast; it waits." },
  { step: "Challenge generation", detail: "On recovery detection, the enclave generates a time-bounded challenge: a nonce valid for 15 minutes, bound to the current OSS chain head and GPS position. The challenge is broadcast via NFC (short range, requires physical proximity) and displayed as a QR code on any connected display." },
  { step: "Recovery party response", detail: "The ERR app captures the challenge and prompts the recovery party for the best available identity credential. The app attempts PKI first (hardware token, CAC, NATO PKI), falls back to biometric, then to MMSI + AIS verification. The response is signed (if a signing key is available) or hashed (biometric) or plaintext with supporting evidence (MMSI)." },
  { step: "ERR issuance", detail: "The enclave verifies the response, assigns a trust tier based on the credential type, binds the OSS chain head at the time of the challenge, and issues the ERR. The ERR is stored locally on the drone until transmitted to the collection node. The ERR is cryptographically bound to the challenge — a delayed or forged response will not produce a valid ERR." },
  { step: "Collection node integration", detail: "When the ERR reaches the collection node (via physical handoff or first connectivity restoration), it is validated against the trust tier hierarchy. ENROLLED and ENROLLED-UNREGISTERED are accepted automatically. ALLIED-PKI is accepted if the allied PKI root is enrolled via MNRB. PROVISIONAL-BIOMETRIC and CIVILIAN-UNAUTHENTICATED are flagged for human review. All tiers bind the OSS chain head — the review authority knows the chain state at recovery regardless of tier." },
];

export default function EmergencyRecoveryReceipt() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            EMERGENCY RECOVERY RECEIPT · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/dark-mission-receipt"       className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">DMR →</Link>
            <Link href="/multinational-relay-bridge" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">MNRB →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: SOCOM / USCG / Allied SOF / Maritime SAR · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Emergency Recovery Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Unplanned Recovery — Chain Continuity When the Recovering Party Wasn't Pre-Enrolled
          </p>
          <div className="flex flex-wrap gap-6 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-ERR-001</span>
            <span>GP-#300 ERR · PCM-CLXXXVII</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
            <span className="text-muted-foreground">BUILDS ON: DMR (GP-#296) · MNRB (GP-#298)</span>
          </div>
          <div className="border border-sky-500/40 bg-sky-500/5 rounded p-4 mt-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-sky-400 mb-2">The pre-enrollment gap</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              The Dark Mission Receipt (GP-#296) requires the recovery team member's hardware key to be pre-enrolled before the drone departs. In a planned operation, this is achievable. In reality, drones land in unexpected locations — weather, battle damage, navigation errors. The ERR is the graceful degradation path: a five-tier trust hierarchy from full DoD PKI enrollment down to anonymous civilian contact. Every tier binds the OSS chain head at the moment of physical contact. The chain never breaks — its confidence is declared, not hidden.
            </p>
          </div>
        </div>

        {/* Trust tier table */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — Trust Tier Hierarchy</div>
          <div className="space-y-1.5">
            {TRUST_TIERS.map((t, i) => (
              <div key={t.tier} className={`border rounded p-4 ${t.border}`}>
                <div className="flex items-center gap-3 mb-2">
                  <span className={`text-[9px] font-mono font-bold ${t.color}`}>TIER {i+1} — {t.tier}</span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Definition</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{t.definition}</p>
                  </div>
                  <div>
                    <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Legal weight</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{t.weight}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Real scenarios */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — Recovery Scenarios and ERR Path</div>
          <div className="space-y-2">
            {RECOVERY_SCENARIOS.map(r => (
              <div key={r.scenario} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-border/60 bg-background flex items-start justify-between gap-3">
                  <div className="text-[10px] font-mono font-bold text-foreground">{r.scenario}</div>
                  <span className={`text-[7px] font-mono uppercase tracking-widest border px-1.5 py-0.5 rounded shrink-0 ${r.tier === "ALLIED-PKI" ? "border-sky-500/40 text-sky-400" : r.tier === "ENROLLED-UNREGISTERED" ? "border-primary/40 text-primary" : r.tier === "PROVISIONAL-BIOMETRIC" ? "border-amber-500/40 text-amber-400" : r.tier === "CIVILIAN-UNAUTHENTICATED" ? "border-orange-500/40 text-orange-400" : "border-emerald-500/40 text-emerald-400"}`}>{r.tier}</span>
                </div>
                <div className="grid grid-cols-3 divide-x divide-border/40">
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-1">The problem</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{r.problem}</p>
                  </div>
                  <div className="p-3 col-span-1">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">ERR path</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{r.err_path}</p>
                  </div>
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400 mb-1">Legal weight</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{r.legal_weight}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Construction */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — ERR Construction (GP-#300 · PCM-CLXXXVII)</div>
          <div className="space-y-2">
            {ERR_CONSTRUCTION.map((s, i) => (
              <div key={s.step} className="border border-border/60 rounded p-4 flex gap-4 items-start">
                <div className="w-6 h-6 rounded-full bg-primary/15 flex items-center justify-center text-[8px] font-mono font-bold text-primary shrink-0 mt-0.5">{i+1}</div>
                <div>
                  <div className="text-[10px] font-mono font-bold text-foreground mb-1">{s.step}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="border border-amber-500/40 bg-amber-500/5 rounded p-4 mt-3">
            <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">Honest scope</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              The ERR closes the chain — it does not authenticate the recovering party's identity at the PROVISIONAL-BIOMETRIC or CIVILIAN-UNAUTHENTICATED tiers with the confidence of PKI. In those tiers, the ERR is explicit: the recovering party's identity is unverified by the chain. The review authority is responsible for independently establishing that identity through conventional investigation. The ERR's contribution is the timestamped, GPS-anchored, chain-head-binding record of the first physical contact event — regardless of who made that contact.
            </p>
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The chain doesn't break when the recovery is unplanned. It degrades and declares.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The ERR app is a 10MB mobile application deployable on any iOS/Android device. It requires no pre-configuration for PROVISIONAL-BIOMETRIC or CIVILIAN-UNAUTHENTICATED tiers — it works with whatever the recovery party has. For ENROLLED-UNREGISTERED and ALLIED-PKI tiers, standard CAC readers or NFC-enabled smart cards are used with the app in seconds.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Emergency Recovery Integration Brief
            </a>
            <Link href="/dark-mission-receipt"       className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Dark Mission Receipt →</Link>
            <Link href="/multinational-relay-bridge" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">MNRB →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-ERR-001 Rev A · 2026</div>
          <div>GP-#300 (ERR): preparing stage — not yet filed. "SAS," "USCG cutter," and named military units are scenario illustrations — no affiliation implied. "Fingerprint hash is on-device, never transmitted" describes a design intent; specific implementation must be reviewed against platform biometric API constraints (Apple Secure Enclave, Android Strongbox).</div>
        </div>
      </div>
    </div>
  );
}
