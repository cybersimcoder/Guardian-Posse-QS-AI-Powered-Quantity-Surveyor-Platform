/**
 * /civilian-relay-auth
 * Civilian Relay Authorization Receipt (CRAR) — GP-#302 · PCM-CLXXXIX
 * Civilian Relay Revocation Receipt (CRREV) — GP-#303 · PCM-CXC
 *
 * Non-military vessels as authorized relay nodes — time-limited, geo-bounded,
 * mission-scoped authorization issued by a maritime commander.
 * Automatic expiry + active revocation mechanism.
 * MSF vessels, fishing fleets, commercial shipping, USCG-adjacent NGOs.
 */
import { Link } from "wouter";
import { Anchor, ShieldCheck, Clock, Radio, Globe, AlertTriangle, X, CheckCircle2 } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

const THE_CASE = [
  { arg: "A fishing vessel 40nm off the coast is better positioned than any Navy asset for the next 90 minutes. The nearest patrol boat is 3 hours away. The drone needs a relay node now.", answer: "CRAR authorizes the fishing vessel for a 90-minute relay window, geo-bounded to a 50nm radius around their current AIS position. The vessel runs the relay agent on a smartphone. Authorization and relay are active in under 3 minutes." },
  { arg: "MSF (Doctors Without Borders) operates vessels in conflict zones where Navy ships cannot enter under LOAC constraints. MSF vessels are often the only surface presence in these areas.", answer: "MSF has pre-enrolled as a CRAR-authorized organization (MSF Maritime Operations PKI). Individual vessel CRAPs are issued per-mission under the MSF umbrella enrollment. MSF maintains full knowledge of what they're relaying (only hashes — no classified content per RCV, GP-#291) and can revoke their participation at any time." },
  { arg: "A container ship is transiting a surveillance corridor. The route will take 6 hours. For 4 of those hours, they are within relay range of the ISR drone. The Navy has no other asset in the corridor.", answer: "CRAR issued for 4 hours, bounded to the ship's AIS track corridor ±20nm. The relay is limited to the specific mission identifier. The ship's officers do not need to know anything about the mission — the relay agent handles everything automatically, including hash-only relay (no content exposure)." },
  { arg: "What if the civilian vessel becomes hostile or is captured by adversaries mid-relay?", answer: "CRREV — instant revocation. The CRREV is transmitted to the relay agent over any available channel. On receipt, the relay agent stops accepting drone connections and destroys its session keys. Pending relayed data is marked as POST-REVOCATION and excluded from the chain at reconvergence. The CRREV timestamp is the clean break point." },
];

const CRAR_CONSTRUCTION = [
  { step: "Authorization issuance", detail: "A maritime commander (or their designated duty officer) issues the CRAR on a handheld or GCS. The CRAR specifies: vessel MMSI, time window (start + expiry), geographic bound (center point + radius in nautical miles), mission scope (mission identifier hash — the vessel is authorized only for this specific mission), and relay mode (HASH-ONLY per RCV, no classified content)." },
  { step: "CRAR transmission to vessel", detail: "The CRAR is transmitted to the target vessel via: AIS data channel (AIS binary message, available on all AIS-equipped vessels), satellite messaging (Iridium SBD, Inmarsat-C — standard on commercial vessels), or direct VHF data if in range. The vessel's CRAR app displays the authorization and prompts the officer-of-the-watch to accept it with a hardware confirmation (signature or PIN)." },
  { step: "Relay agent activation", detail: "On acceptance, the CRAR app activates in relay mode. The relay agent: listens for drone connection requests (via satellite/LTE/HF), verifies the drone's CRTA chain head against the mission identifier hash in the CRAR, relays received data (hash-only, per RCV), and logs all relay events with the CRAR receipt hash embedded in each VRC. The relay operates within the geo-bound — connection requests from outside the authorized area are rejected." },
  { step: "Automatic expiry", detail: "At the CRAR's expiry time, the relay agent automatically terminates all active relay sessions and marks itself inactive. No human action required. Expiry is enforced locally (no network required) using the GPS-synchronized time in the CRAR. A vessel that has lost connectivity still expires correctly." },
  { step: "Reconvergence integration", detail: "At SCR reconvergence, the VRCs from the CRAR-authorized vessel are identified by the embedded CRAR receipt hash. The SCR verifies the CRAR (issuer signature, time window, geo-bound, mission scope) and includes the verified civilian relay in the maritime mesh as a CRAR-AUTHORIZED node — distinct from pre-enrolled MILITARY nodes in the SCR record, but fully valid chain participants." },
];

