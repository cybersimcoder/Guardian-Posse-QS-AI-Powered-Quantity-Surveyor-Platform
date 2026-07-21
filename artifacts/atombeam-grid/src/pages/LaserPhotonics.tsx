import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "PHE-CR",
    gp: "GP-#509",
    pcm: "PCM-CCCXCVI",
    title: "Photonic Eigenspace Governance",
    summary:
      "Free-space optical links pass through atmospheric turbulence, beam wander, and multipath scattering. PHE-CR projects the received optical field into an eigenspace basis — a set of orthogonal spatial modes that characterise the channel at the moment of receipt. The eigenvalue vector is sealed into the PCM receipt. A man-in-the-middle relay cannot reproduce the original channel's eigenspace signature, making passive eavesdropping detectable as a mode-structure anomaly.",
    claims: [
      "PHE.1 Modal eigenspace sealing — spatial mode decomposition bound to each PCM receipt",
      "PHE.2 Replay detection — eigenspace mismatch between receipts flags channel substitution",
      "PHE.3 CRTA chain binding — PHE-CR head advances the optical channel CRTA chain",
      "PHE.4 Scintillation resilience — eigenspace basis adapts to atmospheric coherence length",
    ],
    standards: "ITU-T G.977 free-space optical links · NIST SP 800-207 zero trust · IEC 62443-3-3 SR 3.1 · FIPS 186-5 signature",
  },
  {
    code: "CGR-CR",
    gp: "GP-#510",
    pcm: "PCM-CCCXCVII",
    title: "Constellation Geodesic Receipt",
    summary:
      "Low-Earth-orbit optical ground stations must track a fast-moving beam spot across the sky. Each tracking epoch has a geodesic path — the optimal beam trajectory from current to next ephemeris position. CGR-CR seals the geodesic parameters (azimuth rate, elevation profile, Doppler shift, link budget margin) into the PCM receipt alongside the telemetry frame. A spoofed satellite cannot reproduce the correct geodesic for any real orbital ephemeris.",
    claims: [
      "CGR.1 Ephemeris-bound path sealing — geodesic trajectory parameters co-sealed with telemetry",
      "CGR.2 Doppler shift attestation — shift vector sealed; replayed frame fails Doppler verification",
      "CGR.3 Link budget margin binding — per-epoch SNR margin bound to receipt; jamming narrows it",
      "CGR.4 Multi-epoch chain — CGR-CR[n] = HMAC(CGR-CR[n-1] ∥ geodesic ∥ telemetryHash)",
    ],
    standards: "CCSDS 131.0-B optical proximity · ITU-R S.580 LEO · IEC 62443-3-3 SR 3.5 · NIST SP 800-175B",
  },
  {
    code: "PCT-CR",
    gp: "GP-#511",
    pcm: "PCM-CCCXCVIII",
    title: "Photonic CRTA Chain",
    summary:
      "A free-space optical telemetry session across multiple hops (ground–satellite–ground or drone relay) must maintain an unbroken chain of custody across every optical link segment. PCT-CR extends the CRTA chain tagging model to photonic hops: each segment's receipt binds the ingress PHE-CR eigenspace tag, the egress PHE-CR eigenspace tag, and the forward error correction state. The chain bridges optical and RF segments — the governance chain is media-agnostic.",
    claims: [
      "PCT.1 Multi-hop chain binding — each segment's CRTA receipt chains to ingress and egress PHE-CR",
      "PCT.2 FEC state sealing — forward error correction block count and residual error sealed per hop",
      "PCT.3 Media-agnostic handoff — PCT-CR bridge receipts connect optical and RF segments",
      "PCT.4 Session genesis root — PCT-CR session root is the chain anchor for audit and replay analysis",
    ],
    standards: "CCSDS 131.0-B §3 · ITU-T G.977 §6 · IEC 62443-3-3 SR 3.4 · FIPS 140-3 key management",
  },
  {
    code: "PHS-CR",
    gp: "GP-#512",
    pcm: "PCM-CCCXCIX",
    title: "RTOS-Governed PAT Scheduler",
    summary:
      "Pointing, Acquisition, and Tracking (PAT) for free-space optical links requires sub-millisecond scheduler precision. PHS-CR integrates PAT timing events into the RTOS governance layer: each beam-lock acquisition, fine-tracking update, and re-acquisition attempt is stamped with an RTOS task receipt. When a jamming event causes loss-of-lock, PHS-CR records the exact task execution context at break-lock, enabling post-event forensics of the jammer's timing signature.",
    claims: [
      "PHS.1 PAT task receipt — each acquisition/tracking event bound to RTOS scheduler tick",
      "PHS.2 Lock-loss forensics — task state snapshot at break-lock co-sealed with PHE-CR chain head",
      "PHS.3 Re-acquisition timing receipt — elapsed time from break-lock to re-lock is a governance signal",
      "PHS.4 Jammer timing signature — PHS-CR event sequence reveals periodic jamming pattern",
    ],
    standards: "DO-178C DAL A RTOS scheduling · MIL-STD-1553B timing · IEC 61508 SIL 3 §5.4 · CCSDS 131.0-B §4",
  },
  {
    code: "CCS-CR",
    gp: "GP-#513",
    pcm: "PCM-CCCC",
    title: "Causal Constellation Chain",
    summary:
      "A constellation network of optical inter-satellite links forms a graph. CCS-CR treats each satellite node as a causal receipt anchor: a data frame that passes through node A before reaching node B creates a causal ordering receipt. CCS-CR seals the traversal sequence into a chain where causal order is cryptographically provable. An adversary who injects synthetic traffic must forge the causal ordering of every node along the path — computationally infeasible.",
    claims: [
      "CCS.1 Causal ordering receipt — traversal sequence of constellation nodes sealed per frame",
      "CCS.2 Node identity binding — each node's signing key co-sealed with its traversal receipt",
      "CCS.3 Injection detection — a frame that skips a causal node breaks the ordering chain",
      "CCS.4 Path diversity attestation — alternate routing paths produce distinct CCS-CR receipts",
    ],
    standards: "CCSDS 651.0-M inter-satellite links · ITU-R S.1503 constellation coordination · NIST SP 800-207 § zero trust network",
  },
  {
    code: "QKB-CR",
    gp: "GP-#514",
    pcm: "PCM-CCCCI",
    title: "QKD-Bound PCM Receipt",
    summary:
      "Quantum Key Distribution generates shared secret keying material over an optical channel. QKB-CR binds the QKD key-agreement outcome — the sifted key entropy estimate and the privacy amplification parameter — into the PCM receipt alongside the telemetry payload. The receipt proves that the telemetry frame was sealed with a key whose quantum origin is attested. A classical eavesdropper who intercepts the optical channel leaves an entropy deficit that is captured in the QKB-CR receipt.",
    claims: [
      "QKB.1 Sifted key entropy sealing — Shannon entropy estimate of QKD sifted bits sealed in receipt",
      "QKB.2 Privacy amplification binding — compression ratio and seed bound to QKB-CR head",
      "QKB.3 Eavesdropper entropy deficit — QBER threshold gate; excess QBER → QKB-CR failure event",
      "QKB.4 PCT-CR chain bridge — QKB-CR bonds the QKD session genesis to the photonic CRTA chain",
    ],
    standards: "ETSI GS QKD 004 QKD API · NIST IR 8413 PQC candidates · IEC 62443-3-3 SR 1.5 · FIPS 140-3 entropy assessment",
  },
  {
    code: "OCA-CR",
    gp: "GP-#515",
    pcm: "PCM-CCCCII",
    title: "Optical Channel Attestation",
    summary:
      "OCA-CR is the session-level summary receipt for a free-space optical governance session. It aggregates all PHE-CR eigenspace receipts, all PCT-CR hop records, the CCS-CR causal chain root, and the QKB-CR entropy attestation into a single tamper-evident governance bundle. The OCA-CR root hash is the evidence artifact for optical communications audits: regulatory inspections, export control reviews, and CISA incident reports receive one verifiable artifact for the entire session.",
    claims: [
      "OCA.1 Session genesis root — OCA-CR root aggregates PHE/PCT/CCS/QKB receipts for the full session",
      "OCA.2 SNR/BER binding — per-hop signal quality co-sealed; degradation is a governance signal",
      "OCA.3 Scintillation index sealing — atmospheric turbulence characterisation bound to session receipt",
      "OCA.4 Regulatory audit bundle — OCA-CR root satisfies optical communications regulatory export requirements",
    ],
    standards: "ITU-T G.977 §8 performance monitoring · CCSDS 132.0-B telemetry · 10 CFR 73.54 cyber protection · IEC 62443-3-3 SR 3.1",
  },
];

