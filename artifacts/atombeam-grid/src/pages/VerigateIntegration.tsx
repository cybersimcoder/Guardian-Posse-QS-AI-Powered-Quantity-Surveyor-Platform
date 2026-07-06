import { useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "wouter";
import { Header } from "@/components/Header";
import {
  makeTrack,
  verifyPayload,
  SCENARIOS,
  type ScenarioKind,
  type EdgeTiming,
} from "@workspace/verigate-edge";
import {
  verifyReceiptDigest,
  type AttestationReceipt,
  type Verdict,
} from "@workspace/verigate-contract";

// ─── scenario meta ────────────────────────────────────────────────────────────
const SCENARIO_META: Record<
  ScenarioKind,
  { label: string; expected: Verdict; intent: string }
> = {
  clean: {
    label: "Clean pass",
    expected: "verified",
    intent: "Nominal encode → decode cycle, current codebook version.",
  },
  drifted: {
    label: "Codebook drift",
    expected: "caveated",
    intent: "Decoder reports an unknown codebook version — soft flag.",
  },
  corrupted: {
    label: "Silent corruption",
    expected: "rejected",
    intent: "Field mutated after checksum stamp — hard rejection.",
  },
  injected: {
    label: "Adversarial injection",
    expected: "rejected",
    intent: "Physically impossible value decoded — hard range rejection.",
  },
  incoherent: {
    label: "Cross-field incoherence",
    expected: "caveated",
    intent:
      "In-range fields, kinematically impossible combination — soft consistency flag.",
  },
  forged: {
    label: "Forged codeword (CRTA)",
    expected: "rejected",
    intent:
      "Valid payload, CRTA tag keyed against substituted codebook — hard rejection, CRTA-only catch.",
  },
};

// ─── SOC II Trust Service Criteria mapping ────────────────────────────────────
// Maps each smoke-test scenario to the AICPA TSC controls it validates.
// The relay is the SOC II scoped system; the RTOS feeds cryptographically-bound
// receipts into the relay's audit evidence package.
const SOC2_TSC: Record<
  ScenarioKind,
  { criteria: string[]; rationale: string }
> = {
  clean: {
    criteria: ["CC7.2", "PI1.2", "CC6.1"],
    rationale:
      "Verified receipt confirms complete, accurate processing (PI1.2) and that logical access controls held (CC6.1). Establishes monitoring baseline for the relay audit log (CC7.2).",
  },
  drifted: {
    criteria: ["CC7.3", "PI1.4"],
    rationale:
      "CAVEATED verdict triggers security-event evaluation (CC7.3). Output flagged as potentially incomplete satisfies the obligation to identify processing exceptions before they reach the legal record (PI1.4).",
  },
  corrupted: {
    criteria: ["CC7.4", "CC9.1"],
    rationale:
      "REJECTED verdict drives incident-response workflow (CC7.4). Demonstrates that vendor/partner integrity controls (CC9.1) catch silent data corruption — critical for law-firm chain-of-custody evidence.",
  },
  injected: {
    criteria: ["CC6.6", "CC7.4"],
    rationale:
      "REJECTED verdict confirms prevention of unauthorized actions from untrusted entities (CC6.6). Physical injection scenario exercises the incident-response obligation (CC7.4).",
  },
  incoherent: {
    criteria: ["CC7.2", "PI1.3"],
    rationale:
      "CAVEATED verdict surfaces anomalous cross-field state for monitoring review (CC7.2) and confirms only authorized, coherent data advances to downstream processing (PI1.3).",
  },
  forged: {
    criteria: ["CC6.8", "CC7.4", "PI1.5"],
    rationale:
      "CRTA-only catch of a forged codeword satisfies CC6.8 (prevent unauthorized code substitution). Drives the highest-priority incident-response tier (CC7.4). Directly protects the processing-integrity evidence chain presented to auditors (PI1.5).",
  },
};

const VERDICT_STYLE: Record<Verdict, string> = {
  verified: "border-primary/40 bg-primary/10 text-primary",
  caveated: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  rejected: "border-red-500/40 bg-red-500/10 text-red-300",
};

// ─── patent reference table ───────────────────────────────────────────────────
const PATENT_REFS: { id: string; title: string; layer: string }[] = [
  {
    id: "US11232076B2",
    title: "Bandwidth-efficient cryptographic data transfer",
    layer: "Sourceblock → codeword (3–10 bit range), codebook reference",
  },
  {
    id: "US11700013B2",
    title: "Data compaction & security (extended)",
    layer: "Core encoder/decoder sourceblock-codeword architecture",
  },
  {
    id: "US12566548B2",
    title: "Asymmetric data compression with dual codebooks",
    layer: "Behavior codebook (encoder) / data codebook (decoder) split",
  },
  {
    id: "US12199643B1",
    title: "Controllable lossy compression (joint learning)",
    layer: "VQ-VAE edge encoder + LSTM temporal modeling",
  },
  {
    id: "US12375101B1",
    title: "Distributed adaptive NN-based compression",
    layer: "Edge/cloud split, lightweight edge encoder",
  },
  {
    id: "US11687241B2",
    title: "Compaction with mismatch probability estimation",
    layer: "Statistical profile, mismatch codeword insertion",
  },
  {
    id: "US11422978B2",
    title: "Storage/transfer/sync with model training",
    layer: "Codebook auto-retraining from stream distribution",
  },
  {
    id: "US20250291485A1",
    title: "Full binary tree codebooks with minimal resources",
    layer: "Sorted-probability codebook generation for RPi-class nodes",
  },
];

// ─── smoke row type ───────────────────────────────────────────────────────────
interface SmokeRow {
  scenario: ScenarioKind;
  receipt: AttestationReceipt;
  timing: EdgeTiming;
  digestValid: boolean;
  pass: boolean; // verdict matched expected
}

// ─── helpers ──────────────────────────────────────────────────────────────────
function Article({ children }: { children: ReactNode }) {
  return (
    <section className="border-t border-border/50 px-5 md:px-10 py-8 space-y-4">
      {children}
    </section>
  );
}

function SectionLabel({ n, title }: { n: string; title: string }) {
  return (
    <div className="flex items-baseline gap-3 mb-3">
      <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
        §{n}
      </span>
      <h2 className="font-mono text-sm font-bold uppercase tracking-widest text-foreground">
        {title}
      </h2>
    </div>
  );
}

function CodePane({ children }: { children: string }) {
  return (
    <pre className="text-[11px] leading-relaxed font-mono bg-muted/40 border border-border rounded p-4 overflow-x-auto whitespace-pre text-muted-foreground">
      {children}
    </pre>
  );
}

function ModeChip({ mode }: { mode: "surrogate" | "production" }) {
  return mode === "surrogate" ? (
    <span className="inline-flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest text-amber-300">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
      Surrogate codec
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest text-primary">
      <span className="w-1.5 h-1.5 rounded-full bg-primary" />
      AtomBeam SDK
    </span>
  );
}

// ─── interface code strings (displayed as documentation) ─────────────────────
const ENCODER_IFACE = `// US11700013B2 · US12199643B1 · US12375101B1
export interface NeurPacEncoder {
  encode(block: NeurPacSourceBlock): Promise<NeurPacCodeword>;
  codebookId(): string;
  codebookVersion(): string;
  compressionMode(): "lossless" | "lossy";   // US12199643B1
}`;

const DECODER_IFACE = `// US11700013B2 · US12566548B2
export interface NeurPacDecoder {
  decode(codeword: NeurPacCodeword): Promise<NeurPacDecodedFrame>;
  codebookId(): string;
  codebookVersion(): string;
  isAsymmetric(): boolean;   // US12566548B2: data codebook only
}`;

const CODEBOOK_IFACE = `// US11422978B2 · US11687241B2 · US20250291485A1
export interface CodebookProvider {
  load(id: string, version: string): Promise<void>;
  listAvailable(): Promise<{ id: string; version: string;
                             type: "lossless" | "nn" | "asymmetric" }[]>;
  stats(id: string, version: string): Promise<{
    entropy: number; tokenCount: number; mismatchRate: number;
  } | null>;
}`;

const SDK_IFACE = `export interface NeurPacSdk {
  readonly encoder:   NeurPacEncoder;
  readonly decoder:   NeurPacDecoder;
  readonly codebooks: CodebookProvider;
  readonly version:   string;       // from AtomBeam SDK package.json
  readonly mode:      "surrogate" | "production";
  healthCheck(): Promise<boolean>;
}`;

const ADAPTER_FN = `// Sole conversion point — swap the SDK, the gate never changes.
import { buildPayloadEnvelope } from "@/data/atombeamAdapter";
import { verifyPayload }        from "@workspace/verigate-edge";

const codeword = await sdk.encoder.encode(sourceBlock);
const frame    = await sdk.decoder.decode(codeword);
const envelope = buildPayloadEnvelope(frame, payloadId);
const { receipt, timing } = verifyPayload(envelope);   // gate unchanged`;

// ─── docker compose strings ───────────────────────────────────────────────────
const COMPOSE_EDGE = `# docker-compose.edge.yml  (deploy to RPi 4 arm64)
services:

  atombeam-decoder:
    image: atombeam/neurpac-decoder:latest   # AtomBeam provides
    platform: linux/arm64
    environment:
      CODEBOOK_PATH: /codebooks/nrp-link16-1.1.0.cb
      CRTA_KEY_ID:   \${CRTA_KEY_ID}
      CRTA_KEY:      \${CRTA_KEY}            # provisioned out of band
    volumes:
      - ./codebooks:/codebooks:ro
    ports:
      - "8801:8801"
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8801/health"]
      interval: 5s
      retries: 3

  verigate-edge:
    image: node:20-slim
    platform: linux/arm64
    command: node /app/dist/edge-server.cjs
    environment:
      PORT:                    "8802"
      DECODER_ENDPOINT:        "http://atombeam-decoder:8801"
      CORE_ENDPOINT:           \${CORE_ENDPOINT}   # api-server URL
      CRTA_KEY_ID:             \${CRTA_KEY_ID}
      CRTA_KEY:                \${CRTA_KEY}
      FAST_PATH_BUDGET_MICROS: "1000"            # <1 ms target
    volumes:
      - ./edge-server:/app:ro
    ports:
      - "8802:8802"
    depends_on:
      atombeam-decoder:
        condition: service_healthy`;

const COMPOSE_ENCODER = `# docker-compose.encoder.yml  (deploy to RPi 4 arm64 — transmit side)
services:

  atombeam-encoder:
    image: atombeam/neurpac-encoder:latest   # AtomBeam provides
    platform: linux/arm64
    environment:
      CODEBOOK_PATH:   /codebooks/nrp-link16-1.1.0.cb
      CRTA_KEY_ID:     \${CRTA_KEY_ID}
      CRTA_KEY:        \${CRTA_KEY}
      OUTPUT_ENDPOINT: "http://\${DECODER_NODE}:8801/ingest"
      EMIT_RATE_HZ:    "100"          # telemetry frame rate
    volumes:
      - ./codebooks:/codebooks:ro
    ports:
      - "8800:8800"`;

const COMPOSE_SMOKE = `# smoke-test.sh — runs against a live edge node
EDGE="http://\${EDGE_NODE}:8802"

for SCENARIO in clean drifted corrupted injected incoherent forged; do
  RESULT=$(curl -s -X POST "\$EDGE/smoke/\$SCENARIO" \\
    -H "Content-Type: application/json")
  VERDICT=$(echo "\$RESULT" | jq -r '.receipt.verdict')
  LATENCY=$(echo "\$RESULT" | jq -r '.timing.totalMicros')
  echo "\$SCENARIO  verdict=\$VERDICT  latency=\${LATENCY}µs"
done`;

// ─── checklist items ──────────────────────────────────────────────────────────
const CHECKLIST = [
  {
    step: "01",
    title: "Receive AtomBeam SDK bundle",
    detail:
      "AtomBeam hands over the offline test suite: encoder binary, decoder binary, codebook files (.cb), and SDK package.",
  },
  {
    step: "02",
    title: "Implement NeurPacSdk wrapper",
    detail:
      "Wrap AtomBeam's native client in the NeurPacSdk interface defined in src/data/atombeamAdapter.ts. Set mode: 'production'.",
  },
  {
    step: "03",
    title: "Provision CRTA keys out of band",
    detail:
      "Generate a per-link CRTA key pair. Set CRTA_KEY / CRTA_KEY_ID as Docker secrets on both the encoder and the VeriGate edge node. Add the key ID to VerifierConfig.codewordKeys.",
  },
  {
    step: "04",
    title: "Load codebooks into the RPi containers",
    detail:
      "Mount .cb files into the decoder and encoder containers via the Docker volume. Call codebooks.load(id, version) on startup and verify codebooks.listAvailable() returns the expected versions.",
  },
  {
    step: "05",
    title: "Run full offline smoke test suite",
    detail:
      "Execute AtomBeam's offline test suite first. Then run the VeriGate smoke test (§3 on this page or smoke-test.sh against the edge node) — all 6 scenarios must match expected verdicts.",
  },
  {
    step: "06",
    title: "Verify <1 ms rebuild check",
    detail:
      "Confirm the 'clean' scenario timing.totalMicros ≤ 1000 on the RPi edge node. The edge gate is fully deterministic and synchronous — latency is dominated by CRTA HMAC-SHA256 recomputation.",
  },
  {
    step: "07",
    title: "Connect VeriGate core (C2)",
    detail:
      "Set CORE_ENDPOINT to the api-server URL. Rejected and caveated receipts will auto-uplink for deep-check consensus. Monitor the relay status on the main VeriGate spec page.",
  },
  {
    step: "08",
    title: "Go live — wire telemetry stream",
    detail:
      "Point the live telemetry source at the encoder node (PORT 8800). Receipts flow: encoder → decoder (8801) → VeriGate edge (8802) → core api-server → Guardian Posse relay.",
  },
  {
    step: "09",
    title: "Verify codec-change telemetry continuity",
    detail:
      "When ab_build_binary_tree_codebook() retrains (US11422978B2), codebookVersion changes in the next AbRtosAttestation. Confirm: (a) first post-retrain frame carries the new version hex; (b) VeriGate emits CAVEATED on that frame — mismatch codewords elevated during distribution shift is expected per US11687241B2 and not a rejection; (c) subsequent frames return to VERIFIED with the new version. The Video Codec Change Demo on the AtomBeam Path Forward page simulates this live event — same codebookVersion field, CRTA tag chain, and mismatch_count fields visible in the Live Pipeline telemetry stream.",
  },
  {
    step: "10",
    title: "SOC II — Confirm all 6 scenarios pass before declaring relay in-scope",
    detail:
      "Run the full 6-scenario smoke suite (§3). Every scenario must match its expected verdict. A single failure invalidates the Processing Integrity (PI1) claim for that deployment. Document the passing run output as Exhibit A in the SOC II audit package. Map results to TSC controls: clean→CC7.2/PI1.2, drifted→CC7.3/PI1.4, corrupted→CC7.4/CC9.1, injected→CC6.6/CC7.4, incoherent→CC7.2/PI1.3, forged→CC6.8/CC7.4/PI1.5.",
  },
  {
    step: "11",
    title: "SOC II — Enforce relay audit-log retention (CC7.2)",
    detail:
      "Configure the Guardian Posse relay to retain every AttestationReceipt for ≥12 months (SOC II CC7.2 monitoring evidence). Receipts are digest-stamped (verifyReceiptDigest) — any tampered entry fails re-verification. Store as append-only records. For a law-firm deployment, confirm log retention policy is documented in the System Description and reviewed annually.",
  },
  {
    step: "12",
    title: "SOC II — Encrypt all relay connections TLS 1.3+ with mutual authentication (CC6.7)",
    detail:
      "All connections from SafeRTOS edge MCU gateway → relay, relay → VeriGate core, and relay → law-firm client must use TLS 1.3 minimum with mutual certificate authentication. Disable TLS 1.1/1.2. Document cipher suites in the System Description. CC6.7 requires encryption of data in transit; for confidential client data this also satisfies Confidentiality (C1.2).",
  },
  {
    step: "13",
    title: "SOC II — Document SafeRTOS RTOS selection rationale for audit",
    detail:
      "Record in the SOC II System Description: SafeRTOS (WITTENSTEIN WHIS, IEC 61508 SIL 3 certified kernel) was selected for edge MCU nodes because (1) static allocation only — no heap fragmentation in sensitive deployments; (2) deterministic scheduling — CRTA HMAC-SHA256 recomputation is bounded; (3) certifiable kernel baseline — defensible in a legal audit context. Note: kernel cert covers the kernel only; application-layer safety assessment is separate and not yet performed.",
  },
];

// ─── SDK Download panel ────────────────────────────────────────────────────────
const SDK_FILES = [
  {
    name: "@workspace/verigate-sdk-kit/src/index.ts",
    desc: "Customer integration adapter — wire your own codebook + CRTA into VeriGate without changing your pipeline.",
    size: "~12 KB",
  },
  {
    name: "@workspace/verigate-edge/src/index.ts",
    desc: "Core gate: verifyPayload(), makeTrack(), SCENARIOS, DEFAULT_CONFIG.",
    size: "~3 KB",
  },
  {
    name: "@workspace/verigate-edge/src/checks.ts",
    desc: "All 7 check functions (codebook, schema, range, consistency, corruption, digest, CRTA/chain).",
    size: "~18 KB",
  },
  {
    name: "@workspace/verigate-contract/src/schemas.ts",
    desc: "PayloadEnvelope, AttestationReceipt, Verdict — the shared type contract.",
    size: "~6 KB",
  },
  {
    name: "@workspace/verigate-edge/src/registry.ts",
    desc: "DEFAULT_CONFIG with codebook registry, schema specs, VTS policy weights.",
    size: "~4 KB",
  },
  {
    name: "artifacts/atombeam-grid/src/data/atombeamAdapter.ts",
    desc: "NeurPac SDK adapter interface — patent-annotated TypeScript types for SDK handoff.",
    size: "~8 KB",
  },
  {
    name: "@workspace/neurpac-pcm/src/orchestrator.ts",
    desc: "PCM Geometric Math Card orchestrator: encode, verifyCRTA, PUF key derivation.",
    size: "~10 KB",
  },
  {
    name: "@workspace/neurpac-pcm/src/innovations.ts",
    desc: "All 8 PCM innovations: WearOracle, PhaseCoherence, DualPort, PUFKey, EvolutionEngine, NormBinder, AnalogCodec, GeodesicTile.",
    size: "~14 KB",
  },
];

function SdkDownloadPanel() {
  const [open, setOpen] = useState(false);

  const handleDownload = () => {
    const lines: string[] = [
      "# Guardian Posse VeriGate SDK — File Manifest",
      "# Generated: " + new Date().toISOString(),
      "# Contact: gpcybersecurity.com | guardianposse.com",
      "",
      "## Installation (pnpm monorepo):",
      "  pnpm add @workspace/verigate-sdk-kit",
      "  pnpm add @workspace/verigate-edge",
      "  pnpm add @workspace/verigate-contract",
      "  pnpm add @workspace/neurpac-pcm",
      "",
      "## Files included in this SDK bundle:",
      "",
      ...SDK_FILES.map(f => `  ${f.name}\n    ${f.desc}\n    Size: ${f.size}\n`),
      "## Quick-start (TypeScript):",
      "  import { createVeriGateConfig, verifyWithSdk } from '@workspace/verigate-sdk-kit';",
      "  import { verifyPayload } from '@workspace/verigate-edge';",
      "",
      "  const cfg = createVeriGateConfig({",
      "    codebook: { id: 'your-codebook-id', versions: ['1.0.0'] },",
      "    crta: { verifyTag: ({ tag, bits, sequence, prevTag, codebookId, codebookVersion }) =>",
      "      yourHmacVerify(tag, bits, sequence, prevTag, codebookId, codebookVersion) },",
      "  });",
      "",
      "  const { receipt, combinedVerdict } = verifyWithSdk(payloadEnvelope, cfg);",
      "",
      "## Patent estate (AtomBeam, referenced):",
      ...PATENT_REFS.map(p => `  ${p.id}: ${p.title}`),
      "",
      "## Guardian Posse inventions (filed 2026-06-22):",
      "  #01 CRTA, #02 VeriGate Edge Gate, #05 OPM, #06 Adversarial Duality,",
      "  #07 LCRA, #08 Platt Calibration, #09 Verified AI Certification,",
      "  #10 Truth Sequence, #11 Compliance Bundle, #12 ARCOS Assurance Case,",
      "  #13 Consensus Gate, #28 Attestation Composition Algebra (+15 more).",
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "verigate-sdk-manifest.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Article>
      <SectionLabel n="SDK" title="Locate & Download the VeriGate SDK" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        The VeriGate SDK ships as a pnpm workspace library. Below is the complete file inventory —
        click <strong className="text-foreground">Download Manifest</strong> to get a text bundle
        you can hand to your integration team, or expand to see each module's purpose.
      </p>

      <div className="flex items-center gap-3">
        <button
          onClick={handleDownload}
          className="px-4 py-2 rounded border border-primary/40 bg-primary/10 text-primary text-xs font-mono hover:bg-primary/20 transition-colors"
        >
          Download SDK Manifest (.txt)
        </button>
        <button
          onClick={() => setOpen(o => !o)}
          className="px-3 py-2 rounded border border-border text-xs font-mono text-muted-foreground hover:bg-muted/30 transition-colors"
        >
          {open ? "▲ Hide files" : "▼ Browse SDK files"}
        </button>
      </div>

      {open && (
        <div className="space-y-2 mt-2">
          {SDK_FILES.map((f) => (
            <div key={f.name} className="border border-border/50 rounded p-3 bg-muted/10">
              <div className="font-mono text-[11px] text-primary">{f.name}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5">{f.desc}</div>
              <div className="text-[9px] text-muted-foreground/50 mt-0.5">{f.size}</div>
            </div>
          ))}
          <p className="text-[10px] font-mono text-muted-foreground/60">
            Source lives in <code className="bg-muted/40 px-0.5 rounded">lib/</code> and{" "}
            <code className="bg-muted/40 px-0.5 rounded">artifacts/atombeam-grid/src/data/</code>.
            For the full SDK handoff package, contact Guardian Posse at gpcybersecurity.com.
          </p>
        </div>
      )}
    </Article>
  );
}

// ─── Patent Registry Demo panel ────────────────────────────────────────────────
type PatentStage = "preparing" | "submitted" | "pending" | "granted";
interface PatentEntry {
  num: number;
  title: string;
  stage: PatentStage;
  filingDate?: string;
  appNumber?: string;
  patentNumber?: string;
  domain: string;
}

function patentLabel(e: PatentEntry): string {
  switch (e.stage) {
    case "granted": return e.patentNumber ? `U.S. Patent No. ${e.patentNumber}` : "Patented";
    case "pending": return e.appNumber ? `Patent Pending — App. No. ${e.appNumber}` : "Patent Pending";
    case "submitted": return e.filingDate ? `Filed ${e.filingDate}` : "Application filed";
    default: return "In preparation";
  }
}

const GP_PATENTS: PatentEntry[] = [
  { num: 1,  title: "Codeword Round-Trip Attestation (CRTA)", stage: "submitted", filingDate: "2026-06-22", domain: "VeriGate · Telemetry" },
  { num: 2,  title: "VeriGate Edge Attestation Gate", stage: "submitted", filingDate: "2026-06-22", domain: "VeriGate · Telemetry" },
  { num: 3,  title: "Talent Scout BEM (Behavioral Evidence Matrix)", stage: "submitted", filingDate: "2026-06-22", domain: "Talent Scout" },
  { num: 4,  title: "Replay-Identity + Grounded-Verdict Verification", stage: "submitted", filingDate: "2026-06-22", domain: "Legal AI" },
  { num: 5,  title: "Orbital Phase Modulator (OPM) Trust Attestation", stage: "submitted", filingDate: "2026-06-22", domain: "VeriGate · Telemetry" },
  { num: 6,  title: "Adversarial Duality Formal Bound", stage: "submitted", filingDate: "2026-06-22", domain: "VeriGate · Telemetry" },
  { num: 7,  title: "Legal Citation Round-Trip Attestation (LCRA)", stage: "submitted", filingDate: "2026-06-22", domain: "Legal AI" },
  { num: 8,  title: "Platt Calibration Formal Bounds for Legal AI Confidence", stage: "submitted", filingDate: "2026-06-22", domain: "Legal AI" },
  { num: 9,  title: "Domain-Agnostic Formally Verified AI Confidence Certification", stage: "submitted", filingDate: "2026-06-22", domain: "Legal AI" },
  { num: 10, title: "Truth Sequence Cohort Fitness (Ω formula)", stage: "submitted", filingDate: "2026-06-22", domain: "Talent Scout" },
  { num: 11, title: "Verifiable Compliance Bundle (Merkle + selective disclosure)", stage: "preparing", domain: "Legal AI" },
  { num: 12, title: "ARCOS-aligned Assurance Case (GSN/SACM per-run graph)", stage: "preparing", domain: "Legal AI" },
  { num: 13, title: "Multi-Agent Answer-Verification Consensus Gate", stage: "preparing", domain: "Legal AI · VeriGate" },
  { num: 14, title: "OT Safety Floor Action Gate", stage: "submitted", filingDate: "2026-06-22", domain: "Cyber / OT" },
  { num: 15, title: "Agent Reproducibility Assurance Harness", stage: "submitted", filingDate: "2026-06-22", domain: "Legal AI" },
  { num: 16, title: "Self-Calibrating Veto Shadow Book", stage: "submitted", filingDate: "2026-06-22", domain: "Legal AI" },
  { num: 17, title: "Closed-Loop Guard Quality Self-Audit", stage: "submitted", filingDate: "2026-06-22", domain: "Legal AI · Cyber" },
  { num: 18, title: "Capability-Aware Quorum Hysteresis", stage: "submitted", filingDate: "2026-06-22", domain: "VeriGate · Telemetry" },
  { num: 19, title: "ELS 3D Cylinder Visualization", stage: "submitted", filingDate: "2026-06-22", domain: "Trail / ELS" },
  { num: 20, title: "ELS Resonance Spectrum", stage: "submitted", filingDate: "2026-06-22", domain: "Trail / ELS" },
  { num: 21, title: "ELS Convergence Zone Detection", stage: "submitted", filingDate: "2026-06-22", domain: "Trail / ELS" },
  { num: 22, title: "Cascading AI Hebrew Transliteration", stage: "submitted", filingDate: "2026-06-22", domain: "NLP" },
  { num: 23, title: "Regulation-Aware Trail Vision", stage: "submitted", filingDate: "2026-06-22", domain: "Trail" },
  { num: 24, title: "Multi-Agent Truth-Verified Outdoor Intelligence", stage: "submitted", filingDate: "2026-06-22", domain: "Trail" },
  { num: 25, title: "Offline-First Regulation Intelligence", stage: "submitted", filingDate: "2026-06-22", domain: "Trail" },
  { num: 26, title: "Environmental-Context Weighted Trip Planning", stage: "submitted", filingDate: "2026-06-22", domain: "Trail" },
  { num: 27, title: "Verifiable Input-Bound Receipts", stage: "submitted", filingDate: "2026-06-22", domain: "Legal AI · VeriGate" },
  { num: 28, title: "Attestation Composition Algebra (Trust Monoid)", stage: "submitted", filingDate: "2026-06-22", domain: "VeriGate · Formal" },
];

const STAGE_STYLE: Record<PatentStage, string> = {
  granted:   "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
  pending:   "text-sky-400 border-sky-500/40 bg-sky-500/10",
  submitted: "text-primary border-primary/40 bg-primary/10",
  preparing: "text-muted-foreground border-border/60 bg-muted/20",
};

function PatentRegistryPanel() {
  const [filter, setFilter] = useState<PatentStage | "all">("all");
  const [domain, setDomain] = useState("all");

  const domains = Array.from(new Set(GP_PATENTS.map(p => p.domain.split(" · ")[0]))).sort();
  const visible = GP_PATENTS.filter(p =>
    (filter === "all" || p.stage === filter) &&
    (domain === "all" || p.domain.includes(domain))
  );

  return (
    <Article>
      <SectionLabel n="28" title="Patent Registry — Live Code Demo" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        The <code className="bg-muted/40 px-1 rounded text-xs">patent.ts</code> module is the single
        source of truth for all 28 Guardian Posse inventions. Each entry carries a{" "}
        <code className="bg-muted/40 px-1 rounded text-xs">PatentStage</code> (preparing → submitted → pending → granted)
        and a <code className="bg-muted/40 px-1 rounded text-xs">patentLabel()</code> function that produces the correct
        legal marker. "Patent Pending" may only appear after a USPTO filing receipt is in hand.
        Below the filter controls, the table runs <code className="bg-muted/40 px-1 rounded text-xs">patentLabel()</code> live on every row.
      </p>

      <div className="flex flex-wrap gap-2 text-[10px] font-mono">
        {(["all", "submitted", "preparing", "pending", "granted"] as const).map(s => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-2 py-1 rounded border transition-colors ${filter === s ? "border-primary bg-primary/20 text-primary" : "border-border text-muted-foreground hover:bg-muted/30"}`}
          >
            {s === "all" ? `All (${GP_PATENTS.length})` : s}
            {s !== "all" && ` (${GP_PATENTS.filter(p => p.stage === s).length})`}
          </button>
        ))}
        <select
          value={domain}
          onChange={e => setDomain(e.target.value)}
          className="px-2 py-1 rounded border border-border bg-background text-muted-foreground text-[10px] font-mono"
        >
          <option value="all">All domains</option>
          {domains.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-[10px] font-mono border-collapse">
          <thead>
            <tr className="border-b border-border text-muted-foreground uppercase tracking-widest">
              <th className="text-left pb-1.5 pr-3">#</th>
              <th className="text-left pb-1.5 pr-3">Invention Title</th>
              <th className="text-left pb-1.5 pr-3">Domain</th>
              <th className="text-left pb-1.5">patentLabel() output</th>
            </tr>
          </thead>
          <tbody>
            {visible.map(p => (
              <tr key={p.num} className={`border-b border-border/30 ${p.num % 2 === 0 ? "bg-muted/10" : ""}`}>
                <td className="py-1 pr-3 text-muted-foreground/60 font-bold">{String(p.num).padStart(2, "0")}</td>
                <td className="py-1 pr-3 text-foreground/80 max-w-[280px]">{p.title}</td>
                <td className="py-1 pr-3 text-muted-foreground/60 whitespace-nowrap">{p.domain}</td>
                <td className="py-1">
                  <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${STAGE_STYLE[p.stage]}`}>
                    {patentLabel(p)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && (
          <p className="text-center text-muted-foreground/50 py-4">No patents match the current filter.</p>
        )}
      </div>

      <div className="bg-muted/10 border border-border/50 rounded p-3 font-mono text-[10px] text-muted-foreground">
        <div className="text-foreground/60 mb-1">{"// Code that parses and labels each patent:"}</div>
        <div><span className="text-primary">function</span> <span className="text-sky-400">patentLabel</span>(e: PatentEntry): string {"{"}</div>
        <div className="pl-4"><span className="text-primary">switch</span> (e.stage) {"{"}</div>
        <div className="pl-8"><span className="text-primary">case</span> <span className="text-amber-400">"granted"</span>: <span className="text-primary">return</span> e.patentNumber ? `U.S. Patent No. ${"${e.patentNumber}"}` : <span className="text-amber-400">"Patented"</span>;</div>
        <div className="pl-8"><span className="text-primary">case</span> <span className="text-amber-400">"pending"</span>: <span className="text-primary">return</span> e.appNumber ? `Patent Pending — App. No. ${"${e.appNumber}"}` : <span className="text-amber-400">"Patent Pending"</span>;</div>
        <div className="pl-8"><span className="text-primary">case</span> <span className="text-amber-400">"submitted"</span>: <span className="text-primary">return</span> e.filingDate ? `Filed ${"${e.filingDate}"}` : <span className="text-amber-400">"Application filed"</span>;</div>
        <div className="pl-8"><span className="text-primary">default</span>: <span className="text-primary">return</span> <span className="text-amber-400">"In preparation"</span>;</div>
        <div className="pl-4">{"}"}</div>
        <div>{"}"}</div>
      </div>
    </Article>
  );
}

// ─── Isabelle VTS Quorum panel ─────────────────────────────────────────────────
const VTS_CHECKS_DEFAULT = [
  { label: "codebook.match",      weight: 2.5, reliability: 0.99 },
  { label: "schema.valid",        weight: 2.0, reliability: 0.99 },
  { label: "range.check",         weight: 2.0, reliability: 0.95 },
  { label: "consistency.check",   weight: 1.5, reliability: 0.90 },
  { label: "corruption.digest",   weight: 3.0, reliability: 0.99 },
  { label: "codeword.roundtrip",  weight: 3.0, reliability: 0.99 },
];

function computeVTS(checks: { weight: number; reliability: number }[], eps = 0.01): number {
  const sumW = checks.reduce((s, c) => s + c.weight, 0);
  const sumWlnR = checks.reduce((s, c) => s + c.weight * Math.log(Math.max(eps, c.reliability)), 0);
  return Math.exp(sumWlnR / sumW);
}

function IsabelleVTSPanel() {
  const [checks, setChecks] = useState(VTS_CHECKS_DEFAULT.map(c => ({ ...c })));
  const [showProof, setShowProof] = useState(false);

  const vts = computeVTS(checks);
  const verdict = vts >= 0.90 ? "verified" : vts >= 0.50 ? "caveated" : "rejected";
  const verdictStyle = verdict === "verified" ? "text-primary" : verdict === "caveated" ? "text-amber-400" : "text-red-400";

  const setReliability = (i: number, v: number) => {
    setChecks(prev => prev.map((c, j) => j === i ? { ...c, reliability: v } : c));
  };

  return (
    <Article>
      <SectionLabel n="VTS" title="Isabelle/HOL VTS Quorum — Formal Properties + Live Calculator" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        The VeriGate Trust Score (VTS) combiner is proved in Isabelle/HOL (session{" "}
        <code className="bg-muted/40 px-1 rounded text-xs">VeriGate_Trust</code>, file{" "}
        <code className="bg-muted/40 px-1 rounded text-xs">formal/VeriGate/VTS_Properties.thy</code>).
        The combiner implements a <strong className="text-foreground">weighted geometric mean</strong> over per-check reliabilities —
        the formal quorum: every check contributes, no single "1 of N" gate. Three properties are
        machine-proved sorry-free.
      </p>

      <div className="bg-muted/20 border border-border rounded p-4 font-mono text-[11px] space-y-2">
        <div className="text-foreground/70 text-xs mb-2 font-bold uppercase tracking-widest">VTS Formula (Isabelle Theorem vts_combiner)</div>
        <div className="text-center text-base text-primary py-1">
          T = exp( Σ wᵢ · ln rᵢ  /  Σ wᵢ )
        </div>
        <div className="text-muted-foreground/60 text-[9px] text-center">
          Weighted geometric mean of per-check reliabilities rᵢ ∈ [ε, 1], weights wᵢ &gt; 0
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-3">
        {[
          {
            prop: "P1 · BOUNDED",
            stmt: "T ∈ [ε_hard, 1]",
            proof: "vts_upper_bound, vts_lower_bound",
            color: "text-emerald-400",
            detail: "The score never escapes the unit interval. Even if all rᵢ = 1, T = 1. Even if one rᵢ = ε, T ≥ ε^(wⱼ/Σw).",
          },
          {
            prop: "P2 · MONOTONE",
            stmt: "↑ rᵢ ⟹ ↑ T (never lowers)",
            proof: "vts_singleton_mono, vts_cons_mono_second",
            color: "text-sky-400",
            detail: "Raising any single reliability never decreases the score. The combiner has no perverse incentive.",
          },
          {
            prop: "P3 · SEVERITY-GATED",
            stmt: "rⱼ = ε, all others 1 ⟹ T = ε^(wⱼ/Σw)",
            proof: "vts_severity_gate",
            color: "text-amber-400",
            detail: "One hard failure (rⱼ = ε_hard) drives T below the 90% verified threshold when that check carries meaningful weight. This is the cybersecurity quorum property — a single critical failure cannot be masked.",
          },
        ].map(({ prop, stmt, proof, color, detail }) => (
          <div key={prop} className="border border-border/50 rounded p-3 bg-muted/10 space-y-1.5">
            <div className={`text-[10px] font-mono font-bold uppercase tracking-widest ${color}`}>{prop}</div>
            <div className="text-[11px] font-mono text-foreground/80">{stmt}</div>
            <div className="text-[9px] text-muted-foreground/60">Isabelle theorem: {proof}</div>
            <div className="text-[10px] text-muted-foreground leading-relaxed">{detail}</div>
          </div>
        ))}
      </div>

      <div className="border border-border rounded p-4 space-y-3">
        <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
          Live Calculator — adjust reliabilities to see T (P3 quorum in action)
        </div>
        <div className="space-y-2">
          {checks.map((c, i) => (
            <div key={c.label} className="flex items-center gap-3">
              <span className="text-[10px] font-mono text-muted-foreground w-36 shrink-0">{c.label}</span>
              <span className="text-[9px] font-mono text-muted-foreground/50 w-8 shrink-0">w={c.weight}</span>
              <input
                type="range"
                min={0.01}
                max={1}
                step={0.01}
                value={c.reliability}
                onChange={e => setReliability(i, parseFloat(e.target.value))}
                className="flex-1 accent-primary"
              />
              <span className={`text-[10px] font-mono w-10 text-right ${c.reliability < 0.5 ? "text-red-400" : c.reliability < 0.90 ? "text-amber-400" : "text-primary"}`}>
                {c.reliability.toFixed(2)}
              </span>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-4 pt-1 border-t border-border/40">
          <span className="text-[10px] font-mono text-muted-foreground">VTS =</span>
          <span className="text-2xl font-bold tabular-nums text-primary">{(vts * 100).toFixed(1)}%</span>
          <span className={`text-sm font-bold uppercase tracking-widest ${verdictStyle}`}>{verdict}</span>
          <button
            onClick={() => setChecks(VTS_CHECKS_DEFAULT.map(c => ({ ...c })))}
            className="ml-auto text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors"
          >
            reset
          </button>
        </div>
      </div>

      <div>
        <button
          onClick={() => setShowProof(o => !o)}
          className="text-[10px] font-mono text-muted-foreground/70 hover:text-foreground transition-colors"
        >
          {showProof ? "▲ Hide Isabelle theorem sketch" : "▼ Show Isabelle theorem sketch (P3 severity gate)"}
        </button>
        {showProof && (
          <pre className="mt-2 text-[9px] font-mono text-muted-foreground/70 bg-muted/20 border border-border/40 rounded p-3 overflow-x-auto leading-relaxed">{`(* VTS_Properties.thy — excerpt, no sorry *)

(* P3: one hard failure with weight wⱼ forces T ≤ ε^(wⱼ/Σwᵢ) *)
theorem vts_severity_gate:
  fixes eps :: real and ws rs :: "real list" and j :: nat
  assumes "wr_valid (zip ws rs) eps"
  and     "j < length ws"
  and     "rs ! j = eps"
  and     "\\<forall>i < length rs. i \\<noteq> j \\<longrightarrow> rs ! i = 1"
  shows   "vts_score (zip ws rs) eps =
             eps powr (ws ! j / sum_list ws)"
by (simp add: vts_score_def wln_sum_def sum_weights_def
              powr_def exp_log ...) (* full proof in .thy file *)

(* Runtime check (TypeScript, lib/verigate-edge/src/vts.test.ts):
   expect(vts([{ weight: 3.0, reliability: 0.01 }, { weight: 1.0, reliability: 1.0 }]))
     .toBeCloseTo(0.01 ** (3.0 / 4.0), 4);
*)
`}</pre>
        )}
      </div>

      <p className="text-[10px] font-mono text-muted-foreground/60">
        Honesty scope: P1–P3 fully discharged in Isabelle (0 sorrys). Isabelle kernel removed from
        deployment image (8 GiB size limit); proofs remain machine-checkable via{" "}
        <code className="bg-muted/40 px-0.5 rounded">isabelle build -d formal VeriGate_Trust</code>.
        The arithmetic core of the Trust Monoid (#28) is additionally machine-checked by Z3 SMT.
      </p>
    </Article>
  );
}

// ─── component ────────────────────────────────────────────────────────────────
export default function VerigateIntegration() {
  const [smokeRows, setSmokeRows] = useState<SmokeRow[]>([]);
  const [running, setRunning] = useState(false);
  const reduce = useReducedMotion();
  const issued = new Date().getFullYear();

  function runSmoke() {
    setRunning(true);
    const rows: SmokeRow[] = SCENARIOS.map((scenario) => {
      const payload = makeTrack(scenario);
      const { receipt, timing } = verifyPayload(payload);
      const digestValid = verifyReceiptDigest(receipt);
      const pass = receipt.verdict === SCENARIO_META[scenario].expected;
      return { scenario, receipt, timing, digestValid, pass };
    });
    setSmokeRows(rows);
    setRunning(false);
  }

  const allPass =
    smokeRows.length === SCENARIOS.length && smokeRows.every((r) => r.pass);
  const within1ms =
    smokeRows.length > 0 && smokeRows.every((r) => r.timing.totalMicros <= 1000);

  return (
    <div className="min-h-[100dvh] bg-background text-foreground verigate-page">
      <Header />

      <main className="container mx-auto px-4 md:px-8 pt-28 pb-10 max-w-4xl">
        {/* ── document masthead ───────────────────────────────────── */}
        <motion.article
          className="border-2 border-border bg-card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          {/* letterhead */}
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            <span>Guardian Posse, LLC · VeriGate Integration Testbed</span>
            <motion.span
              className="text-amber-300/90"
              animate={reduce ? undefined : { opacity: [0.7, 1, 0.7] }}
              transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            >
              VG-INTEG-001 · Rev A · Testbed
            </motion.span>
          </div>

          {/* title block */}
          <div className="px-5 md:px-10 py-8 text-center">
            <div className="text-[10px] font-mono uppercase tracking-[0.35em] text-primary mb-4">
              AtomBeam × VeriGate · Production Adapter
            </div>
            <h1 className="font-serif text-3xl md:text-4xl font-bold tracking-tight leading-[1.05] mb-3">
              NeurPac Integration Testbed
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl mx-auto">
              Cybersecurity compliance is the primary testbed criterion.
              Every smoke-test scenario maps to AICPA SOC II Trust Service
              Criteria, making the 6-scenario suite the core of the relay's
              SOC II Type II audit evidence package for law-firm deployments.
            </p>

            {/* SOC II compliance badge row */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {["SOC II Type II", "AICPA TSC", "Processing Integrity PI1", "CC6 · CC7 · CC9"].map((b) => (
                <span key={b} className="inline-flex items-center border border-primary/40 bg-primary/10 px-2.5 py-0.5 rounded text-[9px] font-mono uppercase tracking-widest text-primary">
                  {b}
                </span>
              ))}
            </div>

            {/* metadata row */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
              <span>Doc: VG-INTEG-001</span>
              <span className="text-border">·</span>
              <span>Issued: {issued}</span>
              <span className="text-border">·</span>
              <span>Status: Testbed — Awaiting AtomBeam SDK</span>
              <span className="text-border">·</span>
              <ModeChip mode="surrogate" />
            </div>
          </div>

          {/* ── §0 SOC II Compliance Criteria ─────────────────────── */}
          <Article>
            <SectionLabel n="0" title="SOC II Compliance Criteria — Primary Testbed Frame" />

            {/* RTOS recommendation callout */}
            <div className="rounded border border-primary/40 bg-primary/5 px-5 py-4 space-y-2 mb-5">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-[9px] font-mono uppercase tracking-widest border border-primary/40 bg-primary/10 text-primary px-2 py-0.5 rounded">Recommended RTOS</span>
                <span className="text-[9px] font-mono uppercase tracking-widest border border-primary/40 bg-primary/10 text-primary px-2 py-0.5 rounded">VeriGate + Relay + SOC II</span>
              </div>
              <p className="text-sm font-medium text-foreground">SafeRTOS (WITTENSTEIN WHIS) — for edge MCU nodes feeding the relay</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] text-muted-foreground leading-relaxed">
                <div>
                  <p className="font-bold text-foreground/80 mb-1">Why SafeRTOS for this stack</p>
                  <ul className="space-y-1 list-none">
                    {[
                      "IEC 61508 SIL 3 certified kernel (WHIS) — defensible in a legal audit context",
                      "Static allocation only — no heap fragmentation risk in sensitive deployments",
                      "Same source as FreeRTOS, already proven via POSIX sim + subset gate in this repo",
                      "VeriGate CRTA chain receipts from SafeRTOS nodes map directly to SOC II PI1",
                    ].map((p) => <li key={p} className="flex gap-1.5"><span className="text-primary shrink-0">›</span>{p}</li>)}
                  </ul>
                </div>
                <div>
                  <p className="font-bold text-foreground/80 mb-1">SOC II audit boundary</p>
                  <ul className="space-y-1 list-none">
                    {[
                      "The relay is the SOC II scoped system — not the RTOS itself",
                      "SafeRTOS produces CRTA receipts; the relay holds them as PI1 audit evidence",
                      "LynxOS-178 / INTEGRITY-178C are avionics RTOSes (DO-178C) — wrong vertical for law-firm SOC II",
                      "Honest posture: SafeRTOS kernel SIL 3 cert covers the kernel only; application layer assessment is separate",
                    ].map((p) => <li key={p} className="flex gap-1.5"><span className="text-primary shrink-0">›</span>{p}</li>)}
                  </ul>
                </div>
              </div>
            </div>

            {/* SOC II architecture narrative */}
            <p className="text-sm text-muted-foreground leading-relaxed mb-4">
              The compliance chain runs: <strong className="text-foreground/80">SafeRTOS edge MCU</strong> produces a CRTA-tagged
              AtomBeam-compressed frame → <strong className="text-foreground/80">VeriGate edge gate</strong> issues a
              digest-stamped <code className="font-mono text-xs bg-muted/60 px-1 rounded">AttestationReceipt</code> →{" "}
              <strong className="text-foreground/80">Guardian Posse relay</strong> logs the receipt and surfaces it
              to the SOC II auditor as Processing Integrity (PI1) evidence. The six smoke-test scenarios below
              are the primary testbed criteria — each one validates a specific AICPA Trust Service Criterion.
            </p>

            {/* SOC II TSC scenario grid */}
            <div className="space-y-0 border border-border rounded overflow-hidden">
              <div className="grid grid-cols-[120px_90px_1fr] text-[10px] font-mono uppercase tracking-widest text-muted-foreground bg-muted/40 px-3 py-1.5">
                <span>Scenario</span>
                <span>Verdict</span>
                <span>SOC II TSC Controls Validated</span>
              </div>
              {(Object.keys(SOC2_TSC) as ScenarioKind[]).map((s, i) => {
                const meta = SCENARIO_META[s];
                const tsc = SOC2_TSC[s];
                return (
                  <div key={s} className={`grid grid-cols-[120px_90px_1fr] px-3 py-2.5 gap-3 ${i % 2 === 0 ? "bg-background" : "bg-muted/20"}`}>
                    <div>
                      <div className="text-[10px] font-mono font-bold text-foreground/80">{meta.label}</div>
                    </div>
                    <div>
                      <span className={`inline-flex text-[9px] font-mono uppercase tracking-widest border px-1.5 py-0.5 rounded ${VERDICT_STYLE[meta.expected]}`}>
                        {meta.expected}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap gap-1">
                        {tsc.criteria.map((c) => (
                          <span key={c} className="text-[9px] font-mono border border-primary/30 bg-primary/5 text-primary px-1.5 py-0.5 rounded">{c}</span>
                        ))}
                      </div>
                      <p className="text-[10px] text-muted-foreground leading-relaxed">{tsc.rationale}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-[10px] font-mono text-muted-foreground/50 pt-3 leading-relaxed">
              All 6 scenarios must produce their expected verdict for the relay's SOC II audit package to be
              valid. A single scenario failure invalidates the Processing Integrity claim for that deployment.
              CC = Common Criteria (Security), PI = Processing Integrity, under AICPA TSC 2017.
            </p>
          </Article>

          {/* ── §1 Patent-grounded architecture ───────────────────── */}
          <Article>
            <SectionLabel n="1" title="Patent-Grounded Architecture" />

            <p className="text-sm text-muted-foreground leading-relaxed">
              The testbed models the full NeurPac encode→transmit→decode→verify
              pipeline. The swap layer is a single TypeScript interface
              (<code className="font-mono text-xs bg-muted/60 px-1 rounded">
                NeurPacSdk
              </code>
              ) at the decode boundary. In surrogate mode the synthetic codec
              drives the gate; in production mode AtomBeam&apos;s SDK plugs in.
              The VeriGate edge gate and all checks run identically in both modes.
            </p>

            {/* ASCII architecture diagram */}
            <div className="rounded border border-border bg-muted/30 p-4 overflow-x-auto">
              <pre className="text-[11px] font-mono leading-relaxed text-muted-foreground whitespace-pre">{`
  ┌──────────────────────────────────────────────────────────────────────────┐
  │  TRANSMIT SIDE (RPi 4 — encoder node)                                    │
  │                                                                           │
  │  Raw Telemetry                                                            │
  │  [64/128/200-bit sourceblocks]  ──►  NeurPac Encoder  ──►  Codewords     │
  │  US11700013B2 / US11232076B2          + CRTA tag (HMAC-SHA256)           │
  │  US12199643B1 (VQ-VAE path)           + codebook metadata                │
  └─────────────────────────────┬────────────────────────────────────────────┘
                                 │  link (wire / 5G / satellite)
  ┌──────────────────────────────▼────────────────────────────────────────────┐
  │  RECEIVE SIDE (RPi 4 — decoder + VeriGate edge node)                      │
  │                                                                            │
  │  Codewords  ──►  NeurPac Decoder  ──►  PayloadEnvelope                    │
  │  US11700013B2                           (decoded fields + CRTA tag)        │
  │  US12566548B2 (asymmetric codebook)                                        │
  │                                    │                                       │
  │                                    ▼                                       │
  │                          VeriGate Edge Gate                                │
  │                          7 deterministic checks                            │
  │                          CRTA recomputation  ◄── <1 ms rebuild verify      │
  │                          VTS confidence score                              │
  │                          AttestationReceipt (digest-stamped)              │
  └─────────────────────────────┬──────────────────────────────────────────────┘
                                 │  uplink (rejected / flagged / sampled)
  ┌──────────────────────────────▼────────────────────────────────────────────┐
  │  CORE (C2 — api-server / Guardian Posse relay)                             │
  │                                                                            │
  │  Deep-check consensus  ──►  Durable ledger  ──►  Guardian Posse relay      │
  └────────────────────────────────────────────────────────────────────────────┘
`}</pre>
            </div>

            {/* patent reference table */}
            <div className="mt-4 space-y-0 border border-border rounded overflow-hidden">
              <div className="grid grid-cols-[140px_1fr] text-[10px] font-mono uppercase tracking-widest text-muted-foreground bg-muted/40 px-3 py-1.5">
                <span>Patent</span>
                <span>Layer</span>
              </div>
              {PATENT_REFS.map((p, i) => (
                <div
                  key={p.id}
                  className={`grid grid-cols-[140px_1fr] px-3 py-2 text-[11px] font-mono gap-3 ${
                    i % 2 === 0 ? "bg-background" : "bg-muted/20"
                  }`}
                >
                  <span className="text-primary/80 truncate">{p.id}</span>
                  <div>
                    <div className="text-foreground/80">{p.layer}</div>
                    <div className="text-muted-foreground text-[10px] leading-tight mt-0.5">
                      {p.title}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Article>

          {/* ── §2 Codec interface contract ────────────────────────── */}
          <Article>
            <SectionLabel n="2" title="Codec Interface Contract" />

            <p className="text-sm text-muted-foreground leading-relaxed">
              AtomBeam implements{" "}
              <code className="font-mono text-xs bg-muted/60 px-1 rounded">
                NeurPacSdk
              </code>{" "}
              (defined in{" "}
              <code className="font-mono text-xs bg-muted/60 px-1 rounded">
                src/data/atombeamAdapter.ts
              </code>
              ). The gate reads only{" "}
              <code className="font-mono text-xs bg-muted/60 px-1 rounded">
                PayloadEnvelope
              </code>{" "}
              — produced by the single adapter function below. Nothing else
              changes.
            </p>

            <div className="space-y-3">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                NeurPacEncoder — transmit side
              </div>
              <CodePane>{ENCODER_IFACE}</CodePane>

              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                NeurPacDecoder — receive side
              </div>
              <CodePane>{DECODER_IFACE}</CodePane>

              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                CodebookProvider — codebook lifecycle
              </div>
              <CodePane>{CODEBOOK_IFACE}</CodePane>

              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                NeurPacSdk — top-level handle AtomBeam provides
              </div>
              <CodePane>{SDK_IFACE}</CodePane>

              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                Adapter call — sole conversion point into the gate
              </div>
              <CodePane>{ADAPTER_FN}</CodePane>
            </div>

            <div className="mt-3 rounded border border-amber-500/30 bg-amber-500/8 px-4 py-3 text-xs text-amber-300/90">
              <span className="font-mono font-bold uppercase tracking-widest mr-2">
                CRTA key provisioning:
              </span>
              CRTA keys are provisioned out of band — never shipped in the SDK
              bundle. Provide{" "}
              <code className="font-mono bg-amber-500/10 px-1 rounded">
                CRTA_KEY
              </code>{" "}
              and{" "}
              <code className="font-mono bg-amber-500/10 px-1 rounded">
                CRTA_KEY_ID
              </code>{" "}
              as Docker secrets on both encoder and edge-gate containers. Add
              the key ID to{" "}
              <code className="font-mono bg-amber-500/10 px-1 rounded">
                VerifierConfig.codewordKeys
              </code>{" "}
              before smoke testing.
            </div>
          </Article>

          {/* ── §3 Live smoke test ─────────────────────────────────── */}
          <Article>
            <SectionLabel n="3" title="Live Smoke Test" />

            <div className="flex items-center gap-3 mb-4">
              <ModeChip mode="surrogate" />
              <span className="text-xs text-muted-foreground">
                Running against the synthetic surrogate codec. In production:
                replace{" "}
                <code className="font-mono text-xs bg-muted/60 px-1 rounded">
                  makeTrack()
                </code>{" "}
                with{" "}
                <code className="font-mono text-xs bg-muted/60 px-1 rounded">
                  sdk.encoder.encode() → sdk.decoder.decode()
                </code>
                .
              </span>
            </div>

            <button
              onClick={runSmoke}
              disabled={running}
              className="inline-flex items-center gap-2 rounded border border-primary/50 bg-primary/10 px-4 py-2 text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
            >
              {running ? "Running…" : "▶ Run All 6 Scenarios"}
            </button>

            {smokeRows.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="mt-4 space-y-3"
              >
                {/* summary badges */}
                <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                  <span
                    className={`rounded border px-2 py-0.5 ${allPass ? "border-primary/40 bg-primary/10 text-primary" : "border-red-500/40 bg-red-500/10 text-red-300"}`}
                  >
                    {allPass ? "✓ ALL VERDICTS MATCHED" : "✗ VERDICT MISMATCH"}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 ${within1ms ? "border-primary/40 bg-primary/10 text-primary" : "border-amber-500/40 bg-amber-500/10 text-amber-300"}`}
                  >
                    {within1ms ? "✓ <1 ms REBUILD" : "⚠ LATENCY EXCEEDED"}
                  </span>
                  <span className="rounded border border-border px-2 py-0.5 text-muted-foreground">
                    {smokeRows.filter((r) => r.digestValid).length}/
                    {smokeRows.length} DIGEST OK
                  </span>
                </div>

                {/* results table */}
                <div className="border border-border rounded overflow-hidden">
                  <div className="grid grid-cols-[160px_100px_80px_80px_80px] text-[10px] font-mono uppercase tracking-widest text-muted-foreground bg-muted/40 px-3 py-1.5 gap-2">
                    <span>Scenario</span>
                    <span>Verdict</span>
                    <span>Conf.</span>
                    <span>Latency</span>
                    <span>Budget</span>
                  </div>
                  {smokeRows.map((row, i) => {
                    const meta = SCENARIO_META[row.scenario];
                    return (
                      <div
                        key={row.scenario}
                        className={`grid grid-cols-[160px_100px_80px_80px_80px] px-3 py-2 gap-2 text-[11px] font-mono items-center ${
                          i % 2 === 0 ? "bg-background" : "bg-muted/20"
                        }`}
                      >
                        <div>
                          <div className="text-foreground/90 truncate">
                            {meta.label}
                          </div>
                          <div className="text-muted-foreground text-[10px] truncate">
                            {row.pass ? (
                              <span className="text-primary">✓ match</span>
                            ) : (
                              <span className="text-red-400">✗ mismatch</span>
                            )}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${VERDICT_STYLE[row.receipt.verdict]}`}
                        >
                          {row.receipt.verdict}
                        </span>
                        <span className="text-foreground/70">
                          {row.receipt.confidence}%
                        </span>
                        <span
                          className={
                            row.timing.withinBudget
                              ? "text-primary"
                              : "text-amber-300"
                          }
                        >
                          {row.timing.totalMicros}µs
                        </span>
                        <span
                          className={
                            row.timing.withinBudget
                              ? "text-primary"
                              : "text-amber-300"
                          }
                        >
                          {row.timing.withinBudget ? "✓" : "✗"}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* scenario intent tooltip row */}
                <div className="space-y-1 mt-2">
                  {smokeRows.map((row) => (
                    <div
                      key={`${row.scenario}-intent`}
                      className="text-[10px] font-mono text-muted-foreground"
                    >
                      <span className="text-foreground/50 mr-2">
                        {SCENARIO_META[row.scenario].label}:
                      </span>
                      {SCENARIO_META[row.scenario].intent}
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </Article>

          {/* ── §4 Raspberry Pi + Docker deployment spec ───────────── */}
          <Article>
            <SectionLabel n="4" title="Raspberry Pi + Docker Deployment" />

            <p className="text-sm text-muted-foreground leading-relaxed">
              Three containers constitute the evaluation testbed. The encoder
              and VeriGate edge gate are co-deployable on separate RPi 4 nodes
              (arm64) or the same node for bench testing. The core tier reuses
              the existing api-server deployment.
            </p>

            <div className="space-y-4">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
                  Encoder node — docker-compose.encoder.yml (RPi 4, transmit
                  side)
                </div>
                <CodePane>{COMPOSE_ENCODER}</CodePane>
              </div>

              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
                  Decoder + Edge gate — docker-compose.edge.yml (RPi 4, receive
                  side)
                </div>
                <CodePane>{COMPOSE_EDGE}</CodePane>
              </div>

              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
                  Smoke test script — runs all 6 scenarios against a live edge
                  node
                </div>
                <CodePane>{COMPOSE_SMOKE}</CodePane>
              </div>
            </div>

            {/* deployment topology note */}
            <div className="mt-3 rounded border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground space-y-1">
              <div className="font-mono font-bold uppercase tracking-widest text-foreground/70 mb-2">
                Environment variables
              </div>
              {[
                [
                  "CRTA_KEY_ID",
                  "Shared key identifier (e.g. prod-link16-2026). Must match VerifierConfig.codewordKeys.",
                ],
                [
                  "CRTA_KEY",
                  "64-hex-char HMAC-SHA256 key. Provisioned out of band. Never committed to source.",
                ],
                [
                  "CORE_ENDPOINT",
                  "URL of the api-server core tier (e.g. https://api.kojie.works/api-server/).",
                ],
                [
                  "DECODER_NODE",
                  "Hostname/IP of the decoder RPi, reachable from the encoder (for COMPOSE_ENCODER).",
                ],
                [
                  "EDGE_NODE",
                  "Hostname/IP of the edge RPi, reachable from the smoke test runner.",
                ],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-[160px_1fr] gap-2">
                  <code className="font-mono text-primary/80 text-[10px]">
                    {k}
                  </code>
                  <span className="text-[11px]">{v}</span>
                </div>
              ))}
            </div>
          </Article>

          {/* ── §5 Swap-in checklist ───────────────────────────────── */}
          <Article>
            <SectionLabel n="5" title="Swap-In Procedure" />

            <p className="text-sm text-muted-foreground leading-relaxed">
              Execute in order. Each step has a clear done-state. Step 05 (full
              offline smoke) and Step 06 (&lt;1 ms check) are the production
              readiness gate.
            </p>

            <div className="space-y-2 mt-4">
              {CHECKLIST.map((item) => (
                <div
                  key={item.step}
                  className="flex gap-4 border border-border/50 rounded px-4 py-3 bg-muted/10"
                >
                  <div className="font-mono text-[11px] text-primary/60 shrink-0 pt-0.5">
                    {item.step}
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-sm font-medium text-foreground/90">
                      {item.title}
                    </div>
                    <div className="text-xs text-muted-foreground leading-relaxed">
                      {item.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Article>

          {/* ── SDK Download ──────────────────────────────────────── */}
          <SdkDownloadPanel />

          {/* ── Patent Registry Demo ──────────────────────────────── */}
          <PatentRegistryPanel />

          {/* ── Isabelle VTS Quorum ───────────────────────────────── */}
          <IsabelleVTSPanel />

          {/* ── attestation block ──────────────────────────────────── */}
          <div className="border-t border-border px-5 md:px-10 py-5 bg-muted/10">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="space-y-1 text-[10px] font-mono text-muted-foreground">
                <div className="font-bold uppercase tracking-widest text-foreground/70">
                  Guardian Posse, LLC
                </div>
                <div>Service-Disabled Veteran-Owned Small Business</div>
                <div>VG-INTEG-001 · VeriGate Integration Testbed · Rev A</div>
                <div>Surrogate codec active — awaiting AtomBeam SDK handoff</div>
              </div>
              <div className="text-right space-y-1 text-[10px] font-mono text-muted-foreground">
                <div>
                  Gate:{" "}
                  <span className="text-primary">verigate-edge · vts v2</span>
                </div>
                <div>
                  Contract:{" "}
                  <span className="text-primary">verigate-contract</span>
                </div>
                <div>
                  Adapter:{" "}
                  <span className="text-primary">atombeamAdapter.ts</span>
                </div>
                <div className="mt-2">
                  <Link
                    href="/verigate"
                    className="text-primary/70 hover:text-primary transition-colors underline underline-offset-2"
                  >
                    ← VeriGate Spec Page
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </motion.article>
      </main>
    </div>
  );
}
