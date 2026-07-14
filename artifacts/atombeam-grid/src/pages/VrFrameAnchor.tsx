/**
 * /vr-frame-anchor
 * VR Frame Anchor (VFA) — Can We Hook Into V/R Yet?
 * GP-#285 · PCM-CLXXII
 *
 * Extends the WSV chain through the render node into the VR headset frame.
 * Answers: what did the operator actually SEE — and can we prove it?
 *
 * Foundation: WSV Continuity Protocol (GP-#282/283/284)
 * New invention: VFA — the render CRTA binding SRR input to VR output frame
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  Eye, Video, ShieldCheck, Layers, AlertTriangle,
  ArrowRight, CheckCircle2, XCircle, ChevronDown, ChevronUp, Cpu
} from "lucide-react";

/* ─── The readiness matrix ─────────────────────────────────────────────────── */
const READINESS = [
  {
    layer: "WSV SRR receipt readable by render node",
    status: "ready",
    detail: "The Swarm Reconvergence Receipt is standard CRTA JSON. Any compute node that receives it can verify it. The render node is just another downstream consumer of the SRR.",
    action: "Deploy — no new invention required.",
  },
  {
    layer: "NeurPac decompression at render node",
    status: "ready",
    detail: "AtomBeam NeurPac codec operates as a library. The render node decompresses the drone video before feeding it to the VR render pipeline. Decompressed frames are byte-identical to anchor frames in the SRR.",
    action: "Deploy — NeurPac decoder is platform-agnostic.",
  },
  {
    layer: "VR frame hash binding (render CRTA)",
    status: "invention",
    detail: "The render node must issue a per-frame receipt binding: input SRR chain heads + render parameters + output VR frame hash. This is the VR Frame Anchor (VFA). Without it, the render node is an unwitnessed transform — anything could happen between the SRR and the headset.",
    action: "GP-#285 preparing — one invention required before this step is anchored.",
  },
  {
    layer: "Original vs. interpolated frame distinction",
    status: "invention",
    detail: "Drone video runs at 30fps. VR headsets (HoloLens 2 / IVAS, Apple Vision Pro) render at 90fps. 2 of every 3 VR frames are synthetically interpolated. The VFA must clearly tag each VR frame as ORIGINAL (anchored to drone chain) or INTERPOLATED (render-engine output). Claiming all 90fps frames are 'proven' would be overclaiming.",
    action: "Included in GP-#285 construction — the honest scope boundary built in by design.",
  },
  {
    layer: "Operator testimony receipt (what the operator SAW)",
    status: "invention",
    detail: "If the operator takes an action in the VR environment (flags a target, files a report, initiates a sequence), the receipt binds: the VFA frame hash at decision time + operator identity + action taken + timestamp. This is the LOAC/ROE accountability chain — proving what the operator saw when they made the call.",
    action: "GP-#286 (OTR — Operator Testimony Receipt) — logical follow-on to VFA.",
  },
  {
    layer: "Headset verified-view indicator",
    status: "ui",
    detail: "A persistent indicator in the operator's headset view showing the VFA chain status — green (all input frames anchored to verified drone feeds), amber (some frames interpolated — normal), red (SRR verification failed — view may not be trustworthy). UI concept, not a patent item.",
    action: "Design work — dependent on VFA deployment.",
  },
];

/* ─── The render node gap ───────────────────────────────────────────────────── */
const CHAIN_STEPS = [
  { id: "drone",   label: "Drone capture",     sub: "VeriGate CRTA-E frame chain",           anchored: true,  inv: "GP-#01/#02/#28" },
  { id: "wsv",     label: "WSV transit",        sub: "HCR handoff + OSS offline + SRR merge", anchored: true,  inv: "GP-#282/283/284" },
  { id: "render",  label: "Render node",        sub: "NeurPac decode → VR render pipeline",   anchored: false, inv: "GP-#285 ← gap here" },
  { id: "headset", label: "VR headset display", sub: "Operator view — 90fps",                 anchored: false, inv: "GP-#285 closes this" },
  { id: "action",  label: "Operator decision",  sub: "ROE / target / report / initiation",    anchored: false, inv: "GP-#286 (OTR)" },
];

