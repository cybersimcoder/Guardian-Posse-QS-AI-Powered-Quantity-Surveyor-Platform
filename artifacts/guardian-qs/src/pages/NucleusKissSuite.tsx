/**
 * FAM-NKS — Nucleus KISS Sovereignty Suite  (GP-#1713–#1722)
 *
 * Ten inventions that make Nucleus a zero-friction KISS install and extend it
 * into a fully attested compression layer — standalone or woven into the
 * PCM^RTOS chain — with every encode/decode operation producing a VeriGate
 * receipt anchored to the GP governance chain.
 *
 * "The world's first sovereign compression codec. One command. Full receipts."
 *
 * Patent application: GP-NP-61 (non-provisional, filed 2026-08-01).
 */

import { NativeBridgeResults } from "@/components/NativeBridgeResults";
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Zap, Lock, CheckCircle2, ChevronDown, ChevronUp, AlertTriangle,
  Hash, Package, Cpu, Wifi, WifiOff, RotateCcw, ShieldCheck,
  ArrowRight, Terminal, Database, Clock, FileCheck2, GitMerge,
  Activity, Layers,
} from "lucide-react";

// ── Invention registry ────────────────────────────────────────────────────────

const PILLARS = ["Install", "Attestation", "RTOS", "Offline"] as const;
type Pillar = typeof PILLARS[number];

const PILLAR_COLORS: Record<Pillar, string> = {
  "Install":     "#06b6d4",  // cyan
  "Attestation": "#10b981",  // emerald
  "RTOS":        "#f59e0b",  // amber
  "Offline":     "#8b5cf6",  // violet
};

