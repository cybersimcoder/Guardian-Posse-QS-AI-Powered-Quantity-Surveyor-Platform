/**
 * /multinational-relay-bridge
 * Multi-National Relay Bridge (MNRB) — GP-#298 · PCM-CLXXXV
 * Allied Receipt Format (ARF) — GP-#299 · PCM-CLXXXVI
 *
 * Allied nation vessels as first-class chain participants.
 * GPS → Galileo coordinate transformation.
 * DoD PKI → NATO PKI → National PKI key verification.
 * MMSI is already global — the AIS cross-validation doesn't change.
 */
import { Link } from "wouter";
import { Globe, ShieldCheck, Radio, Anchor, ArrowRight, Link2, Flag } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

const INTEROP_GAPS = [
  {
    gap: "GNSS coordinate system mismatch",
    detail: "The VRC (GP-#289) records vessel position in WGS-84 coordinates from GPS. Allied nations in Europe may use Galileo (WGS-84 compatible but with independent calibration), while Russia uses GLONASS (PZ-90 datum, differs from WGS-84 by ~1 meter). A Royal Navy vessel using Galileo will produce VRC positions that are WGS-84 compatible. A Russian-adjacent allied vessel using GLONASS requires a datum transformation. The MNRB handles this via a declared GNSS datum field in the ARF.",
    arF_answer: "The ARF adds a mandatory GNSS-datum field to the VRC position bundle. The SCR at the shore collection node applies the datum transformation before AIS cross-validation. The transformation parameters are published international standards — no classified inputs.",
  },
  {
    gap: "Cryptographic key hierarchy — DoD PKI vs. NATO PKI vs. national PKIs",
    detail: "A U.S. SCR verifies VRC signatures against the DoD PKI. A Royal Navy vessel's signing key is enrolled in the UK Defence PKI (part of NATO PKI framework). A Japanese Maritime Self-Defense Force vessel uses Japan's GSDF PKI. The SCR cannot verify a signature against a PKI hierarchy it does not have access to. Current practice: exchange public keys out-of-band before joint operations — manual, slow, and not chain-of-custody compliant.",
    arF_answer: "The MNRB defines a bilateral key-exchange receipt issued at the start of joint operations. Both parties sign a Key Agreement Receipt (KAR) binding: the allied vessel's public key, the enrolling PKI authority, and the operation identifier. The SCR accepts VRC signatures from keys included in a valid KAR, verified against the allied PKI's public root certificate. Root certificates for NATO PKI and Five Eyes partners are pre-enrolled at the SCR.",
  },
  {
    gap: "AIS registry — MMSI is global, but national registries have different data",
    detail: "AIS MMSI numbers are globally unique (assigned by ITU). A Royal Navy vessel's MMSI is registered in the UK MCA registry; a Japanese vessel in the JCG registry. The SCR's AIS cross-validation fetches from a public AIS feed (MarineTraffic, VesselFinder). These feeds aggregate from all national registries — so MMSI lookup is global. This gap is smaller than expected: AIS cross-validation works across nations without modification.",
    arF_answer: "No change required for AIS cross-validation. The MMSI is globally unique; the AIS aggregator already handles multi-national registration. The MNRB notes this explicitly — the perception that AIS is a U.S.-only system is incorrect and does not block allied interoperability.",
  },
  {
    gap: "Time synchronization — GPS vs. Galileo vs. GLONASS time scales",
    detail: "GPS time, Galileo System Time (GST), and GLONASS time use different epochs and leap second handling. GPS and GST differ by a few nanoseconds (well within the chain's timing requirements). GLONASS time includes UTC leap seconds and differs by up to 18 seconds from GPS time. A VRC from a GLONASS-primary vessel will have timestamps that differ from GPS-keyed timestamps in the SCR by up to 18 seconds without correction.",
    arF_answer: "The ARF includes a time-scale field. The SCR normalizes all allied VRC timestamps to GPS time using published conversion constants (BIPM, IGS). For GLONASS, the current UTC-GLONASS offset is publicly published and updated. The 18-second raw difference becomes a sub-second residual after correction.",
  },
  {
    gap: "Classification and releasability — footage classification levels differ across nations",
    detail: "U.S. ISR footage may be classified SECRET/NOFORN. An allied vessel's relay receipts are part of its chain of custody and may be classified at a different level by the allied nation's classification authority. The MNRB must allow the VRC receipts to flow through the chain without the U.S. SCR requiring access to the allied vessel's classified records.",
    arF_answer: "The ARF separates the relay receipt (which contains only hashes — no classified content, see RCV GP-#291) from the relay metadata (vessel identity, classification of the relay session). The hashes are releasable to any party verifying the chain; the classification metadata stays within the allied nation's authority. The U.S. SCR verifies chain integrity using only the hashes.",
  },
];