/* ─── The VFA invention ─────────────────────────────────────────────────────── */
const VFA_CONSTRUCTION = [
  "At the render node, each incoming SRR is verified against its published chain heads. The render node records the set of verified SRR chain heads that are active inputs to the current render session — this is the render session manifest.",
  "For each output VR frame, the render node issues a VFA receipt binding: the render session manifest hash, the frame's temporal position in the SRR coverage window, a frame-type tag (ORIGINAL if the frame is byte-derived from an anchor drone frame, INTERPOLATED if synthesized by the render engine), and a SHA-256 hash of the rendered frame buffer.",
  "The VFA receipt is HMAC-signed by the render node's hardware key. The render node is a registered VFA node — its public key is enrolled in the WSV infrastructure at deployment time.",
  "A VFA chain head is maintained across the render session, linking each VR frame's receipt to the prior one — identical structure to the drone's CRTA-E chain. The chain head is published to the collection node continuously.",
  "If the SRR verification fails at any point, the render node's VFA receipts switch to UNVERIFIED status — the operator's headset indicator changes. No frames are suppressed (the mission continues), but the chain flags the gap.",
];

const FRAME_TYPES = [
  {
    type: "ORIGINAL",
    rate: "30fps",
    badge: "text-emerald-400 border-emerald-500/40",
    desc: "Derived byte-for-byte from an anchor drone frame in the SRR chain. The VFA receipt hash matches the drone's CRTA-E frame hash. Cryptographically proven.",
    legal: "Admissible as proven evidence under PEP framework.",
  },
  {
    type: "INTERPOLATED",
    rate: "60 of 90fps",
    badge: "text-amber-400 border-amber-500/40",
    desc: "Synthesized by the render engine for smooth VR motion. Not present in the drone chain. The VFA tags these frames explicitly — claiming they are 'proven' would be false. They are render-engine output anchored to the surrounding ORIGINAL frames.",
    legal: "Admissible as 'render-interpolated context' with explicit tagging. Not the same legal weight as ORIGINAL frames.",
  },
  {
    type: "UNVERIFIED",
    rate: "0fps (failure mode)",
    badge: "text-red-400 border-red-500/40",
    desc: "SRR verification failed — the render node cannot confirm its input matches the drone chain. This should not occur in a correctly deployed system. When it does, the headset indicator goes red and the VFA chain flags the gap.",
    legal: "Not admissible under PEP. Operator is warned in headset.",
  },
];

/* ─── Government use cases ─────────────────────────────────────────────────── */
const USE_CASES = [
  {
    program: "DoD IVAS (Integrated Visual Augmentation System)",
    platform: "HoloLens 2 — Army Ground Forces",
    today: "IVAS currently displays drone and sensor feeds in the operator's headset. There is no cryptographic proof that what the operator sees is the actual drone feed rather than a tampered or synthetic rendering.",
    wsv_vfa: "VFA anchors every ORIGINAL frame in the IVAS display to the drone's WSV chain. After-action review can prove not just what the drone recorded but what the soldier saw in their headset at the moment of any decision.",
  },
  {
    program: "CBP Air and Marine Operations",
    platform: "Predator B / SkyGuardian operators with ISR ground control",
    today: "Drone footage is displayed on ground control screens. Chain of custody ends at the ground station. Court challenges target the ground station display as a potential tampering point.",
    wsv_vfa: "VFA closes the ground station display gap. The render CRTA proves the display showed exactly what the SRR proved arrived — a single receipt chain from drone wing to courtroom.",
  },
  {
    program: "Special Operations Command — Manned-Unmanned Teaming",
    platform: "Multi-domain ISR with human-machine decision handoffs",
    today: "Operators make engagement or maneuver decisions based on drone feeds. When those decisions are reviewed — legally, in AAR, or under LOAC — there is no proof of what the operator actually saw at the moment of decision.",
    wsv_vfa: "VFA + OTR (GP-#286) binds the operator's view at decision time to the verified drone chain. The LOAC/ROE accountability chain is cryptographic, not reconstructed from memory or logs.",
  },
];

function StatusBadge({ s }: { s: string }) {
  if (s === "ready")     return <span className="text-[7px] font-mono uppercase tracking-widest border border-emerald-500/40 text-emerald-400 px-1.5 py-0.5 rounded">ready now</span>;
  if (s === "invention") return <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded">new invention</span>;
  return <span className="text-[7px] font-mono uppercase tracking-widest border border-sky-500/40 text-sky-400 px-1.5 py-0.5 rounded">ui design</span>;
}