const INVENTIONS = [
  {
    code: "NKSIB-CR", gp: "#1713", pillar: "Install" as Pillar, Icon: Terminal,
    title: "KISS Install Bootstrap Receipt",
    subtitle: "Single-command, zero-prompt Nucleus provisioning with cryptographic proof of completion",
    desc: "The KISS Install Bootstrap replaces the 6-phase interactive installer with a single non-interactive script driven entirely by environment variables. In one pass: Node is verified, the codebook is built (or loaded if already present), systemd units are written and enabled for encoder (port 7340) and decoder (port 7341), both services are started, health endpoints are polled, and a NKSIB-CR receipt is emitted containing the node ID, mode, codebook hash, health status, and install duration. No prompts. No manual steps. The receipt proves the install completed with a known codebook — the first time a compression stack bootstrap is itself a cryptographically attested event.",
    contrast: "The current 6-phase installer requires interactive `read` prompts for mode, node ID, API URL, session key, decoder URL, and systemd configuration — impossible to automate in a container, CI pipeline, or air-gapped field deployment. NKSIB-CR replaces all interactive phases with env-var defaults and auto-generation, reducing operator effort from ~15 minutes to under 60 seconds.",
    receiptNote: "NKSIB-CR = { nodeId, mode, codebook_hash, encoder_healthy, decoder_healthy, install_duration_s, issued_at, receipt_hash = SHA-256(payload) }",
    claims: ["Zero interactive prompts — all config from env vars or auto-generated defaults", "Codebook built automatically if absent; loaded if present", "Health endpoint polled before receipt is emitted — install is only attested if services are alive", "NKSIB-CR receipt written to .nucleus/install-receipt.json and emitted to stdout"],
    realWorld: "Container deployments, Raspberry Pi fleet provisioning, CI/CD pipelines, air-gapped field installations — any scenario where operator interaction is unavailable or unreliable.",
    frameworks: ["CMMC L2 CM.2.061 (baseline configuration)", "NIST SP 800-128 (configuration management)", "DO-178C automated build reproducibility"],
  },
  {
    code: "NKSSB-CR", gp: "#1714", pillar: "Install" as Pillar, Icon: Package,
    title: "Sovereign Single Bundle Receipt",
    subtitle: "Content-addressed bundle embedding codebook + encoder + decoder — one tarball, no npm install",
    desc: "The Sovereign Bundle packages the compiled Nucleus encoder, decoder, codebook JSON, and all runtime dependencies into a single content-addressed tarball. The bundle hash = SHA-256(tarball bytes) is recorded in NKSSB-CR and published alongside the tarball. A receiving node verifies the bundle hash before extracting — any corruption or tampering is detected before a single byte is executed. The bundle requires no `npm install` or network fetch at deploy time: all node_modules are pre-vendored and tree-shaken to the minimum required set. This makes Nucleus deployable to air-gapped environments with a single `scp` + `tar xf`.",
    contrast: "The current install requires `npm install --omit=dev` at the target, which requires network access, a package registry, and produces non-deterministic results if any dependency has been updated or yanked. The bundle eliminates all of these failure modes.",
    receiptNote: "NKSSB-CR = { bundle_hash = SHA-256(tarball), codebook_hash, encoder_version, decoder_version, bundle_size_bytes, issued_at }",
    claims: ["Bundle hash = SHA-256(tarball) — any tampering produces a different hash", "No npm install required at target — zero network dependency at deploy time", "Codebook embedded in bundle — content-addressed separately from encoder/decoder", "NKSSB-CR receipt published alongside tarball for independent verification"],
    realWorld: "Nuclear facility air-gapped networks, DoD IL5 environments, offshore oil/gas platforms, industrial control systems — any site where external network access is prohibited or unreliable.",
    frameworks: ["NIST SP 800-161 (SCRM)", "CMMC L2 CM.3.068 (change control)", "NERC CIP-010-2 (configuration management)"],
  },
  {
    code: "NKSAC-CR", gp: "#1715", pillar: "Install" as Pillar, Icon: Activity,
    title: "Auto-Calibration Discovery Receipt",
    subtitle: "Nucleus self-tunes codebook parameters from live data before locking — no manual tuning",
    desc: "On first startup, if no codebook is present, Nucleus runs an auto-calibration phase: it captures a burst of N₀ = 1000 real packets from the live data stream (or a declared synthetic profile for air-gapped environments), runs one pass of LBG-GCQ optimization, and locks the resulting codebook. The NKSAC-CR receipt records the calibration parameters: sample count, data profile identifier, resulting codebook hash, and measured distortion after calibration. Subsequent starts load the locked codebook — no re-calibration. An operator can trigger re-calibration explicitly, which produces a new NKSAC-CR receipt chaining the previous codebook hash.",
    contrast: "The current codebook is built from synthetic training vectors in a pre-install step. For deployments where the actual data distribution differs significantly from the synthetic profile (e.g., nuclear instrument telemetry vs. synthetic bit patterns), the pre-built codebook may be suboptimal. Auto-calibration adapts the codebook to the actual data stream without operator involvement.",
    receiptNote: "NKSAC-CR = { sample_count, data_profile_id, prev_codebook_hash, new_codebook_hash, distortion_reduction_pct, calibration_duration_ms, issued_at }",
    claims: ["Codebook adapts to actual data stream — not forced onto synthetic profile", "Re-calibration produces a receipt chaining previous codebook hash — provable evolution", "Distortion reduction percentage recorded — measurable quality improvement is attested", "Air-gapped fallback: synthetic profile declared explicitly in receipt"],
    realWorld: "Nuclear radiation sensor telemetry, seismic monitoring streams, SCADA process data — each has a distinct statistical distribution that a generic codebook underserves.",
    frameworks: ["NIST SP 800-137 (ISCM adaptive baseline)", "IEC 62443-4-2 (device configuration)", "IEEE 1686 (intelligent electronic device configuration)"],
  },
  {
    code: "NKSCV-CR", gp: "#1716", pillar: "Attestation" as Pillar, Icon: ShieldCheck,
    title: "Compression Verification Receipt",
    subtitle: "Every encode operation produces a VeriGate-anchored proof of faithful compression",
    desc: "The Compression Verification Receipt is the core attestation innovation of FAM-NKS. For every encode operation, Nucleus emits NKSCV-CR containing: original_hash = SHA-256(plaintext), compressed_hash = SHA-256(compressed_output), compression_ratio, codec_session_id, sequence_number, and codec_version. The receipt is CRTA-chained to the previous encode receipt, forming a tamper-evident log of every compression operation. A downstream system can verify: (a) the compressed payload it received matches compressed_hash, and (b) the encoder claimed original_hash as the input — without needing the original plaintext. This is the first time a compression operation is itself a VeriGate-anchored cryptographic event.",
    contrast: "All existing compression libraries (zlib, lz4, Brotli, ZSTD) compress data and return the compressed bytes — no provenance, no integrity proof, no chain. If compressed data is tampered in transit, the decoder will either fail with a decode error or silently produce wrong output. NKSCV-CR makes tampering detectable at the receipt level before decoding is attempted.",
    receiptNote: "NKSCV-CR = { original_hash, compressed_hash, ratio, session_id, seq, codec_version, crta_tag = SHA-256(NKSCV-CR ∥ prev_crta_tag), issued_at }",
    claims: ["original_hash + compressed_hash in the same receipt — faithfulness is auditable", "CRTA-chained to previous encode receipt — replay and deletion attacks are detectable", "Compression ratio recorded — deviations from expected range are observable", "No plaintext stored — privacy-preserving integrity proof"],
    realWorld: "Compressed medical imaging transmitted over NRC-regulated networks, SCADA telemetry compressed before archival, legal evidence compressed for e-discovery — all need proof the compressed data faithfully represents the original.",
    frameworks: ["HIPAA §164.312(e)(2)(ii) (encryption integrity)", "NIST SP 800-53 AU-10 (non-repudiation)", "FedRAMP SC-28 (protection of information at rest)"],
  },
  {
    code: "NKSRT-CR", gp: "#1717", pillar: "Attestation" as Pillar, Icon: RotateCcw,
    title: "Round-Trip Attestation Receipt",
    subtitle: "Encode → transmit → decode chain produces a terminal receipt proving correct reconstruction",
    desc: "The Round-Trip Attestation Receipt closes the compression loop: after a decode operation, Nucleus computes decoded_hash = SHA-256(decoded_output) and emits NKSRT-CR containing original_hash (from the matching NKSCV-CR), decoded_hash, round_trip_latency_ms, and a reconstruction verdict: LOSSLESS (decoded_hash = original_hash) or LOSSY-DECLARED (decoded_hash ≠ original_hash but within declared error bound ε_recon). NKSRT-CR chains NKSCV-CR, creating a two-receipt chain for every compression round-trip. Any loss that was not declared — i.e., decoded_hash ≠ original_hash without a LOSSY-DECLARED flag — produces a RECONSTRUCTION-FAILURE verdict that propagates into the VeriGate gate.",
    contrast: "No existing compression system produces a cryptographic proof of reconstruction correctness. An application receiving decompressed data has no way to verify it matches the original without retaining the original, which defeats the purpose of compression. NKSRT-CR proves reconstruction without storing the original at the receiving end.",
    receiptNote: "NKSRT-CR = { encode_receipt_id, original_hash, decoded_hash, latency_ms, verdict: LOSSLESS | LOSSY-DECLARED | RECONSTRUCTION-FAILURE, crta_tag = SHA-256(NKSRT-CR ∥ NKSCV-CR.crta_tag) }",
    claims: ["LOSSLESS/LOSSY-DECLARED/RECONSTRUCTION-FAILURE verdict is cryptographically bound to both hashes", "Round-trip latency recorded — timing bound compliance is attested", "NKSRT-CR chains NKSCV-CR — encode and decode receipts are inseparable in the audit log", "Reconstruction-failure verdict triggers VeriGate gate rejection (NKSVG-CR)"],
    realWorld: "Safety-critical telemetry (nuclear, aviation, medical), legal evidence chains requiring provable document reproduction, military communications where message integrity must be provable end-to-end.",
    frameworks: ["DO-178C DAL-A data integrity", "IEC 61508 SIL-3 transmission integrity", "NIST SP 800-53 SI-7 (software/firmware integrity)"],
  },
  {
    code: "NKSRX-CR", gp: "#1718", pillar: "RTOS" as Pillar, Icon: Cpu,
    title: "RTOS Task Integration Receipt",
    subtitle: "Nucleus runs as a PCM RTOS task with WCET bounds — latency guarantee is a receipt",
    desc: "NKSRX-CR integrates Nucleus into the PCM RTOS chain: the encoder and decoder each run as a declared RTOS task with a published worst-case execution time (WCET) bound. For each encode/decode operation, NKSRX-CR records: task_id, wcet_bound_us (declared maximum), actual_us (measured), within_bound (boolean), and a CRTA tag chaining the operation into the PCM RTOS receipt chain. If actual_us > wcet_bound_us, NKSRX-CR records a WCET-VIOLATION verdict — making timing anomalies cryptographically observable. The WCET bound itself is declared in a setup receipt at startup, making the latency contract auditable before any data is processed.",
    contrast: "Existing compression codecs in RTOS environments run as unreceipted library calls — timing overruns are detectable only via watchdog timers, not cryptographically. Integrating compression into a safety-critical RTOS without receipted WCET bounds means latency compliance is invisible to the VeriGate chain.",
    receiptNote: "NKSRX-CR = { task_id, wcet_bound_us, actual_us, within_bound, codec_op: encode|decode, seq, rtos_tick, crta_tag = SHA-256(NKSRX-CR ∥ prev_rtos_crta_tag) }",
    claims: ["WCET bound declared at startup — latency contract is auditable before execution", "WCET-VIOLATION verdict is a cryptographic event — anomalies cannot be hidden", "NKSRX-CR chains into the PCM RTOS receipt sequence — compression latency is in the compliance chain", "Compatible with FreeRTOS, SafeRTOS, VxWorks, QNX task models"],
    realWorld: "Nuclear reactor protection system data acquisition (IEC 61513), avionics data concentrator (DO-178C), autonomous vehicle perception pipeline (ISO 26262) — all require worst-case latency to be provable.",
    frameworks: ["IEC 61513 (nuclear I&C)", "DO-178C DAL-A WCET", "ISO 26262 ASIL-D timing", "CMMC L2 CM.2.061"],
  },
  {
    code: "NKSVG-CR", gp: "#1719", pillar: "Attestation" as Pillar, Icon: Lock,
    title: "VeriGate Compression Gate Receipt",
    subtitle: "A VeriGate gate that rejects compressed data without a valid NKSCV-CR receipt",
    desc: "The VeriGate Compression Gate wraps any downstream consumer of compressed data: it requires that every compressed payload be accompanied by a valid NKSCV-CR receipt from a registered Nucleus node before passing it to the consumer. The gate verifies: (1) NKSCV-CR.compressed_hash = SHA-256(received_payload), (2) NKSCV-CR.crta_tag chain is unbroken, (3) the issuing node_id is in the registered node registry, and (4) the receipt is not replayed (sequence number is monotonically increasing for this node). If any check fails, the gate emits NKSVG-CR with verdict REJECTED and drops the payload. If all checks pass, it emits NKSVG-CR with verdict PASSED and forwards the payload. Unverified compressed data cannot enter a sovereign pipeline.",
    contrast: "Without NKSVG-CR, any actor with write access to the compressed data channel can substitute a different compressed payload — one that decodes to different data than the sender intended. The receiver's decoder will happily decompress the substituted payload with no indication of tampering.",
    receiptNote: "NKSVG-CR = { payload_hash, nkscv_receipt_id, node_id, verdict: PASSED | REJECTED, reject_reason?, crta_tag = SHA-256(NKSVG-CR ∥ NKSCV-CR.crta_tag) }",
    claims: ["Compressed payload hash verified against NKSCV-CR before forwarding", "Node registry check — only attested Nucleus nodes can supply verified compressed data", "Replay protection — monotonically increasing sequence number enforced", "REJECTED payloads are logged as CRTA events — all drops are auditable"],
    realWorld: "Compressed telemetry ingestion pipelines in nuclear monitoring, compressed evidence storage in legal systems, compressed surveillance feeds in secure facilities — all need assurance that compressed data originates from a known, attested source.",
    frameworks: ["NIST SP 800-53 SI-7 (integrity verification)", "CMMC L2 SI.1.210 (malicious code protection)", "NERC CIP-007-6 (security patch management equivalent for data integrity)"],
  },
  {
    code: "NKSCS-CR", gp: "#1720", pillar: "Attestation" as Pillar, Icon: Database,
    title: "Codebook Sovereignty Receipt",
    subtitle: "Codebook derivation is itself a receipted, reproducible computation — not a black-box artifact",
    desc: "NKSCS-CR makes the codebook a first-class sovereign artifact: when any node builds a codebook, it emits NKSCS-CR containing the training_vectors_hash (SHA-256 of the deterministic training data), gcq_iterations, centroids (the full 16-centroid list as a JSON array), codebook_hash = SHA-256(codebook.json), and a derivation_proof asserting that running GCQ on training_vectors_hash with gcq_iterations yields codebook_hash. Any party can reproduce the codebook from the declared inputs and verify it matches the hash — making the codebook's integrity independently auditable without trusting the build system. Codebook updates (from NKSAC-CR recalibration) chain their NKSCS-CR to the previous one, creating a sovereign codebook lineage.",
    contrast: "The current codebook is generated by a build script and loaded at runtime via an environment variable path. There is no cryptographic binding between the codebook in use and the inputs used to generate it — a modified codebook cannot be detected at runtime.",
    receiptNote: "NKSCS-CR = { training_vectors_hash, gcq_iterations, codebook_hash, centroid_count, prev_codebook_hash?, derivation_proof, issued_at }",
    claims: ["training_vectors_hash + gcq_iterations + codebook_hash — derivation is reproducible and auditable", "Codebook chain: each update's NKSCS-CR references prev_codebook_hash — lineage is traceable", "Any party can re-derive and verify the codebook without trusting the build system", "Centroid list embedded in receipt — codebook contents are permanently recorded"],
    realWorld: "Regulated industries where the compression codebook must be configuration-controlled: nuclear QA records (10 CFR 50 Appendix B), FDA medical device software (21 CFR Part 11), aviation flight data recorder codebooks (DO-160).",
    frameworks: ["10 CFR 50 Appendix B (nuclear QA)", "21 CFR Part 11 (electronic records integrity)", "DO-160 (environmental conditions)", "CMMC L2 CM.3.068"],
  },
  {
    code: "NKSOF-CR", gp: "#1721", pillar: "Offline" as Pillar, Icon: WifiOff,
    title: "Offline-First Sovereignty Receipt",
    subtitle: "Nucleus queues VeriGate receipts offline with Merkle-anchored tamper evidence, relays on reconnect",
    desc: "NKSOF-CR enables Nucleus to operate in fully disconnected environments: when the VeriGate relay is unreachable, encode/decode receipts are written to a local offline queue — a tamper-evident append-only log whose current state is captured by a Merkle root computed over all queued receipts. The NKSOF-CR receipt records the queue_root, queue_depth, oldest_receipt_age_s, and the next relay attempt schedule. When connectivity resumes, the queue is replayed to VeriGate in sequence order and NKSOF-CR records the relay completion: receipts_relayed, relay_duration_ms, relay_crta_tag. No receipt is lost during disconnection; the Merkle root proves the queue was not tampered with while offline.",
    contrast: "The current NucleusClient drops or retries receipts without any tamper-evident offline queue. If relay fails, receipts are lost with no audit trail. For field devices in nuclear facilities, submarines, or remote monitoring stations where connectivity is intermittent, receipt loss is a compliance gap.",
    receiptNote: "NKSOF-CR = { queue_root = Merkle({offline receipts}), queue_depth, oldest_age_s, state: QUEUING | RELAYING | RELAYED, relay_crta_tag? }",
    claims: ["Merkle root over offline queue — queue tampering is detectable before relay", "No receipt loss: queue_depth and oldest_age_s are continuously tracked", "Relay completion is itself a receipt — reconnection is a cryptographic event", "Compatible with any relay endpoint (VeriGate relay, SpiderClaw hub, direct API)"],
    realWorld: "Nuclear facility monitoring in RF-shielded areas, military field units with intermittent satcom, offshore oil/gas platforms, remote environmental sensors — all operate in disconnected environments and require compliant audit logs.",
    frameworks: ["CMMC L2 AU.3.045 (audit log protection)", "NIST SP 800-53 AU-9 (protection of audit information)", "NERC CIP-007-6 R4 (security event log management)"],
  },
  {
    code: "NKSSD-CR", gp: "#1722", pillar: "Attestation" as Pillar, Icon: Hash,
    title: "Nucleus KISS Sovereignty Declaration",
    subtitle: "Terminal receipt binding all nine NKS receipts + codebook + version into a single sovereignty proof",
    desc: "NKSSD-CR is the terminal receipt of the FAM-NKS family, binding every component of the Nucleus KISS Sovereignty stack into a single declaration: NKSSD-CR = SHA-256(NKSIB-CR ∥ NKSSB-CR ∥ NKSAC-CR ∥ NKSCV-CR ∥ NKSRT-CR ∥ NKSRX-CR ∥ NKSVG-CR ∥ NKSCS-CR ∥ NKSOF-CR ∥ nucleus_version ∥ codebook_hash ∥ node_id). The declaration proves that a single Nucleus node: was installed by a known, attested procedure; uses a content-addressed bundle; self-calibrated or used a sovereign codebook; has been running compression operations with VeriGate receipts; has RTOS timing bounds enforced; has its VeriGate gate active; can operate offline with Merkle-anchored queuing; and all of the above is bound to a specific codebook hash and software version. This makes the entire Nucleus sovereign stack auditable from a single hash.",
    contrast: "Without NKSSD-CR, a compliance auditor must trace 9 independent receipt types across potentially thousands of encode/decode operations to form a picture of the node's sovereignty posture. NKSSD-CR provides a single root of trust for the entire Nucleus deployment.",
    receiptNote: "NKSSD-CR = SHA-256(NKSIB-CR ∥ NKSSB-CR ∥ NKSAC-CR ∥ NKSCV-CR ∥ NKSRT-CR ∥ NKSRX-CR ∥ NKSVG-CR ∥ NKSCS-CR ∥ NKSOF-CR ∥ nucleus_version ∥ codebook_hash ∥ node_id)",
    claims: ["Binds all 9 FAM-NKS receipts — entire sovereignty stack auditable from one hash", "Includes nucleus_version and codebook_hash — software + codebook are bound together", "NKSSD-CR can be verified by any party with only the 9 constituent receipt hashes", "Related application: GP-NP-61 (non-provisional, filed 2026-08-01)"],
    realWorld: "Annual compliance audits, continuous monitoring dashboards, supply chain attestation — any context where a single authoritative posture claim is needed for a Nucleus field node.",
    frameworks: ["GP-NP-61 (this family)", "CMMC L2 CA.3.162", "FedRAMP CA-7"],
  },
];