const CRREV_CONSTRUCTION = [
  { step: "Revocation trigger", detail: "Revocation is triggered by: vessel capture or compromise (security decision), vessel leaving the geo-bound (automatic detection by the SCR), AIS anomaly suggesting vessel identity spoofing (ASDR, GP-#295), or mission completion requiring clean termination." },
  { step: "CRREV issuance", detail: "The issuing commander (or any operator at the collection node) issues a CRREV referencing the original CRAR receipt hash. The CRREV is signed by the same hardware key as the CRAR (or by a revocation authority key pre-registered at CRAR issuance). The CRREV includes: original CRAR hash, revocation timestamp, revocation reason code, and revocation scope (full revocation vs. specific mission-scope revocation)." },
  { step: "CRREV transmission and enforcement", detail: "The CRREV is transmitted via the same channels as the CRAR (AIS, satellite, VHF). On receipt, the relay agent stops immediately — active relay sessions are terminated, session keys are destroyed, and the agent enters REVOKED state. The agent will not accept new relay requests even if a new connection arrives before the CRAR expiry time." },
  { step: "Post-revocation handling", detail: "Relay data received before the CRREV timestamp is valid — it is included in the SCR chain as CRAR-AUTHORIZED (pre-revocation). Relay data received after the CRREV timestamp, or data that was in-flight at the moment of revocation, is marked POST-REVOCATION and flagged for human review. This provides a clean break point that the review authority can verify against the CRREV timestamp." },
  { step: "Orphaned relay handling", detail: "If the CRREV cannot reach the relay agent (vessel has left communication range), the collection node enforces CRREV at the SCR level — VRCs received after the CRREV timestamp from that MMSI are rejected as POST-REVOCATION regardless of whether the relay agent itself was notified. The geo-bound also enforces this: VRCs from a vessel outside its authorized area are rejected." },
];

const CIVILIAN_ORG_PROFILES = [
  { org: "MSF (Doctors Without Borders) Maritime", profile: "Operates in conflict zones under LOAC neutral status. Pre-enrolled as CRAR-authorized organization. Individual vessel CRAPs issued under MSF umbrella PKI. MSF retains opt-out/revocation authority at any time. HASH-ONLY relay — no classified content exposure." },
  { org: "Commercial fishing fleet (e.g., tuna longliner)", profile: "No pre-enrollment required. CRAR issued per-vessel per-mission. App deployment via AIS data message. Officer acceptance via PIN (no smart card required). Relay agent auto-expires. Vessel crew has no operational awareness — relay is fully automated once accepted." },
  { org: "USCG-adjacent maritime NGO", profile: "Organizations supporting USCG operations (Coast Guard Auxiliary, marine rescue organizations) may hold conditional pre-enrollment for standard patrol corridors. CRAR time windows aligned with patrol schedules." },
  { org: "Commercial shipping (container, tanker)", profile: "Standard commercial vessels with Inmarsat-C or VSAT. CRAR issued via satellite message. Ship's officer acceptance on the vessel's maritime communications terminal. Relay mode operates in background without disrupting commercial operations." },
];

