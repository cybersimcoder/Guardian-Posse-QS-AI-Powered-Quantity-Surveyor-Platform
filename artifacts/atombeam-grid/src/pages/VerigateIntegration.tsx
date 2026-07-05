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
              Patent-grounded swap layer for evaluating AtomBeam&apos;s real
              encoder/decoder and SDK in place of the synthetic surrogate.
              Connects VeriGate as C2 for sub-millisecond rebuild verification
              across Raspberry Pi Docker edge nodes.
            </p>

            {/* metadata row */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
              <span>Doc: VG-INTEG-001</span>
              <span className="text-border">·</span>
              <span>Issued: {issued}</span>
              <span className="text-border">·</span>
              <span>Status: Testbed — Awaiting AtomBeam SDK</span>
              <span className="text-border">·</span>
              <ModeChip mode="surrogate" />
            </div>
          </div>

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
