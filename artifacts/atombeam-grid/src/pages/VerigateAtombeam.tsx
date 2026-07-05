import { type ReactNode } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { CheckCircle2, Circle, AlertTriangle, ArrowRight } from "lucide-react";

// ─── patent refs (AtomBeam's published IP) ────────────────────────────────────
const PATENTS: { id: string; title: string; lossless: boolean; note: string }[] = [
  {
    id: "US11232076B2",
    title: "Bandwidth-efficient cryptographic data transfer",
    lossless: true,
    note: "Sourceblock → codeword, 3–10 bit range. Deterministic round-trip — can be lossless.",
  },
  {
    id: "US11700013B2",
    title: "Data compaction & security (extended)",
    lossless: true,
    note: "Core encoder/decoder architecture. Round-trip determinism is the foundation VeriGate needs.",
  },
  {
    id: "US12566548B2",
    title: "Asymmetric compression with dual codebooks",
    lossless: true,
    note: "Behavior + data codebook split. Lossless when codebook version is pinned at encode time.",
  },
  {
    id: "US11687241B2",
    title: "Compaction with mismatch probability estimation",
    lossless: true,
    note: "Mismatch codeword insertion is flagged, not silently dropped — aligns with VeriGate's caveated verdict.",
  },
  {
    id: "US11422978B2",
    title: "Storage/transfer/sync with model training",
    lossless: true,
    note: "Codebook auto-retraining requires a version bump — must be reflected in codec identity attestation.",
  },
  {
    id: "US20250291485A1",
    title: "Full binary tree codebooks with minimal resources",
    lossless: true,
    note: "Sorted-probability codebook for RPi-class nodes. Deterministic on constrained RTOS targets.",
  },
  {
    id: "US12199643B1",
    title: "Controllable lossy compression (VQ-VAE / LSTM)",
    lossless: false,
    note: "VQ-VAE quantization is lossy by design. This patent path is NOT eligible for VeriGate's lossless gate.",
  },
  {
    id: "US12375101B1",
    title: "Distributed adaptive NN-based compression",
    lossless: false,
    note: "Edge/cloud split with lightweight edge encoder. Reconstruction error is expected — ineligible for VeriGate's lossless allowlist.",
  },
];

// ─── ladder rungs ─────────────────────────────────────────────────────────────
interface Rung {
  stage: string;
  title: string;
  what: string;
  gate: string;       // VeriGate evidence family unlocked
  patents: string[];  // patent IDs that support this rung
  code?: string;
  honest: string;     // what they cannot claim yet
}

