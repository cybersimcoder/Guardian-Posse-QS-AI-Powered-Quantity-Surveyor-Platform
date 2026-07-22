import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle, Loader2, Brain, GitBranch, Network, TrendingDown } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";
import { API_BASE } from "@/lib/api";

const INVENTIONS = [
  {
    code: "OTSC-CR",
    gp: "GP-#613",
    pcm: "PCM-D",
    title: "OTComply SDK Channel Receipt",
    family: "relay",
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
    family: "relay",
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
    family: "relay",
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
    family: "relay",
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
  // ── FAM-OBI Extension · GP-#617–#620 ──────────────────────────────────────
  {
    code: "OTPI-CR",
    gp: "GP-#617",
    pcm: "PCM-DIV",
    title: "OTComply Parsed Intelligence Receipt",
    family: "intelligence",
    summary:
      "A CRTA-chained parsed intelligence receipt generated when the Guardian Posse document intelligence engine processes a raw OTComply intake record. The receipt binds the SHA-256 document hash, the AI parser version, the extracted regulatory citation count, the risk score, and the prevOtpiTag from the ongoing parse chain — proving the parse was performed at a specific time on a specific document without retroactive relabeling. Each parse advances the OTPI chain; auditors can walk the chain to reconstruct the complete parse history of an OTComply intake queue.",
    claims: [
      "OTPI.1 — doc-hash binding: parse receipt binds SHA-256(docText) before any AI inference runs — document cannot be substituted post-parse",
      "OTPI.2 — chain continuity: prevOtpiTag from prior parse embedded in receipt; a gap in the parse chain is detectable without the original docs",
      "OTPI.3 — parser version lock: parserVersion string committed to receipt — model version swaps are chain-visible events, not silent upgrades",
      "OTPI.4 — risk score immutability: riskScore committed at parse time; auditor can verify the score was not adjusted after initial parse",
    ],
    standards: "NIST AI RMF 1.0 GOVERN 1.1 · EU AI Act Art. 13 (Transparency) · CMMC L2 AU.L2-3.3.1 · NRC 10 CFR 73.54 · ISO/IEC 42001 §9.1",
  },
  {
    code: "OTAG-CR",
    gp: "GP-#618",
    pcm: "PCM-DV",
    title: "OTComply AI Governance Compliance Extraction Receipt",
    family: "intelligence",
    summary:
      "A multi-framework AI governance compliance vector extracted from each parsed OTComply document and chained to its OTPI-CR. The extraction maps document content against four concurrent frameworks: EU AI Act 2024/1689 (Transparency/Human Oversight/Robustness/Accountability/Data Governance), NIST AI RMF 1.0 (GOVERN/MAP/MEASURE/MANAGE), EO 14110 §4 (Safety/Security/Privacy/Equity/Innovation), and ISO/IEC 42001:2023. Each pillar receives a 0–100 coverage score; the vector is HMAC-chained to the OTPI-CR prevTag — drift in governance coverage is chain-detectable without re-running the AI.",
    claims: [
      "OTAG.1 — multi-framework simultaneous extraction: four AI governance frameworks scored in a single inference pass; no framework can be omitted without a chain break",
      "OTAG.2 — pillar-level granularity: per-pillar scores committed to receipt — auditor can identify which pillar degraded without full re-parse",
      "OTAG.3 — chain binding to OTPI: OTAG receipt embeds OTPI-CR tag as prevRoot; governance vector cannot be attributed to a different document",
      "OTAG.4 — zero-AI-content guard: if document contains no AI-relevant content, all pillar scores committed as 0 — prevents score inflation by non-AI documents",
    ],
    standards: "EU AI Act 2024/1689 Art. 9–15 · NIST AI RMF 1.0 · EO 14110 §4 · ISO/IEC 42001:2023 · CMMC L2 CA.L2-3.12.1",
  },
  {
    code: "OTRG-CR",
    gp: "GP-#619",
    pcm: "PCM-DVI",
    title: "OTComply Regulatory Citation Graph Receipt",
    family: "intelligence",
    summary:
      "A Merkle-anchored directed citation graph built incrementally from parsed OTComply document intelligence. Each parse adds directed edges: (docHash → standardId → clause → coverage). The graph root is re-anchored on every edge addition via HMAC-SHA-256 over the serialized edge list and the prior anchorTag — any retroactive edge insertion or deletion invalidates the current anchor. The graph answers cross-document traceability queries — 'which documents cover CMMC AC.L2-3.1.3?' — without re-reading documents. Auditors receive the anchor tag + edge count to locally verify graph integrity.",
    claims: [
      "OTRG.1 — Merkle re-anchoring: every edge addition re-derives the graph root via HMAC over serialized edges + prior anchor; retroactive edits are detectable",
      "OTRG.2 — cross-document traceability: graph supports per-standard coverage queries across all parsed documents without re-running AI",
      "OTRG.3 — coverage tristate: each edge carries a 'full | partial | gap' label committed to the graph — coverage inflation is chain-detectable",
      "OTRG.4 — incremental anchoring: anchor advances monotonically — a gap in anchor progression signals a missed parse",
    ],
    standards: "NIST SP 800-53 SA-4 · CMMC L2 CA.L2-3.12.3 · IEC 62443-3-3 SR 7.8 · NIST AI RMF 1.0 MAP 5.2 · EU AI Act Art. 11",
  },
  {
    code: "OTDD-CR",
    gp: "GP-#620",
    pcm: "PCM-DVII",
    title: "OTComply Cross-Document Drift Detection Chain",
    family: "intelligence",
    summary:
      "Continuous compliance posture drift detection across the OTComply intake corpus. After each parsed document produces an OTAG-CR governance vector, the vector is compared against the running baseline (mean of all prior OTAG vectors per framework). The drift score is the mean absolute deviation across frameworks. If drift exceeds the alert threshold, an OTDD-ALERT receipt is stamped and chained — creating an out-of-band signal an NRC or CMMC auditor can query without scanning the full parse log. The OTDD chain runs independently of the OTPI chain, enabling stand-alone drift-chain audit.",
    claims: [
      "OTDD.1 — baseline-relative drift: drift score computed as mean absolute deviation from running baseline — catches posture decay even if absolute scores remain 'passing'",
      "OTDD.2 — independent chain: OTDD-CR chain runs parallel to OTPI-CR; auditor can audit drift without access to parsed document content",
      "OTDD.3 — alert stamping before intake: OTDD-ALERT receipt is stamped at drift detection time, not audit time — prevents retroactive suppression",
      "OTDD.4 — per-framework delta: delta committed per governance framework — auditor identifies which framework degraded without full re-parse",
    ],
    standards: "NIST AI RMF 1.0 MEASURE 2.5 · EU AI Act Art. 72 (Post-Market) · CMMC L2 CA.L2-3.12.3 · NRC 10 CFR 73.54(d) (continuous monitoring)",
  },
];

const FAMILY_COLOR: Record<string, string> = {
  relay:        "text-orange-400",
  intelligence: "text-violet-400",
};

const FAMILY_LABEL: Record<string, string> = {
  relay:        "SDK Relay Layer",
  intelligence: "Intelligence Layer (NEW)",
};

interface ParseLiveResult {
  ok: boolean;
  riskScore?: number;
  summary?: string;
  gaps?: string[];
  findings?: string[];
  citations?: { standardId: string; clause: string; coverage: string }[];
  receipts?: Record<string, { tag: string; overall?: number; driftScore?: number; alert?: boolean; edgesAdded?: number; invention: string; desc: string }>;
  error?: string;
  detail?: string;
}

export default function NucleusOtComplyBridge() {
  const [open, setOpen]       = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);

  // SDK relay demo
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning]       = useState(false);

  // Live intelligence parse demo
  const [docText, setDocText]       = useState("");
  const [parseResult, setParseResult] = useState<ParseLiveResult | null>(null);
  const [parsing, setParsing]       = useState(false);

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
      pcmGates: { tsov: scenario === "clean", isri: scenario === "clean", msov: scenario === "clean", tprf: scenario === "clean" },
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

  async function runParse() {
    if (!docText.trim() || docText.trim().length < 20) return;
    setParsing(true);
    setParseResult(null);
    try {
      const r = await fetch(`${API_BASE}/otcomply/intelligence/parse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docText, docName: "live-demo-document", sourceId: "bridge-demo" }),
      });
      const data = await r.json() as ParseLiveResult;
      setParseResult(data);
    } catch (e: any) {
      setParseResult({ ok: false, error: "network_error", detail: e?.message });
    }
    setParsing(false);
  }

  const relayInventions = INVENTIONS.filter(i => i.family === "relay");
  const intelInventions = INVENTIONS.filter(i => i.family === "intelligence");

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-orange-400 font-semibold">FAM-OB + FAM-OBI</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#613–#620 · PREPARING</span>
        <span>PCM-D–DVII</span>
        <span>OTCOMPLY SDK BRIDGE · NUCLEUS OFFSITE RELAY · PCM RTOS GATE · DOCUMENT INTELLIGENCE</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">OTComply SDK Bridge &amp; Intelligence</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            Eight inventions across two layers. The <span className="text-orange-400 font-semibold">SDK Relay Layer</span> (FAM-OB,
            GP-#613–#616) governs, compresses, and receipts every compliance byte from an air-gapped nuclear facility to
            OTComply. The <span className="text-violet-400 font-semibold">Intelligence Layer</span> (FAM-OBI, GP-#617–#620)
            transforms those raw OTComply records into structured AI governance evidence — parsed, scored against four frameworks,
            mapped into a Merkle-anchored citation graph, and continuously monitored for compliance posture drift.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-orange-500/20 bg-card/30 p-5 space-y-2">
            <div className="text-xs font-mono text-orange-400 font-semibold">SDK RELAY LAYER · GP-#613–#616</div>
            <p className="text-sm text-muted-foreground">The offsite relay gap: evidence leaves a nuclear facility with no tamper-evident chain of custody. FAM-OB closes it — OTSC-CR receipts the channel open, OTNC-CR seals Nucleus compression integrity, OTPC-CR gates every packet through all four PCM RTOS pillars, OTBD-CR bundles the full chain into one auditor-portable proof.</p>
          </div>
          <div className="rounded-xl border border-violet-500/20 bg-card/30 p-5 space-y-2">
            <div className="text-xs font-mono text-violet-400 font-semibold">INTELLIGENCE LAYER · GP-#617–#620</div>
            <p className="text-sm text-muted-foreground">Raw OTComply intake records are compliance data, not intelligence. FAM-OBI makes them intelligence — OTPI-CR chains every AI parse to a specific document hash, OTAG-CR extracts a four-framework AI governance vector, OTRG-CR builds a Merkle-anchored citation graph, OTDD-CR detects posture drift across the corpus.</p>
          </div>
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

        {/* SDK Relay Inventions */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-orange-400/70">
            SDK Relay Layer · FAM-OB · GP-#613–#616
          </h2>
          <div className="space-y-2">
            {relayInventions.map((inv, i) => (
              <InventionRow key={inv.code} inv={inv} idx={i} open={open} setOpen={setOpen} setSelected={setSelected} />
            ))}
          </div>
        </div>

        {/* Intelligence Inventions */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-violet-400/70">
            Intelligence Layer · FAM-OBI · GP-#617–#620
          </h2>
          <div className="space-y-1 text-xs text-muted-foreground font-mono mb-3 flex gap-4 flex-wrap">
            <span className="flex items-center gap-1.5"><Brain className="w-3 h-3 text-violet-400" />OTPI-CR — Parse &amp; Chain</span>
            <span className="flex items-center gap-1.5"><Network className="w-3 h-3 text-violet-400" />OTAG-CR — AI Gov Vector</span>
            <span className="flex items-center gap-1.5"><GitBranch className="w-3 h-3 text-violet-400" />OTRG-CR — Citation Graph</span>
            <span className="flex items-center gap-1.5"><TrendingDown className="w-3 h-3 text-violet-400" />OTDD-CR — Drift Detection</span>
          </div>
          <div className="space-y-2">
            {intelInventions.map((inv, i) => (
              <InventionRow key={inv.code} inv={inv} idx={relayInventions.length + i} open={open} setOpen={setOpen} setSelected={setSelected} />
            ))}
          </div>
        </div>

        {/* SDK Relay Demo */}
        <div className="rounded-xl border border-orange-500/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — SDK Relay (OTSC-CR, OTPC-CR, OTBD-CR)</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates a clean SDK channel handshake vs a failed handshake.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Clean channel — all receipts sealed"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Broken chain — HMAC missing + TSOV gate failure"}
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

        {/* Intelligence Parse Demo */}
        <div className="rounded-xl border border-violet-500/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — Document Intelligence (OTPI + OTAG + OTRG + OTDD)</h2>
          <p className="text-xs text-muted-foreground">
            Paste any compliance document text — NRC inspection report, ICS risk assessment, CMMC SSP excerpt, AI governance policy.
            The intelligence engine parses it with AI, scores it against four governance frameworks, updates the citation graph, and
            runs drift detection — all four CRTA receipts are returned.
          </p>
          <textarea
            className="w-full h-36 rounded-lg border border-border/40 bg-muted/20 px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground/40 resize-none focus:outline-none focus:ring-1 focus:ring-violet-400/50"
            placeholder={`Paste compliance document text here…\n\nExample: "This facility assessment covers NRC 10 CFR 73.54 cybersecurity requirements. The OT network segmentation between the safety instrumented system and the DCS was reviewed. Access control policies were verified against CMMC Level 2 AC domain requirements. The AI-assisted anomaly detection system in use was evaluated against EU AI Act transparency obligations and NIST AI RMF GOVERN function requirements…"`}
            value={docText}
            onChange={e => setDocText(e.target.value)}
          />
          <button
            onClick={runParse}
            disabled={parsing || docText.trim().length < 20}
            className="flex items-center gap-2 px-4 py-2 rounded bg-violet-600 text-white text-xs font-semibold hover:bg-violet-500 disabled:opacity-50 transition-colors"
          >
            {parsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Brain className="w-3.5 h-3.5" />}
            {parsing ? "Parsing + chaining…" : "Parse → OTPI-CR · OTAG-CR · OTRG-CR · OTDD-CR"}
          </button>

          {parseResult && (
            <div className={`rounded-lg border p-4 space-y-4 text-xs font-mono ${parseResult.ok ? "border-violet-400/20 bg-violet-400/5" : "border-destructive/30 bg-destructive/5"}`}>
              {!parseResult.ok ? (
                <div className="text-destructive flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>{parseResult.error}: {parseResult.detail}</div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-4 text-muted-foreground">
                    <span>Risk Score: <span className={`font-bold ${(parseResult.riskScore ?? 0) > 70 ? "text-destructive" : (parseResult.riskScore ?? 0) > 40 ? "text-yellow-400" : "text-primary"}`}>{parseResult.riskScore}/100</span></span>
                    <span>Citations: <span className="text-foreground">{parseResult.citations?.length ?? 0}</span></span>
                    <span>Gaps: <span className="text-foreground">{parseResult.gaps?.length ?? 0}</span></span>
                  </div>

                  {parseResult.summary && (
                    <p className="text-muted-foreground leading-relaxed">{parseResult.summary}</p>
                  )}

                  {(parseResult.findings?.length ?? 0) > 0 && (
                    <div>
                      <div className="text-violet-400 mb-1">Key Findings</div>
                      <ul className="space-y-0.5">
                        {parseResult.findings!.map((f, i) => (
                          <li key={i} className="text-muted-foreground/80">› {f}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(parseResult.gaps?.length ?? 0) > 0 && (
                    <div>
                      <div className="text-yellow-400 mb-1">Compliance Gaps</div>
                      <ul className="space-y-0.5">
                        {parseResult.gaps!.map((g, i) => (
                          <li key={i} className="text-muted-foreground/80">⚠ {g}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {parseResult.receipts && (
                    <div className="space-y-2 pt-2 border-t border-border/30">
                      <div className="text-violet-400">Chain Receipts</div>
                      {Object.entries(parseResult.receipts).map(([code, r]) => (
                        <div key={code} className="rounded border border-violet-400/15 bg-card/30 p-3 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-violet-300 font-semibold">{code}</span>
                            <span className="text-muted-foreground/50 text-[10px]">{r.invention}</span>
                          </div>
                          <div className="text-muted-foreground/70 text-[10px]">{r.desc}</div>
                          <div className="text-muted-foreground/50 break-all">tag: {r.tag.slice(0, 24)}…</div>
                          {r.overall !== undefined && (
                            <div>AI Gov Overall: <span className="text-foreground">{r.overall}/100</span></div>
                          )}
                          {r.driftScore !== undefined && (
                            <div className={r.alert ? "text-yellow-400" : "text-primary"}>
                              Drift Score: {r.driftScore}{r.alert ? " ⚠ ALERT" : " ✓ nominal"}
                            </div>
                          )}
                          {r.edgesAdded !== undefined && (
                            <div>Graph edges added: <span className="text-foreground">{r.edgesAdded}</span></div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-OB + FAM-OBI · 8 bridge inventions · GP-#613–#620 · PCM-D–DVII · stage: preparing</div>
          <div>Standards: NRC 10 CFR 73.54 · CMMC L2 · NIST SP 800-52 · IEC 62443-3-3 · IEC 62351 · NERC CIP-007 · EU AI Act 2024/1689 · NIST AI RMF 1.0 · EO 14110 · ISO/IEC 42001 · contact: kojie@kojie.works</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

interface InventionRowProps {
  inv: typeof INVENTIONS[number];
  idx: number;
  open: number | null;
  setOpen: (n: number | null) => void;
  setSelected: (i: PcmBridgeItem | null) => void;
}

function InventionRow({ inv, idx, open, setOpen, setSelected }: InventionRowProps) {
  const color = FAMILY_COLOR[inv.family] ?? "text-orange-400";
  return (
    <div className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-card/60 transition-colors"
        onClick={() => setOpen(open === idx ? null : idx)}
      >
        <div>
          <span className={`font-mono text-xs ${color} mr-3`}>{inv.code}</span>
          <span className="font-semibold text-sm">{inv.title}</span>
          <span className="ml-3 font-mono text-xs text-muted-foreground/60">{inv.gp} · {inv.pcm}</span>
        </div>
        {open === idx ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>
      {open === idx && (
        <div className="px-5 pb-5 space-y-3 border-t border-border/30">
          <p className="text-sm text-muted-foreground mt-3">{inv.summary}</p>
          <ul className="space-y-1">
            {inv.claims.map(c => (
              <li key={c} className={`font-mono text-xs text-muted-foreground/80 flex gap-2`}>
                <span className={`${color}/60`}>›</span>{c}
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
  );
}