const ALLIED_PROGRAMS = [
  { nation: "United Kingdom", org: "Royal Navy / RAF Protector", gnss: "Galileo + GPS", pki: "UK Defence PKI (NATO framework)", ais: "UK MCA registry", note: "Closest interoperability — WGS-84 compatible GNSS, NATO PKI pre-enrolled, Five Eyes releasability. ARF requires only KAR exchange." },
  { nation: "Australia",      org: "ADF / MQ-4C Triton (RAAF)", gnss: "GPS primary",   pki: "Australian Defence PKI (Five Eyes)", ais: "AMSA registry", note: "GPS-primary means no datum transformation. Five Eyes PKI trust already established. Lowest MNRB implementation effort." },
  { nation: "Japan",          org: "JMSDF",                     gnss: "GPS + QZSS",    pki: "JGSDF PKI (bilateral agreement)",   ais: "JCG registry", note: "QZSS is GPS-compatible (WGS-84, same signal structure). Bilateral PKI agreement in place under GSOMIA. Minor SCR enrollment required." },
  { nation: "France",         org: "Marine Nationale",          gnss: "Galileo + GPS", pki: "DGA PKI (NATO framework)",          ais: "DGAMPA registry", note: "Galileo-primary in EEZ operations. Datum compatible. NATO PKI framework — same trust hierarchy as UK. ARF KAR exchange at exercise start." },
  { nation: "Canada",         org: "Royal Canadian Navy",       gnss: "GPS primary",   pki: "DND PKI (Five Eyes / NATO)",        ais: "TC Canada registry", note: "GPS-primary, Five Eyes PKI. Essentially same interoperability posture as Australia. AIS registry differs but MMSI is global." },
];