export default function VrFrameAnchor() {
  const [openCase, setOpenCase] = useState<number | null>(0);
  const [openStep, setOpenStep] = useState<number | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Nav */}
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            VR FRAME ANCHOR · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/wsv-continuity"           className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">WSV →</Link>
            <Link href="/precision-evidence-protocol" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">PEP →</Link>
            <Link href="/drone-swarm"              className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Drone Chain →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC × AtomBeam · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: DoD IVAS / CBP Air & Marine / SOCOM MUM-T · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">VR Frame Anchor</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Can We Hook Into V/R Yet? — Extending the Drone Video Chain of Custody Through the Render Node Into the Operator's Headset
          </p>
          <div className="flex flex-wrap gap-6 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-VFA-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-emerald-400 font-bold">FOUNDATION LAYERS — BUILT</span>
            <span className="text-amber-400 font-bold">GP-#285 VFA — PREPARING</span>
            <span className="text-sky-400 font-bold">GP-#286 OTR — LOGICAL FOLLOW-ON</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">Direct answer</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              <span className="text-foreground font-bold">Almost.</span> The WSV foundation is ready — the Swarm Reconvergence Receipt (SRR) is a standard CRTA JSON structure readable by any downstream node including a VR render node. What is missing is one new invention: the <span className="text-primary font-bold">VR Frame Anchor (VFA, GP-#285)</span> — the render CRTA that binds what arrived at the render node to what appeared in the headset. Without VFA, the render node is an unwitnessed transform. With it, the chain runs unbroken from drone wing to operator eyepiece.
            </p>
          </div>
        </div>

        {/* Chain topology — where the gap is */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The Chain Today — Where It Stops</div>
          <div className="flex items-stretch gap-0 flex-wrap mb-4">
            {CHAIN_STEPS.map((s, i) => (
              <div key={s.id} className="flex items-stretch min-w-0 flex-1" style={{ minWidth: "120px" }}>
                <div className={`flex-1 border rounded p-3 ${s.anchored ? "border-emerald-500/40 bg-emerald-500/5" : "border-red-500/30 bg-red-500/5"}`}>
                  <div className={`text-[8px] font-mono uppercase tracking-widest mb-1 ${s.anchored ? "text-emerald-400" : "text-red-400"}`}>
                    {s.anchored ? "✓ anchored" : "✗ unanchored"}
                  </div>
                  <div className="text-[10px] font-mono font-bold text-foreground mb-1">{s.label}</div>
                  <div className="text-[8px] font-mono text-muted-foreground leading-snug">{s.sub}</div>
                  <div className={`text-[7px] font-mono mt-1.5 ${s.anchored ? "text-emerald-400/70" : "text-amber-400/80"}`}>{s.inv}</div>
                </div>
                {i < CHAIN_STEPS.length - 1 && (
                  <div className="flex items-center px-1 shrink-0">
                    <ArrowRight className="w-3 h-3 text-muted-foreground" />
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
            The chain is proven from drone capture through the WSV swarm relay and reconvergence (GP-#282/283/284). At the render node, the chain currently ends. Everything from "render node → headset display → operator decision" is unwitnessed. VFA (GP-#285) closes the render-node gap. OTR (GP-#286) closes the operator-decision gap.
          </p>
        </div>

        {/* Readiness matrix */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — What's Ready and What Isn't — Exact Scope</div>
          <div className="space-y-2">
            {READINESS.map((r, i) => (
              <div key={r.layer} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenStep(openStep === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-primary/3 transition-colors"
                >
                  <StatusBadge s={r.status} />
                  <span className="text-[11px] font-mono font-bold text-foreground flex-1">{r.layer}</span>
                  {openStep === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openStep === i && (
                  <div className="px-4 pb-4 pt-1 space-y-2 border-t border-border/40">
                    <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{r.detail}</p>
                    <div className="border-l-2 border-primary/30 pl-3">
                      <p className="text-[9px] font-mono text-primary/80 leading-relaxed">{r.action}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* VFA invention */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§3 — The VFA Invention (GP-#285 · PCM-CLXXII)</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The VR Frame Anchor is the render CRTA. It operates identically to the body cam VeriGate frame chain — except it runs at the render node rather than the capture device, and its input is the SRR rather than raw video.
          </p>
          <div className="space-y-2 mb-6">
            {VFA_CONSTRUCTION.map((s, i) => (
              <div key={i} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <span className="text-[9px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i+1}.</span>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{s}</p>
              </div>
            ))}
          </div>

          {/* Frame types — honest scope */}
          <div className="border border-amber-500/20 rounded overflow-hidden">
            <div className="px-4 py-3 border-b border-border/60 bg-amber-500/5">
              <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-1">Honest scope — the 30fps → 90fps interpolation problem</div>
              <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
                VR headsets render at 90fps for motion smoothness. Drone video is 30fps. Only 1 in 3 VR frames is a direct drone original — the other 2 are synthesized by the render engine. The VFA is the only VR chain-of-custody protocol that explicitly distinguishes these three frame types. Anything that claims all 90fps frames are "proven" is overclaiming.
              </p>
            </div>
            <div className="divide-y divide-border/40">
              {FRAME_TYPES.map(f => (
                <div key={f.type} className="px-4 py-3 grid grid-cols-5 items-start gap-3">
                  <div>
                    <span className={`text-[9px] font-mono font-bold border rounded px-1.5 py-0.5 ${f.badge}`}>{f.type}</span>
                    <div className="text-[8px] font-mono text-muted-foreground mt-1">{f.rate}</div>
                  </div>
                  <p className="col-span-2 text-[9px] font-mono text-muted-foreground leading-relaxed">{f.desc}</p>
                  <p className="col-span-2 text-[9px] font-mono text-muted-foreground leading-relaxed italic">{f.legal}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Operator Testimony Receipt — the follow-on */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — The Operator Testimony Receipt (GP-#286 · OTR)</div>
          <div className="border border-sky-500/20 bg-sky-500/5 rounded p-5">
            <div className="flex items-start gap-4">
              <Eye className="w-8 h-8 text-sky-400 shrink-0 mt-1" />
              <div>
                <div className="text-[11px] font-mono font-bold text-foreground mb-2">The question VFA answers but doesn't fully close</div>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-4">
                  VFA proves what appeared in the headset frame by frame. But when an operator makes a decision — flags a target, authorizes an action, files a report — the accountability question is: <span className="text-foreground font-bold">what exactly did they see at the moment of that decision?</span> Under LOAC, ROE review, and legal proceedings, this is the question that matters. "I saw X" must be provable, not reconstructed.
                </p>
                <div className="space-y-2">
                  {[
                    { label: "OTR binds", value: "the VFA frame hash at decision time + operator identity (hardware-keyed headset ID) + action taken + decision timestamp" },
                    { label: "OTR proves", value: "the operator saw these specific verified frames (original or interpolated, both tagged) and made this specific decision at this specific time" },
                    { label: "OTR for LOAC review", value: "the after-action review board can replay exactly what the operator's headset showed — not a reconstruction, the actual anchored frame sequence" },
                    { label: "OTR for PEP", value: "if the operator's decision is challenged in legal proceedings, the OTR is the seventh layer of the Precision Evidence Protocol — proving not just what was recorded but what was seen" },
                  ].map(r => (
                    <div key={r.label} className="flex items-start gap-3">
                      <span className="text-[8px] font-mono font-bold text-sky-400 shrink-0 w-28">{r.label}</span>
                      <span className="text-[9px] font-mono text-muted-foreground leading-relaxed">{r.value}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 text-[8px] font-mono uppercase tracking-widest border border-sky-500/30 text-sky-400 px-2 py-1 rounded inline-block">GP-#286 OTR — logical follow-on to VFA — preparing</div>
              </div>
            </div>
          </div>
        </div>

        {/* Government use cases */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Government Use Cases</div>
          <div className="space-y-1.5">
            {USE_CASES.map((u, i) => (
              <div key={u.program} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenCase(openCase === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/3 transition-colors"
                >
                  <div>
                    <div className="text-[11px] font-mono font-bold text-foreground">{u.program}</div>
                    <div className="text-[8px] font-mono text-muted-foreground mt-0.5">{u.platform}</div>
                  </div>
                  {openCase === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openCase === i && (
                  <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-4 border-t border-border/40">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Gap today</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{u.today}</p>
                    </div>
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">WSV + VFA answer</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{u.wsv_vfa}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* The full chain — what it looks like complete */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§6 — The Complete Chain — All Inventions in Place</div>
          <div className="space-y-0.5">
            {[
              { n:"01", label:"Drone capture",       inv:"VeriGate CRTA-E · GP-#01/#02/#28",      status:"built",    note:"Per-frame pHash + SHA-256 + GOP Merkle at capture" },
              { n:"02", label:"WSV handoff (HCR)",    inv:"Handoff CRTA · GP-#282",               status:"preparing",note:"Dual-signed relay transition at sector boundary" },
              { n:"03", label:"WSV gap (OSS)",        inv:"Offline Swarm Segment · GP-#283",      status:"preparing",note:"Air-gapped local chain during east-to-west transit" },
              { n:"04", label:"WSV merge (SRR)",      inv:"Swarm Reconvergence Receipt · GP-#284",status:"preparing",note:"N-chain Merkle merge at collection node" },
              { n:"05", label:"Render node (VFA)",    inv:"VR Frame Anchor · GP-#285",            status:"preparing",note:"Render CRTA: SRR input → VR frame output, ORIGINAL/INTERPOLATED tagged" },
              { n:"06", label:"Operator decision (OTR)",inv:"Operator Testimony Receipt · GP-#286",status:"logical next",note:"VFA frame at decision time + operator identity + action + timestamp" },
              { n:"07", label:"Legal admissibility",  inv:"Precision Evidence Protocol · GP-PEP-001", status:"built", note:"All seven challenges answered — auto-triggered at SRR reconvergence" },
            ].map((r, i, arr) => (
              <div key={r.n} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[8px] font-mono font-bold shrink-0 ${r.status === "built" ? "bg-emerald-500/15 text-emerald-400" : r.status === "logical next" ? "bg-sky-500/15 text-sky-400" : "bg-amber-500/15 text-amber-400"}`}>{r.n}</div>
                  {i < arr.length - 1 && <div className="w-px flex-1 bg-border/40 my-0.5" />}
                </div>
                <div className={`flex-1 border rounded p-3 mb-0.5 ${r.status === "built" ? "border-emerald-500/20" : r.status === "logical next" ? "border-sky-500/20" : "border-amber-500/20"}`}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono font-bold text-foreground">{r.label}</span>
                    <span className="text-[8px] font-mono text-muted-foreground">{r.inv}</span>
                    <span className={`text-[7px] font-mono uppercase tracking-widest border rounded px-1.5 py-0.5 ${r.status === "built" ? "border-emerald-500/40 text-emerald-400" : r.status === "logical next" ? "border-sky-500/40 text-sky-400" : "border-amber-500/40 text-amber-400"}`}>{r.status}</span>
                  </div>
                  <p className="text-[9px] font-mono text-muted-foreground mt-0.5">{r.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The render node is the last unwitnessed link. VFA closes it.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            VFA does not require new hardware at the headset. It runs as a software agent at the render node — the same node that already handles NeurPac decompression and VR scene composition. Deployment scope for an IVAS-compatible render node integration is assessed per program. OTR (GP-#286) is the logical follow-on — one additional patent application on top of VFA.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:info@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request IVAS Integration Scope
            </a>
            <Link href="/wsv-continuity"             className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">WSV Protocol →</Link>
            <Link href="/precision-evidence-protocol" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PEP →</Link>
            <Link href="/verigate-law-enforcement"    className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VeriGate →</Link>
          </div>
        </div>

        {/* Attestation */}
        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC × AtomBeam · GP-VFA-001 Rev A · 2026</div>
          <div>GP-#285 (VFA) and GP-#286 (OTR): preparing stage — not yet filed. Foundation patents GP-#01/#02/#28 and NeurPac portfolio: submitted stage, not granted. "IVAS" is a program of record of the United States Army — no affiliation implied or claimed; use cases are described in publicly available program documentation.</div>
          <div>Frame type taxonomy (ORIGINAL / INTERPOLATED / UNVERIFIED) is part of the VFA construction and is an explicit design choice to prevent overclaiming. Any VR chain-of-custody system that does not make this distinction is implicitly claiming all interpolated frames are cryptographically proven — an inaccurate claim.</div>
        </div>
      </div>
    </div>
  );
}
