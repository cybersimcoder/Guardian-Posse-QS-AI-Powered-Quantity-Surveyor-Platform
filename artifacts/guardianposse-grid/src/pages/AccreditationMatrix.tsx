/**
 * AccreditationMatrix.tsx — Regulatory × RTOS accreditation evidence map
 *
 * Standalone page at /accreditation. Shows:
 *   1. Regulatory × RTOS/platform matrix (click cell for evidence + gaps)
 *   2. Customer SDK integration interface (BYO codebook + BYO CRTA)
 *   3. INTEGRITY-178C harness scaffold summary
 *
 * Data lives in src/data/regulatoryRtosMatrix.ts — all honesty constraints
 * are embedded there.
 */
import React, { useState } from "react";
import { Link } from "wouter";
import { ShieldCheck, FileCode, Cpu, ChevronDown, ChevronRight, X } from "lucide-react";
import {
  REGULATIONS,
  PLATFORMS,
  MATRIX,
  STAGE_META,
  DOMAIN_COLOR,
  type Stage,
  type MatrixCell,
  type RegulationSpec,
  type PlatformSpec,
} from "@/data/regulatoryRtosMatrix";

// ── Cell detail panel ────────────────────────────────────────────────────────

function CellBadge({ stage }: { stage: Stage }) {
  const m = STAGE_META[stage];
  return (
    <span
      className={`inline-block text-xs font-mono uppercase tracking-widest px-1.5 py-0.5 rounded border ${m.color} ${m.bg} ${m.border}`}
    >
      {m.label}
    </span>
  );
}

interface FocusedCell {
  reg: RegulationSpec;
  platform: PlatformSpec;
  cell: MatrixCell;
}

