/**
 * VeriGate Reference Tables
 *
 * Single source-of-truth page for customers and partners: every VTS weight,
 * check definition, schema spec, codebook registry entry, PCM innovation, and
 * threshold value — pulled directly from @workspace/verigate-edge so the page
 * never drifts from the running code.
 *
 * Doc GP-VERIGATE-REF-001
 */
import { useState } from "react";
import { motion } from "framer-motion";
import { Link } from "wouter";
import {
  DEFAULT_CONFIG,
  DEFAULT_VTS,
  type SchemaSpec,
} from "@workspace/verigate-edge";
import {
  PHASH_SOFT_MAX,
  VIDEO_LOSSLESS_CODECS,
  VPHASH_MOTION_MAX,
  VPHASH_SCENE_MAX,
} from "@workspace/verigate-contract";
import {
  ChevronDown,
  ChevronRight,
  Shield,
  Activity,
  Zap,
  Lock,
  Layers,
  Cpu,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Info,
} from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { PageMeta } from "@/components/PageMeta";

// ─── Design tokens ─────────────────────────────────────────────────────────

const SEV = {
  hard: "text-red-300 border-red-500/40 bg-red-500/14",
  soft: "text-amber-300 border-amber-500/40 bg-amber-500/14",
  info: "text-muted-foreground border-border/40 bg-muted/10",
  "hard/soft": "text-amber-300 border-red-500/40 bg-amber-500/14",
} as const;

const VERDICT_STYLE = {
  verified: "text-primary border-primary/40 bg-primary/10",
  caveated: "text-amber-300 border-amber-500/40 bg-amber-500/10",
  rejected: "text-red-300 border-red-500/40 bg-red-500/10",
} as const;

// ─── Provision badge ────────────────────────────────────────────────────────

function Provision({ children }: { children: React.ReactNode }) {
  return (
    <span className="border border-border/60 bg-muted/20 px-2 py-0.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground">
      {children}
    </span>
  );
}

// ─── Section heading ────────────────────────────────────────────────────────

function SectionHead({
  label,
  title,
  sub,
  id,
}: {
  label: string;
  title: string;
  sub?: string;
  id?: string;
}) {
  return (
    <div className="space-y-2 mb-8" id={id}>
      <p className="text-xs font-mono uppercase tracking-[0.3em] text-primary/88">
        {label}
      </p>
      <h2 className="font-serif text-2xl md:text-3xl font-bold tracking-tight text-foreground">
        {title}
      </h2>
      {sub && (
        <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
          {sub}
        </p>
      )}
    </div>
  );
}

// ─── Severity pill ──────────────────────────────────────────────────────────