export default function CivilianRelayAuth() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            CIVILIAN RELAY AUTHORIZATION · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/maritime-mesh-relay"        className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Maritime Relay →</Link>
            <Link href="/multinational-relay-bridge" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">MNRB →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: USCG / Navy MDA / NGO Maritime Operations / Commercial Fleet Coordination · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Civilian Relay Authorization</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Any Vessel. Time-Limited. Hash-Only. Instant Revocation. — Non-Military Vessels as Authorized Chain Participants
          </p>
          <div className="flex flex-wrap gap-6 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-CRA-001</span>
            <span>GP-#302 CRAR · PCM-CLXXXIX</span>
            <span>GP-#303 CRREV · PCM-CXC</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
            <span className="text-muted-foreground">BUILDS ON: Maritime Relay (GP-#289/290) · RCV (GP-#291)</span>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mt-3 leading-relaxed">
            The Maritime Mesh Relay (GP-#289/290) assumes enrolled military or allied vessels. The MNRB (GP-#298/299) extends this to allied nation navy vessels. But in a real maritime patrol zone — fishing corridors, humanitarian shipping lanes, commercial transit routes — the most tactically positioned vessel is often a civilian. The CRAR is the time-limited authorization mechanism that makes any AIS-equipped vessel a legal relay node without exposing classified content, without permanent enrollment, and with instant revocation if the tactical picture changes.
          </p>
        </div>

        {/* The case */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The Tactical Case</div>
          <div className="space-y-2">
            {THE_CASE.map((c, i) => (
              <div key={i} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-3 bg-primary/3 border-b border-border/60">
                  <p className="text-[9px] font-mono text-foreground italic">"{c.arg}"</p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.answer}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Key design constraints */}
        <div className="mb-10">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — Non-Negotiable Design Constraints</div>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Hash-only relay", detail: "Civilian relay agents never see classified content. All relayed data is hashes (per RCV, GP-#291). The civilian crew cannot read what they are relaying — cryptographic enforced, not policy." },
              { label: "Automatic expiry", detail: "Every CRAR has a hard expiry timestamp. Expiry is enforced locally on the relay agent — no network required. A vessel that loses connectivity still expires correctly at the scheduled time." },
              { label: "Instant revocation", detail: "CRREV transmission terminates the relay immediately. Post-revocation relay data is automatically rejected at the SCR. The clean break point is cryptographically provable." },
              { label: "Geo-bound enforcement", detail: "The relay agent rejects connections from outside the authorized geographic area. The SCR independently verifies VRC GPS positions against the CRAR geo-bound at reconvergence." },
              { label: "Mission scope isolation", detail: "The CRAR authorizes relay for one specific mission identifier. The relay agent rejects connection requests from other missions, even if they are legitimate drone chains." },
              { label: "No operational awareness", detail: "The relay agent operates fully automatically once accepted. The crew sees a status indicator (active / idle / expired). They do not receive mission data, location data, or any operational content." },
            ].map(c => (
              <div key={c.label} className="border border-border/60 rounded p-4">
                <div className="text-[9px] font-mono font-bold text-primary mb-1.5">{c.label}</div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Two inventions */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — The Two Inventions</div>

          <div className="border border-border/60 rounded overflow-hidden mb-3">
            <div className="px-5 py-4 border-b border-border/60 bg-primary/5">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="text-[9px] font-mono font-bold text-primary">GP-#302</span>
                <span className="text-[9px] font-mono text-muted-foreground">PCM-CLXXXIX</span>
                <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded">preparing</span>
              </div>
              <div className="text-[13px] font-mono font-bold text-foreground">CRAR — Civilian Relay Authorization Receipt</div>
              <div className="text-[10px] font-mono text-muted-foreground mt-0.5">Time-limited, geo-bounded, mission-scoped relay authorization for non-military vessels</div>
            </div>
            <div className="px-5 py-4 space-y-2">
              {CRAR_CONSTRUCTION.map((s, i) => (
                <div key={s.step} className="flex gap-3 items-start">
                  <span className="text-[8px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i+1}.</span>
                  <div>
                    <span className="text-[9px] font-mono font-bold text-foreground">{s.step}: </span>
                    <span className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-border/60 rounded overflow-hidden">
            <div className="px-5 py-4 border-b border-border/60 bg-red-500/5">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="text-[9px] font-mono font-bold text-primary">GP-#303</span>
                <span className="text-[9px] font-mono text-muted-foreground">PCM-CXC</span>
                <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded">preparing</span>
              </div>
              <div className="text-[13px] font-mono font-bold text-foreground">CRREV — Civilian Relay Revocation Receipt</div>
              <div className="text-[10px] font-mono text-muted-foreground mt-0.5">Instant revocation with a provable clean break point and post-revocation data rejection</div>
            </div>
            <div className="px-5 py-4 space-y-2">
              {CRREV_CONSTRUCTION.map((s, i) => (
                <div key={s.step} className="flex gap-3 items-start">
                  <span className="text-[8px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i+1}.</span>
                  <div>
                    <span className="text-[9px] font-mono font-bold text-foreground">{s.step}: </span>
                    <span className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Org profiles */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§4 — Civilian Organization Profiles</div>
          <div className="space-y-2">
            {CIVILIAN_ORG_PROFILES.map(o => (
              <div key={o.org} className="border border-border/60 rounded p-4 flex gap-4 items-start">
                <Anchor className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <div className="text-[10px] font-mono font-bold text-foreground mb-1">{o.org}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{o.profile}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Prior art delta */}
        <div className="border-l-2 border-primary/40 pl-4 mb-14">
          <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">Prior art delta</div>
          <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
            Temporary spectrum access and lease arrangements exist for commercial satellite bandwidth (e.g., commercial SATCOM for military use under CSLA). These are bandwidth leases — they create no chain-of-custody record and have no relay-receipt mechanism. No prior construction issues a time-limited, geo-bounded, mission-scoped cryptographic authorization to a civilian vessel as a first-class chain participant, with an automatic expiry and an active revocation receipt that produces a provable clean break point in the chain. The CRAR and CRREV are the first such construction.
          </p>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">Any vessel. 3 minutes to authorize. Instant revocation. The crew never sees the content.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The CRAR app is deployed on any iOS/Android device or integrated into standard maritime communications terminals (Cobham SAILOR, Furuno NavNet). Authorization takes under 3 minutes from commander decision to active relay. The relay operates silently in the background at negligible bandwidth overhead (hashes only). Revocation is instantaneous from the issuing commander's device.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Civilian Relay Integration Brief
            </a>
            <Link href="/maritime-mesh-relay"        className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Maritime Relay →</Link>
            <Link href="/multinational-relay-bridge" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">MNRB →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-CRA-001 Rev A · 2026</div>
          <div>GP-#302 (CRAR), GP-#303 (CRREV): preparing stage — not yet filed. MSF (Doctors Without Borders) is named as a scenario illustration — no affiliation, partnership, or authorization implied. "3 minutes to authorize" and "instant revocation" are design targets; actual latency depends on communication channel propagation delay. Hash-only relay constraint is cryptographic-by-design, not policy-only.</div>
        </div>
      </div>
    </div>
  );
}