const LADDER: Rung[] = [
  {
    stage: "L0",
    title: "Current position — compaction without chain-of-custody",
    what:
      "AtomBeam's SDK compresses telemetry 4× before transmission. The decoder reconstructs the original payload. No hash, no codec identity tag, no temporal binding is emitted alongside the compressed stream.",
    gate: "None — VeriGate cannot verify an unattested stream.",
    patents: ["US11232076B2", "US11700013B2"],
    honest:
      "4× compaction is real and patent-backed. Chain-of-custody is absent. A receiver cannot distinguish an authentic compressed stream from a replayed or modified one.",
  },
  {
    stage: "L1",
    title: "Lossless mode audit — identify eligible codec paths",
    what:
      "Before adding any verification layer, AtomBeam must audit which of their codec configurations produce a deterministic, lossless round-trip. VQ-VAE (US12199643B1) and the distributed NN encoder (US12375101B1) are not eligible — they have design-level reconstruction error. The sourceblock→codeword core (US11232076B2, US11700013B2) is the eligible path.",
    gate: "Pre-condition for all subsequent stages.",
    patents: ["US11232076B2", "US11700013B2", "US12566548B2"],
    code: `// Lossless audit: round-trip identity check
// Run this at codec integration time — NOT at runtime.
// If roundtrip_error > 0 for ANY test vector, the codec path
// is ineligible for VeriGate's lossless allowlist.

const vectors = loadTestVectors(); // representative telemetry corpus
for (const v of vectors) {
  const compressed   = abcodec_compress(v.raw);
  const decompressed = abcodec_decompress(compressed);
  const error        = hammingDistance(v.raw, decompressed);
  if (error > 0) {
    console.error("LOSSLESS AUDIT FAIL — codec path is NOT deterministic");
    console.error("  vector_id:", v.id, "  hamming_error:", error);
    process.exit(1);
  }
}
console.log("Lossless audit PASS — codec path is eligible for VeriGate gate");`,
    honest:
      "This stage produces no runtime artifact. It is a qualification gate. A codec that passes lossless audit is eligible — not certified.",
  },
  {
    stage: "L2",
    title: "Codec identity attestation — emit codebook version alongside payload",
    what:
      "VeriGate's lossless allowlist gate (evidence family A) requires the sender to assert which codec path was used. AtomBeam must emit a codec identity struct with each frame: the codebook version (US11422978B2 requires a version bump on retraining), the codec mode identifier, and the encode timestamp. This is the minimum needed for VeriGate to apply its allowlist check.",
    gate: "Evidence family A — Codec lossless allowlist gate.",
    patents: ["US11700013B2", "US12566548B2", "US11422978B2"],
    code: `// Codec identity attestation — emitted alongside every compressed frame.
// VeriGate reads codec_id to apply its lossless allowlist.

interface AbCodecIdentity {
  codec_id:       string;   // "abcodec-sourceblock-v2.4.1" — MUST match allowlist
  codebook_ver:   string;   // hash of the codebook in use at encode time
  mode:           "lossless" | "lossy";  // explicit declaration
  encode_ts_us:   number;   // microseconds since epoch (POSIX clock)
}

// At encode time:
function encodeWithIdentity(raw: Uint8Array): { payload: Uint8Array; identity: AbCodecIdentity } {
  const payload      = abcodec_compress(raw);
  const identity: AbCodecIdentity = {
    codec_id:     \`abcodec-sourceblock-v\${ABCODEC_VERSION}\`,
    codebook_ver: sha256hex(ACTIVE_CODEBOOK_BYTES),
    mode:         "lossless",
    encode_ts_us: Date.now() * 1000,
  };
  return { payload, identity };
}

// VeriGate allowlist (our side) — codec_id must be in this set:
const LOSSLESS_CODECS = new Set([
  "abcodec-sourceblock-v2.4.1",
  "raw",
  "lossless-h264",
  "lossless-h265",
  "lossless-vp9",
  "png-sequence",
]);`,
    honest:
      "The identity struct is self-declared by the encoder. VeriGate trusts it only after the sha256 content anchor (L3) confirms the decode was byte-identical to what was sent.",
  },
  {
    stage: "L3",
    title: "Content anchor — sha256 over raw decoded bytes",
    what:
      "After lossless decode, the receiver hashes the raw bytes with sha256. The sender must commit to the same hash before transmission. VeriGate compares the two. Any corruption in the compressed bitstream that survives decode produces a hash mismatch — hard rejection. This is the non-repudiable fingerprint of exactly what the decoder saw.",
    gate: "Evidence family C — Content anchor.",
    patents: ["US11232076B2", "US11700013B2"],
    code: `// Content anchor — sender commits sha256 of the raw payload BEFORE compression.
// Receiver verifies after decompress.

interface AbFrameAnchor {
  identity:      AbCodecIdentity;
  raw_sha256:    string;   // hex — sha256 over the UNCOMPRESSED source bytes
  payload_len:   number;   // byte length of the compressed payload
}

// Sender:
function buildAnchor(raw: Uint8Array): AbFrameAnchor {
  return {
    identity:    encodeWithIdentity(raw).identity,
    raw_sha256:  sha256hex(raw),       // commit BEFORE compressing
    payload_len: abcodec_compress(raw).length,
  };
}

// Receiver (VeriGate gate):
function verifyAnchor(compressed: Uint8Array, anchor: AbFrameAnchor): "verified" | "rejected" {
  const raw       = abcodec_decompress(compressed);
  const actual    = sha256hex(raw);
  if (actual !== anchor.raw_sha256) return "rejected";       // corruption detected
  if (raw.length !== anchor.payload_len) return "rejected";  // length mismatch
  return "verified";
}`,
    honest:
      "sha256 over decoded bytes detects corruption and substitution. It does not prove temporal ordering or that the frame was captured at the claimed time. That requires L5.",
  },
  {
    stage: "L4",
    title: "Merkle chunking — per-chunk integrity without transmitting all bytes",
    what:
      "For large frames (video GOPs, multi-channel telemetry batches), transmitting a single sha256 over the entire payload hides which chunk was corrupted. AtomBeam should split each compressed frame into fixed-size chunks, hash each chunk, and build a Merkle root. VeriGate can then spot-verify individual chunks without the full bitstream. This is evidence family B.",
    gate: "Evidence family B — Merkle geometry (chunk count × chunk size validated).",
    patents: ["US11700013B2", "US12566548B2"],
    code: `// Merkle chunking over compressed payload.
// CHUNK_SIZE tuned to AB_MAX_FRAME_BYTES (4096) — one chunk per frame
// is valid for telemetry; video GOPs should use 16 KB chunks.

const CHUNK_SIZE = 4096; // bytes

function merkleRoot(data: Uint8Array): { root: string; chunks: number } {
  const hashes: string[] = [];
  for (let i = 0; i < data.length; i += CHUNK_SIZE) {
    hashes.push(sha256hex(data.slice(i, i + CHUNK_SIZE)));
  }
  // Binary tree reduction
  let level = hashes;
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left  = level[i];
      const right = level[i + 1] ?? left;   // odd node: duplicate
      next.push(sha256hex(new TextEncoder().encode(left + right)));
    }
    level = next;
  }
  return { root: level[0] ?? "", chunks: hashes.length };
}

interface AbFrameWithMerkle extends AbFrameAnchor {
  merkle_root:   string;
  chunk_count:   number;
  chunk_size:    number;
}`,
    honest:
      "Merkle chunking reduces per-frame verification cost. It does not prove frame ordering or that this frame follows the previous one in a continuous stream.",
  },
  {
    stage: "L5",
    title: "CRTA temporal frame chain — Patent #01 applied to AtomBeam streams",
    what:
      "The final stage applies Guardian Posse Patent #01 (CRTA — Chain-of-Receipt + Temporal Attestation) to AtomBeam compressed streams. Each frame tag binds: stream_id, frame_index, encode timestamp (microseconds), sha256 of raw bytes, perceptual hash of the frame, and the previous frame's tag hash. Any edit to any prior frame invalidates every subsequent tag. This closes the gap that L3 and L4 leave open: temporal ordering and replay detection.",
    gate: "Evidence families D + E — pHash temporal chain + CRTA frame chain.",
    patents: ["US11232076B2", "US11700013B2"],
    code: `// CRTA temporal frame chain — Guardian Posse Patent #01 applied to
// AtomBeam compressed streams. This is the same binding used in
// VeriGate's live pipeline.

interface AbCrtaTag {
  stream_id:       string;    // unique identifier for this capture session
  frame_index:     number;    // monotonically increasing, no gaps allowed
  pts_us:          number;    // presentation timestamp (microseconds)
  raw_sha256:      string;    // sha256 of uncompressed source bytes
  phash:           number;    // 64-bit perceptual hash (image frames / video)
  prev_frame_tag:  string;    // sha256 of the previous AbCrtaTag (hex)
                              // — empty string for frame 0
}

function buildCrtaTag(
  frame: AbFrameWithMerkle,
  phash: number,
  prevTag: AbCrtaTag | null,
  sessionId: string,
  frameIdx: number,
): AbCrtaTag {
  const tag: AbCrtaTag = {
    stream_id:      sessionId,
    frame_index:    frameIdx,
    pts_us:         frame.identity.encode_ts_us,
    raw_sha256:     frame.raw_sha256,
    phash,
    prev_frame_tag: prevTag ? sha256hex(new TextEncoder().encode(JSON.stringify(prevTag))) : "",
  };
  return tag;
}

// VeriGate chain verifier:
function verifyCrtaChain(tags: AbCrtaTag[]): "verified" | "rejected" {
  for (let i = 1; i < tags.length; i++) {
    const expectedPrev = sha256hex(new TextEncoder().encode(JSON.stringify(tags[i - 1])));
    if (tags[i].prev_frame_tag !== expectedPrev) return "rejected";
    if (tags[i].frame_index !== tags[i - 1].frame_index + 1) return "rejected"; // gap or replay
  }
  return "verified";
}`,
    honest:
      "CRTA chain integrity is as strong as the clock and the first frame's prev_frame_tag (empty string). Replay of the entire session from frame 0 is detectable only if a session nonce is anchored externally (e.g., in the VeriGate receipt). This is the current posture of the Guardian Posse live pipeline.",
  },
];

