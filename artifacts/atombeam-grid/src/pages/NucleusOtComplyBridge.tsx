import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "OTSC-CR",
    gp: "GP-#613",
    pcm: "PCM-D",
    title: "OTComply SDK Channel Receipt",
    summary:
      "A tamper-evident channel receipt generated at GP SDK handshake with the OTComply compliance platform. The receipt binds the initiating facility HMAC identity, the NTP-anchored session timestamp, the keyed channel token, and the prevRoot from the facility's ongoing SpiderClaw chain — proving the SDK channel opened under governed, chain-connected conditions and not as an isolated out-of-band transmission. OTComply returns a counter-signed acknowledgement receipt completing the mutual-receipt handshake.",
    claims: [
      "OTSC.1 — channel identity: SDK handshake binds facility HMAC identity to session token before first data byte transits",
      "OTSC.2 — chain continuity: prevRoot from SpiderClaw chain embedded in SDK handshake receipt — channel cannot be forged offline",
      "OTSC.3 — timestamp binding: NTP-anchored session open timestamp committed to channel receipt before any evidence is transmitted",
      "OTSC.4 — OTComply ack: OTComply platform returns a counter-signed acknowledgement receipt completing mutual-receipt handshake",
    ],
    standards: "NIST SP 800-52 · ICS-CERT channel integrity guidance · OTComply SDK v2 · NRC 10 CFR 73.54 offsite reporting",
  },
  {
    code: "OTNC-CR",
    gp: "GP-#614",
    pcm: "PCM-DI",
    title: "Nucleus Compressed OTComply Relay",
    summary:
      "Application of the Nucleus™ codec to the OTComply evidence stream for offsite relay from air-gapped nuclear facilities. Nucleus achieves >90% payload compression while preserving CRTA chain receipt integrity — the hash chain covers the compressed payload, not the raw stream. The decompression key is bound inside the OTSC-CR channel receipt so the OTComply platform can verify the stream without contacting the facility. The compressed stream fits inside a standard 9.6 kbps SATCOM uplink with headroom for CRTA overhead.",
    claims: [
      "OTNC.1 — compression-aware chaining: CRTA chain covers compressed payload; hash computed post-Nucleus encode, pre-transmission",
      "OTNC.2 — key binding: decompression parameters embedded in OTSC-CR so OTComply receives a self-contained decompression bundle",
      "OTNC.3 — satellite-link compatibility: compressed stream fits inside standard 9.6 kbps SATCOM uplink with headroom for CRTA overhead",
      "OTNC.4 — integrity preservation: Nucleus encode/decode deterministic; round-trip SHA-256 of decompressed payload matches pre-encode hash",
    ],
    standards: "NIST SP 800-175B · IEC 62351 data integrity · Nucleus SDK r3 · IEC 62443-3-3 SR 3.9",
  },
  {
    code: "OTPC-CR",
    gp: "GP-#615",
    pcm: "PCM-DII",
    title: "PCM RTOS Governance Gate for OTComply Bridge",
    summary:
      "Application of the AIGoverner™ RTOS four-gate governance model to every data packet transiting the Guardian Posse SDK → OTComply relay channel. Each packet is treated as an AI inference candidate: TSOV verifies the packet's declared scope matches its content type; ISRI validates input data range; MSOV confirms no cross-boundary memory access during encode; TPRF commits the packet timestamp to the chain before relay is permitted. Packets that fail any gate are killed and a failure receipt is stamped before OTComply is notified.",
    claims: [
      "OTPC.1 — packet-level governance: every SDK relay packet passes all four PCM RTOS gates before the channel transmits it",
      "OTPC.2 — kill-before-transit: gate failure terminates the packet and seals an OTPC-FAIL receipt; OTComply notified of the drop",
      "OTPC.3 — sub-millisecond gate latency: all four gates complete in <1ms measured at the RTOS tick level — no perceptible relay delay",
      "OTPC.4 — gate audit trail: OTPC-CR embeds all four gate pass/fail states per packet — OTComply can audit individual packet governance",
    ],
    standards: "IEC 61508 SIL-2 runtime control · NERC CIP-007 audit logging · PCM-RTOS v4 · NIST SP 800-82 Rev 3",
  },
  {
    code: "OTBD-CR",
    gp: "GP-#616",
    pcm: "PCM-DIII",
    title: "Brown Federal Offsite Deployment Channel Receipt",
    summary:
      "End-to-end chain receipt binding the Brown Federal Services nuclear facility scan origin to the OTComply platform ingest confirmation — a single tamper-evident proof of the complete offsite relay. The OTBD-CR nests OTSC-CR (channel open), OTNC-CR (compression proof), OTPC-CR (governance gate log), and the OTComply platform counter-receipt in a Merkle-structured JSON bundle. An NRC or CMMC auditor can verify the bundle with public keys only — no access to the facility or OTComply platform required.",
    claims: [
      "OTBD.1 — end-to-end bundle: OTBD-CR nests all four sub-receipts in a single Merkle-structured JSON bundle",
      "OTBD.2 — dual-regulator evidence: same bundle satisfies NRC 73.54 offsite reporting and CMMC L2 incident documentation simultaneously",
      "OTBD.3 — auditor-portable: OTBD-CR is self-verifying with public keys only; no facility or OTComply platform access required at audit time",
      "OTBD.4 — air-gap survivability: bundle generated and signed inside facility before relay; loss of relay channel does not corrupt receipt — delivered on reconnect with gap timestamps",
    ],
    standards: "NRC 10 CFR 73.54 · CMMC L2 · NIST SP 800-92 · ICS-CERT · IEC 62443-3-3 SR 6.2",
  },
];