const INVENTIONS = [
  {
    id: "GP-#298",
    pcm: "PCM-CLXXXV",
    abbr: "MNRB",
    name: "Multi-National Relay Bridge",
    subtitle: "The protocol layer that makes allied relay vessels first-class VRC chain participants",
    construction: [
      "The MNRB operates as an extension to the SCR (GP-#290) at the shore collection node. When the SCR receives VRCs from allied vessels, it identifies allied receipts by the declared PKI authority field in the ARF.",
      "For each allied vessel type in the KAR (Key Agreement Receipt), the SCR applies: datum transformation (if GNSS datum is not WGS-84), time-scale normalization (if time scale is not GPS time), and key verification against the allied PKI root certificate enrolled in the KAR.",
      "The MNRB produces a normalized VRC for each allied relay receipt — structurally identical to a domestic VRC, with a provenance field indicating the original receipt's allied-nation PKI authority. The SCR Merkle tree (SCR root) includes both domestic and allied normalized VRCs — the coverage completeness proof covers all relay vessels regardless of nationality.",
      "The KAR is signed by both the U.S. ground collection node operator and the allied liaison officer (both hardware keys enrolled in their respective PKI). The KAR is time-limited to the operation duration and cannot be reused without reissuance.",
    ],
    prior_art_delta: "NATO STANAG 4610 (Joint ISR) and STANAG 7085 (data link interoperability) define data exchange formats for multinational ISR. No STANAG includes a cryptographic relay receipt with PKI cross-verification that produces a unified chain-of-custody proof. The MNRB is the first construction that merges allied and domestic relay receipts into a single Merkle-rooted admissibility bundle.",
  },
  {
    id: "GP-#299",
    pcm: "PCM-CLXXXVI",
    abbr: "ARF",
    name: "Allied Receipt Format",
    subtitle: "The per-relay receipt extension that carries GNSS datum, PKI authority, time scale, and releasability fields",
    construction: [
      "The ARF is a superset of the VRC format (GP-#289). All VRC fields are preserved. Four new fields are added: gnss_datum (WGS-84 | GST | PZ-90 | QZSS), time_scale (GPS | GST | UTC | GLONASS), pki_authority (DoD | NATO | Five-Eyes | Bilateral-[ISO-3166-2]), and releasability (REL-TO [list of ISO country codes] | NOFORN | UNCLASS).",
      "The ARF is backward-compatible with domestic VRC processing — the new fields are optional extensions. A domestic vessel that does not include the new fields is treated as WGS-84 / GPS time / DoD PKI — the existing defaults.",
      "When an allied vessel's relay agent is provisioned, it is configured with its GNSS datum, time scale, PKI authority, and default releasability. These are set once at provisioning and do not change during operations — the allied relay agent does not need to know about the MNRB; it just adds the four fields to its VRC receipts.",
      "The releasability field controls which downstream systems can receive the ARF. The SCR's MNRB layer enforces releasability — a REL-TO:FVEY receipt is passed to Five Eyes partners but not to a broader coalition. This is a policy enforcement layer, not a classification enforcement layer — the receipts contain only hashes.",
    ],
    prior_art_delta: "GNSS datum transformation standards (IERS) and GNSS time scale conversion standards (BIPM) are established. PKI cross-certification frameworks (NATO PKI CPS) exist. No prior receipt format combines all four interoperability fields in a single backward-compatible extension to a chain-of-custody relay receipt. The ARF is the specific integration of these standards into the VeriGate chain format.",
  },
];