// ── Nucleus Compression Pipeline Model ────────────────────────────────────────

type Particle = { id: number; x: number; y: number; tx: number; ty: number; t: number; color: string; kind: "data" | "receipt" | "rtos" };

const STAGES = [
  { id: "raw",      x: 8,   y: 50, label: "RAW",     w: 12, h: 24, color: "#64748b" },
  { id: "nucleus",  x: 30,  y: 36, label: "NUCLEUS",  w: 16, h: 28, color: "#06b6d4" },
  { id: "payload",  x: 58,  y: 30, label: "PAYLOAD",  w: 14, h: 16, color: "#06b6d4" },
  { id: "receipt",  x: 58,  y: 55, label: "NKSCV-CR", w: 16, h: 14, color: "#10b981" },
  { id: "gate",     x: 80,  y: 30, label: "GATE",     w: 12, h: 14, color: "#10b981" },
  { id: "rtos",     x: 80,  y: 58, label: "RTOS",     w: 12, h: 14, color: "#f59e0b" },
  { id: "queue",    x: 8,   y: 78, label: "OFFLINE",  w: 16, h: 12, color: "#8b5cf6" },
];

function NucleusCompressionModel() {
  const [particles, setParticles] = useState<Particle[]>([]);
  const [encodeCount, setEncodeCount] = useState(0);
  const [ratio, setRatio] = useState(3.2);
  const [gateStatus, setGateStatus] = useState<"PASS" | "CHECKING">("PASS");
  const [offlineMode, setOfflineMode] = useState(false);
  const pid = useRef(0);
  const tick = useRef(0);

  useEffect(() => {
    const interval = setInterval(() => {
      tick.current++;
      setParticles(prev => {
        const next = prev.map(p => ({ ...p, t: p.t + 0.05 })).filter(p => p.t < 1);

        // Raw data → Nucleus
        if (tick.current % 8 === 0) {
          next.push({ id: ++pid.current, x: 20, y: 50, tx: 30, ty: 50, t: 0, color: "#94a3b8", kind: "data" });
        }
        // Nucleus → Compressed payload
        if (tick.current % 10 === 2) {
          next.push({ id: ++pid.current, x: 46, y: 44, tx: 58, ty: 38, t: 0, color: "#06b6d4", kind: "data" });
          setEncodeCount(n => n + 1);
          setRatio(3.0 + Math.random() * 0.8);
        }
        // Nucleus → Receipt
        if (tick.current % 10 === 3) {
          next.push({ id: ++pid.current, x: 46, y: 50, tx: 58, ty: 62, t: 0, color: "#10b981", kind: "receipt" });
        }
        // Payload → Gate
        if (tick.current % 10 === 6) {
          next.push({ id: ++pid.current, x: 72, y: 38, tx: 80, ty: 37, t: 0, color: "#06b6d4", kind: "data" });
          setGateStatus("CHECKING");
          setTimeout(() => setGateStatus("PASS"), 400);
        }
        // Receipt → Gate (verification)
        if (tick.current % 10 === 7) {
          next.push({ id: ++pid.current, x: 74, y: 62, tx: 80, ty: 37, t: 0, color: "#10b981", kind: "receipt" });
        }
        // Nucleus → RTOS task
        if (tick.current % 12 === 4) {
          next.push({ id: ++pid.current, x: 46, y: 56, tx: 80, ty: 65, t: 0, color: "#f59e0b", kind: "rtos" });
        }
        // Offline queue accumulation
        if (offlineMode && tick.current % 15 === 0) {
          next.push({ id: ++pid.current, x: 46, y: 56, tx: 8, ty: 84, t: 0, color: "#8b5cf6", kind: "receipt" });
        }
        return next;
      });
    }, 120);
    return () => clearInterval(interval);
  }, [offlineMode]);

  // Toggle offline mode occasionally
  useEffect(() => {
    const t = setInterval(() => {
      setOfflineMode(v => !v);
    }, 8000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="relative rounded-2xl border border-cyan-500/20 bg-[#050b10] overflow-hidden" style={{ height: 340 }}>
      {/* Header */}
      <div className="absolute top-0 left-0 right-0 flex items-center gap-3 px-4 py-2.5 border-b border-cyan-500/15 bg-cyan-900/10 z-10">
        <Cpu className="w-3.5 h-3.5 text-cyan-400" />
        <span className="text-[11px] font-mono font-bold text-cyan-300 uppercase tracking-widest">Nucleus Sovereign Compression Pipeline</span>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-[10px] font-mono text-cyan-600">encodes: {encodeCount}</span>
          <span className="text-[10px] font-mono text-cyan-400">{ratio.toFixed(1)}× ratio</span>
          {offlineMode
            ? <span className="flex items-center gap-1 text-[10px] font-mono text-violet-400"><WifiOff className="w-3 h-3" />offline queuing</span>
            : <span className="flex items-center gap-1 text-[10px] font-mono text-emerald-400"><Wifi className="w-3 h-3" />relay live</span>
          }
        </div>
      </div>

      <svg viewBox="0 0 100 100" className="w-full h-full pt-9" preserveAspectRatio="xMidYMid meet">
        {/* Background grid */}
        <defs>
          <pattern id="nksgrid" width="4" height="4" patternUnits="userSpaceOnUse">
            <path d="M 4 0 L 0 0 0 4" fill="none" stroke="rgba(6,182,212,0.04)" strokeWidth="0.12"/>
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#nksgrid)" />

        {/* Flow wires */}
        {/* Raw → Nucleus */}
        <line x1={20} y1={50} x2={30} y2={50} stroke="rgba(100,116,139,0.25)" strokeWidth="0.4" />
        {/* Nucleus → Payload */}
        <line x1={46} y1={44} x2={58} y2={38} stroke="rgba(6,182,212,0.2)" strokeWidth="0.4" strokeDasharray="1.5 0.8" />
        {/* Nucleus → Receipt */}
        <line x1={46} y1={55} x2={58} y2={62} stroke="rgba(16,185,129,0.2)" strokeWidth="0.4" strokeDasharray="1.5 0.8" />
        {/* Payload → Gate */}
        <line x1={72} y1={38} x2={80} y2={37} stroke="rgba(6,182,212,0.2)" strokeWidth="0.4" />
        {/* Receipt → Gate */}
        <line x1={74} y1={62} x2={82} y2={41} stroke="rgba(16,185,129,0.2)" strokeWidth="0.4" strokeDasharray="1.2 0.6" />
        {/* Nucleus → RTOS */}
        <line x1={46} y1={56} x2={80} y2={65} stroke="rgba(245,158,11,0.15)" strokeWidth="0.4" strokeDasharray="1.5 0.8" />
        {/* Offline queue */}
        <line x1={30} y1={62} x2={16} y2={78} stroke="rgba(139,92,246,0.15)" strokeWidth="0.4" strokeDasharray="1.2 0.6" />

        {/* Stage: RAW data */}
        <rect x={8} y={38} width={12} height={24} rx="1.5" fill="rgba(100,116,139,0.15)" stroke="rgba(100,116,139,0.4)" strokeWidth="0.35" />
        <text x={14} y={50.5} textAnchor="middle" fontSize="2" fill="#94a3b8" fontWeight="bold">RAW</text>
        <text x={14} y={54} textAnchor="middle" fontSize="1.6" fill="#64748b">data</text>

        {/* Stage: Nucleus */}
        <rect x={30} y={36} width={16} height={28} rx="1.8" fill="rgba(6,182,212,0.12)" stroke="#06b6d4" strokeWidth="0.4" />
        <text x={38} y={48} textAnchor="middle" fontSize="2.2" fill="#06b6d4" fontWeight="bold">NUCLEUS</text>
        <text x={38} y={52} textAnchor="middle" fontSize="1.6" fill="rgba(6,182,212,0.7)">GCQ codec</text>
        <text x={38} y={56} textAnchor="middle" fontSize="1.6" fill="rgba(6,182,212,0.7)">K=16 codebook</text>

        {/* Stage: Compressed payload */}
        <rect x={58} y={30} width={14} height={16} rx="1.2" fill="rgba(6,182,212,0.10)" stroke="rgba(6,182,212,0.5)" strokeWidth="0.35" />
        <text x={65} y={38} textAnchor="middle" fontSize="1.8" fill="#06b6d4" fontWeight="bold">PAYLOAD</text>
        <text x={65} y={42} textAnchor="middle" fontSize="1.5" fill="rgba(6,182,212,0.6)">{ratio.toFixed(1)}× smaller</text>

        {/* Stage: NKSCV-CR receipt */}
        <rect x={58} y={54} width={16} height={14} rx="1.2" fill="rgba(16,185,129,0.10)" stroke="rgba(16,185,129,0.5)" strokeWidth="0.35" />
        <text x={66} y={61} textAnchor="middle" fontSize="1.8" fill="#10b981" fontWeight="bold">NKSCV-CR</text>
        <text x={66} y={65} textAnchor="middle" fontSize="1.4" fill="rgba(16,185,129,0.6)">orig+comp hash</text>

        {/* Stage: VeriGate Gate */}
        <rect x={80} y={28} width={14} height={18} rx="1.5"
          fill={gateStatus === "PASS" ? "rgba(16,185,129,0.12)" : "rgba(245,158,11,0.12)"}
          stroke={gateStatus === "PASS" ? "#10b981" : "#f59e0b"} strokeWidth="0.5" />
        <text x={87} y={36} textAnchor="middle" fontSize="1.8" fill={gateStatus === "PASS" ? "#10b981" : "#f59e0b"} fontWeight="bold">
          {gateStatus === "PASS" ? "NKSVG-CR" : "CHECKING"}
        </text>
        <text x={87} y={40} textAnchor="middle" fontSize="1.5" fill={gateStatus === "PASS" ? "rgba(16,185,129,0.7)" : "rgba(245,158,11,0.7)"}>
          {gateStatus === "PASS" ? "PASSED ✓" : "verifying…"}
        </text>

        {/* Stage: PCM RTOS */}
        <rect x={80} y={56} width={14} height={16} rx="1.2" fill="rgba(245,158,11,0.10)" stroke="rgba(245,158,11,0.5)" strokeWidth="0.35" />
        <text x={87} y={63} textAnchor="middle" fontSize="1.8" fill="#f59e0b" fontWeight="bold">NKSRX-CR</text>
        <text x={87} y={67} textAnchor="middle" fontSize="1.4" fill="rgba(245,158,11,0.6)">RTOS WCET</text>

        {/* Stage: Offline queue */}
        <rect x={8} y={76} width={18} height={14} rx="1.2"
          fill={offlineMode ? "rgba(139,92,246,0.15)" : "rgba(139,92,246,0.05)"}
          stroke={offlineMode ? "#8b5cf6" : "rgba(139,92,246,0.3)"} strokeWidth="0.35" />
        <text x={17} y={83} textAnchor="middle" fontSize="1.8" fill={offlineMode ? "#8b5cf6" : "rgba(139,92,246,0.4)"} fontWeight="bold">NKSOF-CR</text>
        <text x={17} y={87} textAnchor="middle" fontSize="1.4" fill={offlineMode ? "rgba(139,92,246,0.8)" : "rgba(139,92,246,0.3)"}>
          {offlineMode ? "queuing receipts" : "relay connected"}
        </text>

        {/* Labels */}
        <text x={14} y={34} textAnchor="middle" fontSize="1.6" fill="rgba(100,116,139,0.5)">input</text>
        <text x={65} y={27} textAnchor="middle" fontSize="1.6" fill="rgba(6,182,212,0.4)">compressed</text>
        <text x={66} y={52} textAnchor="middle" fontSize="1.6" fill="rgba(16,185,129,0.4)">receipt</text>
        <text x={87} y={26} textAnchor="middle" fontSize="1.6" fill="rgba(16,185,129,0.4)">gate</text>
        <text x={87} y={54} textAnchor="middle" fontSize="1.6" fill="rgba(245,158,11,0.4)">rtos task</text>

        {/* Particles */}
        {particles.map(p => {
          const x = p.x + (p.tx - p.x) * p.t;
          const y = p.y + (p.ty - p.y) * p.t;
          const r = p.kind === "receipt" ? 0.9 : p.kind === "rtos" ? 1.0 : 1.1;
          return <circle key={p.id} cx={x} cy={y} r={r} fill={p.color} opacity={1 - p.t * 0.3} />;
        })}
      </svg>

      {/* Legend */}
      <div className="absolute bottom-0 left-0 right-0 flex items-center gap-4 px-4 py-2 border-t border-cyan-500/10 bg-[#050b10]/80">
        {[
          { color: "#94a3b8", label: "Raw data" },
          { color: "#06b6d4", label: "Compressed payload" },
          { color: "#10b981", label: "VeriGate receipts" },
          { color: "#f59e0b", label: "RTOS timing" },
          { color: "#8b5cf6", label: "Offline queue" },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
            <span className="text-[9px] font-mono text-slate-500">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function NucleusKissSuite() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<Pillar | "All">("All");

  const toggle = (code: string) =>
    setExpanded(prev => (prev === code ? null : code));

  const visible = activeFilter === "All"
    ? INVENTIONS
    : INVENTIONS.filter(i => i.pillar === activeFilter);

  return (
    <div className="min-h-screen bg-[#04080d] text-slate-100">
      <div className="mx-auto max-w-5xl px-6 pt-4"><NativeBridgeResults /></div>
      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b border-slate-800 bg-gradient-to-br from-[#04080d] via-[#061018] to-[#040810]">
        <div className="absolute inset-0 opacity-10"
          style={{ backgroundImage: "radial-gradient(circle at 30% 50%, #0891b2 0%, transparent 50%), radial-gradient(circle at 70% 50%, #10b981 0%, transparent 50%)" }} />
        <div className="relative max-w-6xl mx-auto px-6 py-16">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-cyan-600/20 border border-cyan-500/30">
              <Zap className="w-6 h-6 text-cyan-400" />
            </div>
            <span className="text-xs font-mono text-cyan-400 uppercase tracking-widest">
              FAM-NKS · GP-#1713–#1722 · Patent GP-NP-61 · Filed 2026-08-01
            </span>
          </div>
          <h1 className="text-4xl font-bold text-white mb-3 leading-tight">
            Nucleus KISS<br />
            <span className="text-cyan-400">Sovereignty Suite</span>
          </h1>
          <p className="text-slate-400 text-lg max-w-3xl mb-2">
            The world's first sovereign compression codec. One command installs it.
            Every encode produces a VeriGate receipt. Every decode proves round-trip
            faithfulness. Every RTOS task has a cryptographic latency bound.
          </p>
          <p className="text-slate-500 text-sm max-w-3xl mb-6">
            Standalone or woven into the PCM^RTOS chain — Nucleus now compresses data
            AND produces a tamper-evident audit trail of every compression operation,
            offline-first, with a VeriGate gate that rejects unattested compressed data.
          </p>
          <div className="flex flex-wrap gap-3">
            {[
              { label: "10 Inventions", icon: Zap, color: "cyan" },
              { label: "KISS Install — 1 Command", icon: Terminal, color: "emerald" },
              { label: "Every Encode Receipted", icon: ShieldCheck, color: "sky" },
              { label: "PCM RTOS Integrated", icon: Cpu, color: "amber" },
              { label: "Offline-First Queue", icon: WifiOff, color: "violet" },
            ].map(({ label, icon: Icon, color }) => (
              <span key={label}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium bg-${color}-500/10 border border-${color}-500/30 text-${color}-300`}>
                <Icon className="w-3.5 h-3.5" />
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── Pipeline Model ── */}
      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="mb-3 flex items-center gap-2">
          <Activity className="w-4 h-4 text-cyan-400" />
          <span className="text-xs font-mono text-cyan-400 uppercase tracking-widest">Live Sovereign Compression Pipeline</span>
        </div>
        <NucleusCompressionModel />
      </div>

      {/* ── KISS Install callout ── */}
      <div className="max-w-6xl mx-auto px-6 pb-6">
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-5">
          <div className="flex items-center gap-2 mb-3">
            <Terminal className="w-4 h-4 text-cyan-400" />
            <span className="text-sm font-semibold text-cyan-300">KISS Install — One Command</span>
            <span className="ml-auto text-xs text-slate-500 font-mono">scripts/nucleus-kiss-install.sh</span>
          </div>
          <pre className="text-xs text-cyan-300 bg-slate-900/60 rounded-lg p-4 overflow-x-auto leading-relaxed">
{`# Standalone — both encoder + decoder
NUCLEUS_API_URL=https://your-api-server.com \\
  bash scripts/nucleus-kiss-install.sh

# Encoder only
NUCLEUS_MODE=encoder  NUCLEUS_API_URL=https://... \\
  bash scripts/nucleus-kiss-install.sh

# Outputs NKSIB-CR receipt:
# {
#   "receiptType": "NKSIB-CR",
#   "nodeId": "both-my-host-a3f2",
#   "codebookHash": "a7f3c2...",
#   "encoderHealthy": true,
#   "decoderHealthy": true,
#   "installDurationSeconds": 47,
#   "receiptHash": "9e2b4f..."
# }`}
          </pre>
        </div>
      </div>

      {/* ── Pillar filter ── */}
      <div className="max-w-6xl mx-auto px-6 pb-4">
        <div className="flex flex-wrap gap-2">
          {(["All", ...PILLARS] as const).map(p => (
            <button key={p}
              onClick={() => setActiveFilter(p as Pillar | "All")}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all
                ${activeFilter === p
                  ? "bg-cyan-600 border-cyan-500 text-white"
                  : "bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-500"
                }`}>
              {p}
              {p !== "All" && (
                <span className="ml-1.5 text-[10px] opacity-60">
                  {INVENTIONS.filter(i => i.pillar === p).length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── Invention cards ── */}
      <div className="max-w-6xl mx-auto px-6 pb-16 space-y-4">
        {visible.map((inv, idx) => {
          const isOpen = expanded === inv.code;
          const color = PILLAR_COLORS[inv.pillar];
          return (
            <motion.div key={inv.code}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
              <button
                onClick={() => toggle(inv.code)}
                className="w-full text-left p-5 flex items-start gap-4 hover:bg-slate-800/40 transition-colors">
                <div className="p-2.5 rounded-lg shrink-0 mt-0.5"
                  style={{ backgroundColor: `${color}15`, border: `1px solid ${color}30` }}>
                  <inv.Icon className="w-5 h-5" style={{ color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap mb-1">
                    <span className="font-mono text-xs font-bold" style={{ color }}>{inv.code}</span>
                    <span className="text-xs text-slate-500 font-mono">GP-{inv.gp}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full border"
                      style={{ color, borderColor: `${color}40`, backgroundColor: `${color}10` }}>
                      {inv.pillar}
                    </span>
                  </div>
                  <div className="text-base font-semibold text-white leading-snug">{inv.title}</div>
                  <div className="text-sm text-slate-400 mt-0.5">{inv.subtitle}</div>
                </div>
                {isOpen
                  ? <ChevronUp className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
                  : <ChevronDown className="w-4 h-4 text-slate-500 shrink-0 mt-1" />}
              </button>

              <AnimatePresence>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}>
                    <div className="px-5 pb-6 pt-1 border-t border-slate-800 space-y-4">
                      <p className="text-sm text-slate-300 leading-relaxed">{inv.desc}</p>

                      {/* Receipt structure */}
                      <div className="rounded-lg bg-slate-800/60 border border-slate-700 px-4 py-3">
                        <div className="text-xs text-slate-500 uppercase tracking-wide mb-1.5 font-semibold">Receipt Structure</div>
                        <code className="text-xs text-cyan-300 break-all leading-relaxed block">{inv.receiptNote}</code>
                      </div>

                      {/* Contrast */}
                      <div className="rounded-lg border border-amber-900/30 bg-amber-900/10 px-4 py-3">
                        <div className="flex gap-2 items-start">
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-semibold text-amber-400 mb-1">Without this invention</div>
                            <p className="text-xs text-amber-200/80">{inv.contrast}</p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-1">
                          <div className="text-xs text-slate-500 uppercase tracking-wide mb-2 font-semibold">Key Claims</div>
                          <ul className="space-y-1.5">
                            {inv.claims.map(c => (
                              <li key={c} className="flex gap-2 text-xs text-slate-300">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color }} />
                                {c}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500 uppercase tracking-wide mb-2 font-semibold">Real-World Use</div>
                          <p className="text-xs text-slate-400 leading-relaxed">{inv.realWorld}</p>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500 uppercase tracking-wide mb-2 font-semibold">Standards Coverage</div>
                          <div className="flex flex-wrap gap-1.5">
                            {inv.frameworks.map(f => (
                              <span key={f}
                                className="text-xs px-2 py-0.5 rounded border text-slate-400 border-slate-700 bg-slate-800/60">
                                {f}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>

      {/* ── Terminal receipt ── */}
      <div className="max-w-6xl mx-auto px-6 pb-16">
        <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-6">
          <div className="flex items-center gap-3 mb-4">
            <Hash className="w-5 h-5 text-cyan-400" />
            <span className="font-mono text-sm text-cyan-300 font-bold">NKSSD-CR (GP-#1722)</span>
            <span className="text-xs text-slate-500">Nucleus KISS Sovereignty Declaration</span>
          </div>
          <code className="block text-xs text-cyan-300 leading-loose break-all">
            NKSSD-CR = SHA-256(<br />
            &nbsp;&nbsp;NKSIB-CR&nbsp;&nbsp;{"//"} KISS Install Bootstrap Receipt<br />
            &nbsp;&nbsp;∥ NKSSB-CR&nbsp;{"//"} Sovereign Single Bundle Receipt<br />
            &nbsp;&nbsp;∥ NKSAC-CR&nbsp;{"//"} Auto-Calibration Discovery Receipt<br />
            &nbsp;&nbsp;∥ NKSCV-CR&nbsp;{"//"} Compression Verification Receipt<br />
            &nbsp;&nbsp;∥ NKSRT-CR&nbsp;{"//"} Round-Trip Attestation Receipt<br />
            &nbsp;&nbsp;∥ NKSRX-CR&nbsp;{"//"} RTOS Task Integration Receipt<br />
            &nbsp;&nbsp;∥ NKSVG-CR&nbsp;{"//"} VeriGate Compression Gate Receipt<br />
            &nbsp;&nbsp;∥ NKSCS-CR&nbsp;{"//"} Codebook Sovereignty Receipt<br />
            &nbsp;&nbsp;∥ NKSOF-CR&nbsp;{"//"} Offline-First Sovereignty Receipt<br />
            &nbsp;&nbsp;∥ nucleus_version ∥ codebook_hash ∥ node_id<br />
            )
          </code>
          <p className="text-xs text-slate-400 mt-4">
            A single hash binding the entire Nucleus sovereign deployment — install provenance,
            bundle integrity, codebook lineage, every compression receipt, RTOS timing bounds,
            VeriGate gating, and offline resilience. Related application:{" "}
            <span className="text-cyan-300 font-mono">GP-NP-61</span> (non-provisional, filed 2026-08-01).
          </p>
        </div>
      </div>
    </div>
  );
}