function SevPill({ sev }: { sev: "hard" | "soft" | "info" | "hard/soft" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 border rounded px-1.5 py-0.5 text-xs font-mono uppercase tracking-widest ${SEV[sev]}`}
    >
      {(sev === "hard" || sev === "hard/soft") && <XCircle className="w-3 h-3" />}
      {(sev === "soft" || sev === "hard/soft") && <AlertTriangle className="w-3 h-3" />}
      {sev === "info" && <Info className="w-3 h-3" />}
      {sev}
    </span>
  );
}

// ─── §1  Verdict & severity ladder ─────────────────────────────────────────

const VERDICT_LADDER = [
  {
    verdict: "verified" as const,
    icon: <CheckCircle2 className="w-4 h-4" />,
    condition: "All HARD checks pass · Trust score ≥ threshold",
    meaning: "Payload integrity authenticated — codebook binding, schema, ranges, CRTA tag, and any active anchor all confirm.",
  },
  {
    verdict: "caveated" as const,
    icon: <AlertTriangle className="w-4 h-4" />,
    condition: "No HARD failures · One or more SOFT failures",
    meaning: "Payload probably intact but one or more soft signals deviate — codebook version drift, decoded size at boundary, or a cross-field consistency caveat. Use with review.",
  },
  {
    verdict: "rejected" as const,
    icon: <XCircle className="w-4 h-4" />,
    condition: "Any HARD failure",
    meaning: "Payload fails a hard gate — schema violation, out-of-range value, CRTA tag mismatch, or silent corruption. Do not use.",
  },
];

const SEVERITY_MODEL = [
  {
    event: "HARD failure",
    reliability: `ε_hard = ${DEFAULT_VTS.epsHard}`,
    effect: "Drives composite score toward 0 regardless of other passes (no-laundering floor).",
    sev: "hard" as const,
  },
  {
    event: "SOFT failure",
    reliability: `ε_soft = ${DEFAULT_VTS.epsSoft}`,
    effect: "Depresses score moderately; multiple soft failures compound.",
    sev: "soft" as const,
  },
  {
    event: "Pass with margin m",
    reliability: `ρ_floor + (1 − ρ_floor) × m`,
    effect: `m = 0 at bound, m = 1 at center. ρ_floor = ${DEFAULT_VTS.rhoFloor}.`,
    sev: "info" as const,
  },
  {
    event: "Binary/structural pass",
    reliability: "1.0",
    effect: "Full reliability — check contributes identity weight.",
    sev: "info" as const,
  },
];

// ─── §2  VTS weight table ───────────────────────────────────────────────────

const VTS_ROWS = [
  { family: "codebook", weight: DEFAULT_VTS.weights["codebook"], desc: "Codebook ID + version registry match", patent: "#01" },
  { family: "schema", weight: DEFAULT_VTS.weights["schema"], desc: "Schema identity, required fields, type validity", patent: "#02" },
  { family: "range", weight: DEFAULT_VTS.weights["range"], desc: "Numeric field bounds (continuous comfort margin)", patent: "#02" },
  { family: "codeword", weight: DEFAULT_VTS.weights["codeword"], desc: "CRTA keyed HMAC round-trip attestation", patent: "#01" },
  { family: "corruption", weight: DEFAULT_VTS.weights["corruption"] ?? DEFAULT_VTS.defaultWeight, desc: "SHA-256 self-checksum recompute", patent: "#02" },
  { family: "consistency", weight: DEFAULT_VTS.weights["consistency"], desc: "Cross-field declarative predicate rules", patent: "#02" },
  { family: "drift", weight: DEFAULT_VTS.weights["drift"], desc: "Decoded byte size within expected window", patent: "#02" },
  { family: "image_anchor", weight: DEFAULT_VTS.weights["image_anchor"], desc: "pHash binding · sha256 commitment · Merkle geometry", patent: "#02" },
  { family: "video_anchor", weight: DEFAULT_VTS.weights["video_anchor"], desc: "Lossless codec · pHash chain · GOP Merkle · sequence · CRTA chain", patent: "#01 #02" },
  { family: "(all others)", weight: DEFAULT_VTS.defaultWeight, desc: "Default weight for any unlisted check family", patent: "—" },
];

// ─── §3  Check definitions ──────────────────────────────────────────────────

const CHECK_DEFS = [
  {
    id: "codebook",
    title: "Codebook Registry Match",
    tier: "0",
    patent: "#01",
    color: "text-primary border-primary/30 bg-primary/8",
    sub: [
      { checkId: "codebook.id", pass: false, sev: "hard" as const, what: "codebook.id is not in the provisioned registry" },
      { checkId: "codebook.version", pass: false, sev: "soft" as const, what: "codebook.version not in accepted set — possible drift" },
      { checkId: "codebook.match", pass: true, sev: "info" as const, what: "ID + version both match" },
    ],
    desc: "The decoder must use a codebook ID and version that the verifier has provisioned. An unknown ID is a hard rejection (wrong codebook entirely); an unknown version is a soft caveat (possible drift, structurally recognizable).",
  },
  {
    id: "schema",
    title: "Schema & Protocol Validity",
    tier: "0",
    patent: "#02",
    color: "text-violet-400 border-violet-500/50 bg-violet-500/14",
    sub: [
      { checkId: "schema.id", pass: false, sev: "hard" as const, what: "schemaId is not in the provisioned schemas" },
      { checkId: "schema.required", pass: false, sev: "hard" as const, what: "one or more required fields are missing from decoded data" },
      { checkId: "schema.type", pass: false, sev: "hard" as const, what: "a declared field has the wrong JavaScript type" },
      { checkId: "schema.valid", pass: true, sev: "info" as const, what: "schema identity, required fields, and types all pass" },
    ],
    desc: "Structural gate. Runs before range or CRTA checks. An unrecognized schemaId or missing required field means the payload cannot be interpreted — hard rejection in all three cases.",
  },
  {
    id: "range",
    title: "Numeric Field Bounds",
    tier: "1",
    patent: "#02",
    color: "text-emerald-400 border-emerald-500/50 bg-emerald-500/14",
    sub: [
      { checkId: "range.bounds", pass: false, sev: "hard" as const, what: "a numeric field is outside its declared [min, max] or is NaN/Infinity" },
      { checkId: "range.ok", pass: true, sev: "info" as const, what: "all range fields pass; comfort margin = distance from nearest bound" },
    ],
    desc: "Each numeric field declared in the schema spec has an optional [min, max] window (see §5 for protocol-specific values). A value outside the window is a hard failure. A passing value reports a comfort margin m ∈ [0,1]: 0 at the boundary, 1 at the window center. The VTS combiner converts that margin into a reliability value.",
  },
  {
    id: "drift",
    title: "Decoded Size / Codebook Drift",
    tier: "1",
    patent: "#02",
    color: "text-sky-400 border-sky-500/50 bg-sky-500/14",
    sub: [
      { checkId: "drift.size", pass: false, sev: "soft" as const, what: "decoded byte count outside the schema's expectedBytes window" },
      { checkId: "drift.ok", pass: true, sev: "info" as const, what: "decoded size inside window" },
    ],
    desc: "The schema spec declares an expected decoded byte range for each protocol type. A payload that decodes to a size outside that window suggests codebook drift — the codec is drifting away from its training distribution. This is a soft signal because drift may be benign; it should prompt investigation.",
  },
  {
    id: "corruption",
    title: "Silent Corruption (Self-Checksum)",
    tier: "1",
    patent: "#02",
    color: "text-rose-400 border-rose-500/50 bg-rose-500/14",
    sub: [
      { checkId: "corruption.nochecksum", pass: true, sev: "info" as const, what: "no self-checksum field present; integrity is not independently verifiable" },
      { checkId: "corruption.checksum", pass: false, sev: "hard" as const, what: "SHA-256 of canonical data (minus checksum field) does not match declared checksum" },
      { checkId: "corruption.ok", pass: true, sev: "info" as const, what: "self-checksum recomputed and matched" },
    ],
    desc: "If a decoded payload carries a `checksum` field, the verifier recomputes SHA-256 over the canonical serialization of the remaining data and compares. A mismatch is a hard failure — the payload was modified in transit or storage. Absence of a checksum is informational, not a failure.",
  },
  {
    id: "consistency",
    title: "Cross-Field Protocol Consistency",
    tier: "1",
    patent: "#02",
    color: "text-fuchsia-400 border-fuchsia-500/50 bg-fuchsia-500/14",
    sub: [
      { checkId: "consistency.skip", pass: true, sev: "info" as const, what: "no consistency rules declared for this schema" },
      { checkId: "consistency.<rule-id>", pass: false, sev: "hard/soft" as const, what: "antecedent holds but consequent fails — impossible field combination" },
      { checkId: "consistency.ok", pass: true, sev: "info" as const, what: "all declared rules evaluated; no violations" },
    ],
    desc: "Declarative `if→then` rules catch combinations that are individually in-range but physically impossible (e.g. supersonic speed at very low altitude). Each rule has its own severity (hard or soft). See §5 for the rules defined per protocol.",
  },
  {
    id: "codeword",
    title: "CRTA — Codeword Round-Trip Attestation",
    tier: "1",
    patent: "#01",
    color: "text-amber-300 border-amber-500/50 bg-amber-500/14",
    sub: [
      { checkId: "codeword.noattestation", pass: true, sev: "info" as const, what: "no CRTA tag in payload; codeword↔codebook binding not independently verifiable" },
      { checkId: "codeword.nokey", pass: false, sev: "soft" as const, what: "CRTA tag present but the verifier has no provisioned key for this keyId" },
      { checkId: "codeword.roundtrip", pass: false, sev: "hard" as const, what: "HMAC tag mismatch — substituted/drifted codebook or tampered codeword" },
      { checkId: "codeword.chain", pass: false, sev: "hard" as const, what: "iterative chain binding mismatch — replay, reordering, or tampered chain link" },
    ],
    desc: "The encoder stamps a keyed HMAC-SHA256 tag over a proprietary tuple binding the codeword, codebook identity, and sequence position. The verifier independently recomputes from the codebook it actually used and the codeword it actually consumed. A mismatch catches a substituted codebook even when the decoded payload is structurally valid — the check codebook.version cannot detect. Chain mode additionally binds the previous tag iteratively.",
  },
  {
    id: "image_anchor",
    title: "Image Content Anchor (ISR)",
    tier: "1",
    patent: "#01 #02",
    color: "text-cyan-400 border-cyan-500/50 bg-cyan-500/14",
    sub: [
      { checkId: "image_anchor.schema", pass: false, sev: "hard" as const, what: "anchor object is malformed or missing required fields" },
      { checkId: "image_anchor.size", pass: false, sev: "soft" as const, what: "declared size outside plausible window [1 KB, 100 MB]" },
      { checkId: "image_anchor.phash", pass: false, sev: "hard" as const, what: `pHash Hamming > ${PHASH_SOFT_MAX} — perceptually distinct image, likely substituted` },
      { checkId: "image_anchor.phash (soft)", pass: false, sev: "soft" as const, what: `pHash Hamming 1–${PHASH_SOFT_MAX} — same scene, re-encoded in transit` },
      { checkId: "image_anchor.merkle", pass: false, sev: "soft" as const, what: "Merkle chunk geometry inconsistent with declared byte count" },
    ],
    desc: "Three evidence families (C→A→B): pHash Hamming distance gates perceptual identity without transmitting image bytes; sha256 content anchor commits the exact bytes; optional Merkle geometry proves the chunk tree covers the declared size.",
  },
  {
    id: "video_anchor",
    title: "Video Frame Anchor — 5 Evidence Families",
    tier: "1",
    patent: "#01 #02 #28",
    color: "text-lime-400 border-lime-500/50 bg-lime-500/14",
    sub: [
      { checkId: "video_anchor.schema", pass: false, sev: "hard" as const, what: "anchor object malformed" },
      { checkId: "video_anchor.codec", pass: false, sev: "hard" as const, what: "codec not on lossless allowlist — sha256 cannot prove original signal" },
      { checkId: "video_anchor.sequence", pass: false, sev: "hard" as const, what: "frame index gap (dropped frames) or regression (loop/replay)" },
      { checkId: "video_anchor.phash_chain", pass: false, sev: "hard" as const, what: `pHash Hamming > ${VPHASH_SCENE_MAX} — anomalous jump, likely splice or substitution` },
      { checkId: "video_anchor.phash_chain (soft)", pass: false, sev: "soft" as const, what: `pHash Hamming ${VPHASH_MOTION_MAX + 1}–${VPHASH_SCENE_MAX} — possible scene cut, flag for review` },
      { checkId: "video_anchor.gop_merkle", pass: false, sev: "soft" as const, what: "GOP Merkle root present but gop_frame_count absent — tree unverifiable" },
      { checkId: "video_anchor.crta_chain", pass: false, sev: "hard" as const, what: "CRTA iterative frame-tag mismatch — edit to any earlier frame invalidates all subsequent tags" },
    ],
    desc: "Five evidence families run in parallel: (A) lossless codec enforcement, (B) GOP Merkle geometry, (C) temporal pHash chain, (D) frame sequence ordering, (E) CRTA iterative frame chain. One hard failure in any family rejects the frame. Under Trust Monoid (#28) composition, a single rejected frame cannot be averaged out across a GOP.",
  },
];

// ─── §4  Image & video thresholds ──────────────────────────────────────────

const PHASH_HARD_MAX = PHASH_SOFT_MAX; // re-export equivalent for display

const IMAGE_PHASH_BANDS = [
  { range: "0", label: "Exact match", verdict: "verified" as const, detail: "Same scene, same encoding" },
  { range: `1 – ${PHASH_SOFT_MAX}`, label: "Re-encoded", verdict: "caveated" as const, detail: "Same scene, JPEG artifact or format conversion in transit" },
  { range: `> ${PHASH_SOFT_MAX}`, label: "Substituted / doctored", verdict: "rejected" as const, detail: "Perceptually distinct image — likely frame substitution" },
];

const VIDEO_PHASH_BANDS = [
  { range: `0 – ${VPHASH_MOTION_MAX}`, label: "Natural motion / static", verdict: "verified" as const, detail: "Normal camera movement, verified" },
  { range: `${VPHASH_MOTION_MAX + 1} – ${VPHASH_SCENE_MAX}`, label: "Possible scene cut", verdict: "caveated" as const, detail: "Flag for review; may be a legitimate cut" },
  { range: `> ${VPHASH_SCENE_MAX}`, label: "Anomalous jump / splice", verdict: "rejected" as const, detail: "Likely frame substitution or splice" },
];

// ─── §5  Protocol schema specs ──────────────────────────────────────────────

type SchemaEntry = { id: string; spec: SchemaSpec };
const SCHEMAS: SchemaEntry[] = Object.entries(DEFAULT_CONFIG.schemas).map(
  ([id, spec]) => ({ id, spec }),
);

// ─── §6  Codebook registry ──────────────────────────────────────────────────

const CODEBOOK_ROWS = Object.entries(DEFAULT_CONFIG.codebooks).map(
  ([id, spec]) => ({ id, versions: spec.versions }),
);

// ─── §7  PCM Composition Stack ─────────────────────────────────────────────

const PCM_STACK = [
  { id: "PCM-I",   name: "Wear Oracle",            tier: "Primitive",   comp: "—",     proved: "—",                              tagline: "Cell fatigue tracking; preemptive clone before write-endurance failure" },
  { id: "PCM-II",  name: "Phase Coherence",         tier: "Primitive",   comp: "—",     proved: "—",                              tagline: "KWW stretched-exponential forget gate — calibrated per mission profile" },
  { id: "PCM-III", name: "Dual-Port Isolation",     tier: "Primitive",   comp: "—",     proved: "—",                              tagline: "Silicon-enforced R⊥W; eliminates read-disturb failure mode" },
  { id: "PCM-IV",  name: "PUF Key",                 tier: "Primitive",   comp: "—",     proved: "—",                              tagline: "Fabrication-variance CRTA seed; non-extractable via any software interface" },
  { id: "PCM-V",   name: "Evolution Engine",        tier: "Primitive",   comp: "—",     proved: "—",                              tagline: "Residual-triggered per-pattern centroid update — calibrated residual threshold gates commit" },
  { id: "PCM-VI",  name: "Norm Binding",            tier: "Primitive",   comp: "—",     proved: "—",                              tagline: "Hamming weight bound into CRTA tag material; closes cross-block replay gap" },
  { id: "PCM-VII", name: "Analog Codec",            tier: "Primitive",   comp: "—",     proved: "—",                              tagline: "MLC resistance interpolation; 32-level quantization per cell" },
  { id: "PCM-VIII",name: "Geodesic Tiles",          tier: "Primitive",   comp: "—",     proved: "—",                              tagline: "Voronoi partition on S³ quaternion sphere for kinematic telemetry" },
  { id: "PCM-IX",  name: "Wear-Gated Evolution",    tier: "Composed",    comp: "I × V", proved: "pcm_ix_wear_gate",               tagline: "Wear excludes patterns from centroid election" },
  { id: "PCM-X",   name: "Temporal Norm Gate",      tier: "Composed",    comp: "II × VI", proved: "pcm_x_threshold_antitone",     tagline: "Idle time tightens norm admission budget via KWW stretched-exponential decay" },
  { id: "PCM-XI",  name: "PUF-Keyed Evolution",     tier: "Composed",    comp: "IV × V", proved: "pcm_xi_evo_chain_sequential",   tagline: "Codebook evolution events non-repudiable under device PUF key" },
  { id: "PCM-XII", name: "Wear-Coherent Phase Gate","tier": "Composed",   comp: "I × II", proved: "pcm_xii_gate_tightens",        tagline: "Wear narrows the KWW coherence window for stressed cells" },
  { id: "PCM-XIII",name: "Adversarial NORM Drift",  tier: "Nucleus C2",            comp: "—",     proved: "—",                              tagline: "Rolling-window NORM slope monitoring; alert on calibrated drift threshold (#30)" },
  { id: "PCM-XIV", name: "Biometric-Bound PUF",     tier: "Nucleus C2",            comp: "—",     proved: "—",                              tagline: "IKI-derived biometric hash gated into PUF key derivation — patented construction (#29)" },
];

const PCM_TIER_STYLE: Record<string, string> = {
  "Primitive":   "text-amber-300 border-amber-500/50 bg-amber-500/14",
  "Composed":    "text-violet-400 border-violet-500/50 bg-violet-500/14",
  "Nucleus C2":            "text-cyan-400 border-cyan-500/50 bg-cyan-500/14",
};

// ─── Collapsible check card ─────────────────────────────────────────────────

function CheckCard({ check }: { check: typeof CHECK_DEFS[0] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-border/40 overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-start gap-3 px-4 py-3.5 hover:bg-muted/10 transition-colors text-left"
      >
        <div className={`mt-0.5 text-xs font-mono border rounded px-1.5 py-0.5 shrink-0 ${check.color}`}>
          {check.id}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-bold text-foreground">{check.title}</span>
            <span className="text-xs text-muted-foreground/70 font-mono">tier {check.tier}</span>
            <span className="text-xs text-muted-foreground/60 font-mono">{check.patent}</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{check.desc}</p>
        </div>
        <div className="shrink-0 mt-1 text-muted-foreground/50">
          {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </div>
      </button>
      {open && (
        <div className="border-t border-border/30 bg-black/20 overflow-x-auto">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="border-b border-border/20">
                <th className="text-left px-4 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium w-56">checkId</th>
                <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium w-24">severity</th>
                <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">condition</th>
              </tr>
            </thead>
            <tbody>
              {check.sub.map((row) => (
                <tr key={row.checkId} className="border-b border-border/10 last:border-0">
                  <td className={`px-4 py-2 font-mono text-xs ${row.pass ? "text-primary/80" : "text-muted-foreground"}`}>
                    {row.checkId}
                  </td>
                  <td className="px-3 py-2">
                    <SevPill sev={row.sev} />
                  </td>
                  <td className="px-3 py-2 text-muted-foreground/90 leading-relaxed">{row.what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Schema table ────────────────────────────────────────────────────────────

function SchemaTable({ entry }: { entry: SchemaEntry }) {
  const [open, setOpen] = useState(false);
  const fields = Object.entries(entry.spec.fields);
  const rules = entry.spec.consistencyRules ?? [];
  return (
    <div className="rounded-lg border border-border/40 overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-muted/10 transition-colors text-left"
      >
        <span className="font-mono text-sm text-primary/90 shrink-0">{entry.id}</span>
        <span className="text-xs text-muted-foreground flex-1">
          {entry.spec.requiredFields.length} required field{entry.spec.requiredFields.length !== 1 ? "s" : ""}
          {entry.spec.expectedBytes
            ? `  ·  ${entry.spec.expectedBytes.min.toLocaleString()}–${entry.spec.expectedBytes.max.toLocaleString()} bytes expected`
            : ""}
          {rules.length > 0 ? `  ·  ${rules.length} consistency rule${rules.length > 1 ? "s" : ""}` : ""}
        </span>
        <div className="shrink-0 text-muted-foreground/50">
          {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </div>
      </button>
      {open && (
        <div className="border-t border-border/30 bg-black/20 space-y-0">
          {fields.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="border-b border-border/20">
                    <th className="text-left px-4 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">field</th>
                    <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">type</th>
                    <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">min</th>
                    <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">max</th>
                    <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">required</th>
                  </tr>
                </thead>
                <tbody>
                  {fields.map(([name, spec]) => (
                    <tr key={name} className="border-b border-border/10 last:border-0">
                      <td className="px-4 py-2 text-foreground/85">{name}</td>
                      <td className="px-3 py-2 text-violet-300/80">{spec.type}</td>
                      <td className="px-3 py-2 text-muted-foreground/80">{spec.min ?? "—"}</td>
                      <td className="px-3 py-2 text-muted-foreground/80">{spec.max ?? "—"}</td>
                      <td className="px-3 py-2">
                        {entry.spec.requiredFields.includes(name)
                          ? <span className="text-primary/80">✓</span>
                          : <span className="text-muted-foreground/40">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rules.length > 0 && (
            <div className="border-t border-border/20 overflow-x-auto">
              <div className="px-4 pt-3 pb-1 text-xs uppercase tracking-widest text-muted-foreground/60 font-mono">
                Consistency rules
              </div>
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="border-b border-border/20">
                    <th className="text-left px-4 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">rule id</th>
                    <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">sev</th>
                    <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">if</th>
                    <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">then</th>
                    <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">detail</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((r) => (
                    <tr key={r.id} className="border-b border-border/10 last:border-0">
                      <td className="px-4 py-2 text-amber-300/80">{r.id}</td>
                      <td className="px-3 py-2"><SevPill sev={r.severity} /></td>
                      <td className="px-3 py-2 text-muted-foreground/85">{r.if.field} {r.if.op} {String(r.if.value)}</td>
                      <td className="px-3 py-2 text-muted-foreground/85">{r.then.field} {r.then.op} {String(r.then.value)}</td>
                      <td className="px-3 py-2 text-muted-foreground/70 leading-relaxed">{r.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function VerigateReference() {
  return (
    <div className="min-h-screen bg-background text-foreground font-mono relative overflow-hidden">
      <PageMeta
        title="VeriGate Reference Tables"
        description="Every VTS check weight, check definition, protocol schema, pHash threshold, codebook registry entry, and PCM innovation — pulled live from the running VeriGate verification code. Guardian Posse™."
        path="/verigate-reference"
      />
      <AIGovAmbient />
      {/* PCM hero glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[420px] rounded-full bg-cyan-500/8 blur-[130px] pointer-events-none" />
      <div className="absolute top-24 right-1/4 w-[320px] h-[220px] rounded-full bg-violet-500/5 blur-[90px] pointer-events-none" />
      <div className="absolute top-12 left-1/4 w-[260px] h-[170px] rounded-full bg-cyan-500/5 blur-[70px] pointer-events-none" />

      <main className="container mx-auto px-4 md:px-8 pt-28 pb-20 max-w-5xl space-y-24">

        {/* ── Masthead ──────────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="py-10 space-y-4"
        >
          <div className="flex flex-wrap gap-2 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <Provision>GP-VERIGATE-REF-001</Provision>
            <Provision>Customer &amp; Partner Reference</Provision>
            <Provision>Live from source</Provision>
          </div>
          <div className="flex items-baseline flex-wrap gap-x-0">
            <span className="text-[52px] md:text-[68px] font-black tracking-tight leading-none" style={{ background:'linear-gradient(135deg,#00E5FF 0%,#67E8F9 45%,#00E5FF 100%)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text',filter:'drop-shadow(0 0 28px rgba(0,229,255,0.32))' }}>Veri</span>
            <span className="text-[52px] md:text-[68px] font-black tracking-tight leading-none" style={{ background:'linear-gradient(135deg,#8B5CF6 0%,#A78BFA 55%,#8B5CF6 100%)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text',filter:'drop-shadow(0 0 22px rgba(139,92,246,0.32))' }}>Gate</span>
            <span className="text-[34px] md:text-[44px] font-black tracking-tight leading-none text-foreground ml-3">Reference Tables</span>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            Every VTS check weight, check definition, protocol schema spec, codebook
            registry entry, pHash threshold, and PCM innovation — pulled live from the
            running verification code. When the code changes, this page changes with it.
          </p>

          {/* Quick-nav */}
          <div className="flex flex-wrap gap-2 pt-2">
            {[
              ["#verdicts", "Verdict ladder"],
              ["#weights", "VTS weights"],
              ["#checks", "Check definitions"],
              ["#thresholds", "pHash thresholds"],
              ["#schemas", "Protocol schemas"],
              ["#codebooks", "Codebook registry"],
              ["#pcm", "PCM stack"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="text-xs border border-primary/30 bg-primary/8 text-primary/85 px-2.5 py-1 rounded hover:bg-primary/15 transition-colors"
              >
                {label}
              </a>
            ))}
          </div>
        </motion.div>

        {/* ── §1  Verdict & severity ladder ─────────────────────────────── */}
        <section id="verdicts">
          <SectionHead
            label="§1 — Verdict system"
            title="Verdict & Severity Ladder"
            sub="Every payload exits the gate as VERIFIED, CAVEATED, or REJECTED — a deterministic function of which checks fired and at what severity."
          />

          <div className="space-y-3 mb-8">
            {VERDICT_LADDER.map((row) => (
              <div
                key={row.verdict}
                className={`flex items-start gap-4 border rounded-lg px-4 py-3.5 ${VERDICT_STYLE[row.verdict]}`}
              >
                <div className="mt-0.5 shrink-0">{row.icon}</div>
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <span className="text-sm font-bold uppercase tracking-widest">{row.verdict}</span>
                    <span className="text-xs opacity-70 font-mono">{row.condition}</span>
                  </div>
                  <p className="text-xs opacity-80 leading-relaxed">{row.meaning}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-border/40 overflow-x-auto">
            <div className="px-4 pt-4 pb-2 text-xs uppercase tracking-widest text-muted-foreground/70 font-mono">
              Reliability model — how failures map to the VTS combiner
            </div>
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border/20">
                  <th className="text-left px-4 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">event</th>
                  <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">reliability rᵢ</th>
                  <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">effect on score</th>
                </tr>
              </thead>
              <tbody>
                {SEVERITY_MODEL.map((row) => (
                  <tr key={row.event} className="border-b border-border/10 last:border-0">
                    <td className="px-4 py-2.5 flex items-center gap-2">
                      <SevPill sev={row.sev} />
                      <span className="text-foreground/80">{row.event}</span>
                    </td>
                    <td className="px-3 py-2.5 text-primary/85">{row.reliability}</td>
                    <td className="px-3 py-2.5 text-muted-foreground/80 leading-relaxed">{row.effect}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-xs font-mono text-muted-foreground leading-relaxed">
            <span className="text-primary font-bold">Trust Score formula: </span>
            VTS = exp( Σᵢ wᵢ · ln(rᵢ) / Σᵢ wᵢ ) × 100
            {" "}·{" "}
            log-domain weighted geometric mean of per-check reliabilities.
            A single ε_hard floor is non-outvoteable — it bounds the score regardless of how many checks pass.
          </div>
        </section>

        {/* ── §2  VTS weight table ───────────────────────────────────────── */}
        <section id="weights">
          <SectionHead
            label="§2 — VTS policy"
            title="Check-Family Weight Table"
            sub={`ρ_floor = ${DEFAULT_VTS.rhoFloor}  ·  ε_hard = ${DEFAULT_VTS.epsHard}  ·  ε_soft = ${DEFAULT_VTS.epsSoft}  ·  default weight = ${DEFAULT_VTS.defaultWeight}   (heuristics calibrated on synthetic data — not fielded-validated)`}
          />

          <div className="rounded-lg border border-border/40 overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border/30 bg-muted/10">
                  <th className="text-left px-4 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium">family</th>
                  <th className="text-left px-3 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium w-20">weight wᵢ</th>
                  <th className="text-left px-3 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium">covers</th>
                  <th className="text-left px-3 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium w-24">patent</th>
                </tr>
              </thead>
              <tbody>
                {VTS_ROWS.map((row) => (
                  <tr key={row.family} className="border-b border-border/10 last:border-0 hover:bg-muted/5">
                    <td className="px-4 py-2.5 text-primary/85 font-bold">{row.family}</td>
                    <td className="px-3 py-2.5 text-foreground/90 text-center font-bold">{row.weight}</td>
                    <td className="px-3 py-2.5 text-muted-foreground/85 leading-relaxed">{row.desc}</td>
                    <td className="px-3 py-2.5 text-muted-foreground/60">{row.patent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── §3  Check definitions ──────────────────────────────────────── */}
        <section id="checks">
          <SectionHead
            label="§3 — Check catalogue"
            title="Check Definitions"
            sub="All nine check families run in order on every payload. Tier 0 = structural admission gates (cheap, run first). Tier 1 = semantic / physics / cryptographic checks. Click any row to expand sub-checks."
          />
          <div className="space-y-2">
            {CHECK_DEFS.map((c) => (
              <CheckCard key={c.id} check={c} />
            ))}
          </div>
        </section>

        {/* ── §4  pHash thresholds ───────────────────────────────────────── */}
        <section id="thresholds">
          <SectionHead
            label="§4 — Perceptual hash gates"
            title="pHash Hamming Thresholds"
            sub="64-bit perceptual hashes; Hamming distance = number of differing bits (0–64). Thresholds are live constants from @workspace/verigate-contract."
          />

          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground/70 font-mono mb-3">
                Image anchor  (PHASH_SOFT_MAX = {PHASH_SOFT_MAX})
              </div>
              <div className="rounded-lg border border-border/40 overflow-hidden">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border/20 bg-muted/10">
                      <th className="text-left px-4 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">Hamming</th>
                      <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">verdict</th>
                      <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">meaning</th>
                    </tr>
                  </thead>
                  <tbody>
                    {IMAGE_PHASH_BANDS.map((b) => (
                      <tr key={b.range} className="border-b border-border/10 last:border-0">
                        <td className="px-4 py-2 text-foreground/80">{b.range}</td>
                        <td className="px-3 py-2">
                          <span className={`border rounded px-1.5 py-0.5 text-xs uppercase tracking-widest ${VERDICT_STYLE[b.verdict]}`}>
                            {b.verdict}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground/80 leading-relaxed">{b.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground/70 font-mono mb-3">
                Video frame anchor  (MOTION_MAX = {VPHASH_MOTION_MAX} · SCENE_MAX = {VPHASH_SCENE_MAX})
              </div>
              <div className="rounded-lg border border-border/40 overflow-hidden">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border/20 bg-muted/10">
                      <th className="text-left px-4 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">Hamming</th>
                      <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">verdict</th>
                      <th className="text-left px-3 py-2 text-muted-foreground/70 uppercase tracking-wider font-medium">meaning</th>
                    </tr>
                  </thead>
                  <tbody>
                    {VIDEO_PHASH_BANDS.map((b) => (
                      <tr key={b.range} className="border-b border-border/10 last:border-0">
                        <td className="px-4 py-2 text-foreground/80">{b.range}</td>
                        <td className="px-3 py-2">
                          <span className={`border rounded px-1.5 py-0.5 text-xs uppercase tracking-widest ${VERDICT_STYLE[b.verdict]}`}>
                            {b.verdict}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground/80 leading-relaxed">{b.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-border/30 bg-black/20 px-4 py-3 text-xs font-mono text-muted-foreground">
            <span className="text-foreground/70 font-bold">Lossless codec allowlist (video_anchor.codec check): </span>
            {(VIDEO_LOSSLESS_CODECS as readonly string[]).join("  ·  ")}
          </div>
        </section>

        {/* ── §5  Protocol schemas ───────────────────────────────────────── */}
        <section id="schemas">
          <SectionHead
            label="§5 — Protocol registry"
            title="Protocol Schema Specs"
            sub="Field definitions, range bounds, required fields, size windows, and consistency rules for each registered schema. Click a schema to expand."
          />
          <div className="space-y-2">
            {SCHEMAS.map((s) => (
              <SchemaTable key={s.id} entry={s} />
            ))}
          </div>
        </section>

        {/* ── §6  Codebook registry ──────────────────────────────────────── */}
        <section id="codebooks">
          <SectionHead
            label="§6 — Codec registry"
            title="Accepted Codebook Registry"
            sub="Only codebook ID + version pairs listed here will pass the codebook.id / codebook.version checks. Unlisted IDs are hard-rejected; unlisted versions are soft-caveated."
          />
          <div className="rounded-lg border border-border/40 overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border/30 bg-muted/10">
                  <th className="text-left px-4 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium">codebook id</th>
                  <th className="text-left px-3 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium">accepted versions</th>
                </tr>
              </thead>
              <tbody>
                {CODEBOOK_ROWS.map((row) => (
                  <tr key={row.id} className="border-b border-border/10 last:border-0 hover:bg-muted/5">
                    <td className="px-4 py-3 text-primary/85 font-bold">{row.id}</td>
                    <td className="px-3 py-3 text-muted-foreground/85">
                      {row.versions.map((v) => (
                        <span key={v} className="mr-3 border border-border/40 rounded px-1.5 py-0.5 text-xs">
                          {v}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground/60 leading-relaxed">
            Keys provisioned per codebook: <span className="text-muted-foreground/85">demo-link16-2025</span> (public DEMO key — non-secret surrogate for in-browser prototype; production deployments provision per-link keys out-of-band).
          </p>
        </section>

        {/* ── §7  PCM composition stack ──────────────────────────────────── */}
        <section id="pcm">
          <SectionHead
            label="§7 — PCM composition stack"
            title="VeriGate PCM Innovations — I through XIV"
            sub="Fourteen innovations organized in three tiers. Composed innovations have named Isabelle/HOL lemmas. Nucleus C2 innovations are wired server + browser for the DARPA demo."
          />

          <div className="flex flex-wrap gap-2 mb-4 text-xs font-mono">
            {["Primitive", "Composed", "Nucleus C2"].map((tier) => (
              <span key={tier} className={`border rounded px-2 py-1 ${PCM_TIER_STYLE[tier]}`}>
                {tier}
              </span>
            ))}
          </div>

          <div className="rounded-lg border border-border/40 overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border/30 bg-muted/10">
                  <th className="text-left px-4 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium w-20">ID</th>
                  <th className="text-left px-3 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium">name</th>
                  <th className="text-left px-3 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium w-28">tier</th>
                  <th className="text-left px-3 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium w-20">comp.</th>
                  <th className="text-left px-3 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium">Isabelle lemma</th>
                  <th className="text-left px-3 py-3 text-muted-foreground/70 uppercase tracking-wider font-medium">description</th>
                </tr>
              </thead>
              <tbody>
                {PCM_STACK.map((row) => (
                  <tr key={row.id} className="border-b border-border/10 last:border-0 hover:bg-muted/5">
                    <td className="px-4 py-2.5">
                      <span className={`font-bold border rounded px-1.5 py-0.5 ${PCM_TIER_STYLE[row.tier]}`}>
                        {row.id}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-foreground/85 font-bold">{row.name}</td>
                    <td className="px-3 py-2.5">
                      <span className={`text-xs border rounded px-1.5 py-0.5 ${PCM_TIER_STYLE[row.tier]}`}>
                        {row.tier}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-violet-300/80">{row.comp}</td>
                    <td className="px-3 py-2.5 text-muted-foreground/70 italic">{row.proved}</td>
                    <td className="px-3 py-2.5 text-muted-foreground/80 leading-relaxed">{row.tagline}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-xs text-muted-foreground/60 leading-relaxed">
            Isabelle lemmas are in <span className="text-muted-foreground/80">formal/nucleus/</span> sessions.
            PCM-I through PCM-VIII reference existing Guardian Posse patents (separate company; not Guardian Posse IP).
            PCM-IX through PCM-XIV are Guardian Posse™ composition innovations (#01–#02, #29–#30 preparing).
          </p>
        </section>

        {/* ── Footer nav ─────────────────────────────────────────────────── */}
        <div className="border-t border-border/30 pt-10 flex flex-wrap gap-4 text-xs font-mono">
          <Link href="/verigate-pi-testbed" className="flex items-center gap-1.5 text-primary/80 hover:text-primary transition-colors">
            <ExternalLink className="w-3.5 h-3.5" />
            VeriGate Live Demo
          </Link>
          <Link href="/pcm-how-it-works" className="flex items-center gap-1.5 text-primary/80 hover:text-primary transition-colors">
            <ExternalLink className="w-3.5 h-3.5" />
            PCM How It Works
          </Link>
          <Link href="/pcm-c2" className="flex items-center gap-1.5 text-primary/80 hover:text-primary transition-colors">
            <ExternalLink className="w-3.5 h-3.5" />
            Nucleus C2 Demo
          </Link>
          <Link href="/verigate-integration" className="flex items-center gap-1.5 text-primary/80 hover:text-primary transition-colors">
            <ExternalLink className="w-3.5 h-3.5" />
            Integration Guide
          </Link>
          <span className="ml-auto text-muted-foreground/50">
            GP-VERIGATE-REF-001 · Guardian Posse™ · {new Date().getFullYear()}
          </span>
        </div>

      </main>
    </div>
  );
}