function CellDetail({ focused, onClose }: { focused: FocusedCell; onClose: () => void }) {
  const m = STAGE_META[focused.cell.stage];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-card border border-border rounded-xl max-w-xl w-full p-6 shadow-2xl relative">
        <button onClick={onClose} className="absolute top-4 right-4 text-muted-foreground hover:text-foreground">
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2 mb-1">
          <span className={`text-xs font-mono uppercase tracking-widest ${DOMAIN_COLOR[focused.reg.domain]}`}>
            {focused.reg.domain}
          </span>
          <span className="text-muted-foreground/75">·</span>
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
            {focused.platform.name}
          </span>
        </div>
        <h3 className="font-bold text-lg mb-0.5">{focused.reg.shortName}</h3>
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">{focused.reg.fullName}</p>
        <div className="mb-4">
          <CellBadge stage={focused.cell.stage} />
        </div>
        <div className="space-y-3 text-sm">
          <div>
            <div className={`text-xs font-mono uppercase tracking-widest mb-1 ${m.color}`}>
              Regulation requires
            </div>
            <p className="text-muted-foreground leading-relaxed text-xs">{focused.reg.requirement}</p>
          </div>
          <div>
            <div className={`text-xs font-mono uppercase tracking-widest mb-1 ${m.color}`}>
              Evidence in hand
            </div>
            <p className="text-foreground/93 leading-relaxed text-xs">{focused.cell.evidence}</p>
          </div>
          {focused.cell.gap && (
            <div>
              <div className="text-xs font-mono uppercase tracking-widest mb-1 text-amber-400">
                Gap to close
              </div>
              <p className="text-amber-300/80 leading-relaxed text-xs">{focused.cell.gap}</p>
            </div>
          )}
          <div className="pt-2 border-t border-border">
            <div className="text-xs font-mono uppercase tracking-widest mb-1 text-muted-foreground">
              Platform cert basis (vendor-reported)
            </div>
            <p className="text-muted-foreground/88 leading-relaxed text-xs">{focused.platform.certBasis}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Platform summary cards ───────────────────────────────────────────────────

function PlatformCard({ p }: { p: PlatformSpec }) {
  const m = STAGE_META[p.posture];
  return (
    <div className={`border rounded-lg p-3 ${m.border} ${m.bg}`}>
      <div className="flex items-start justify-between gap-2 mb-1">
        <span className="font-medium text-sm">{p.name}</span>
        <CellBadge stage={p.posture} />
      </div>
      <div className="text-xs text-muted-foreground mb-1">{p.vendor}</div>
      <div className="text-xs text-muted-foreground/88 leading-snug">{p.postureNote}</div>
    </div>
  );
}

// ── SDK interface code display ───────────────────────────────────────────────

function SdkCodeBlock() {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        onClick={() => setExpanded((e) => !e)}
        className="w-full px-4 py-3 bg-muted/30 flex items-center justify-between text-left hover:bg-muted/40 transition-colors"
      >
        <div className="flex items-center gap-2">
          <FileCode className="w-4 h-4 text-primary" />
          <span className="text-sm font-mono font-medium">
            <span className="text-primary">@workspace/verigate-sdk-kit</span>
            {" "}— Customer BYO-codebook + BYO-CRTA interface
          </span>
        </div>
        {expanded ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
      </button>

      {expanded && (
        <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto bg-background text-foreground/90">
          <code>{`// Customer with existing HSM-backed CRTA — VeriGate does NOT overwrite it
import { verifyWithCustomerSdk } from "@workspace/verigate-sdk-kit";

const result = await verifyWithCustomerSdk(payload, {
  // 1. Register your codebook so the hard codebook.id check passes
  codebook: {
    id: "cust-nrp-ais",        // your provisioned codebook identifier
    versions: ["2.1.0"],       // accepted version(s) — pass array for rolling upgrade
  },

  // 2. Supply your existing CRTA — VeriGate calls yours, not its own HMAC
  crta: {
    providerName: "Customer HSM CRTA",   // shown in attestation receipts
    keyId: "hsm-key-2025-001",           // key used when stamping codewords

    verifyTag({ tag, bits, sequence, prevTag, codebookId, codebookVersion }) {
      // Call your own HSM / PKI / hardware-root-of-trust verification.
      // Return { passed, detail } — VeriGate records it alongside its checks.
      // Return null to defer to VeriGate's HMAC-SHA256 (if you configure a key).
      return hsmVerifyTag(tag, { bits, sequence, prevTag,
                                  codebookId, codebookVersion });
    },
  },

  // 3. Optional: your telemetry schema (adds to or replaces VeriGate defaults)
  additionalSchemas: {
    "cust.ais.position": {
      requiredFields: ["mmsi", "lat", "lon", "sogKts", "cogDeg", "ts"],
      fields: {
        mmsi:   { type: "string" },
        lat:    { type: "number", min: -90,  max: 90  },
        lon:    { type: "number", min: -180, max: 180 },
        sogKts: { type: "number", min: 0,   max: 60  },
        cogDeg: { type: "number", min: 0,   max: 360 },
        ts:     { type: "string" },
      },
    },
  },
});

// ── Reading the result ──────────────────────────────────────────────────────

// Standard VeriGate checks (schema, range, drift, corruption, codebook)
console.log(result.receipt.verdict);      // "verified" | "caveated" | "rejected"
console.log(result.receipt.confidence);   // VTS 0–100
console.log(result.receipt.checksRun);    // per-check evidence array

// Your CRTA result — separate, never overwritten
console.log(result.customerCrta?.passed);           // boolean
console.log(result.customerCrta?.detail);           // from your verifyTag()
console.log(result.customerCrta?.combinedVerdict);  // worst of VeriGate + yours

// Timing
console.log(result.timing.totalMicros);  // VeriGate hot-path latency`}</code>
        </pre>
      )}

      <div className="px-4 py-3 bg-muted/20 border-t border-border grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
        {[
          { label: "BYO codebook", note: "Any id/version registered; hard check passes" },
          { label: "BYO CRTA", note: "Your verifyTag() runs alongside VeriGate — not replaced" },
          { label: "Combined verdict", note: "Worst of VeriGate + customer; neither masks the other" },
        ].map((f) => (
          <div key={f.label} className="flex items-start gap-2">
            <ShieldCheck className="w-3 h-3 text-primary shrink-0 mt-0.5" />
            <div>
              <div className="text-primary">{f.label}</div>
              <div className="text-muted-foreground">{f.note}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Generic RTOS harness scaffold summary ───────────────────────────────────

interface ScaffoldChecklistItem {
  ok: boolean;
  label: string;
  note: string;
}

interface ScaffoldFile {
  f: string;
  note: string;
}

interface ScaffoldPanelSpec {
  rtosName: string;
  dir: string;
  checklist: ScaffoldChecklistItem[];
  files: ScaffoldFile[];
  posture: React.ReactNode;
  runCommand: string;
  runComment: string;
}

const INTEGRITY_SCAFFOLD: ScaffoldPanelSpec = {
  rtosName: "INTEGRITY-178C",
  dir: "native/integrity-178c-harness",
  checklist: [
    { ok: true,  label: "Harness layer compiles", note: "GCC + stub INTEGRITY headers (INTEGRITY_stub_MODE)" },
    { ok: true,  label: "Freestanding core unmodified", note: "abcodec + abgate compile -ffreestanding against INTEGRITY profile" },
    { ok: true,  label: "Activity execution model", note: "ab_codec_activity() entry point, WaitForAnyEvent, SetGHSNamedEvents — type-checked" },
    { ok: true,  label: "No dynamic allocation", note: "Static buffers sized via gp_pcm_frame_bound() at init; malloc/new absent" },
    { ok: false, label: "GHS MULTI toolchain build", note: "Requires GHS license — not available in dev environment" },
    { ok: false, label: "On-target execution", note: "Requires INTEGRITY-178C BSP + target hardware" },
    { ok: false, label: "DO-178C Level A tool qual.", note: "Formal program: MC/DC, compiler qual., DER, independent test" },
  ],
  files: [
    { f: "native/integrity-178c-harness/include/INTEGRITY_types.h", note: "Type stubs (Value, Error, Task, Object, …)" },
    { f: "native/integrity-178c-harness/include/INTEGRITY.h", note: "Kernel API stubs (RunningTask, WaitForAnyEvent, IOWrite, …)" },
    { f: "native/integrity-178c-harness/src/ab_integrity_harness.cpp", note: "Activity entry point + codec + gate exercise" },
    { f: "native/integrity-178c-harness/Makefile", note: "make structural (GCC) · make integrity (GHS)" },
    { f: "native/integrity-178c-harness/PORT_NOTES.md", note: "Evidence boundary — what this proves and what it does not" },
  ],
  posture: (
    <>
      <strong className="text-amber-300">Posture:</strong> INTEGRITY-178C is the{" "}
      <strong>target RTOS</strong> for DO-178C Level A maritime. The scaffold establishes
      the integration boundary. Closing remaining gaps requires a GHS toolchain license
      and a PMW 160-sponsored formal certification program.
    </>
  ),
  runCommand: "cd native/integrity-178c-harness && make structural",
  runComment: "# GCC + stubs — no GHS required",
};

const VXWORKS_SCAFFOLD: ScaffoldPanelSpec = {
  rtosName: "VxWorks 7",
  dir: "native/vxworks-harness",
  checklist: [
    { ok: true,  label: "Harness layer compiles", note: "GCC + stub vxWorks.h/taskLib/msgQLib headers" },
    { ok: true,  label: "Freestanding core unmodified", note: "abcodec + abgate compile -ffreestanding against VxWorks profile" },
    { ok: true,  label: "Task / msgQ execution model", note: "taskSpawn + msgQCreate/msgQSend — type-checked against real taskLib/msgQLib API" },
    { ok: true,  label: "No dynamic allocation", note: "Static buffers sized via abcodec::frameBound() at init; malloc/new absent" },
    { ok: true,  label: "Round-trip on drone telemetry frames", note: "3/3 encode → msgQ → decode cycles bit-identical (stub mode)" },
    { ok: false, label: "Wind River wr-cc build", note: "Requires a licensed VxWorks Source Build (VSB) — not available in dev environment" },
    { ok: false, label: "On-target execution", note: "Requires VxWorks 7 BSP + target hardware" },
    { ok: false, label: "DO-178C Level B tool qual. / IEC 61508 SIL 3 assessment", note: "Formal program: certified toolchain, independent assessor" },
  ],
  files: [
    { f: "native/vxworks-harness/include/vxWorks_types.h", note: "Type stubs (STATUS, TASK_ID, MSG_Q_ID, FUNCPTR, …)" },
    { f: "native/vxworks-harness/include/vxWorks.h", note: "Kernel API stubs (taskSpawn, msgQCreate, msgQSend, msgQReceive, …)" },
    { f: "native/vxworks-harness/src/ab_vxworks_harness.cpp", note: "Task entry point + codec + gate exercise" },
    { f: "native/vxworks-harness/Makefile", note: "make structural (GCC) · make freestanding · make run" },
    { f: "native/vxworks-harness/PORT_NOTES.md", note: "Evidence boundary — what this proves and what it does not" },
  ],
  posture: (
    <>
      <strong className="text-amber-300">Posture:</strong> VxWorks 7 is a{" "}
      <strong>primary commercial target</strong> for drones/IACS/DoD RMF paths. The scaffold
      establishes the integration boundary one level up from the existing DKM/RTP wr-cc
      build templates, which still fail loudly without a licensed <code className="bg-muted/40 px-1 rounded">WIND_BASE</code>.
      Closing remaining gaps requires a Wind River Workbench license and target hardware.
    </>
  ),
  runCommand: "cd native/vxworks-harness && make structural && make run",
  runComment: "# GCC + stubs — no Wind River toolchain required",
};

const QNX_SCAFFOLD: ScaffoldPanelSpec = {
  rtosName: "QNX Neutrino",
  dir: "native/qnx-harness",
  checklist: [
    { ok: true,  label: "Harness layer compiles", note: "GCC + stub neutrino.h message-passing headers" },
    { ok: true,  label: "Freestanding core unmodified", note: "abcodec + abgate compile -ffreestanding against QNX profile" },
    { ok: true,  label: "Message-passing execution model", note: "ChannelCreate/MsgSend/MsgReceive/MsgReply — type-checked against real Neutrino API" },
    { ok: true,  label: "No dynamic allocation", note: "Static buffers sized via abcodec::frameBound() at init; malloc/new absent" },
    { ok: true,  label: "Round-trip on industrial telemetry frames", note: "3/3 encode → MsgSend → decode cycles bit-identical (stub mode, simulated loopback IPC)" },
    { ok: false, label: "QNX SDP qcc build", note: "Requires a licensed QNX Software Development Platform — not available in dev environment" },
    { ok: false, label: "Real zero-copy IPC transport", note: "Stub simulates one loopback call/reply pair, not the kernel's actual transport" },
    { ok: false, label: "On-target execution / app-layer certification evidence", note: "Requires target hardware + formal assessment program" },
  ],
  files: [
    { f: "native/qnx-harness/include/neutrino_types.h", note: "Type stubs (chid_t, coid_t, _msg_info, …)" },
    { f: "native/qnx-harness/include/neutrino.h", note: "IPC API stubs (ChannelCreate, ConnectAttach, MsgSend, MsgReceive, MsgReply)" },
    { f: "native/qnx-harness/src/ab_qnx_harness.cpp", note: "Channel loop entry point + codec + gate exercise" },
    { f: "native/qnx-harness/Makefile", note: "make structural (GCC) · make freestanding · make run" },
    { f: "native/qnx-harness/PORT_NOTES.md", note: "Evidence boundary — what this proves and what it does not" },
  ],
  posture: (
    <>
      <strong className="text-amber-300">Posture:</strong> QNX Neutrino moves from a{" "}
      <strong>feasibility-stage entry with zero code</strong> to a build-host structural
      precondition — the same evidence class INTEGRITY-178C and VxWorks already hold. It
      remains one full toolchain tier behind VxWorks, which additionally has real (if
      unbuildable-here) wr-cc DKM/RTP templates. Closing remaining gaps requires a QNX SDP
      license and target hardware.
    </>
  ),
  runCommand: "cd native/qnx-harness && make structural && make run",
  runComment: "# GCC + stubs — no QNX SDP required",
};

function RtosScaffoldPanel({ spec }: { spec: ScaffoldPanelSpec }) {
  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <div className="px-4 py-3 bg-muted/30 flex items-center gap-2 border-b border-border">
        <Cpu className="w-4 h-4 text-amber-300" />
        <span className="text-sm font-mono font-medium">
          <span className="text-amber-300">{spec.rtosName}</span> harness scaffold — structural compile check
        </span>
      </div>
      <div className="grid md:grid-cols-2 gap-0 divide-y md:divide-y-0 md:divide-x divide-border">
        <div className="p-4 space-y-3">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
            What the scaffold establishes
          </div>
          {spec.checklist.map((item) => (
            <div key={item.label} className="flex items-start gap-2 text-xs">
              <span className={`font-mono mt-0.5 shrink-0 ${item.ok ? "text-primary" : "text-muted-foreground/80"}`}>
                {item.ok ? "✓" : "✗"}
              </span>
              <div>
                <span className={item.ok ? "text-foreground" : "text-muted-foreground/85"}>{item.label}</span>
                <div className="text-xs text-muted-foreground/85">{item.note}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="p-4">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
            Scaffold files
          </div>
          <div className="space-y-1 font-mono text-xs">
            {spec.files.map((item) => (
              <div key={item.f} className="flex flex-col border-b border-border/30 pb-1 mb-1">
                <span className="text-primary/80 break-all">{item.f}</span>
                <span className="text-muted-foreground/85">{item.note}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 pt-3 border-t border-border/30">
            <div className="text-xs text-muted-foreground/88 leading-snug">
              {spec.posture}
            </div>
          </div>
        </div>
      </div>
      <div className="px-4 py-2 bg-muted/20 border-t border-border">
        <code className="text-xs font-mono text-muted-foreground">
          {spec.runCommand}{" "}
          <span className="text-primary ml-2">{spec.runComment}</span>
        </code>
      </div>
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────

export default function AccreditationMatrix() {
  const [focused, setFocused] = useState<FocusedCell | null>(null);
  const [expandedReg, setExpandedReg] = useState<string | null>(null);

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      {/* header */}
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <span className="font-mono font-bold text-base tracking-widest uppercase text-primary">
              accreditation
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground overflow-x-auto">
            <Link href="/maritime" className="hover:text-foreground transition-colors whitespace-nowrap">Maritime</Link>
            <Link href="/cmmc" className="hover:text-foreground transition-colors whitespace-nowrap">Readiness Map</Link>
            <Link href="/rtos" className="hover:text-foreground transition-colors whitespace-nowrap">RTOS Gate</Link>
            <Link href="/verigate-pi-testbed" className="hover:text-foreground transition-colors whitespace-nowrap">VeriGate Spec</Link>
            <Link href="/" className="hover:text-foreground transition-colors whitespace-nowrap">← Guardian Posse™</Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-8 max-w-screen-xl space-y-10">
        {/* hero */}
        <div className="border border-border rounded-xl p-6 md:p-10 bg-card/30 relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top-left,hsl(187,100%,42%,0.05),transparent_60%)] pointer-events-none" />
          <div className="relative z-10">
            <div className="text-xs font-mono uppercase tracking-[0.3em] text-primary mb-2">
              Guardian Posse Nucleus × Guardian Posse PCM^RTOS · Accreditation Evidence
            </div>
            <h1 className="text-3xl md:text-4xl font-bold mb-3 leading-tight">
              Regulatory × RTOS{" "}
              <span className="text-primary">accreditation map.</span>
            </h1>
            <p className="text-sm text-muted-foreground max-w-3xl mb-6 leading-relaxed">
              Maps maritime, defense, safety, and cyber regulations to each RTOS / platform with
              honest evidence status for every cell. Click any cell to see what Guardian Posse has in
              hand, what gaps remain, and what a formal certification program would need to close them.
              The VeriGate gate and CRTA chain appear in multiple regulation evidence chains.
            </p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(STAGE_META).map(([stage, m]) => (
                <span
                  key={stage}
                  className={`text-xs font-mono px-2 py-1 rounded border ${m.color} ${m.bg} ${m.border}`}
                >
                  {m.label}
                </span>
              ))}
              <span className="text-xs font-mono text-muted-foreground/85 px-2 py-1">
                — click any cell for evidence + gaps
              </span>
            </div>
          </div>
        </div>

        {/* platform summary strip */}
        <div>
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-1">
            Platform Posture
          </div>
          <h2 className="text-xl font-bold mb-4">RTOS / OS — Guardian Posse Evidence Status</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {PLATFORMS.map((p) => (
              <PlatformCard key={p.id} p={p} />
            ))}
          </div>
        </div>

        {/* matrix */}
        <div>
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-1">
            Accreditation Evidence Matrix
          </div>
          <h2 className="text-xl font-bold mb-2">Regulation × Platform — click for detail</h2>
          <p className="text-xs text-muted-foreground mb-4">
            Vendor certification claims are vendor-reported and not independently verified by Guardian Posse.
            "Evidenced" = Guardian Posse has actual build or test evidence in this repository.
          </p>

          {/* domain filter legend */}
          <div className="flex flex-wrap gap-3 mb-4">
            {(["maritime","defense","safety","cyber","management"] as const).map((d) => (
              <span key={d} className={`text-xs font-mono uppercase tracking-wide ${DOMAIN_COLOR[d]}`}>
                ● {d}
              </span>
            ))}
          </div>

          <div className="overflow-x-auto border border-border rounded-lg">
            <table className="w-full min-w-[700px] text-xs font-mono border-collapse">
              <thead>
                <tr className="bg-muted/30">
                  <th className="text-left px-4 py-2.5 border-b border-r border-border text-muted-foreground uppercase tracking-widest text-xs w-44">
                    Regulation
                  </th>
                  {PLATFORMS.map((p) => (
                    <th key={p.id} className="text-center px-3 py-2.5 border-b border-r border-border text-xs uppercase tracking-widest last:border-r-0">
                      <div className="text-foreground/93">{p.name}</div>
                      <div className="text-muted-foreground/85 text-xs font-normal normal-case">{p.vendor.split(" ")[0]}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {REGULATIONS.map((reg, ri) => {
                  const isExpanded = expandedReg === reg.id;
                  return (
                    <React.Fragment key={reg.id}>
                      <tr
                        className={`border-b border-border/60 cursor-pointer hover:bg-muted/20 transition-colors ${ri % 2 === 0 ? "bg-background" : "bg-muted/5"}`}
                        onClick={() => setExpandedReg(isExpanded ? null : reg.id)}
                      >
                        <td className="px-4 py-2.5 border-r border-border/60 min-w-44">
                          <div className="flex items-center gap-1.5">
                            {isExpanded
                              ? <ChevronDown className="w-3 h-3 text-primary shrink-0" />
                              : <ChevronRight className="w-3 h-3 text-muted-foreground/80 shrink-0" />
                            }
                            <div>
                              <div className="font-medium text-foreground/90">{reg.shortName}</div>
                              <div className={`text-xs uppercase ${DOMAIN_COLOR[reg.domain]}`}>{reg.domain}</div>
                            </div>
                          </div>
                        </td>
                        {PLATFORMS.map((p) => {
                          const cell = MATRIX[reg.id]?.[p.id];
                          if (!cell) return (
                            <td key={p.id} className="text-center px-3 py-2.5 border-r border-border/40 last:border-r-0">
                              <span className="text-muted-foreground/70">—</span>
                            </td>
                          );
                          const m = STAGE_META[cell.stage];
                          return (
                            <td key={p.id} className="text-center px-3 py-2.5 border-r border-border/40 last:border-r-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setFocused({ reg, platform: p, cell });
                                }}
                                className={`px-2 py-0.5 rounded border text-xs uppercase tracking-wide transition-all hover:opacity-100 opacity-90 ${m.color} ${m.bg} ${m.border} hover:scale-105`}
                              >
                                {m.label}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                      {isExpanded && (
                        <tr className="border-b border-border bg-muted/10">
                          <td colSpan={PLATFORMS.length + 1} className="px-6 py-3">
                            <div className="text-xs text-muted-foreground leading-relaxed">
                              <span className="text-foreground/90 font-medium">{reg.fullName}</span>
                              <span className="mx-2 text-muted-foreground/75">—</span>
                              {reg.requirement}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* customer SDK */}
        <div>
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-1">
            Customer Integration
          </div>
          <h2 className="text-xl font-bold mb-2">BYO Codebook + BYO CRTA</h2>
          <p className="text-xs text-muted-foreground mb-4 leading-relaxed max-w-3xl">
            When a customer hands us their provisioned Nucleus codebook and SDK, the VeriGate gate
            registers their codebook ID (so the hard <code className="bg-muted/40 px-1 rounded">codebook.id</code> check
            passes) and calls their CRTA <code className="bg-muted/40 px-1 rounded">verifyTag()</code> alongside — not
            instead of — its own checks. The combined verdict is the worst of both; neither masks the other's failures.
          </p>
          <SdkCodeBlock />
        </div>

        {/* INTEGRITY scaffold */}
        <div>
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-1">
            DO-178C Level A Path
          </div>
          <h2 className="text-xl font-bold mb-2">INTEGRITY-178C Harness Scaffold</h2>
          <p className="text-xs text-muted-foreground mb-4 leading-relaxed max-w-3xl">
            The integration boundary for the DO-178C Level A maritime path. The freestanding codec
            core compiles unchanged — the scaffold shows it running inside an INTEGRITY{" "}
            <code className="bg-muted/40 px-1 rounded">Activity</code> with the correct task/event model.
            Structural compile check runs in CI without the GHS toolchain.
          </p>
          <RtosScaffoldPanel spec={INTEGRITY_SCAFFOLD} />
        </div>

        {/* VxWorks scaffold */}
        <div>
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-1">
            DO-178C Level B / IEC 61508 SIL 3 Path
          </div>
          <h2 className="text-xl font-bold mb-2">VxWorks 7 Harness Scaffold</h2>
          <p className="text-xs text-muted-foreground mb-4 leading-relaxed max-w-3xl">
            The integration boundary for the primary commercial avionics/industrial target. The
            freestanding codec core compiles unchanged — the scaffold shows it running inside a
            VxWorks <code className="bg-muted/40 px-1 rounded">task</code> +{" "}
            <code className="bg-muted/40 px-1 rounded">msgQ</code> model on drone telemetry frames.
            Sits alongside the existing (still-honest, still-unbuildable-here) wr-cc DKM/RTP templates.
          </p>
          <RtosScaffoldPanel spec={VXWORKS_SCAFFOLD} />
        </div>

        {/* QNX scaffold */}
        <div>
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-1">
            IEC 61508 SIL 3 / IACS ICS Path
          </div>
          <h2 className="text-xl font-bold mb-2">QNX Neutrino Harness Scaffold</h2>
          <p className="text-xs text-muted-foreground mb-4 leading-relaxed max-w-3xl">
            The integration boundary for the primary commercial POSIX alternate. The freestanding
            codec core compiles unchanged — the scaffold shows it running inside a QNX{" "}
            <code className="bg-muted/40 px-1 rounded">Channel</code>/message-passing model on
            industrial telemetry frames. This is the first build scaffold QNX has ever had in this
            repo; the stub IPC transport is a simulated loopback, not QNX's real zero-copy transport.
          </p>
          <RtosScaffoldPanel spec={QNX_SCAFFOLD} />
        </div>

        {/* next steps CTA */}
        <div className="border border-primary/30 bg-primary/5 rounded-xl p-6 md:p-8 flex flex-col md:flex-row md:items-center gap-6">
          <ShieldCheck className="w-8 h-8 text-primary shrink-0" />
          <div className="flex-1">
            <div className="font-bold text-lg mb-1">
              Three gaps close with one sponsorship decision
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              GHS toolchain access → INTEGRITY-178C on-target build. PMW 160 / NIWC Atlantic
              NIEF lab route → real J-series capture data for the VeriGate gate.
              DO-178C Level A formal program → closes the certification gap for every safety
              regulation in the matrix above. The methodology, the scaffold, and the VeriGate
              gate are in place. Execution needs a formal program sponsor.
            </p>
          </div>
          <div className="flex flex-col gap-2 shrink-0">
            <Link
              href="/maritime"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground font-bold rounded text-xs uppercase tracking-wide hover:bg-primary/90 transition-all"
            >
              Maritime vertical
            </Link>
            <Link
              href="/cmmc"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-border rounded text-xs font-mono uppercase tracking-wide hover:border-primary/50 hover:text-primary transition-colors"
            >
              Compliance readiness
            </Link>
          </div>
        </div>

        <div className="text-xs font-mono text-muted-foreground/85 leading-relaxed pb-4 border-t border-border/30 pt-4">
          <strong className="text-muted-foreground/80">Honesty contract.</strong>{" "}
          "Evidenced" = Guardian Posse has build or test artefacts in this repository.
          "Partial" = evidence exists with documented gaps.
          "Target" = intended goal; no Guardian Posse evidence yet.
          "Gap" = not achievable with this platform or not in scope.
          Vendor certification claims are vendor-reported and not independently verified by Guardian Posse.
          Nothing in this matrix constitutes a certification, type approval, or accreditation decision.
        </div>
      </main>

      {focused && (
        <CellDetail focused={focused} onClose={() => setFocused(null)} />
      )}
    </div>
  );
}
