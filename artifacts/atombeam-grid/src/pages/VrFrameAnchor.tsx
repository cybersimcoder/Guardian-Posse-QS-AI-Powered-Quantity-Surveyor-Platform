/**
 * /vr-frame-anchor
 * VR Frame Anchor (VFA) — Can We Hook Into V/R Yet?
 * GP-#285 · PCM-CLXXII
 *
 * Extended with three new inventions:
 * GP-#305 ROCR (Render Overlay Chain Receipt)  · PCM-CXCII
 * GP-#306 GAR  (Gaze Attestation Receipt)       · PCM-CXCIII
 * GP-#307 SFR  (Stale Frame Receipt)            · PCM-CXCIV
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  Eye, Video, ShieldCheck, Layers, AlertTriangle,
  ArrowRight, CheckCircle2, XCircle, ChevronDown, ChevronUp, Cpu,
  Target, Clock, Radio
} from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

const READINESS = [
  {
    layer: "WSV SRR receipt readable by render node",
    status: "ready",
    detail: "The Swarm Reconvergence Receipt is standard CRTA JSON. Any compute node that receives it can verify it. The render node is just another downstream consumer of the SRR.",
    action: "Deploy — no new invention required.",
  },
  {
    layer: "Nucleus decompression at render node",
    status: "ready",
    detail: "Guardian Posse Nucleus codec operates as a library. The render node decompresses the drone video before feeding it to the VR render pipeline. Decompressed frames are byte-identical to anchor frames in the SRR.",
    action: "Deploy — Nucleus decoder is platform-agnostic.",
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
    layer: "Overlay layer chain receipt (ROCR)",
    status: "invention",
    detail: "The VR render pipeline overlays threat circles, AI-generated target annotations, range rings, and friend-foe indicators as a separate render pass on top of the video frames. These overlays are completely unanchored in the current chain. If an overlay incorrectly designates a civilian vehicle as hostile and the operator acts on it, nothing in the current chain proves what the overlay showed.",
    action: "GP-#305 preparing — new invention required to close the overlay gap.",
  },
  {
    layer: "Operator gaze attestation (GAR)",
    status: "invention",
    detail: "VFA proves what appeared in the headset frame buffer. It does not prove where the operator's gaze was within that frame. HoloLens 2 and Apple Vision Pro both have hardware eye tracking. Under LOAC review, 'the operator saw the civilian vehicle' and 'the operator's gaze was on the military convoy for 4.2 seconds' are legally different facts.",
    action: "GP-#306 preparing — eye-tracking data bound into the VFA chain at decision time.",
  },
  {
    layer: "Stale feed declaration (SFR)",
    status: "invention",
    detail: "When the SRR feed is interrupted (drone enters OSS, relay dropout), the render node continues showing the last known verified frame. The operator may not know they are looking at old footage. There is no current mechanism to declare: 'the operator was shown unverified content beginning at timestamp T.'",
    action: "GP-#307 preparing — special VFA receipt class issued when the verified feed goes stale.",
  },
  {
    layer: "Operator testimony receipt (what the operator SAW)",
    status: "invention",
    detail: "If the operator takes an action in the VR environment (flags a target, files a report, initiates a sequence), the receipt binds: the VFA frame hash at decision time + ROCR overlay snapshot + GAR gaze vector + operator identity + action taken + timestamp.",
    action: "GP-#286 (OTR) — logical follow-on, now strengthened by ROCR+GAR.",
  },
  {
    layer: "Headset verified-view indicator",
    status: "ui",
    detail: "A persistent indicator in the operator's headset view showing the VFA chain status — green (all input frames anchored to verified drone feeds), amber (some frames interpolated — normal), orange (SFR — stale feed, operator warned), red (SRR verification failed). UI concept, not a patent item.",
    action: "Design work — dependent on VFA + SFR deployment.",
  },
];

const CHAIN_STEPS = [
  { id: "drone",   label: "Drone capture",     sub: "VeriGate CRTA-E frame chain",           anchored: true,  inv: "GP-#01/#02/#28" },
  { id: "wsv",     label: "WSV transit",        sub: "HCR handoff + OSS offline + SRR merge", anchored: true,  inv: "GP-#282/283/284" },
  { id: "render",  label: "Render node",        sub: "Nucleus decode → VR render pipeline",              anchored: false, inv: "GP-#285 ← VFA" },
  { id: "overlay", label: "Overlay layer",      sub: "AI annotations, threat circles, IFF",   anchored: false, inv: "GP-#305 ← ROCR" },
  { id: "headset", label: "VR headset display", sub: "Operator view — 90fps",                 anchored: false, inv: "GP-#306 ← GAR" },
  { id: "action",  label: "Operator decision",  sub: "ROE / target / report / initiation",    anchored: false, inv: "GP-#286 OTR" },
];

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
    type: "STALE",
    rate: "Variable (SFR-declared)",
    badge: "text-orange-400 border-orange-500/40",
    desc: "SRR feed interrupted — drone in OSS or relay dropout. Render node showing last known verified frame. Operator warned via headset indicator (SFR, GP-#307). Duration since last verified frame is declared in the SFR.",
    legal: "Not admissible as current-state evidence. Admissible as 'last known verified state + declared gap' — the gap itself is on record.",
  },
  {
    type: "UNVERIFIED",
    rate: "0fps (failure mode)",
    badge: "text-red-400 border-red-500/40",
    desc: "SRR verification failed — the render node cannot confirm its input matches the drone chain. This should not occur in a correctly deployed system. When it does, the headset indicator goes red and the VFA chain flags the gap.",
    legal: "Not admissible under PEP. Operator is warned in headset.",
  },
];

const OVERLAY_TYPES = [
  { type: "AI target annotation", source: "On-board AI model (model ID + version hash bound in ROCR)", risk: "Model version matters — an updated model on the same feed can classify the same object differently. The ROCR binds the exact model version active at decision time.", rocr_field: "model_id, model_version_hash, confidence_score, object_class, bounding_box" },
  { type: "Friend-foe indicator", source: "IFF transponder, ADS-B, AIS query (external sensor — query timestamp + response bound in ROCR)", risk: "IFF can be spoofed. ADS-B is unencrypted. The ROCR binds the query timestamp — review authority can determine if the IFF response was current at decision time.", rocr_field: "iff_query_time, iff_response_code, iff_source (ADS-B / AIS / Mode-S), signal_age_ms" },
  { type: "Range/bearing overlay", source: "GPS + laser rangefinder (sensor reading + accuracy estimate bound in ROCR)", risk: "GPS accuracy degrades in urban canyons and under jamming. The ROCR binds the GPS accuracy estimate at the time the range overlay was drawn.", rocr_field: "target_coords, range_m, bearing_deg, gps_accuracy_m, gps_signal_age_ms" },
  { type: "Manual tactical designation", source: "Operator or C2 input (operator ID + timestamp bound in ROCR)", risk: "Manual designations are human decisions, not sensor data. The ROCR binds who drew the designation and when — enabling post-hoc attribution.", rocr_field: "designator_operator_id, designation_timestamp, designation_type (target / caution / friendly)" },
  { type: "Alerts and warnings", source: "System-generated (rule engine + trigger condition bound in ROCR)", risk: "Alert rules can change between software versions. The ROCR binds the rule engine version and the specific trigger condition that fired the alert visible at decision time.", rocr_field: "alert_type, rule_engine_version, trigger_condition_hash, alert_timestamp" },
];

const USE_CASES = [
  {
    program: "DoD IVAS (Integrated Visual Augmentation System)",
    platform: "HoloLens 2 — Army Ground Forces",
    today: "IVAS displays drone and sensor feeds with overlays in the operator's headset. No cryptographic proof of what the operator saw — raw video or overlay — at any moment. AI-generated tactical annotations are displayed without provenance.",
    wsv_vfa: "VFA + ROCR + GAR provides a complete evidentiary record: verified video frames (VFA), exactly which overlays were visible and what generated them (ROCR), and where the operator's gaze was within the scene (GAR). After-action review can reconstruct the operator's exact perceptual state at any decision moment.",
  },
  {
    program: "CBP Air and Marine Operations",
    platform: "Predator B / SkyGuardian operators with ISR ground control",
    today: "Drone footage is displayed on ground control screens. Chain of custody ends at the ground station. Court challenges target the display as a potential tampering point. Operator testimony is reconstructed from memory.",
    wsv_vfa: "VFA closes the ground station display gap. ROCR proves which range/bearing overlays and IFF indicators were visible when the operator made a call. GAR proves the operator was looking at the target, not somewhere else in the scene.",
  },
  {
    program: "Special Operations Command — Manned-Unmanned Teaming",
    platform: "Multi-domain ISR with human-machine decision handoffs",
    today: "Operators make engagement or maneuver decisions based on AI-annotated drone feeds. AI model provenance is not tracked in the chain. When decisions are reviewed under LOAC, there is no proof of what the operator saw or what the AI said at the moment of decision.",
    wsv_vfa: "VFA + ROCR binds the AI model version, confidence score, and object classification visible at decision time. LOAC review can distinguish: 'operator acted on 94% AI confidence hostile classification from model v2.3.1' vs. 'operator acted on 61% confidence from model v1.8.0'. These are different evidentiary facts.",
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
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            VR FRAME ANCHOR · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/wsv-continuity"              className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">WSV →</Link>
            <Link href="/precision-evidence-protocol" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">PEP →</Link>
            <Link href="/operator-testimony-receipt"  className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">OTR →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: DoD IVAS / CBP Air & Marine / SOCOM MUM-T · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">VR Frame Anchor</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Can We Hook Into V/R Yet? — Extending the Drone Video Chain of Custody Through the Render Node, Overlay Layer, and Operator Gaze Into the Legal Record
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-VFA-001</span><span>REV: B</span><span>ISSUED: 2026</span>
            <span className="text-emerald-400 font-bold">FOUNDATION — BUILT</span>
            <span className="text-amber-400 font-bold">GP-#285 VFA · GP-#286 OTR — PREPARING</span>
            <span className="text-amber-400 font-bold">GP-#305 ROCR · GP-#306 GAR · GP-#307 SFR — PREPARING</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">Direct answer — Rev B update</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              <span className="text-foreground font-bold">Almost — and now we see three additional gaps.</span> The WSV foundation is ready and the VR Frame Anchor (GP-#285) closes the render-node gap. But the render pipeline has three more unwitnessed layers: the <span className="text-primary">overlay layer</span> (AI annotations, threat circles, IFF indicators — nothing in the current chain proves what the operator saw overlaid on the video), the <span className="text-primary">operator gaze</span> (VFA proves the frame buffer — GAR proves where the operator was actually looking within it), and the <span className="text-primary">stale feed</span> (when the SRR goes dark, the render node shows old footage without declaring it — SFR fixes this). Three new inventions: ROCR, GAR, SFR.
            </p>
          </div>
        </div>

        {/* Chain topology */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The Full Chain — Where Each Gap Is</div>
          <div className="flex items-stretch gap-0 flex-wrap mb-4">
            {CHAIN_STEPS.map((s, i) => (
              <div key={s.id} className="flex items-stretch min-w-0 flex-1" style={{ minWidth: "100px" }}>
                <div className={`flex-1 border rounded p-3 ${s.anchored ? "border-emerald-500/40 bg-emerald-500/5" : "border-red-500/50 bg-red-500/5"}`}>
                  <div className={`text-[8px] font-mono uppercase tracking-widest mb-1 ${s.anchored ? "text-emerald-400" : "text-red-400"}`}>
                    {s.anchored ? "✓ anchored" : "✗ gap"}
                  </div>
                  <div className="text-[9px] font-mono font-bold text-foreground mb-1">{s.label}</div>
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
            The chain is proven from drone capture through WSV (GP-#282/283/284). Four unanchored segments remain: render node (VFA, GP-#285), overlay layer (ROCR, GP-#305), operator gaze (GAR, GP-#306), and operator decision (OTR, GP-#286). SFR (GP-#307) adds a fifth receipt class for stale-feed periods.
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
                  className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-primary/5 transition-colors"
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
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§3 — VFA: The Render CRTA (GP-#285 · PCM-CLXXII)</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The VR Frame Anchor is the render CRTA. It operates identically to the body cam VeriGate frame chain — except it runs at the render node, and its input is the SRR rather than raw video.
          </p>
          <div className="space-y-2 mb-6">
            {VFA_CONSTRUCTION.map((s, i) => (
              <div key={i} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <span className="text-[9px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i+1}.</span>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{s}</p>
              </div>
            ))}
          </div>
          <div className="border border-amber-500/40 rounded overflow-hidden">
            <div className="px-4 py-3 border-b border-border/60 bg-amber-500/5">
              <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-1">Four frame types — honest scope</div>
              <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
                VR headsets render at 90fps. Drone video is 30fps. Only 1 in 3 VR frames is a direct drone original. SFR (GP-#307) adds a fourth frame type: STALE — when the verified feed has gone dark.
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

        {/* NEW: ROCR — The Overlay Problem */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Target className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§4 — ROCR: The Overlay Problem (GP-#305 · PCM-CXCII)</div>
            <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded shrink-0">new invention</span>
          </div>

          <div className="border border-red-500/40 bg-red-500/5 rounded p-4 mb-5">
            <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-2">The unanchored overlay gap</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              The VR render pipeline does not just display raw drone video. It composites a separate overlay render pass on top of the video: AI-generated threat classifications with confidence scores, range rings with distance and bearing, IFF/friend-foe indicators sourced from ADS-B or AIS queries, manual tactical designations drawn by operators or C2, and system-generated alerts. These overlays run in a completely separate render pass from the video frames. VFA hashes the final composite frame — but it cannot distinguish which overlay elements contributed to what the operator saw, what generated them, or whether they were accurate at the moment of decision. The Render Overlay Chain Receipt (ROCR) anchors the overlay layer into the chain.
            </p>
          </div>

          <div className="text-[9px] font-mono font-bold text-foreground mb-3">ROCR construction (GP-#305)</div>
          <div className="space-y-2 mb-5">
            {[
              { step: "Overlay manifest capture", detail: "At each VR frame, the render node captures the overlay manifest: the complete set of overlay elements visible in that frame — type, position (bounding box or coordinates), source, and source metadata." },
              { step: "Per-element source binding", detail: "Each overlay element is bound to its generating source: AI model (model ID + version hash), sensor query (query timestamp + response code), operator input (operator ID + timestamp), or rule engine (engine version + trigger condition hash). The source binding is per element, not per frame — a frame can contain overlay elements from multiple sources simultaneously." },
              { step: "Confidence and accuracy metadata", detail: "AI-generated overlays carry their confidence score at the time of rendering. IFF overlays carry the signal age in milliseconds — how old the IFF response was when the indicator was drawn. GPS-derived range overlays carry the accuracy estimate and GPS signal age. All of these are bound in the ROCR." },
              { step: "ROCR receipt issuance", detail: "The render node issues a ROCR for each VFA frame, binding: the VFA frame hash, the overlay manifest hash, and the per-element source bindings. The ROCR is signed by the same render node hardware key as the VFA receipt. A ROCR chain head links receipts across the render session — identical structure to the VFA chain." },
              { step: "Legal isolation of overlay-influenced decisions", detail: "When an operator makes a decision (OTR, GP-#286), the OTR binds both the VFA frame hash and the ROCR overlay manifest at that moment. The review authority can determine: which AI model classified the target, what confidence score was displayed, how old the IFF response was, and whether the overlay information was accurate enough to support the decision." },
            ].map((s, i) => (
              <div key={s.step} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <span className="text-[9px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i+1}.</span>
                <div>
                  <span className="text-[10px] font-mono font-bold text-foreground">{s.step}: </span>
                  <span className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.detail}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="text-[9px] font-mono font-bold text-foreground mb-2">Overlay types and their ROCR fields</div>
          <div className="space-y-1.5">
            {OVERLAY_TYPES.map(o => (
              <div key={o.type} className="border border-border/60 rounded overflow-hidden">
                <div className="grid grid-cols-3 divide-x divide-border/40">
                  <div className="p-3">
                    <div className="text-[9px] font-mono font-bold text-primary mb-1">{o.type}</div>
                    <div className="text-[8px] font-mono text-muted-foreground leading-relaxed">{o.source}</div>
                  </div>
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-1">Legal risk without ROCR</div>
                    <p className="text-[8px] font-mono text-muted-foreground leading-relaxed">{o.risk}</p>
                  </div>
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400 mb-1">ROCR fields</div>
                    <p className="text-[8px] font-mono text-muted-foreground leading-relaxed font-bold">{o.rocr_field}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* NEW: GAR — Gaze Attestation */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Eye className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§5 — GAR: Where Was the Operator Actually Looking? (GP-#306 · PCM-CXCIII)</div>
            <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded shrink-0">new invention</span>
          </div>

          <div className="border border-sky-500/40 bg-sky-500/5 rounded p-4 mb-5">
            <div className="text-[8px] font-mono uppercase tracking-widest text-sky-400 mb-2">The gaze gap</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              VFA proves what appeared in the headset frame buffer — the full 90fps scene rendered by the compute node. It does not prove where the operator's gaze was within that scene. HoloLens 2 and Apple Vision Pro both have hardware eye tracking available to authorized applications. Under LOAC review, "the operator saw the civilian vehicle" and "the operator's gaze was on the military convoy for 4.2 seconds, crossing the civilian vehicle for 0.1 seconds at 23° off-axis" are legally different facts. The Gaze Attestation Receipt (GAR) binds hardware eye-tracking data to the VFA chain at decision time.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-5">
            {[
              { label: "GAR fields", items: ["gaze_x, gaze_y: normalized viewport coordinates (0–1) of gaze intersection point", "gaze_confidence: eye-tracking hardware confidence (0–1)", "fixation_duration_ms: continuous fixation on same ±2° region", "saccade_flag: boolean — gaze was in motion at this timestamp", "blink_flag: boolean — eye closed (excluded from fixation calculation)", "vfa_frame_hash: the VFA frame the operator was viewing"] },
              { label: "GAR decision snapshot", items: ["Issued at the moment of each operator action (concurrent with OTR)", "Binds the 5-second gaze history before the decision: gaze track, fixation durations, total dwell time on each overlay element", "Enables LOAC review to determine: 'operator fixated on the ROCR-bound AI hostile annotation for 3.8 seconds before acting'", "Gaze track is captured at 60Hz — the full 300-frame history before decision is bundled"] },
            ].map(c => (
              <div key={c.label} className="border border-border/60 rounded p-4">
                <div className="text-[9px] font-mono font-bold text-foreground mb-2">{c.label}</div>
                <ul className="space-y-1">
                  {c.items.map((it, i) => (
                    <li key={i} className="text-[9px] font-mono text-muted-foreground leading-relaxed flex gap-2">
                      <span className="text-primary/40 shrink-0">·</span>
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="border border-amber-500/40 bg-amber-500/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">Honest scope — GAR does not reconstruct intent</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              The GAR proves where the operator's gaze was and for how long — it does not interpret intent. An operator who glanced at a civilian vehicle for 0.1 seconds is not thereby proven to have acted on that observation. The GAR is evidence of gaze, not cognition. Its contribution is that the review authority has an objective gaze record rather than reconstruction from memory. Eye-tracking accuracy on HoloLens 2 and Vision Pro is ≈0.5° visual angle under controlled conditions — accuracy degrades with fatigue and movement. The GAR bounds the hardware-reported confidence per sample.
            </p>
          </div>
        </div>

        {/* NEW: SFR — Stale Frame Problem */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Clock className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§6 — SFR: The Stale Feed Problem (GP-#307 · PCM-CXCIV)</div>
            <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded shrink-0">new invention</span>
          </div>

          <div className="border border-orange-500/40 bg-orange-500/5 rounded p-4 mb-5">
            <div className="text-[8px] font-mono uppercase tracking-widest text-orange-400 mb-2">The stale feed gap</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              When the SRR feed is interrupted — drone enters OSS, satellite relay drops, relay vessel exits range — the render node does not go dark. It continues displaying the last known verified frame, freezing the scene for the operator. The operator may not know their view is static. How long has the feed been stale? What happened during that gap? Under the current VFA construction, stale periods are invisible in the chain — the VFA receipts continue issuing for the last-known-verified frame with no indication of how old it is. The Stale Frame Receipt (SFR) closes this gap with an explicit, timestamped declaration that the operator is being shown unverified content.
            </p>
          </div>

          <div className="space-y-2 mb-5">
            {[
              { step: "SRR staleness detection", detail: "The render node monitors SRR freshness continuously. If no new verified SRR arrives within the staleness threshold (configurable; default 2 seconds for satellite relay, 500ms for direct link), the render node enters STALE mode." },
              { step: "SFR issuance", detail: "At the moment of SRR timeout, the render node issues a Stale Frame Receipt: the VFA frame hash of the last verified frame, the timestamp of the last valid SRR, the staleness duration counter (updated every second), and the reason code (SRR_TIMEOUT / RELAY_DROPOUT / OSS_ENTRY / SATELLITE_GAP). The SFR is signed by the render node hardware key and published to the collection node immediately." },
              { step: "Headset operator notification", detail: "The headset indicator switches from green (verified) to orange (STALE) at the moment of SFR issuance. A text overlay shows the staleness duration: 'FEED STALE — 00:12 since last verification'. The operator can continue their mission with this notification visible — no data is suppressed." },
              { step: "Stale period chain entries", detail: "VFA receipts during a stale period are tagged STALE with the staleness duration embedded. Each STALE-tagged VFA receipt references the SFR that opened the stale period. When the SRR is restored, the render node issues an SFR-RESTORE receipt binding: the resumed SRR chain head, the total stale duration, and the VFA frame at resumption. The stale gap is a declared, bounded, signed period in the chain." },
              { step: "Operator decision during stale period", detail: "If an operator makes a decision (OTR) during a stale period, the OTR binds: the STALE VFA frame hash, the SFR receipt (establishing staleness duration), and the GAR gaze data (what the operator was looking at in the frozen frame). The review authority can determine: 'this decision was made on footage that was N seconds old at the time of the decision.'" },
            ].map((s, i) => (
              <div key={s.step} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <span className="text-[9px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i+1}.</span>
                <div>
                  <span className="text-[10px] font-mono font-bold text-foreground">{s.step}: </span>
                  <span className="text-[9px] font-mono text-muted-foreground leading-relaxed">{s.detail}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="border border-border/60 rounded p-4">
              <div className="text-[9px] font-mono font-bold text-foreground mb-2">SFR vs. OSS — what's different</div>
              <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">The OSS (GP-#283) is the drone's intentional local chain during a communications blackout — the drone knows it's dark and maintains its own chain. The SFR is the render node's declaration that it has lost contact with the drone — the drone may still be running and chaining, but the relay between drone and render node is broken. The SFR is the viewer-side gap; the OSS is the source-side gap.</p>
            </div>
            <div className="border border-border/60 rounded p-4">
              <div className="text-[9px] font-mono font-bold text-foreground mb-2">Prior art delta</div>
              <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">Video surveillance systems display "no signal" when feeds drop. The SFR goes further: it is a cryptographically signed, timestamped, chain-bound declaration of the staleness period with a staleness duration counter and a reason code — admissible in the chain as a declared gap, not a surveillance system's indicator light.</p>
            </div>
          </div>
        </div>

        {/* OTR follow-on */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§7 — OTR: The Complete Decision Receipt (GP-#286 · OTR)</div>
          <div className="border border-sky-500/40 bg-sky-500/5 rounded p-5">
            <div className="flex items-start gap-4">
              <Eye className="w-8 h-8 text-sky-400 shrink-0 mt-1" />
              <div>
                <div className="text-[11px] font-mono font-bold text-foreground mb-2">OTR — strengthened by ROCR + GAR</div>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-4">
                  In Rev A, the OTR bound: VFA frame hash + operator identity + action + timestamp. In Rev B, with ROCR and GAR available, the OTR additionally binds: the ROCR overlay manifest at decision time (what AI annotation, IFF indicator, and alert was visible), the GAR 5-second gaze history (what the operator was actually focused on), and the SFR status (whether the operator was on a stale feed). The LOAC review board now has a complete perceptual record, not just a decision timestamp.
                </p>
                <div className="space-y-2">
                  {[
                    { label: "OTR binds (Rev B)", value: "VFA frame hash + ROCR overlay manifest + GAR 5s gaze history + SFR status + operator identity + action + decision timestamp" },
                    { label: "OTR enables", value: "complete reconstruction of the operator's perceptual state at the moment of decision — what they saw, what was overlaid, where they were looking, and whether the feed was current" },
                    { label: "LOAC/ROE review", value: "distinguish: 'operator acted on 94% AI hostile classification, gaze confirmed 3.8s fixation on target, feed was current' from 'operator acted on stale feed, N/A confidence, 0.1s gaze'" },
                  ].map(r => (
                    <div key={r.label} className="flex items-start gap-3">
                      <span className="text-[8px] font-mono font-bold text-sky-400 shrink-0 w-36">{r.label}</span>
                      <span className="text-[9px] font-mono text-muted-foreground leading-relaxed">{r.value}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 text-[8px] font-mono uppercase tracking-widest border border-sky-500/50 text-sky-400 px-2 py-1 rounded inline-block">GP-#286 OTR — preparing</div>
              </div>
            </div>
          </div>
        </div>

        {/* Government use cases */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§8 — Government Use Cases</div>
          <div className="space-y-1.5">
            {USE_CASES.map((u, i) => (
              <div key={u.program} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenCase(openCase === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors"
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
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">VFA + ROCR + GAR answer</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{u.wsv_vfa}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Complete chain */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§9 — The Complete Chain — All Inventions in Place</div>
          <div className="space-y-0.5">
            {[
              { n:"01", label:"Drone capture",         inv:"VeriGate CRTA-E · GP-#01/#02/#28",       status:"built",      note:"Per-frame pHash + SHA-256 + GOP Merkle at capture" },
              { n:"02", label:"WSV handoff (HCR)",      inv:"Handoff CRTA · GP-#282",                status:"preparing",  note:"Dual-signed relay transition at sector boundary" },
              { n:"03", label:"WSV gap (OSS)",          inv:"Offline Swarm Segment · GP-#283",       status:"preparing",  note:"Air-gapped local chain during transit" },
              { n:"04", label:"WSV merge (SRR)",        inv:"Swarm Reconvergence Receipt · GP-#284", status:"preparing",  note:"N-chain Merkle merge at collection node" },
              { n:"05", label:"Render node (VFA)",      inv:"VR Frame Anchor · GP-#285",             status:"preparing",  note:"Render CRTA: SRR input → VR frame output, ORIGINAL/INTERPOLATED/STALE tagged" },
              { n:"06", label:"Overlay layer (ROCR)",   inv:"Render Overlay Chain Receipt · GP-#305",status:"preparing",  note:"AI annotations, IFF, range, manual designation — per-element source + confidence" },
              { n:"07", label:"Stale feed (SFR)",       inv:"Stale Frame Receipt · GP-#307",         status:"preparing",  note:"Signed declaration of stale period — duration + reason code + headset warning" },
              { n:"08", label:"Operator gaze (GAR)",    inv:"Gaze Attestation Receipt · GP-#306",    status:"preparing",  note:"60Hz eye-tracking bound to VFA frame at decision time — 5s gaze history" },
              { n:"09", label:"Operator decision (OTR)",inv:"Operator Testimony Receipt · GP-#286",  status:"preparing",  note:"VFA + ROCR + GAR + operator identity + action + timestamp — full perceptual record" },
              { n:"10", label:"Legal admissibility",    inv:"Precision Evidence Protocol · GP-PEP-001",status:"built",    note:"All evidentiary challenges answered — auto-triggered at SRR reconvergence" },
            ].map((r, i, arr) => (
              <div key={r.n} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[8px] font-mono font-bold shrink-0 ${r.status === "built" ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"}`}>{r.n}</div>
                  {i < arr.length - 1 && <div className="w-px flex-1 bg-border/40 my-0.5" />}
                </div>
                <div className={`flex-1 border rounded p-3 mb-0.5 ${r.status === "built" ? "border-emerald-500/40" : "border-amber-500/40"}`}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono font-bold text-foreground">{r.label}</span>
                    <span className="text-[8px] font-mono text-muted-foreground">{r.inv}</span>
                    <span className={`text-[7px] font-mono uppercase tracking-widest border rounded px-1.5 py-0.5 ${r.status === "built" ? "border-emerald-500/40 text-emerald-400" : "border-amber-500/40 text-amber-400"}`}>{r.status}</span>
                  </div>
                  <p className="text-[9px] font-mono text-muted-foreground mt-0.5">{r.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">Five inventions close the gap from drone wing to LOAC review board.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            VFA + ROCR + GAR + SFR run as software agents at the render node — no new headset hardware required beyond the eye-tracking capability already present in HoloLens 2 and Vision Pro. OTR is issued by the headset client at each operator decision event. Deployment scope for an IVAS-compatible integration is assessed per program. Five patent applications, one integration scope.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request IVAS Integration Scope
            </a>
            <Link href="/wsv-continuity"             className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">WSV Protocol →</Link>
            <Link href="/operator-testimony-receipt" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">OTR →</Link>
            <Link href="/precision-evidence-protocol" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-VFA-001 Rev B · 2026</div>
          <div>GP-#285 (VFA), GP-#286 (OTR), GP-#305 (ROCR), GP-#306 (GAR), GP-#307 (SFR): preparing stage — not yet filed. "IVAS" and "HoloLens 2" are programs/products of the United States Army and Microsoft respectively — no affiliation implied; use cases are described in publicly available program documentation. Eye-tracking accuracy figures (±0.5° visual angle) sourced from published hardware specifications; actual performance varies with fatigue, lighting, and calibration. GAR does not interpret operator intent — it records gaze position only.</div>
          <div>Frame type taxonomy (ORIGINAL / INTERPOLATED / STALE / UNVERIFIED) is part of the VFA construction and is an explicit design choice to prevent overclaiming. Any VR chain-of-custody system that does not make this distinction is implicitly claiming all interpolated and stale frames are cryptographically proven — an inaccurate claim.</div>
        </div>
      </div>
    </div>
  );
}