export default function MultinationalRelayBridge() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            MULTINATIONAL RELAY BRIDGE · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/maritime-mesh-relay"      className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Maritime Relay →</Link>
            <Link href="/electronic-warfare-chain" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">EW Chain →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: NATO Joint ISR / Five Eyes Maritime / INDOPACOM Coalition Operations · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Multinational Relay Bridge</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Allied Nation Vessels as First-Class Chain Participants — GPS/Galileo, DoD/NATO PKI, and Unified Merkle Coverage
          </p>
          <div className="flex flex-wrap gap-6 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-MNR-001</span>
            <span>GP-#298 MNRB · PCM-CLXXXV</span>
            <span>GP-#299 ARF · PCM-CLXXXVI</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
            <span className="text-muted-foreground">BUILDS ON: Maritime Mesh Relay (GP-#289/290)</span>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mt-3 leading-relaxed">
            In coalition operations — RIMPAC, NATO Exercise Steadfast Noon, Five Eyes maritime patrols — the relay vessels are not all U.S. flagged. A Royal Navy Type 45 destroyer relaying footage from a MQ-4C Triton, a JMSDF Atago-class destroyer relaying from a P-1, a Marine Nationale FREMM frigate in a multinational patrol — each runs a different GNSS, PKI, and time authority. The Maritime Mesh Relay (GP-#289/290) assumes domestic relay vessels. The MNRB and ARF extend it to allied nation vessels as first-class chain participants, producing a single unified SCR Merkle root that covers all relays regardless of nationality.
          </p>
        </div>

        {/* Why the perception of AIS being a problem is wrong */}
        <div className="border border-emerald-500/40 bg-emerald-500/5 rounded p-4 mb-10">
          <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">The gap that isn't — AIS is already global</div>
          <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
            The most common objection to multinational chain interoperability is "AIS is different in each country." It isn't. MMSI numbers are assigned globally by the ITU under Recommendation M.585. Every nation's AIS registry uses the same MMSI format. Public AIS aggregators (MarineTraffic, VesselFinder) already consolidate all national registries. The SCR's AIS cross-validation works for allied nation vessels out of the box — no MNRB extension required for this specific function. The actual gaps are GNSS datum, PKI hierarchy, and time scale.
          </p>
        </div>

        {/* The actual gaps */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The Actual Interoperability Gaps</div>
          <div className="space-y-2">
            {INTEROP_GAPS.map(g => (
              <div key={g.gap} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-border/60 bg-background">
                  <div className="text-[11px] font-mono font-bold text-foreground">{g.gap}</div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-border/40">
                  <div className="p-4">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-1.5">The gap</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.detail}</p>
                  </div>
                  <div className="p-4">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">ARF / MNRB answer</div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.arF_answer}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Two inventions */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — The Two Inventions</div>
          <div className="space-y-3">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className="border border-border/60 rounded overflow-hidden">
                <div className="px-5 py-4 border-b border-border/60 bg-primary/5">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="text-[9px] font-mono font-bold text-primary">{inv.id}</span>
                    <span className="text-[9px] font-mono text-muted-foreground">{inv.pcm}</span>
                    <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded">preparing</span>
                  </div>
                  <div className="text-[13px] font-mono font-bold text-foreground">{inv.abbr} — {inv.name}</div>
                  <div className="text-[10px] font-mono text-muted-foreground mt-0.5">{inv.subtitle}</div>
                </div>
                <div className="px-5 py-4 space-y-4">
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">Construction</div>
                    <div className="space-y-2">
                      {inv.construction.map((s, i) => (
                        <div key={i} className="flex gap-3 items-start">
                          <span className="text-[8px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i+1}.</span>
                          <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{s}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="border-l-2 border-primary/30 pl-3">
                    <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-1">Prior art delta</div>
                    <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{inv.prior_art_delta}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Allied nation profiles */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§3 — Allied Nation Interoperability Profiles</div>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-5 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/60 bg-primary/5">
              <span>Nation</span><span>Org / Platform</span><span>GNSS</span><span>PKI</span><span>MNRB effort</span>
            </div>
            {ALLIED_PROGRAMS.map(a => (
              <div key={a.nation} className="grid grid-cols-5 px-4 py-3 border-b border-border/40 last:border-0 items-start gap-2">
                <div className="text-[9px] font-mono font-bold text-foreground">{a.nation}</div>
                <div className="text-[8px] font-mono text-muted-foreground">{a.org}</div>
                <div className="text-[8px] font-mono text-primary">{a.gnss}</div>
                <div className="text-[8px] font-mono text-muted-foreground">{a.pki}</div>
                <div className="text-[8px] font-mono text-muted-foreground leading-snug">{a.note}</div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The coalition relay chain is one Merkle root. Every vessel, every nation.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            MNRB deploys as a software update to the SCR ground collection node — no changes to allied vessel hardware or relay agents are required for Five Eyes and NATO partners whose PKI root certificates are pre-enrolled. Allied relay agent provisioning (the four ARF fields) takes under an hour per vessel class and can be done remotely. Joint interoperability testing can be conducted using simulated receipts before live operations.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Coalition Integration Brief
            </a>
            <Link href="/maritime-mesh-relay"      className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Maritime Relay →</Link>
            <Link href="/electronic-warfare-chain" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">EW Chain →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-MNR-001 Rev A · 2026</div>
          <div>GP-#298 (MNRB), GP-#299 (ARF): preparing stage — not yet filed. NATO, Five Eyes, JMSDF, Marine Nationale are references to real alliance and military structures — no affiliation or partnership implied. NATO STANAG references are to publicly available documents. PKI cross-certification parameters are operational details requiring bilateral agreement — the ARF defines the format, not the specific key material.</div>
        </div>
      </div>
    </div>
  );
}
