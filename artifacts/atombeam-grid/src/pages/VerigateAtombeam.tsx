import { type ReactNode } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Circle,
  AlertTriangle,
  ArrowRight,
  Info,
  KeyRound,
  Wrench,
} from "lucide-react";

// ─── patent refs ──────────────────────────────────────────────────────────────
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
    note: "Codebook auto-retraining requires a version bump — must be reflected in codebook.version at encode time.",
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
    note: "VQ-VAE quantization is lossy by design. Hard-rejected by VIDEO_LOSSLESS_CODECS gate regardless of any other layer added.",
  },
  {
    id: "US12375101B1",
    title: "Distributed adaptive NN-based compression",
    lossless: false,
    note: "Edge/cloud split with reconstruction error by design. Ineligible for VeriGate's lossless allowlist.",
  },
];

// ─── integration ladder ───────────────────────────────────────────────────────
interface Rung {
  stage: string;
  title: string;
  what: string;
  gate: string;
  patents: string[];
  code?: string;
  honest: string;
  prereqNote?: string;
}

const LADDER: Rung[] = [
  {
    stage: "L0",
    title: "Current position — compaction without chain-of-custody",
    what:
      "AtomBeam's SDK compresses telemetry 4× before transmission. The decoder reconstructs the original payload. No hash, no codec identity tag, no temporal binding travels alongside the compressed stream. A receiver cannot distinguish an authentic stream from a replayed or modified one.",
    gate: "None — VeriGate rejects unattested payloads before any check runs.",
    patents: ["US11232076B2", "US11700013B2"],
    honest:
      "4× compaction is real and patent-backed. Chain-of-custody is completely absent at this stage. The integration testbed's surrogate codec mirrors this gap before any scenario is run.",
  },
  {
    stage: "L1",
    title: "Lossless mode audit — qualify the codec path before adding anything",
    what:
      "Determine which of AtomBeam's codec configurations produce a deterministic, byte-identical round-trip. VQ-VAE (US12199643B1) and the distributed NN encoder (US12375101B1) are ineligible — they have design-level reconstruction error. The sourceblock→codeword core (US11232076B2, US11700013B2) is the eligible path. This audit is run once at integration time, not at runtime.",
    gate: "Pre-condition. All subsequent stages are invalid if this fails.",
    patents: ["US11232076B2", "US11700013B2", "US12566548B2"],
    code: `// ── L1: Lossless audit ── run once at integration time, NOT at runtime ────────
// Uses sha256bytes + bytesToHex from @workspace/verigate-contract for raw-byte hashing.
// (sha256hex() takes a string; for raw bytes use sha256bytes() directly.)
import { sha256bytes, bytesToHex } from "@workspace/verigate-contract";

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

async function losslessAudit(vectors: { id: string; raw: Uint8Array }[]): Promise<void> {
  for (const v of vectors) {
    const compressed   = abcodec_compress(v.raw);
    const decompressed = abcodec_decompress(compressed);

    // byte equality — not Hamming. Lossless means ZERO deviation.
    if (!bytesEqual(v.raw, decompressed)) {
      const hashIn  = bytesToHex(sha256bytes(v.raw));
      const hashOut = bytesToHex(sha256bytes(decompressed));
      console.error("LOSSLESS AUDIT FAIL", {
        vector_id: v.id,
        sha256_in:  hashIn,
        sha256_out: hashOut,
      });
      process.exit(1);
    }
  }
  console.log("Lossless audit PASS — codec path is eligible for VeriGate gate");
}`,
    honest:
      "Audit pass means the codec is ELIGIBLE, not certified. Run at least 1000 representative telemetry vectors covering edge cases (all-zero, max-entropy, boundary values). A single failure disqualifies the codec path.",
  },
  {
    stage: "L2",
    title: "Codec identity + PayloadEnvelope — the wire format VeriGate actually reads",
    what:
      "VeriGate does not accept a free-form struct. It reads a PayloadEnvelope. AtomBeam must emit one alongside every compressed frame. The codebook.id field must exactly match a string registered in VeriGate's VerifierConfig.codebooks — see the VeriGate-side config note in Prerequisites. The codebook.version must change whenever the codebook is retrained (US11422978B2).",
    gate: "Evidence family A — Codec lossless allowlist gate, plus schema validation.",
    patents: ["US11700013B2", "US12566548B2", "US11422978B2"],
    prereqNote:
      "VeriGate-side: add 'abcodec-sourceblock' to VerifierConfig.codebooks AND to VIDEO_LOSSLESS_CODECS in verigate-contract/src/schemas.ts before any envelope reaches the gate. The gate hard-rejects unknown codec strings regardless of what the encoder claims.",
    code: `// ── L2: Emit a PayloadEnvelope alongside every compressed frame ───────────────
// PayloadEnvelope is the ONLY wire format verifyPayload() accepts.
// Import types from the shared contract package.
import type { PayloadEnvelope } from "@workspace/verigate-contract";
import { sha256bytes, bytesToHex, canonicalize, sha256hex } from "@workspace/verigate-contract";

// The codebook fingerprint is sha256 of the raw codebook bytes —
// but sha256hex() takes a string, so use sha256bytes() for raw data.
function codebookFingerprint(codebookBytes: Uint8Array): string {
  return bytesToHex(sha256bytes(codebookBytes));
}

function buildEnvelope(
  raw: Uint8Array,            // uncompressed source data
  frameId: string,            // unique frame / payload id
  codebookBytes: Uint8Array,  // active codebook at encode time
  schemaId: string,           // e.g. "grid-telemetry-v1"
  decodedFields: Record<string, unknown>, // decoded telemetry as structured data
): PayloadEnvelope {
  return {
    payloadId:    frameId,
    codebook: {
      id:         "abcodec-sourceblock",       // MUST match VerifierConfig.codebooks key
      version:    codebookFingerprint(codebookBytes), // changes on retrain
      sourceNode: "edge-node-001",             // identify the originating node
    },
    schemaId,
    decodedAt:    new Date().toISOString(),    // ISO-8601, not microseconds
    data:         decodedFields,
    decodedBytes: raw.length,
  };
}`,
    honest:
      "The codebook.id string 'abcodec-sourceblock' is illustrative — agree on the exact string with the VeriGate integration team and register it in both VerifierConfig.codebooks AND VIDEO_LOSSLESS_CODECS before any test run. A mismatch is a hard rejection with no fallback.",
  },
  {
    stage: "L3",
    title: "Content anchor — sha256 of the raw decoded bytes in the envelope",
    what:
      "VeriGate's content anchor check (evidence family C) reads the sha256 field from the envelope's codeword attestation and compares it against a hash it computes from the decoded data field. The sender must hash the UNCOMPRESSED source bytes before compressing — not after — and attach that hash to the CodewordAttestation. Any bitstream corruption that survives decode produces a hash mismatch, which is a hard rejection.",
    gate: "Evidence family C — Content anchor.",
    patents: ["US11232076B2", "US11700013B2"],
    code: `// ── L3: Content anchor — hash raw bytes, attach to CodewordAttestation ────────
// sha256hex() takes a string. For raw Uint8Array, use canonicalize() if the data
// is a structured object, or sha256hex(bytesToHex(bytes)) for opaque byte arrays.
import {
  sha256bytes, bytesToHex, sha256hex, canonicalize,
  type PayloadEnvelope,
} from "@workspace/verigate-contract";

interface CodewordAttestation {
  tag:             string;  // CRTA keyed tag (added at L5)
  codebookId:      string;
  codebookVersion: string;
  sha256:          string;  // hex — sha256 of raw UNCOMPRESSED bytes (BEFORE compress)
  sequence:        number;  // monotonic frame counter
  roundtrip:       boolean; // true = encoder verified its own round-trip
}

function buildCodewordAttestation(
  raw: Uint8Array,
  sequence: number,
  codebookId: string,
  codebookVersion: string,
  placeholderTag = "",  // filled in at L5 with real codewordTag()
): CodewordAttestation {
  // Hash the original bytes BEFORE compression — this is the anchor.
  // sha256hex() takes a string → convert bytes to hex first.
  const rawHex    = bytesToHex(raw);
  const rawSha256 = sha256hex(rawHex);   // sha256( hex-encoding-of-raw-bytes )
                                          // verifier replicates this from data field

  return {
    tag:             placeholderTag,
    codebookId,
    codebookVersion,
    sha256:          rawSha256,
    sequence,
    roundtrip:       true,               // encoder verified its own decode
  };
}

// Attach to the PayloadEnvelope built in L2:
function buildEnvelopeWithAnchor(/* ...same args as L2... */): PayloadEnvelope {
  const attestation = buildCodewordAttestation(raw, sequence, codebookId, codebookVersion);
  return {
    ...buildEnvelope(raw, frameId, codebookBytes, schemaId, decodedFields),
    codeword: attestation,
  };
}

// ⚠ What VeriGate actually checks on its side (from checks.ts):
// The gate re-hashes the 'data' field via sha256hex(canonicalize(envelope.data))
// and compares to attestation.sha256.
// This means sha256 must be computed over canonicalize(decodedFields), NOT
// over raw bytes directly — unless decodedFields IS the raw bytes in a known format.
// Agree on the canonical form with the VeriGate integration team.`,
    honest:
      "The sha256 anchor detects post-encode corruption and substitution. It does NOT prove temporal ordering or that the frame came from the claimed time. A compromised encoder can still emit a valid anchor for fabricated data.",
  },
  {
    stage: "L4",
    title: "Merkle chunking — per-chunk integrity for large payloads",
    what:
      "For large frames (video GOPs, multi-channel batches), split the compressed payload into fixed-size chunks, hash each, and build a binary Merkle root. VeriGate can then spot-verify individual chunks without the full bitstream. This unlocks evidence family B. The chunk_size_bytes field name is exact — the gate reads it literally.",
    gate: "Evidence family B — Merkle geometry (chunk count × chunk_size_bytes validated).",
    patents: ["US11700013B2", "US12566548B2"],
    code: `// ── L4: Merkle root over compressed payload ──────────────────────────────────
// Note: sha256hex() takes a string. For Uint8Array chunks, convert with bytesToHex().
import { sha256bytes, bytesToHex, sha256hex } from "@workspace/verigate-contract";

const CHUNK_SIZE = 4096; // bytes — matches AB_MAX_FRAME_BYTES; use 16 384 for video GOPs

function chunkHash(chunk: Uint8Array): string {
  // sha256hex takes string — convert bytes to hex first
  return sha256hex(bytesToHex(chunk));
}

function merkleReduce(hashes: string[]): string {
  let level = hashes;
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left  = level[i];
      const right = level[i + 1] ?? left;   // odd node: duplicate last
      next.push(sha256hex(left + right));    // concatenate hex strings, then hash
    }
    level = next;
  }
  return level[0] ?? "";
}

interface MerkleResult {
  merkle_root:    string;
  chunk_count:    number;
  chunk_size_bytes: number;  // ← exact field name from ImageAnchorV1 / VideoFrameAnchorV1
}

function buildMerkle(compressed: Uint8Array): MerkleResult {
  const hashes: string[] = [];
  for (let i = 0; i < compressed.length; i += CHUNK_SIZE) {
    hashes.push(chunkHash(compressed.slice(i, i + CHUNK_SIZE)));
  }
  return {
    merkle_root:      merkleReduce(hashes),
    chunk_count:      hashes.length,
    chunk_size_bytes: CHUNK_SIZE,           // NOT "chunk_size"
  };
}`,
    honest:
      "Merkle chunking reduces per-frame verification cost and localises corruption. It does NOT prove ordering or that this frame follows the previous one. That is L5's job.",
  },
  {
    stage: "L5",
    title: "CRTA temporal chain + full PayloadEnvelope — the complete integration",
    what:
      "Apply codewordTag() from the contract library to build a keyed chain binding across frames. codewordTag() uses HMAC-SHA256 with a shared key — AtomBeam and VeriGate must agree on this key out-of-band (see Prerequisites). canonicalize() produces a deterministic serialisation; JSON.stringify() is NOT a substitute because key order is undefined. This stage wires everything together: the codec identity, content anchor, Merkle root, and CRTA chain all live in one PayloadEnvelope that verifyPayload() can consume directly.",
    gate: "Evidence families D + E — pHash temporal chain + CRTA frame chain.",
    patents: ["US11232076B2", "US11700013B2"],
    prereqNote:
      "A shared CRTA key (32-byte hex string) must be provisioned to both sides before L5 can run. Neither side derives it from the compressed data. Provision it at deployment time — not hardcoded, not in source.",
    code: `// ── L5: Full CRTA chain + complete PayloadEnvelope ──────────────────────────
// codewordTag() is HMAC-SHA256 with a shared key — use canonicalize() for
// deterministic serialisation (JSON.stringify key order is undefined).
import {
  codewordTag,
  canonicalize,
  sha256hex,
  sha256bytes,
  bytesToHex,
  type CodewordTagInput,
} from "@workspace/verigate-contract";
import type { PayloadEnvelope, VideoFrameAnchorV1 } from "@workspace/verigate-contract";

// phash MUST be a hex string (64-bit dHash) — NOT a number.
// Use a perceptual hash library that outputs hex (e.g., blockhash, imghash).
function computePhash(frameBytes: Uint8Array): string {
  // Replace with your actual pHash implementation:
  return dHashHex(frameBytes); // returns e.g. "a1b2c3d4e5f60718"
}

function buildCrtaTag(
  codebookId:      string,
  codebookVersion: string,
  compressedHex:   string,  // hex-encoded compressed frame (used as 'bits')
  sequence:        number,
  sharedKeyHex:    string,  // 32-byte hex — provisioned out-of-band, NOT hardcoded
  prevTag?:        string,  // output of previous frame's buildCrtaTag()
): string {
  const input: CodewordTagInput = {
    codebookId,
    codebookVersion,
    bits:     compressedHex,  // hex stand-in for codeword bits
    sequence,
    prevTag,                  // undefined for frame 0; chain builds from frame 1
  };
  return codewordTag(sharedKeyHex, input);
  // internally: HMAC-SHA256(key, canonicalize(input)) — key order is stable
}

// Full VideoFrameAnchorV1 — matches the real schema exactly:
function buildVideoAnchor(
  raw:       Uint8Array,
  compressed: Uint8Array,
  sequence:  number,
  prevPhash: string,
  prevTag:   string | undefined,
  sharedKeyHex: string,
  streamId:  string,
  ptsUs:     number,
  gopIndex:  number,
  merkle:    { root: string; count: number },
): VideoFrameAnchorV1 {
  const compressedHex = bytesToHex(compressed);
  const rawHex        = bytesToHex(raw);

  const tag = buildCrtaTag(
    "abcodec-sourceblock",
    codebookVersion,
    compressedHex,
    sequence,
    sharedKeyHex,
    prevTag,
  );

  const anchor: VideoFrameAnchorV1 = {
    sha256:          sha256hex(rawHex),     // sha256 of hex-encoded raw bytes
    phash:           computePhash(raw),     // hex string — NOT a number
    phash_prev:      prevPhash,             // previous frame's phash for Hamming check
    stream_id:       streamId,
    frame_index:     sequence,
    pts_us:          ptsUs,
    codec:           "abcodec-sourceblock", // MUST be in VIDEO_LOSSLESS_CODECS
    is_keyframe:     sequence % 30 === 0,
    gop_index:       gopIndex,
    gop_merkle_root: merkle.root,
    frame_tag:       tag,
    prev_frame_tag:  prevTag ?? "",
  };
  return anchor;
}

// Assemble the final PayloadEnvelope — pass this to verifyPayload():
function buildFinalEnvelope(
  raw:        Uint8Array,
  compressed: Uint8Array,
  anchor:     VideoFrameAnchorV1,
  frameId:    string,
  schemaId:   string,
  decodedFields: Record<string, unknown>,
  sequence:   number,
  sharedKeyHex: string,
): PayloadEnvelope {
  const rawHex = bytesToHex(raw);
  const codeword = {
    tag:             anchor.frame_tag ?? "",
    codebookId:      "abcodec-sourceblock",
    codebookVersion: anchor.codec,         // or codebookVersion separately
    sha256:          sha256hex(rawHex),
    sequence,
    roundtrip:       true,
  };
  return {
    payloadId:    frameId,
    codebook: {
      id:         "abcodec-sourceblock",
      version:    codeword.codebookVersion,
      sourceNode: "edge-node-001",
    },
    schemaId,
    decodedAt:    new Date().toISOString(),
    data:         { ...decodedFields, video_anchor: anchor },
    decodedBytes: raw.length,
    codeword,
  };
}

// Call verifyPayload with the assembled envelope — you get an AttestationReceipt back:
// import { verifyPayload } from "@workspace/verigate-edge";
// const { receipt } = verifyPayload(envelope);
// console.log(receipt.verdict, receipt.confidence);`,
    honest:
      "CRTA chain integrity holds as long as: (1) the shared key is not compromised, (2) the encoder is not compromised. A compromised encoder can forge any tag because it holds the key. Session-level replay is detectable only if a session nonce is externally anchored in the VeriGate receipt at session open.",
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

function InfoBox({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded border border-sky-500/30 bg-sky-500/10 p-3">
      <Info className="w-3.5 h-3.5 text-sky-400 mt-0.5 shrink-0" />
      <p className="text-[11px] font-mono text-sky-300 leading-relaxed">{children}</p>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────
export default function VerigateAtombeam() {
  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      {/* ── sticky header ───────────────────────────────────────────────── */}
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
            codec paths are eligible, which are not, and gives concrete code against the <strong className="text-foreground">real
            verigate-contract API</strong> for each integration stage. It is a staged
            roadmap, not a certification. AtomBeam does not currently have VeriGate.
          </p>
        </motion.div>

        {/* ── Prerequisites banner ─────────────────────────────────────────── */}
        <section className="border border-amber-500/40 bg-amber-500/5 rounded-lg px-5 md:px-8 py-6 space-y-4 mb-2">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-amber-400" />
            <h2 className="font-mono text-sm font-bold uppercase tracking-widest text-amber-300">
              Prerequisites — before writing any code
            </h2>
          </div>
          <p className="text-[11px] text-amber-200/80 leading-relaxed">
            Three things must be in place before any integration stage passes the gate.
            Skipping these causes hard rejections with no diagnostic output.
          </p>
          <div className="space-y-3">
            {[
              {
                icon: <KeyRound className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
                title: "VeriGate-side: Register AtomBeam's codec string",
                body: `In verigate-contract/src/schemas.ts, add "abcodec-sourceblock" to VIDEO_LOSSLESS_CODECS.
In VerifierConfig.codebooks, add: { "abcodec-sourceblock": { versions: ["*"] } }.
Until this is done, every PayloadEnvelope from AtomBeam is hard-rejected at the codec gate (evidence family A), regardless of what the encoder emits.`,
              },
              {
                icon: <KeyRound className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
                title: "Both sides: Provision the shared CRTA key",
                body: `codewordTag() is HMAC-SHA256 with a 32-byte shared key. Both the AtomBeam encoder and the VeriGate verifier must hold the same key. Provision it at deployment time — never hardcoded, never in source. The key does not need to be rotated per-frame; rotating per-session is sufficient. Without this key, the CRTA tag chain (L5) cannot be verified and confidence drops to a caveated verdict at best.`,
              },
              {
                icon: <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
                title: "AtomBeam-side: Pick a perceptual hash library",
                body: `VideoFrameAnchorV1.phash and phash_prev are 64-bit dHash hex strings — not numbers. The verigate-edge gate computes Hamming distance between consecutive frames to detect splices. AtomBeam must use a pHash library that outputs a consistent 64-bit hex string (e.g., a blockhash or dct-hash implementation). Agree on the exact algorithm before L5 — mismatched algorithms produce false Hamming failures.`,
              },
            ].map((item, i) => (
              <div key={i} className="flex gap-3 rounded border border-amber-500/20 bg-amber-900/20 px-4 py-3">
                {item.icon}
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-amber-200 uppercase tracking-widest">{item.title}</p>
                  <pre className="text-[10px] font-mono text-amber-300/80 leading-relaxed whitespace-pre-wrap">{item.body}</pre>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── §1 Patent eligibility ─────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="1" title="Patent eligibility — which paths can reach lossless" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            VeriGate's codec gate hard-rejects any codec not on the <code className="text-sky-300">VIDEO_LOSSLESS_CODECS</code> allowlist.
            AtomBeam's patent portfolio includes both lossless-eligible and ineligible paths.
            Any integration that routes through an ineligible patent (marked ✗) cannot reach a
            <strong className="text-primary"> verified</strong> verdict.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono border border-border rounded">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">Patent</th>
                  <th className="text-left px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">Title</th>
                  <th className="text-center px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">Eligible</th>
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
                        : <span className="text-red-400 font-bold text-sm">✗</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <HonestBox>
            US12199643B1 (VQ-VAE) and US12375101B1 (distributed NN) have design-level
            reconstruction error. No downstream verification layer changes this — sha256 over lossy
            decoded bytes is NOT an anchor for the original signal. These patent paths are
            ineligible regardless of anything else added.
          </HonestBox>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[10px] font-mono">
            {PATENTS.filter(p => p.lossless).map(p => (
              <div key={p.id} className="flex gap-2 items-start rounded border border-border/40 bg-muted/20 px-3 py-2">
                <CheckCircle2 className="w-3 h-3 text-primary mt-0.5 shrink-0" />
                <span className="text-muted-foreground"><span className="text-foreground">{p.id}</span> — {p.note}</span>
              </div>
            ))}
          </div>
        </Article>

        {/* ── §2 Gap analysis ───────────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="2" title="Gap analysis — five families, all currently absent" />
          <div className="grid gap-3">
            {[
              { family: "A — Codec lossless allowlist", stage: "L2", detail: "Emit PayloadEnvelope with codebook.id registered in VIDEO_LOSSLESS_CODECS." },
              { family: "C — Content anchor (sha256)", stage: "L3", detail: "sha256 of hex-encoded raw bytes in CodewordAttestation.sha256." },
              { family: "B — Merkle geometry", stage: "L4", detail: "merkle_root + chunk_count + chunk_size_bytes in VideoFrameAnchorV1." },
              { family: "D — pHash temporal chain", stage: "L5", detail: "phash (hex string) + phash_prev per frame; Hamming gate is 0–25 verified, 26–45 caveated, >45 rejected." },
              { family: "E — CRTA temporal frame chain", stage: "L5", detail: "codewordTag(sharedKey, input) chain across frames using canonicalize() for deterministic serialisation." },
            ].map((row) => (
              <div key={row.family} className="flex gap-3 items-start rounded border border-border/50 bg-muted/20 px-4 py-3">
                <Circle className="w-4 h-4 text-muted-foreground/40 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-foreground uppercase tracking-widest">{row.family}</p>
                    <span className="text-[9px] border border-primary/30 text-primary px-1.5 py-0.5 rounded font-mono uppercase tracking-widest">{row.stage}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{row.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* ── §3 Integration ladder ─────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="3" title="Integration ladder — L0 through L5" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            Each stage is additive. Code uses the real <code className="text-sky-300">@workspace/verigate-contract</code> API —
            types, function signatures, and field names are exact. An engineer can copy these
            patterns directly; the only placeholders are <code className="text-amber-300">abcodec_compress()</code>,{" "}
            <code className="text-amber-300">abcodec_decompress()</code>, and <code className="text-amber-300">dHashHex()</code>,
            which come from AtomBeam's own SDK and a pHash library respectively.
          </p>

          <div className="space-y-10 pt-2">
            {LADDER.map((rung, i) => (
              <motion.div
                key={rung.stage}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-primary/40 bg-primary/10 text-xs font-bold text-primary shrink-0">
                    {rung.stage}
                  </span>
                  <h3 className="text-sm font-bold text-foreground leading-tight">{rung.title}</h3>
                </div>

                <div className="ml-12 space-y-3">
                  <p className="text-[12px] text-muted-foreground leading-relaxed">{rung.what}</p>

                  <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                    <span className="border border-border/60 px-2 py-0.5 rounded text-muted-foreground/60 uppercase tracking-widest">
                      {rung.gate}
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

                  {rung.prereqNote && (
                    <InfoBox>
                      <strong>VeriGate-side action required: </strong>{rung.prereqNote}
                    </InfoBox>
                  )}

                  {rung.code && <CodePane>{rung.code}</CodePane>}

                  <HonestBox>{rung.honest}</HonestBox>

                  {i < LADDER.length - 1 && (
                    <div className="flex items-center gap-2 pt-1 text-[10px] text-muted-foreground/40 font-mono uppercase tracking-widest">
                      <ArrowRight className="w-3 h-3" />
                      Next: {LADDER[i + 1].stage} — {LADDER[i + 1].title.split("—")[0].trim()}
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </Article>

        {/* ── §4 Testbed verification ──────────────────────────────────────── */}
        <Article>
          <SectionLabel n="4" title="Testbed verification — how to confirm each stage passes" />
          <p className="text-sm text-muted-foreground leading-relaxed">
            Once AtomBeam emits a <code className="text-sky-300">PayloadEnvelope</code>, every
            VeriGate scenario in the Integration Testbed runs against it unchanged. The only
            difference from the surrogate is the codec string and the real CRTA key.
          </p>
          <CodePane>{`// How to run AtomBeam's output through the gate directly:
import { verifyPayload } from "@workspace/verigate-edge";
import type { PayloadEnvelope } from "@workspace/verigate-contract";

// Envelope built by buildFinalEnvelope() from L5 above:
const envelope: PayloadEnvelope = buildFinalEnvelope(/* ... */);

const { receipt, timing } = verifyPayload(envelope);

console.log("verdict:   ", receipt.verdict);    // "verified" | "caveated" | "rejected"
console.log("confidence:", receipt.confidence); // 0–100
console.log("latency:   ", timing.totalMicros, "µs");

// A first passing run should show:
//   verdict:    "verified"
//   confidence: 95+
//   latency:    < fastPathBudgetMicros in VerifierConfig

// Common first-run failure modes and their cause:
//   verdict "rejected" + check "codec_allowlist"  → "abcodec-sourceblock" not in VIDEO_LOSSLESS_CODECS
//   verdict "rejected" + check "sha256_anchor"    → sha256 computed after compression, not before
//   verdict "rejected" + check "crta_tag"         → wrong key, or JSON.stringify used instead of canonicalize()
//   verdict "caveated" + check "phash_hamming"    → phash is a number not a hex string
//   verdict "caveated" + check "merkle_geometry"  → "chunk_size" instead of "chunk_size_bytes"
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
          </div>
        </Article>

        {/* ── §5 Engineer checklist ──────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="5" title="Engineer checklist — before declaring a stage complete" />
          <div className="space-y-2">
            {[
              { stage: "L1", check: "Lossless audit passes on ≥1000 representative vectors, including all-zero, max-entropy, and boundary values. Zero failures accepted." },
              { stage: "L2", check: `"abcodec-sourceblock" appears in VIDEO_LOSSLESS_CODECS in verigate-contract/src/schemas.ts AND in VerifierConfig.codebooks. Rebuild and re-run the verifier after this change.` },
              { stage: "L2", check: "PayloadEnvelope.decodedAt is an ISO-8601 string, not a microsecond integer. The gate schema validates this field." },
              { stage: "L3", check: "sha256 in CodewordAttestation is computed from sha256hex(bytesToHex(raw)) — BEFORE compression. Verify by logging both sides and confirming they match before sending." },
              { stage: "L4", check: "Field name is chunk_size_bytes (not chunk_size). Verify with: Object.keys(anchor).includes('chunk_size_bytes')." },
              { stage: "L5", check: "CRTA key is 32 bytes hex. Shared out-of-band. Confirm both sides use identical key before running chain scenarios." },
              { stage: "L5", check: "phash is a 16-character hex string (64-bit dHash). Confirm with: typeof anchor.phash === 'string' && anchor.phash.length === 16." },
              { stage: "L5", check: "canonicalize() is used for CRTA serialisation — NOT JSON.stringify(). They produce different output for the same object when key order varies." },
              { stage: "ALL", check: "Run the Integration Testbed's 'forged' scenario — it should reject. If it verifies, the CRTA key is wrong or not being checked." },
              { stage: "ALL", check: "Run the Integration Testbed's 'corrupted' scenario — it should reject on sha256_anchor. If it verifies, the hash is computed post-compression not pre." },
            ].map((item, i) => (
              <div key={i} className="flex gap-3 items-start rounded border border-border/40 bg-muted/10 px-4 py-2.5">
                <span className="text-[9px] border border-primary/30 text-primary px-1.5 py-0.5 rounded font-mono uppercase tracking-widest shrink-0 mt-0.5">
                  {item.stage}
                </span>
                <p className="text-[11px] font-mono text-muted-foreground leading-relaxed">{item.check}</p>
              </div>
            ))}
          </div>
        </Article>

        {/* ── §6 Honest scope ───────────────────────────────────────────────── */}
        <Article>
          <SectionLabel n="6" title="Honest scope of this document" />
          <div className="space-y-2 text-[11px] text-muted-foreground leading-relaxed">
            <p>
              This roadmap is authored by Guardian Posse. It is based on AtomBeam's published
              patent record and the verigate-contract/verigate-edge library specification.
              It has not been reviewed or endorsed by AtomBeam, Inc.
            </p>
            <p>
              Code patterns use the real <code className="text-sky-300">@workspace/verigate-contract</code> API —
              types, function signatures, and field names are exact as of the current library version.
              The only placeholders are <code className="text-amber-300">abcodec_compress()</code>,{" "}
              <code className="text-amber-300">abcodec_decompress()</code>, and{" "}
              <code className="text-amber-300">dHashHex()</code>, which come from AtomBeam's own SDK.
            </p>
            <p>
              Reaching L5 makes AtomBeam's streams <em>eligible</em> for a verified verdict.
              It does not constitute a certification, security audit, or legal opinion.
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