// ─── helpers ──────────────────────────────────────────────────────────────────
function Article({ children }: { children: ReactNode }) {
  return (
    <section className="border-t border-border/50 px-5 md:px-10 py-8 space-y-5">
      {children}
    </section>
  );
}

function SectionLabel({ n, title }: { n: string; title: string }) {
  return (
    <div className="flex items-baseline gap-3 mb-3">
      <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">§{n}</span>
      <h2 className="font-mono text-sm font-bold uppercase tracking-widest text-foreground">{title}</h2>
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

function Provision({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest text-primary">
      {children}
    </span>
  );
}

function HonestBox({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded border border-amber-500/30 bg-amber-500/10 p-3">
      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
      <p className="text-[11px] font-mono text-amber-300 leading-relaxed">{children}</p>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────
export default function VerigateAtombeam() {
  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      {/* ── page header ─────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="container mx-auto px-4 md:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2 text-xs uppercase tracking-widest">
            <Link href="/verigate" className="text-muted-foreground hover:text-foreground transition-colors">
              ← VeriGate
            </Link>
            <span className="text-border">/</span>
            <span className="text-primary font-bold">AtomBeam Path Forward</span>
          </div>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <Link href="/verigate-integration" className="hover:text-foreground transition-colors">
              Integration Testbed
            </Link>
            <Link href="/pipeline" className="text-primary hover:text-primary/80 transition-colors font-bold">
              ▶ Live Pipeline
            </Link>
            <Link href="/" className="hover:text-foreground transition-colors">
              ← AtomBeam × Energration
            </Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-10 max-w-4xl">
        {/* ── masthead ────────────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="py-10 space-y-4"
        >
          <div className="flex flex-wrap gap-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
            <Provision>GP-VERIGATE-AB-001</Provision>
            <Provision>Roadmap · Not a certification</Provision>
            <Provision>Honest posture</Provision>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight leading-tight">
            AtomBeam — Route to Lossless<br />
            <span className="text-primary">Chain-of-Custody</span>
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            This document maps AtomBeam's published patent portfolio against the five evidence
            families VeriGate requires for lossless video chain-of-custody. It identifies which
            of their codec paths are eligible, which are not, and gives concrete code patterns
            for each integration stage. It is a <strong className="text-foreground">staged
            roadmap</strong>, not a certification. AtomBeam does not currently have VeriGate.
          </p>
        </motion.div>

        {/* ── §1 Patent eligibility audit ──────────────────────────────────── */}
        <Article>
          <SectionLabel n="1" title="Patent eligibility — which paths can reach lossless" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            VeriGate's lossless allowlist gate (evidence family A) requires the codec to produce
            a <strong className="text-foreground">deterministic, byte-identical round-trip</strong>.
            AtomBeam's patent portfolio includes both lossless-eligible and ineligible paths.
            The table below is the starting audit. Any integration that routes through an ineligible
            patent (marked ✗) cannot reach VeriGate's verified verdict regardless of the
            downstream verification layer added.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono border border-border rounded">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">Patent</th>
                  <th className="text-left px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">Title</th>
                  <th className="text-center px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">Lossless-eligible</th>
                </tr>
              </thead>
              <tbody>
                {PATENTS.map((p) => (
                  <tr key={p.id} className={`border-b border-border/40 ${p.lossless ? "" : "bg-red-950/20"}`}>
                    <td className="px-3 py-2">
                      <a
                        href={`https://patents.google.com/patent/${p.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:text-primary/80 underline underline-offset-2"
                      >
                        {p.id}
                      </a>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{p.title}</td>
                    <td className="px-3 py-2 text-center">
                      {p.lossless
                        ? <CheckCircle2 className="w-4 h-4 text-primary inline" />
                        : <span className="text-red-400 font-bold">✗</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <HonestBox>
            US12199643B1 (VQ-VAE) and US12375101B1 (distributed NN) have design-level reconstruction
            error. Routing video through these patents produces a lossy stream that VeriGate's codec
            gate hard-rejects. This is not a gap in the patents — it is a gap in the intended use case.
            Those patents target telemetry quality/bandwidth tradeoffs, not forensic chain-of-custody.
          </HonestBox>
        </Article>

        {/* ── §2 VeriGate gap analysis ─────────────────────────────────────── */}
        <Article>
          <SectionLabel n="2" title="Gap analysis — what VeriGate requires vs. what AtomBeam has today" />

          <div className="grid gap-3">
            {[
              {
                family: "A — Codec lossless allowlist",
                has: false,
                path: "Add AbCodecIdentity struct (L2). codec_id must be on VeriGate's allowlist.",
              },
              {
                family: "C — Content anchor (sha256)",
                has: false,
                path: "Commit sha256 of raw bytes before compress; verify after decompress (L3).",
              },
              {
                family: "B — Merkle geometry",
                has: false,
                path: "Split compressed payload into fixed chunks; build Merkle root (L4).",
              },
              {
                family: "D — pHash temporal chain",
                has: false,
                path: "Compute 64-bit perceptual hash per frame; verify Hamming distance vs. prior frame (L5).",
              },
              {
                family: "E — CRTA temporal frame chain",
                has: false,
                path: "Bind stream_id · frame_index · pts_us · sha256 · phash · prev_frame_tag (L5).",
              },
            ].map((row) => (
              <div key={row.family} className="flex gap-3 items-start rounded border border-border/50 bg-muted/20 px-4 py-3">
                <div className="mt-0.5 shrink-0">
                  {row.has
                    ? <CheckCircle2 className="w-4 h-4 text-primary" />
                    : <Circle className="w-4 h-4 text-muted-foreground/50" />}
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-foreground uppercase tracking-widest">{row.family}</p>
                  <p className="text-[11px] text-muted-foreground">{row.path}</p>
                </div>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-muted-foreground leading-relaxed pt-1">
            All five families are currently absent. The eligible patent foundation exists (§1).
            The integration ladder (§3) shows the exact code patterns for each stage.
            AtomBeam can reach a <strong className="text-amber-300">caveated</strong> verdict at L3
            and a <strong className="text-primary">verified</strong> verdict at L5.
          </p>
        </Article>

        {/* ── §3 Integration ladder ─────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="3" title="Integration ladder — L0 through L5" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            Each stage below is additive — later stages depend on the earlier ones.
            Code patterns are shaped to match the VeriGate edge library interfaces so
            that the SDK swap (§4) is a single import change once AtomBeam reaches L5.
          </p>

          <div className="space-y-8 pt-2">
            {LADDER.map((rung, i) => (
              <motion.div
                key={rung.stage}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-primary/40 bg-primary/10 text-[10px] font-bold text-primary shrink-0">
                    {rung.stage}
                  </span>
                  <h3 className="text-sm font-bold text-foreground leading-tight">{rung.title}</h3>
                </div>

                <div className="ml-11 space-y-3">
                  <p className="text-[12px] text-muted-foreground leading-relaxed">{rung.what}</p>

                  <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                    <span className="border border-border px-2 py-0.5 rounded text-muted-foreground/70 uppercase tracking-widest">
                      Gate unlocked: {rung.gate}
                    </span>
                    {rung.patents.map((id) => (
                      <a
                        key={id}
                        href={`https://patents.google.com/patent/${id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="border border-primary/20 bg-primary/5 px-2 py-0.5 rounded text-primary hover:text-primary/80 uppercase tracking-widest"
                      >
                        {id}
                      </a>
                    ))}
                  </div>

                  {rung.code && <CodePane>{rung.code}</CodePane>}

                  <HonestBox>{rung.honest}</HonestBox>

                  {i < LADDER.length - 1 && (
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground/50 font-mono uppercase tracking-widest pt-1">
                      <ArrowRight className="w-3 h-3" />
                      <span>Next: {LADDER[i + 1].stage} — {LADDER[i + 1].title.split("—")[0].trim()}</span>
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </Article>

        {/* ── §4 SDK swap point ─────────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="4" title="SDK swap — the integration testbed is ready" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            The VeriGate Integration Testbed already uses a surrogate codec that mimics
            the AtomBeam SDK interface. Once AtomBeam reaches L5, the swap is a single
            import change: replace the surrogate with the real <code className="text-sky-200">AbCodecIdentity</code> emitter,
            and every VeriGate scenario — clean pass, codebook drift, silent corruption,
            adversarial injection, cross-field incoherence, and CRTA forgery — runs against
            the production codec.
          </p>

          <CodePane>{`// TODAY — Integration Testbed uses surrogate codec:
import { makeTrack, verifyPayload } from "@workspace/verigate-edge"; // surrogate inside

// AFTER AtomBeam reaches L5 — swap in the real emitter:
// import { encodeWithCrta, verifyCrtaChain } from "@atombeam/verigate-adapter";
//
// Every verifyPayload() call and every scenario in the testbed
// remains identical. The codec_id changes from "surrogate" to
// "abcodec-sourceblock-v2.4.1" — and VeriGate's allowlist accepts it.
`}</CodePane>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/verigate-integration"
              className="inline-flex items-center gap-2 border border-primary/40 bg-primary/10 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors"
            >
              Open Integration Testbed <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/pipeline"
              className="inline-flex items-center gap-2 border border-border bg-muted/20 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
            >
              ▶ Live Pipeline
            </Link>
            <Link
              href="/verigate"
              className="inline-flex items-center gap-2 border border-border bg-muted/20 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
            >
              VeriGate Spec
            </Link>
          </div>
        </Article>

        {/* ── §5 Honest scope ───────────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="5" title="Honest scope of this document" />
          <div className="space-y-2 text-[11px] text-muted-foreground leading-relaxed">
            <p>
              This roadmap is authored by Guardian Posse. It is based on AtomBeam's published
              patent record and the VeriGate edge library specification. It has not been reviewed
              or endorsed by AtomBeam, Inc.
            </p>
            <p>
              Code patterns in §3 are illustrative — they match VeriGate's interface shapes but
              are not AtomBeam's proprietary source code. The surrogate codec in the Integration
              Testbed is Guardian Posse's own implementation for demonstration purposes.
            </p>
            <p>
              Reaching L5 makes AtomBeam's streams <em>eligible</em> for VeriGate's verified
              verdict. It does not constitute a certification, audit, or legal opinion.
            </p>
          </div>
        </Article>

        {/* ── footer ──────────────────────────────────────────────────────── */}
        <footer className="border-t border-border/50 px-5 md:px-10 py-8 text-center">
          <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">
            GP-VERIGATE-AB-001 · Guardian Posse™ × AtomBeam path forward ·{" "}
            <Link href="/verigate" className="hover:text-muted-foreground transition-colors">VeriGate Spec</Link>
            {" "}·{" "}
            <Link href="/verigate-integration" className="hover:text-muted-foreground transition-colors">Integration Testbed</Link>
          </p>
        </footer>
      </main>
    </div>
  );
}