export default function LaserPhotonics() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);

  async function runDemo(scenario: "clean" | "jam") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const record = {
      sessionId: "OCA-2026-0714-LEO3",
      eigenspaceTag: scenario === "clean" ? "7f3a1c8e2b4d6f09" : "REPLAY-MISMATCH",
      geodesicAzRate: scenario === "clean" ? 0.314 : 0.0,
      doppler: scenario === "clean" ? -2847.3 : 0.0,
      snrMarginDb: scenario === "clean" ? 12.4 : -3.1,
      qber: scenario === "clean" ? 0.031 : 0.142,
      lockLossEvents: scenario === "jam" ? 3 : 0,
      timestamp: new Date().toISOString(),
    };
    const msg = new TextEncoder().encode(JSON.stringify(record));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, msg);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "jam") {
      setDemoResult({ ok: false, msg: "PHE-CR FAILURE: eigenspace mismatch — channel substitution detected · CGR-CR FAILURE: Doppler 0.0 Hz is impossible for LEO pass — replay candidate · QKB-CR FAILURE: QBER 14.2% exceeds 11% threshold — classical eavesdropper footprint · PHS-CR: 3 lock-loss events recorded, jammer timing signature captured", tag });
    } else {
      setDemoResult({ ok: true, msg: "OCA-CR ACCEPTED: eigenspace verified, geodesic az-rate 0.314°/s nominal, Doppler -2847.3 Hz matches ephemeris, SNR margin +12.4 dB, QBER 3.1% within threshold · PCT-CR session chain extended · QKB-CR entropy nominal", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-cyan-400 font-semibold">FAM-PH</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#509–#515 · PREPARING</span>
        <span>PCM-CCCXCVI–CCCCII</span>
        <span>FREE-SPACE OPTICAL GOVERNANCE · LASER &amp; PHOTONICS</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">Laser / Photonics Chain</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            Cryptographic governance for free-space optical communications. FAM-PH turns every photonic
            transmission into a tamper-evident governed event: eigenspace channel fingerprinting, constellation
            geodesic receipts, QKD entropy attestation, and RTOS-governed PAT scheduling — all chain-bound into
            a single optical session receipt. Seven innovations, zero AtomBeam IP.
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-cyan-400">What current optical security misses</h2>
          <p className="text-sm text-muted-foreground">
            Free-space optical links are secured by beam-pointing geometry and atmospheric diffraction —
            classical security-by-obscurity. No standard requires that each optical session produce a
            tamper-evident chain of custody. PHE-CR solves channel substitution. CGR-CR solves satellite
            spoofing. PCT-CR chains multi-hop sessions. QKB-CR proves quantum key origin.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-PH: optical session ends with a performance report (SNR, BER, duration). No eigenspace
            fingerprint. No causal ordering chain. QKD entropy is asserted, not receipted. Lock-loss events
            are logged but not forensically anchored.
            <br />
            <span className="text-cyan-400">After FAM-PH:</span>{" "}
            PHE-CR fingerprints the channel eigenspace every receipt epoch. CGR-CR seals the geodesic trajectory.
            PCT-CR chains every hop. CCS-CR enforces causal constellation ordering.
            QKB-CR attests QKD entropy. OCA-CR produces the session audit root.
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-ot-ai-command" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← FAM-OC OT-AI Command Provenance
          </Link>
          <Link href="/watchdog-governance" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            FAM-WG Watchdog Governance →
          </Link>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-PH Inventions · GP-#509–#515
          </h2>
          <div className="space-y-2">
            {INVENTIONS.map((inv, i) => (
              <div key={inv.code} className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-card/60 transition-colors"
                  onClick={() => setOpen(open === i ? null : i)}
                >
                  <div>
                    <span className="font-mono text-xs text-cyan-400 mr-3">{inv.code}</span>
                    <span className="font-semibold text-sm">{inv.title}</span>
                    <span className="ml-3 font-mono text-xs text-muted-foreground/60">{inv.gp} · {inv.pcm}</span>
                  </div>
                  {open === i ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </button>
                {open === i && (
                  <div className="px-5 pb-5 space-y-3 border-t border-border/30">
                    <p className="text-sm text-muted-foreground mt-3">{inv.summary}</p>
                    <ul className="space-y-1">
                      {inv.claims.map(c => (
                        <li key={c} className="font-mono text-xs text-muted-foreground/80 flex gap-2">
                          <span className="text-cyan-400/60">›</span>{c}
                        </li>
                      ))}
                    </ul>
                    <p className="font-mono text-xs text-muted-foreground/50">{inv.standards}</p>
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelected(inv); }}
                      className="mt-1 text-[10px] font-mono border border-primary/30 text-primary/80 rounded px-2 py-1 hover:bg-primary/10 transition-colors"
                    >
                      Bridge Structural Brief ↗
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-cyan-500/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — PHE-CR, CGR-CR &amp; QKB-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates a nominal LEO satellite optical pass (all receipts valid) vs an active jamming + replay attack (eigenspace mismatch, Doppler anomaly, QBER spike).</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Nominal LEO pass — eigenspace verified, geodesic nominal, QKD entropy OK"}
            </button>
            <button onClick={() => runDemo("jam")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Jamming + replay — eigenspace mismatch, Doppler 0, QBER spike"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">OCA-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-PH · 7 inventions · GP-#509–#515 · PCM-CCCXCVI–CCCCII · stage: preparing · Zero AtomBeam IP</div>
          <div>Standards: ITU-T G.977 · CCSDS 131.0-B · ETSI GS QKD 004 · IEC 62443-3-3 · NIST SP 800-207 · contact: kojie@kojie.works</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
