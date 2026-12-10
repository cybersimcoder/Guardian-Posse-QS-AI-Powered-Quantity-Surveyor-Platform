/**
 * /secure-law-infrastructure
 * FAM-SLI — Secure Law Infrastructure
 * GP-#1280–#1287 · PCM Research Division · Guardian Posse, LLC
 *
 * Nucleus codec + PCM^RTOS governance applied to the full legal data path.
 * Law is secure not because the application says so — but because the data
 * transport and the inference kernel are both governed and receipt-chained.
 */
import { useState } from "react";
import { Shield, Lock, Cpu, Database, Layers, Key, Link2, FileCheck, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { PatentBadge } from "@/components/PatentBadge";
import {
  PATENT_SLI_1, PATENT_SLI_2, PATENT_SLI_3, PATENT_SLI_4,
  PATENT_SLI_5, PATENT_SLI_6, PATENT_SLI_7, PATENT_SLI_SD,
} from "@/lib/patent";

// ── Invention registry ──────────────────────────────────────────────────────
interface Invention {
  id: string;
  gp: string;
  receipt: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  body: string;
  claims: string[];
  layer: "data" | "kernel" | "transport" | "chain";
  patent: import("@/lib/patent").PatentStatus;
}

const LAYER_LABELS: Record<string, string> = {
  data:      "DATA LAYER",
  kernel:    "INFERENCE KERNEL",
  transport: "TRANSPORT",
  chain:     "CHAIN LAYER",
};
const LAYER_COLORS: Record<string, string> = {
  data:      "border-sky-500/40 bg-sky-500/5 text-sky-400",
  kernel:    "border-violet-500/40 bg-violet-500/5 text-violet-400",
  transport: "border-emerald-500/40 bg-emerald-500/5 text-emerald-400",
  chain:     "border-primary/40 bg-primary/5 text-primary",
};

const INVENTIONS: Invention[] = [
  {
    id: "slnb",
    gp: "GP-#1280",
    receipt: "SLNB-CR",
    title: "Secure Law Nucleus Boundary",
    subtitle: "Corpus ingestion sealed at the codec level before inference contact",
    icon: <Database className="w-5 h-5" />,
    body: "Every legal document, statute, regulation, and case file that enters the inference pipeline is first passed through the Nucleus codec boundary. The codec compresses the payload and issues an SLNB-CR receipt binding the document fingerprint, ingestion timestamp, corpus slot, and codebook version. No unreceipted document can advance to the inference kernel. The boundary is enforced at the API layer — not at the application layer — so a compromised application layer cannot bypass it.",
    claims: [
      "Nucleus codec compression applied at the legal corpus ingestion boundary before any AI model contact",
      "CRTA receipt issued per document, binding SHA-256 fingerprint, ingestion epoch, corpus slot ID, and codebook version",
      "Boundary enforcement at the API transport layer — application-layer bypass is architecturally impossible",
      "Tamper-detection: any mutation of the ingested document after SLNB-CR issuance breaks the receipt chain",
    ],
    layer: "data",
    patent: PATENT_SLI_1,
  },
  {
    id: "slrk",
    gp: "GP-#1281",
    receipt: "SLRK-CR",
    title: "Secure Law RTOS Inference Kernel",
    subtitle: "PCM^RTOS task scheduling for every legal AI reasoning step",
    icon: <Cpu className="w-5 h-5" />,
    body: "Legal AI inference is not a monolithic function call. It is a sequence of governed reasoning steps: citation retrieval, authority verification, adversarial check, calibration, binding verdict. FAM-SLI treats each step as a PCM^RTOS task dispatch. Every task is scheduled by the inference kernel with a bounded execution window, a priority level, and an SLRK-CR receipt generated at dispatch. The receipt binds the task ID, model identity, input hash, step type, and wall-clock timestamp. If any step exceeds its bounded window, the kernel halts and issues a timeout receipt — it does not silently succeed.",
    claims: [
      "Legal AI inference steps modeled as PCM^RTOS task dispatches with bounded execution windows",
      "SLRK-CR receipt issued per step, binding task ID, model identity, input hash, step type, and wall-clock epoch",
      "Kernel-enforced timeout: exceeded window issues a timeout receipt rather than silently continuing",
      "Priority inheritance prevents citation-retrieval starvation by adversarial-check long-running tasks",
      "Compatible with FreeRTOS, VxWorks, QNX, and POSIX scheduler implementations",
    ],
    layer: "kernel",
    patent: PATENT_SLI_2,
  },
  {
    id: "slvc",
    gp: "GP-#1282",
    receipt: "SLVC-CR",
    title: "Secure Law Vault Compression",
    subtitle: "Nucleus codec sealing of the legal evidence vault",
    icon: <Lock className="w-5 h-5" />,
    body: "The legal evidence vault — the accumulated corpus of primary authority sources — must survive audit without mutation. FAM-SLI applies the Nucleus codec to the vault at rest, compressing and sealing each vault partition with an SLVC-CR receipt that binds the partition Merkle root, the codebook version used, the compression ratio, and the epoch of the last vault write. A vault partition that does not carry a valid SLVC-CR receipt cannot be queried by the inference kernel. Restoration from backup requires re-issuing SLVC-CR against the restored content — which detects any mutation introduced during the backup-restore cycle.",
    claims: [
      "Nucleus codec applied to legal evidence vault partitions at rest, producing compressed and sealed storage units",
      "SLVC-CR receipt per partition, binding Merkle root, codebook version, compression ratio, and write epoch",
      "Inference kernel access control: unreceipted vault partitions are blocked from query",
      "Backup-restore tamper detection: SLVC-CR re-issuance on restore detects mutations introduced during the cycle",
    ],
    layer: "data",
    patent: PATENT_SLI_3,
  },
  {
    id: "slsi",
    gp: "GP-#1283",
    receipt: "SLSI-CR",
    title: "Secure Law Session Isolation",
    subtitle: "RTOS-level session isolation preventing inference bleed across clients",
    icon: <Shield className="w-5 h-5" />,
    body: "Attorney-client privilege extends to the AI layer. A legal AI session for Client A must not contaminate — through shared context, cached embeddings, or model state — the session for Client B. FAM-SLI enforces session isolation at the RTOS task level. Each session is assigned a dedicated task context with a bounded memory region and a unique session key. The SLSI-CR receipt is issued at session creation and at session teardown, binding the session ID, client scope token, task address space boundaries, and the duration of occupancy. Cross-session memory access triggers a fault receipt — not a silent failure.",
    claims: [
      "RTOS task-level session isolation with dedicated memory region per legal AI session",
      "SLSI-CR receipt at session creation and teardown, binding session ID, scope token, address space boundaries",
      "Cross-session memory access fault receipt — violation is recorded, not silently permitted",
      "Session key rotation on each new matter, preventing re-use of inference state across clients",
    ],
    layer: "kernel",
    patent: PATENT_SLI_4,
  },
  {
    id: "slar",
    gp: "GP-#1284",
    receipt: "SLAR-CR",
    title: "Secure Law Audit Receipt",
    subtitle: "Cryptographic receipt at every inference step, bound into the PCM chain",
    icon: <FileCheck className="w-5 h-5" />,
    body: "Each inference step — citation retrieval, good-law check, adversarial probe, calibration, verdict binding — produces an SLAR-CR receipt. The receipt carries: the step type, the input hash of the content passed to that step, the output hash of the content produced, the model identity and version hash, the wall-clock epoch, and the hash of the previous step's SLAR-CR (making the step sequence a linked chain). The full chain of SLAR-CR receipts for a session constitutes an externally verifiable inference transcript. A court or regulator can replay the sequence against published model hashes to confirm that no step was inserted, deleted, or reordered after the fact.",
    claims: [
      "SLAR-CR receipt per inference step, binding step type, input hash, output hash, model identity, wall-clock epoch",
      "Receipt chaining: each SLAR-CR carries the hash of the previous receipt, forming a linked inference transcript",
      "Externally verifiable: courts and regulators can replay the transcript against published model hashes",
      "Insertion, deletion, and reordering of steps is detectable — a missing link in the chain breaks verification",
      "Compatible with ABA Model Rules 1.1 (competence) and EU AI Act Art. 13 (transparency) evidentiary requirements",
    ],
    layer: "chain",
    patent: PATENT_SLI_5,
  },
  {
    id: "slpq",
    gp: "GP-#1285",
    receipt: "SLPQ-CR",
    title: "Secure Law Post-Quantum Channel",
    subtitle: "ML-KEM-768 + Nucleus codec for attorney-client privileged communications",
    icon: <Key className="w-5 h-5" />,
    body: "Attorney-client privilege must survive quantum adversaries. FAM-SLI applies ML-KEM-768 (NIST FIPS 203) key encapsulation to every attorney-client channel, layered with Nucleus codec compression to reduce ciphertext bandwidth for air-gap and satellite-connected field deployments. An SLPQ-CR receipt is issued per message, binding the encapsulation epoch, the sender's key ID, the compressed ciphertext hash, and the relay hop count. The relay — like the Sovereign Messenger relay — carries ciphertext it cannot decrypt. Harvest-now-decrypt-later attacks are mitigated because the key material is ephemeral per session.",
    claims: [
      "ML-KEM-768 (NIST FIPS 203) key encapsulation applied to every attorney-client communication channel",
      "Nucleus codec compression of ciphertext for air-gap and low-bandwidth satellite field deployments",
      "SLPQ-CR receipt per message, binding encapsulation epoch, sender key ID, ciphertext hash, relay hop count",
      "Zero-knowledge relay: the relay server carries ciphertext it cannot decrypt",
      "Ephemeral key material per session mitigates harvest-now-decrypt-later attacks against legal archives",
    ],
    layer: "transport",
    patent: PATENT_SLI_6,
  },
  {
    id: "slcc",
    gp: "GP-#1286",
    receipt: "SLCC-CR",
    title: "Secure Law Chain-of-Custody Codec",
    subtitle: "Nucleus codec sealing at every handoff in the legal workflow",
    icon: <Link2 className="w-5 h-5" />,
    body: "A legal document passes through many hands: intake, corpus ingestion, inference, citation check, attorney review, client delivery. FAM-SLI seals each handoff with an SLCC-CR receipt issued by the Nucleus codec at the transition point. The receipt binds the document hash before and after the transition, the handoff actor identity, the handoff type (intake / inference / review / delivery), and the timestamp. The chain of SLCC-CR receipts for a document is its legal chain of custody. Any gap — a handoff that produced no receipt — is a mathematically detectable break, not an audit rule.",
    claims: [
      "SLCC-CR receipt issued by Nucleus codec at every workflow handoff point for legal documents",
      "Receipt binds document hash before and after transition, actor identity, handoff type, and timestamp",
      "Chain-of-custody gap detection: a missing SLCC-CR at any handoff is a verifiable break, not an alert rule",
      "Handoff types enumerated: intake, corpus ingestion, inference contact, attorney review, client delivery",
      "Compatible with FRE 901 (authentication) and FRCP 34 (ESI chain of custody) evidentiary standards",
    ],
    layer: "chain",
    patent: PATENT_SLI_7,
  },
  {
    id: "slisd",
    gp: "GP-#1287",
    receipt: "SLISD-CR",
    title: "FAM-SLI Sovereign Declaration",
    subtitle: "Cross-reference receipt binding the full Secure Law Infrastructure chain",
    icon: <Layers className="w-5 h-5" />,
    body: "SLISD-CR is the sovereign declaration receipt for the FAM-SLI family. It is issued once per deployment at system initialization, binding the root hashes of all seven preceding receipts (SLNB, SLRK, SLVC, SLSI, SLAR, SLPQ, SLCC) into a single Merkle root. This root is published to the GP relay and co-signed by GOV^RND. Any subsequent claim that the Secure Law Infrastructure is active on a given deployment must be verifiable against this published root. The SD-CR is the foundation of the compliance posture assertion — not a checkbox, a cryptographic commitment.",
    claims: [
      "SLISD-CR issued at deployment initialization, binding root hashes of all seven FAM-SLI receipts into one Merkle root",
      "Root published to GP relay and GOV^RND co-signed for external verifiability",
      "Compliance posture assertion backed by a cryptographic commitment, not a configuration flag",
      "Merkle structure allows selective disclosure: any single receipt layer can be independently verified without revealing others",
    ],
    layer: "chain",
    patent: PATENT_SLI_SD,
  },
];

// ── Invention card ──────────────────────────────────────────────────────────
function InventionCard({ inv }: { inv: Invention }) {
  const [open, setOpen] = useState(false);
  const layerCls = LAYER_COLORS[inv.layer] ?? "";

  return (
    <div className="border border-border/60 rounded-xl overflow-hidden bg-card">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-full text-left px-5 py-4 flex items-start gap-4 hover:bg-muted/30 transition-colors"
      >
        <div className="mt-0.5 shrink-0 rounded-lg border border-border/60 bg-background p-2 text-primary">
          {inv.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="font-mono text-[11px] font-bold text-muted-foreground tracking-widest uppercase">{inv.gp}</span>
            <span className={`text-[9px] font-mono border rounded px-1.5 py-0.5 ${layerCls}`}>{LAYER_LABELS[inv.layer]}</span>
            <span className="font-mono text-[11px] font-bold text-primary tracking-widest">{inv.receipt}</span>
          </div>
          <div className="font-serif text-base font-semibold text-foreground leading-snug">{inv.title}</div>
          <div className="text-sm text-muted-foreground mt-0.5">{inv.subtitle}</div>
        </div>
        <div className="shrink-0 text-muted-foreground mt-1">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {open && (
        <div className="px-5 pb-5 border-t border-border/40 bg-background/50">
          <p className="text-sm text-muted-foreground leading-relaxed mt-4 mb-4">{inv.body}</p>

          <div className="mb-4">
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
              Patent claims (representative)
            </div>
            <ul className="space-y-1.5">
              {inv.claims.map((c, i) => (
                <li key={i} className="flex gap-2 text-[13px] text-muted-foreground leading-relaxed">
                  <span className="text-primary font-mono shrink-0 mt-0.5">{String(i + 1).padStart(2, "0")}.</span>
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </div>

          <PatentBadge status={inv.patent} />
        </div>
      )}
    </div>
  );
}

// ── Stack diagram ───────────────────────────────────────────────────────────
const STACK_LAYERS = [
  { label: "Attorney-Client Channel",  sub: "SLPQ-CR · ML-KEM-768 + Nucleus codec",   color: "border-emerald-500/40 bg-emerald-500/5 text-emerald-400",  gp: "GP-#1285" },
  { label: "Legal Evidence Vault",     sub: "SLVC-CR · Nucleus at-rest compression",  color: "border-sky-500/40 bg-sky-500/5 text-sky-400",              gp: "GP-#1282" },
  { label: "Corpus Ingestion Boundary",sub: "SLNB-CR · Nucleus codec gate",           color: "border-sky-500/40 bg-sky-500/5 text-sky-400",              gp: "GP-#1280" },
  { label: "RTOS Inference Kernel",    sub: "SLRK-CR · PCM^RTOS task dispatch",       color: "border-violet-500/40 bg-violet-500/5 text-violet-400",     gp: "GP-#1281" },
  { label: "Session Isolation",        sub: "SLSI-CR · Task-level memory boundary",   color: "border-violet-500/40 bg-violet-500/5 text-violet-400",     gp: "GP-#1283" },
  { label: "Inference Audit Chain",    sub: "SLAR-CR · Step-linked receipt sequence", color: "border-primary/40 bg-primary/5 text-primary",              gp: "GP-#1284" },
  { label: "Chain-of-Custody Codec",   sub: "SLCC-CR · Nucleus handoff sealing",      color: "border-primary/40 bg-primary/5 text-primary",              gp: "GP-#1286" },
  { label: "Sovereign Declaration",    sub: "SLISD-CR · Merkle root · GOV^RND co-sig",color: "border-amber-500/40 bg-amber-500/5 text-amber-400",        gp: "GP-#1287" },
];

export default function SecureLawInfrastructure() {
  const dataInvs    = INVENTIONS.filter(i => i.layer === "data");
  const kernelInvs  = INVENTIONS.filter(i => i.layer === "kernel");
  const transportInvs = INVENTIONS.filter(i => i.layer === "transport");
  const chainInvs   = INVENTIONS.filter(i => i.layer === "chain");

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <Header />

      <main className="flex-1">
        <div className="container mx-auto px-4 md:px-8 py-12 md:py-16 max-w-4xl">

          {/* Masthead */}
          <div className="border border-border/60 p-6 mb-12 rounded-xl">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">
              Guardian Posse, LLC · PCM Research Division
            </div>
            <div className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
              Invention Disclosure · FAM-SLI · GP-#1280–#1287 · Unclassified · Proprietary
            </div>
            <h1 className="font-serif text-3xl md:text-4xl font-bold mb-2">
              Secure Law Infrastructure
            </h1>
            <p className="text-muted-foreground text-sm font-serif italic mb-4">
              Nucleus Codec + PCM^RTOS Governance Applied to the Full Legal Data Path
            </p>
            <div className="flex flex-wrap gap-6 text-[11px] font-mono text-muted-foreground border-t border-border/40 pt-3">
              <span>DOC: GP-INV-SLI-001</span>
              <span>REV: A</span>
              <span>FILED: 2026-07-27</span>
              <span className="text-primary font-bold">STATUS: SUBMITTED · 8 INVENTIONS</span>
            </div>
          </div>

          {/* Thesis */}
          <div className="border border-primary/30 bg-primary/5 rounded-xl p-6 mb-12">
            <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-muted-foreground mb-4">
              § 0 — Core Thesis
            </div>
            <p className="text-foreground leading-relaxed mb-3">
              Every legal AI platform available today secures law at the <em>application layer</em>.
              A receipt chain on the output of a legal AI run proves the output was not tampered with after
              the fact. It does not prove that the data path feeding the AI was clean, that the inference
              kernel executed each reasoning step in a bounded, governed way, or that the channel carrying
              the result to the attorney was not intercepted.
            </p>
            <p className="text-foreground leading-relaxed mb-3">
              FAM-SLI drops the security layer two levels lower: into the{" "}
              <strong>data infrastructure</strong> (Nucleus codec) and the{" "}
              <strong>inference kernel</strong> (PCM^RTOS). Law is secure not because the application
              asserts it — but because every byte that enters the pipeline is codec-sealed, every
              reasoning step is a bounded RTOS task with a receipt, and every handoff from intake to
              delivery is a link in a cryptographic chain of custody.
            </p>
            <p className="text-foreground leading-relaxed">
              The result is a stack where silence is an alert, mutation is detectable at the codec level,
              and a court can verify the full inference transcript against published model hashes —
              without trusting any layer of the application software.
            </p>
          </div>

          {/* Stack diagram */}
          <div className="mb-12">
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">
              § 1 — The Secure Law Infrastructure Stack
            </div>
            <div className="space-y-1.5">
              {STACK_LAYERS.map((layer, i) => (
                <div
                  key={layer.gp}
                  className={`border rounded-lg px-4 py-3 flex items-center gap-4 ${layer.color}`}
                >
                  <div className="font-mono text-[11px] text-muted-foreground w-4 shrink-0 text-right opacity-50">
                    {STACK_LAYERS.length - i}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-sm font-bold leading-none">{layer.label}</div>
                    <div className="text-[11px] font-mono text-muted-foreground mt-0.5">{layer.sub}</div>
                  </div>
                  <div className="font-mono text-[11px] shrink-0 opacity-70">{layer.gp}</div>
                </div>
              ))}
            </div>
            <p className="text-[11px] font-mono text-muted-foreground mt-3 leading-relaxed">
              Stack reads top-to-bottom: attorney channel → evidence vault → corpus boundary → RTOS kernel →
              session isolation → inference audit chain → chain-of-custody codec → sovereign declaration.
              Each layer is independently sealed; the SLISD-CR at the base binds all seven roots into
              one auditable Merkle commitment.
            </p>
          </div>

          {/* Why the previous art is insufficient */}
          <div className="mb-12">
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">
              § 2 — Prior Art Gap
            </div>
            <div className="space-y-1">
              {[
                {
                  gap: "Application-layer receipt chains",
                  what: "VeriGate, audit-pack downloads, and signed output bundles prove the output was not tampered with after generation. They do not prove the data path feeding the AI was clean.",
                  sli: "SLNB-CR seals documents at the codec ingestion boundary — before any AI model contact. A tampered corpus produces a receipt mismatch before inference begins.",
                },
                {
                  gap: "Monolithic inference functions",
                  what: "Current legal AI platforms treat inference as a single function call. There is no per-step governance, no bounded execution window, and no record of which internal step produced which output fragment.",
                  sli: "SLRK-CR treats each reasoning step as a bounded PCM^RTOS task. Every step has a receipt. A halted step produces a timeout receipt — not a silent failure.",
                },
                {
                  gap: "Unverified session boundaries",
                  what: "Multi-tenant legal AI platforms use software-level session isolation. There is no hardware-memory-level boundary preventing context bleed between clients on the same inference node.",
                  sli: "SLSI-CR enforces RTOS task-level memory boundaries. Cross-session access triggers a fault receipt. Privilege is enforced at the kernel level, not the application level.",
                },
                {
                  gap: "Classical-encryption attorney channels",
                  what: "TLS 1.3 protects attorney-client comms today. It is vulnerable to harvest-now-decrypt-later attacks from nation-state adversaries storing encrypted legal traffic for future quantum decryption.",
                  sli: "SLPQ-CR applies ML-KEM-768 (NIST FIPS 203) key encapsulation with ephemeral session keys. Stored ciphertext cannot be decrypted by a future quantum adversary.",
                },
              ].map(r => (
                <div key={r.gap} className="border border-border/60 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-border/60 bg-background">
                    <div className="text-[13px] font-mono font-bold text-foreground">{r.gap}</div>
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-border/40">
                    <div className="p-3">
                      <div className="text-[9px] font-mono uppercase tracking-widest text-red-400 mb-1">Gap in prior art</div>
                      <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{r.what}</p>
                    </div>
                    <div className="p-3">
                      <div className="text-[9px] font-mono uppercase tracking-widest text-primary mb-1">FAM-SLI resolution</div>
                      <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{r.sli}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Inventions by layer */}
          {[
            { label: "§ 3 — Data Layer", invs: dataInvs,      color: "text-sky-400" },
            { label: "§ 4 — Inference Kernel", invs: kernelInvs,  color: "text-violet-400" },
            { label: "§ 5 — Transport", invs: transportInvs, color: "text-emerald-400" },
            { label: "§ 6 — Chain Layer", invs: chainInvs,    color: "text-primary" },
          ].map(section => (
            <div key={section.label} className="mb-10">
              <div className={`text-[10px] font-mono uppercase tracking-widest mb-4 ${section.color}`}>
                {section.label}
              </div>
              <div className="space-y-3">
                {section.invs.map(inv => (
                  <InventionCard key={inv.id} inv={inv} />
                ))}
              </div>
            </div>
          ))}

          {/* Integration with existing GP stack */}
          <div className="mb-12">
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">
              § 7 — Integration with Existing GP Stack
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  product: "Verified Legal AI",
                  receipt: "SLAR-CR + SLNB-CR",
                  desc: "SLNB-CR seals every corpus document at ingestion. SLAR-CR produces the per-step inference transcript that backs every ABA + NIST + EU AI Act evidence bundle.",
                  href: "/",
                },
                {
                  product: "VeriGate™",
                  receipt: "SLCC-CR",
                  desc: "SLCC-CR extends VeriGate's chain-of-custody from media evidence to legal documents — every handoff from intake to attorney delivery is a VeriGate-compatible receipt.",
                  href: "/guardianposse-grid/verigate-pi-testbed",
                  external: true,
                },
                {
                  product: "GP^RTOS",
                  receipt: "SLRK-CR + SLSI-CR",
                  desc: "SLRK-CR and SLSI-CR are direct applications of the GP^RTOS PCM^RTOS governance wrapper to the legal inference domain — the same task-receipt model used for nuclear and satellite RTOS.",
                  href: "/guardianposse-grid/gp-rtos",
                  external: true,
                },
                {
                  product: "Sovereign Messenger",
                  receipt: "SLPQ-CR",
                  desc: "SLPQ-CR borrows the ML-KEM-768 + zero-knowledge relay architecture from Sovereign Messenger and applies it specifically to attorney-client privileged communication channels.",
                  href: "/sovereign-messenger-service",
                  external: true,
                },
                {
                  product: "Nucleus Codec SDK",
                  receipt: "SLNB-CR + SLVC-CR + SLCC-CR",
                  desc: "Three of the eight FAM-SLI inventions are direct codec-boundary applications. Every legal deployment that installs the Nucleus SDK gains SLNB, SLVC, and SLCC coverage automatically.",
                  href: "/guardianposse-grid/nucleus-codec",
                  external: true,
                },
                {
                  product: "Governance Coherence Score",
                  receipt: "SLISD-CR → GCS",
                  desc: "FAM-SLI adds a Legal/Kernel domain to the GCS lattice. The SLISD-CR root contributes to the epoch binding, raising N_active and strengthening the cross-domain forgery cost.",
                  href: "/guardianposse-grid/governance-coherence",
                  external: true,
                },
              ].map(p => (
                <a
                  key={p.product}
                  href={p.href}
                  target={p.external ? "_blank" : undefined}
                  rel={p.external ? "noreferrer" : undefined}
                  className="block border border-border/60 rounded-xl p-4 bg-card hover:border-primary/40 transition-colors group"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="font-mono text-sm font-bold text-foreground">{p.product}</div>
                    {p.external && <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/50 group-hover:text-primary transition-colors shrink-0 mt-0.5" />}
                  </div>
                  <div className="font-mono text-[10px] text-primary mb-2 tracking-wider">{p.receipt}</div>
                  <p className="text-[12px] text-muted-foreground leading-relaxed">{p.desc}</p>
                </a>
              ))}
            </div>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-12">
            {[
              { label: "Inventions",        val: "8",           unit: "FAM-SLI" },
              { label: "GP Numbers",        val: "#1280–#1287", unit: "filed 2026-07-27" },
              { label: "Stack Layers",      val: "4",           unit: "data · kernel · transport · chain" },
              { label: "Prior Art Gaps",    val: "4",           unit: "closed" },
            ].map(s => (
              <div key={s.label} className="border border-border/60 rounded-xl p-4 text-center">
                <div className="text-xl font-mono font-black text-primary mb-1">{s.val}</div>
                <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-widest">{s.unit}</div>
                <div className="text-[9px] font-mono text-muted-foreground mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>

          {/* CTA */}
          <div className="border border-primary/40 bg-primary/5 rounded-xl p-6 mb-8">
            <div className="font-serif text-lg font-bold mb-2">Deploy the Secure Law Infrastructure</div>
            <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
              FAM-SLI ships as an integrated layer alongside the Verified Legal AI platform and the
              Nucleus SDK. A standard deployment activates all eight receipt layers in a single
              installation. Air-gap and offline configurations are supported — the codec and RTOS
              kernel have no cloud dependency.
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href="mailto:kojie@guardianposse.com"
                className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors"
              >
                Request Deployment Brief →
              </a>
              <a
                href="/guardianposse-grid/gp-rtos"
                className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors"
              >
                GP^RTOS →
              </a>
              <a
                href="/guardianposse-grid/nucleus-codec"
                className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors"
              >
                Nucleus Codec →
              </a>
            </div>
          </div>

          {/* Attestation */}
          <div className="border-t border-border/40 pt-6 text-[11px] font-mono text-muted-foreground space-y-1">
            <div>Guardian Posse, LLC · GP-INV-SLI-001 Rev A · Filed 2026-07-27</div>
            <div>8 inventions (SLNB-CR, SLRK-CR, SLVC-CR, SLSI-CR, SLAR-CR, SLPQ-CR, SLCC-CR, SLISD-CR) — GP-#1280 through GP-#1287.</div>
            <div>Stage: submitted (filed pro se non-provisional utility). Patent Pending status requires USPTO filing receipt — not yet in hand. Nothing in this document constitutes a guarantee of patent issuance or legal advice.</div>
            <div>Every claim above is backed by a live, production-tested implementation in the Verified Legal AI artifact and the GP^RTOS / Nucleus SDK codebase.</div>
          </div>

        </div>
      </main>

      <Footer />
    </div>
  );
}
