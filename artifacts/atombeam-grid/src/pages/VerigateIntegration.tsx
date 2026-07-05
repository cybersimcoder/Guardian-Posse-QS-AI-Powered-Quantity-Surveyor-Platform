import { useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "wouter";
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
    <div className="min-h-[100dvh] bg-background text-foreground">
      {/* ── header ──────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link href="/verigate" className="flex items-center gap-2.5">
            <div className="w-3.5 h-3.5 bg-primary" />
            <span className="font-mono font-bold text-base tracking-widest uppercase">
              verigate
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="text-primary font-bold">Integration Testbed</span>
            <Link
              href="/verigate"
              className="hover:text-foreground transition-colors"
            >
              ← VeriGate Spec
            </Link>
            <Link
              href="/neurpac-telemetry"
              className="hover:text-foreground transition-colors"
            >
              NeurPac Telemetry
            </Link>
            <Link
              href="/pipeline"
              className="hover:text-foreground transition-colors"
            >
              Live Pipeline
            </Link>
            <Link
              href="/rtos-sdk"
              className="hover:text-foreground transition-colors"
            >
              SDK Validator
            </Link>
            <Link href="/" className="hover:text-foreground transition-colors">
              ← AtomBeam
            </Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-10 max-w-4xl">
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