export default function NucleusOtComplyBridge() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);

  async function runDemo(scenario: "clean" | "fail") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const record = {
      facilityId: "brown-federal-services · NRC-site-047",
      sessionToken: "sess-" + Date.now().toString(16),
      prevSpiderClawRoot: scenario === "clean" ? "sha256:a3f9c2d1b84e09f6" : "MISSING",
      facilityHmac: scenario === "clean" ? "hmac:8b2e4d6f1c7a3e09" : "UNVERIFIED",
      nucleusRatio: scenario === "clean" ? 0.914 : null,
      pcmGates: {
        tsov: scenario === "clean",
        isri: scenario === "clean",
        msov: scenario === "clean",
        tprf: scenario === "clean",
      },
      otcomplyAck: scenario === "clean" ? "receipt-ingested · counter-signed" : null,
      timestamp: new Date().toISOString(),
    };
    const msg = new TextEncoder().encode(JSON.stringify(record));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, msg);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "OTSC-CR REJECTED: facility HMAC unverified + SpiderClaw prevRoot missing — SDK channel cannot open without chain continuity proof · OTPC-CR: TSOV gate FAIL — packet scope mismatch, packet killed before transit · OTBD-CR: bundle incomplete, relay blocked", tag });
    } else {
      setDemoResult({ ok: true, msg: "OTSC-CR ACCEPTED: facility HMAC bound + SpiderClaw prevRoot sha256:a3f9…f6 verified · OTNC-CR: Nucleus compression 91.4%, chain integrity preserved · OTPC-CR: TSOV✓ ISRI✓ MSOV✓ TPRF✓ all packets cleared · OTBD-CR: end-to-end bundle sealed, OTComply counter-signed", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-orange-400 font-semibold">FAM-OB</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#613–#616 · PREPARING</span>
        <span>PCM-D–DIII</span>
        <span>OTCOMPLY SDK BRIDGE · NUCLEUS OFFSITE RELAY · PCM RTOS GATE</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">OTComply SDK Bridge</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            FAM-OB is the governed connection layer between an air-gapped nuclear facility and the
            OTComply compliance platform. Four inventions close the offsite relay gap: OTSC-CR (SDK
            channel receipt), OTNC-CR (Nucleus compressed relay), OTPC-CR (PCM RTOS packet governance
            gate), and OTBD-CR (Brown Federal end-to-end deployment channel receipt). Every byte is
            gated, compressed, and sealed before it leaves the facility — and the entire relay is
            auditor-verifiable from public keys alone.
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-orange-400">The offsite relay gap</h2>
          <p className="text-sm text-muted-foreground">
            Nuclear facilities operate air-gapped by regulation. When compliance evidence must reach
            an offsite platform — OTComply, a CMMC C3PAO, an NRC inspector — the transmission is
            currently unreceipted. The file leaves the facility and arrives at the destination with
            no tamper-evident chain binding origin, compression integrity, and governance gate status
            into a single auditor-verifiable proof.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-OB: evidence file copied to USB, transported offsite, uploaded to OTComply.
            No chain of custody. No compression integrity check. No governance gate on the data
            in transit. The auditor trusts the file arrived intact — but has no proof.
            <br />
            <span className="text-orange-400">After FAM-OB:</span>{" "}
            OTSC-CR receipts the channel open. OTNC-CR seals compression integrity. OTPC-CR gates
            every packet through all four PCM RTOS pillars. OTBD-CR bundles the full chain into one
            auditor-portable proof. The USB is optional — the receipt is not.
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-physics-ai" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← FAM-PI Physics-Informed AI
          </Link>
          <a href="/on-prem-deploy" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            On-Prem Deploy Guide →
          </a>
          <a href="/guardian-qs/partners/brown-ai" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            Brown Federal Partner Story →
          </a>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-OB Bridge Inventions · GP-#613–#616
          </h2>
          <div className="space-y-2">
            {INVENTIONS.map((inv, i) => (
              <div key={inv.code} className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-card/60 transition-colors"
                  onClick={() => setOpen(open === i ? null : i)}
                >
                  <div>
                    <span className="font-mono text-xs text-orange-400 mr-3">{inv.code}</span>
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
                          <span className="text-orange-400/60">›</span>{c}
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

        <div className="rounded-xl border border-orange-500/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — OTSC-CR, OTPC-CR &amp; OTBD-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates a clean SDK channel handshake (all receipts sealed) vs a failed handshake (missing facility HMAC + SpiderClaw chain break + PCM RTOS gate failure).</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Clean channel — facility HMAC verified + chain continuity + all PCM gates pass"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Broken chain — missing HMAC + SpiderClaw prevRoot absent + TSOV gate failure"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">OTSC-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-OB · 4 bridge inventions · GP-#613–#616 · PCM-D–DIII · stage: preparing</div>
          <div>Standards: NRC 10 CFR 73.54 · CMMC L2 · NIST SP 800-52 · IEC 62443-3-3 · IEC 62351 · NERC CIP-007 · contact: kojie@kojie.works</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
