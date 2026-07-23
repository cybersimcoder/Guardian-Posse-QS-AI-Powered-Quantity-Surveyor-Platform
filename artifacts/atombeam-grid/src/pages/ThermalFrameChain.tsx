/**
 * /thermal-frame-chain
 * Thermal Frame Chain (TFC) — GP-#308 · PCM-CXCV
 *
 * Chain of custody for thermal/FLIR imagery.
 * The processing pipeline between raw sensor data and what the analyst sees
 * is completely unanchored today. TFC closes that gap.
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  Thermometer, Layers, ShieldCheck, AlertTriangle,
  ArrowRight, ChevronDown, ChevronUp, Eye, Target
} from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── Processing pipeline steps ─────────────────────────────────────────────── */
const PIPELINE = [
  {
    id: "sensor",
    label: "Raw sensor array",
    sub: "Uncooled microbolometer or cooled InSb / MCT detector",
    anchored: true,
    note: "Raw ADC counts — what the detector actually saw. Not yet a viewable image.",
    inv: "TFC input",
  },
  {
    id: "nuc",
    label: "Non-uniformity correction",
    sub: "NUC calibration table applied per-pixel",
    anchored: false,
    note: "NUC tables drift with temperature. A stale NUC table produces false hotspots. The correction applied at capture time must be bound in the receipt.",
    inv: "GP-#308 — NUC table hash",
  },
  {
    id: "emis",
    label: "Emissivity calibration",
    sub: "Material emissivity assumption applied to convert radiance → temperature",
    anchored: false,
    note: "Emissivity is assumed, not measured. A person in a mylar blanket has emissivity ~0.05 vs. bare skin ~0.98 — the same sensor reading gives completely different apparent temperatures. The emissivity assumption must be declared.",
    inv: "GP-#308 — emissivity profile hash",
  },
  {
    id: "agc",
    label: "Automatic gain control",
    sub: "Dynamic range compression mapping full-scene temperature range to display palette",
    anchored: false,
    note: "AGC compresses contrast. A scene with a hot engine and a cool person can display them at the same apparent intensity if AGC is aggressive. The AGC parameters at the moment of the frame must be bound — not the defaults, the actual values applied.",
    inv: "GP-#308 — AGC mode + window bounds",
  },
  {
    id: "palette",
    label: "False-color palette mapping",
    sub: "WhiteHot / BlackHot / Ironbow / Rainbow / Fusion — operator-selectable",
    anchored: false,
    note: "Palette choice is legal-facing. What reads as 'bright' in WhiteHot reads as 'dark' in BlackHot. A LOAC review that asserts 'the target was clearly visible' must declare which palette the operator had active. The TFC receipt binds the palette ID at the moment of each frame.",
    inv: "GP-#308 — palette ID + LUT hash",
  },
  {
    id: "fusion",
    label: "EO-IR fusion (optional)",
    sub: "Thermal + visible-light overlay composite",
    anchored: false,
    note: "When fusion is active, the image is a composite of two sensors. The thermal component and the EO component each need their own chain heads. The TFC binds both inputs and declares the fusion mode.",
    inv: "GP-#308 — EO chain head + IR chain head + fusion mode",
  },
  {
    id: "display",
    label: "Operator display / GCS screen",
    sub: "Final processed frame rendered to ground control or VFA headset",
    anchored: false,
    note: "The display is the last unanchored step. When VFA is also deployed, the TFC receipt feeds into the VFA chain — thermal frames become a parallel input to the VR render node, each with their own processing receipt.",
    inv: "TFC → VFA bridge",
  },
];

/* ─── The legal exposure table ─────────────────────────────────────────────── */
const LEGAL_GAPS = [
  {
    challenge: "Was the NUC table current?",
    today: "No record. NUC calibration events are logged in maintenance, not in per-frame imagery metadata.",
    tfc: "NUC table version hash bound in every TFC receipt. Review authority can verify the table was current, not stale by days or weeks.",
  },
  {
    challenge: "What emissivity was assumed for the target material?",
    today: "Platform default. No per-frame record. Emissivity assumptions are buried in sensor documentation, not in the chain of custody.",
    tfc: "Emissivity profile hash (or named profile identifier) bound in TFC receipt. Different materials (skin, clothing, vehicle paint, concrete) have different profiles — the one active at frame time is on record.",
  },
  {
    challenge: "Was AGC compressing the target's thermal signature?",
    today: "AGC mode is operator-configurable and not recorded per-frame. A scene with a hot background (burning vehicle) can AGC-compress a human figure to near-zero contrast — this is not visible in the delivered imagery.",
    tfc: "AGC mode (manual/auto), window bounds (T_min, T_max in Kelvin), and gain factor bound in TFC receipt per frame.",
  },
  {
    challenge: "Which palette was active — was the target 'bright'?",
    today: "The palette is not embedded in raw FLIR footage. Expert witnesses reconstruct palette choice from operator testimony — exactly the kind of reconstruction courts have excluded.",
    tfc: "Palette ID and LUT hash bound in TFC receipt. 'Bright' is an objective fact: the pixel value was N in a WhiteHot palette with this LUT — not a reconstruction.",
  },
  {
    challenge: "Was EO-IR fusion active? Which sensor was dominant?",
    today: "Fusion mode is not recorded. The delivered image is a composite — courts cannot determine which sensor provided the evidence.",
    tfc: "TFC binds fusion mode, blend weights, and the chain heads of both the EO and IR streams. The contribution of each sensor to each pixel range is on record.",
  },
  {
    challenge: "Is this a temperature map or a radiance map?",
    today: "Raw thermal imagery is radiance. Conversion to temperature requires emissivity + atmospheric correction. The delivered FLIR footage is often labeled 'temperature' without declaring the conversion assumptions.",
    tfc: "TFC declares the radiometric mode: RADIANCE (raw), APPARENT_TEMPERATURE (basic conversion), or CORRECTED_TEMPERATURE (full atmospheric model). The conversion parameters are hashed into the receipt.",
  },
];

/* ─── Platform applicability ──────────────────────────────────────────────────*/
const PLATFORMS = [
  {
    platform: "MQ-9 Reaper — AN/DAS-1 MTS-B",
    operator: "USAF / SOCOM / Allied Forces",
    sensor: "Multi-Spectral Targeting System B: FLIR + EO + LWIR + laser designator",
    gap: "MTS-B produces EO-IR fused imagery. No per-frame record of NUC table, AGC window, or fusion blend weight. Court challenges to Reaper FLIR evidence have targeted exactly these parameters.",
    tfc: "TFC bound at the MTS-B output stage — one receipt per frame binding all six pipeline parameters. When the imagery is used in legal proceedings, every processing parameter is on record.",
  },
  {
    platform: "RQ-4 Global Hawk — Enhanced Integrated Sensor Suite",
    operator: "USAF / NASA",
    sensor: "EISS: SYERS-2C (EO/IR) + AEHF SIGINT — wide-area persistent surveillance",
    gap: "Wide-area FLIR imagery is processed and assembled into mosaic tiles. The per-tile processing parameters are not anchored to the original frame receipts. A tile used in strike planning or law enforcement cannot trace its processing pipeline.",
    tfc: "TFC receipt chain per frame, carried through the mosaic assembly step. Each mosaic tile carries a TFC chain head linking it to the source frames and their processing receipts.",
  },
  {
    platform: "Small UAS (RQ-7 Shadow, AeroVironment Puma, RQ-11 Raven)",
    operator: "Army / Marines / SOF",
    sensor: "Uncooled LWIR microbolometer — DRS Technologies, FLIR Lepton, or similar",
    gap: "Small UAS thermal imagers use uncooled sensors with aggressive NUC cycles. The NUC table changes every 30–120 seconds in flight as the sensor temperature drifts. Per-frame NUC version is never recorded. A frame captured during a NUC cycle in progress can have column-striping artifacts — without the TFC, there is no way to determine if an artifact was present during the frame.",
    tfc: "NUC cycle state (STABLE / IN_PROGRESS / PENDING) bound per frame. Frames captured during NUC cycles are flagged — not suppressed, but declared. NUC table hash bound to prove which calibration was active.",
  },
  {
    platform: "CBP / USCG Maritime Patrol Aircraft — FLIR Star SAFIRE",
    operator: "Department of Homeland Security / USCG",
    sensor: "Star SAFIRE HD: cooled 640×512 MWIR — maritime surveillance",
    gap: "Maritime FLIR imagery is used in smuggling, human trafficking, and illegal fishing prosecutions. The defense bar has challenged FLIR evidence on emissivity grounds — a person partially submerged in seawater has a different emissivity signature than a person in a rigid-hull inflatable. The current chain cannot prove which emissivity profile was active.",
    tfc: "TFC receipt binds the emissivity profile active at each frame. Maritime emissivity profiles (seawater, fiberglass hull, rubber, skin) are declared per frame. Defense emissivity challenges are answered by the receipt, not reconstructed from expert testimony.",
  },
];

/* ─── TFC construction ────────────────────────────────────────────────────── */
const TFC_CONSTRUCTION = [
  "At the sensor output, each frame is tagged with the raw ADC frame timestamp and a frame counter. This is the TFC root — the unprocessed anchor against which all subsequent processing steps are bound.",
  "At each processing stage (NUC → emissivity → AGC → palette → fusion), the processing node issues a TFC stage receipt binding: the input frame hash, the processing parameters applied (NUC table hash, emissivity profile, AGC window bounds, palette LUT hash, fusion blend weights), and the output frame hash. The stage receipt is signed by the processing node's hardware key.",
  "The TFC stage receipts form a processing chain — each stage's output hash is the next stage's input. Any modification of the imagery at any processing stage will break the chain at that point. The broken stage is detectable without the original raw data.",
  "A TFC chain head is published at the display stage — the final processed frame hash linked to its full processing chain. This is the receipt that feeds downstream into the VFA chain (for VR headset display) or the collection node (for ground station display).",
  "When EO-IR fusion is active, both the EO chain head (from VeriGate CRTA-E) and the IR chain head (from TFC) are bound together in the fusion receipt. The resulting composite frame carries receipts from both sensor lineages.",
  "The full TFC receipt chain is compact — six stage receipts per frame, each ~400 bytes. At 30fps, the full chain for a 10-minute mission is ~4.3 MB of receipt data alongside the raw imagery. The receipts are stored with the imagery at the collection node.",
];

function PipelineBadge({ anchored }: { anchored: boolean }) {
  return anchored
    ? <span className="text-[7px] font-mono uppercase tracking-widest border border-emerald-500/40 text-emerald-400 px-1.5 py-0.5 rounded">raw anchor</span>
    : <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded">unanchored</span>;
}

export default function ThermalFrameChain() {
  const [openGap, setOpenGap] = useState<number | null>(0);
  const [openPlat, setOpenPlat] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            THERMAL FRAME CHAIN · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/vr-frame-anchor"             className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VFA →</Link>
            <Link href="/precision-evidence-protocol" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">PEP →</Link>
            <Link href="/acoustic-sensor-receipt"     className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">ASR →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: USAF ISR / SOCOM / CBP Air & Marine / USCG · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Thermal Frame Chain</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            The Thermal Imagery Processing Pipeline Has No Chain of Custody — Six Processing Steps Between Raw Sensor and Operator Display, None of Them Anchored
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-TFC-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#308 TFC · PCM-CXCV — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BUILDS ON: VFA (GP-#285) · CRTA-E (GP-#01/#02)</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The core problem</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              Visible-light drone video has the VeriGate CRTA-E chain — from sensor to courtroom, every frame is anchored. Thermal/FLIR imagery has no equivalent. Between the raw microbolometer output and the image displayed to an operator or analyst, there are six processing transforms — non-uniformity correction, emissivity calibration, AGC, false-color palette mapping, radiometric mode selection, and EO-IR fusion — each of which can materially alter how a target appears, and <span className="text-foreground font-bold">none of which is recorded in the current chain of custody.</span> The Thermal Frame Chain (TFC, GP-#308) binds each processing stage to a signed receipt, forming a processing chain that is anchored to the raw sensor output and readable by any downstream evidence review system.
            </p>
          </div>
        </div>

        {/* Processing pipeline */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The Processing Pipeline — Six Unanchored Steps</div>
          <div className="space-y-1.5">
            {PIPELINE.map((step, i) => (
              <div key={step.id} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[8px] font-mono font-bold shrink-0 ${step.anchored ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"}`}>{i + 1}</div>
                  {i < PIPELINE.length - 1 && <div className="w-px flex-1 bg-border/40 my-0.5" />}
                </div>
                <div className={`flex-1 border rounded p-3 mb-0.5 ${step.anchored ? "border-emerald-500/40" : "border-amber-500/40"}`}>
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="text-[10px] font-mono font-bold text-foreground">{step.label}</span>
                    <PipelineBadge anchored={step.anchored} />
                    <span className="text-[8px] font-mono text-primary/70">{step.inv}</span>
                  </div>
                  <div className="text-[8px] font-mono text-muted-foreground mb-1">{step.sub}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{step.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* TFC construction */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§2 — TFC Construction (GP-#308 · PCM-CXCV)</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The Thermal Frame Chain applies the CRTA chain model to the thermal processing pipeline rather than to the capture device. Each processing stage becomes a receipt-issuing node. The chain runs from raw ADC output to display frame — any break in the chain is detectable.
          </p>
          <div className="space-y-2">
            {TFC_CONSTRUCTION.map((step, i) => (
              <div key={i} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <span className="text-[9px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i + 1}.</span>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{step}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Legal exposure */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — Legal Exposure — Six Challenges Answered</div>
          <div className="space-y-1.5">
            {LEGAL_GAPS.map((g, i) => (
              <div key={g.challenge} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenGap(openGap === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors"
                >
                  <div className="text-[11px] font-mono font-bold text-foreground">{g.challenge}</div>
                  {openGap === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openGap === i && (
                  <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-4 border-t border-border/40">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Today — no record</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.today}</p>
                    </div>
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">TFC answer</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.tfc}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* The NUC problem callout */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — The NUC Problem — Uncooled Sensors and Small UAS</div>
          <div className="border border-amber-500/40 bg-amber-500/5 rounded p-5">
            <div className="flex items-start gap-4">
              <Thermometer className="w-8 h-8 text-amber-400 shrink-0 mt-1" />
              <div>
                <div className="text-[11px] font-mono font-bold text-foreground mb-2">The NUC cycle — the moment the sensor goes blind</div>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-4">
                  Uncooled microbolometer thermal sensors — used in RQ-11, Puma, RQ-7, and similar small UAS — require periodic non-uniformity correction (NUC) to compensate for pixel-to-pixel sensitivity drift as the sensor temperature changes. During a NUC cycle, the sensor briefly places a mechanical shutter in front of the focal plane array to establish a uniform reference temperature. The cycle takes approximately 0.5–2 seconds. During this window, the video output is either frozen (last-frame hold) or shows a uniform grey frame.
                </p>
                <div className="space-y-2">
                  {[
                    { label: "What current chains show", value: "Nothing. The NUC cycle is invisible in the chain of custody — the video delivery shows either a brief freeze or a grey frame, with no declaration of what caused it or how long it lasted." },
                    { label: "What TFC declares", value: "NUC_CYCLE_START and NUC_CYCLE_END receipts, with timestamps and NUC table version before and after. Frames during the cycle are tagged NUC_IN_PROGRESS — not suppressed, but declared. The new NUC table hash is bound in the first receipt after cycle completion." },
                    { label: "The legal consequence", value: "If an event of interest occurs during a NUC cycle, the chain proves the sensor was recalibrating — not that the footage was tampered. The 0.5–2 second gap is a declared, bounded, signed period. Without TFC, the same gap is unexplained." },
                  ].map(r => (
                    <div key={r.label} className="flex items-start gap-3">
                      <span className="text-[8px] font-mono font-bold text-amber-400 shrink-0 w-40">{r.label}</span>
                      <span className="text-[9px] font-mono text-muted-foreground leading-relaxed">{r.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Platform applicability */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Platform Applicability</div>
          <div className="space-y-1.5">
            {PLATFORMS.map((p, i) => (
              <div key={p.platform} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenPlat(openPlat === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors"
                >
                  <div>
                    <div className="text-[11px] font-mono font-bold text-foreground">{p.platform}</div>
                    <div className="text-[8px] font-mono text-muted-foreground mt-0.5">{p.operator} · {p.sensor}</div>
                  </div>
                  {openPlat === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openPlat === i && (
                  <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-4 border-t border-border/40">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Gap today</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{p.gap}</p>
                    </div>
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">TFC answer</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{p.tfc}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* TFC → VFA bridge */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§6 — TFC → VFA Bridge — Thermal in the Headset</div>
          <div className="border border-sky-500/40 bg-sky-500/5 rounded p-5">
            <div className="flex items-start gap-4">
              <Eye className="w-8 h-8 text-sky-400 shrink-0 mt-1" />
              <div>
                <div className="text-[11px] font-mono font-bold text-foreground mb-2">When the FLIR feed enters the VR headset</div>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-4">
                  IVAS (HoloLens 2) is designed to display both EO and FLIR sensor feeds in the operator's headset — thermal is a first-class input to the VR render pipeline. When TFC is deployed alongside VFA, the render node receives both an EO VeriGate chain head and a FLIR TFC chain head. The VFA receipt binds both. The ROCR overlay receipts (GP-#305) can declare per-overlay-element whether the underlying data was EO-derived, FLIR-derived, or fused.
                </p>
                <div className="space-y-1.5">
                  {[
                    { label: "Complete chain", value: "Drone FLIR sensor → TFC stage chain (NUC/emiss/AGC/palette) → TFC chain head → VFA render CRTA → ROCR overlay binding → GAR gaze attestation → OTR decision receipt" },
                    { label: "EO-IR fusion in headset", value: "Both EO (CRTA-E chain head) and FLIR (TFC chain head) are bound in the VFA fusion receipt. The operator's headset indicator shows both chains' status — green only when both are verified." },
                    { label: "LOAC review with thermal", value: "After-action review can determine: what processing the FLIR feed had undergone, what false-color palette the operator was viewing, and whether the thermal annotation overlaid on the EO frame was sourced from a verified FLIR chain." },
                  ].map(r => (
                    <div key={r.label} className="flex items-start gap-3">
                      <span className="text-[8px] font-mono font-bold text-sky-400 shrink-0 w-40">{r.label}</span>
                      <span className="text-[9px] font-mono text-muted-foreground leading-relaxed">{r.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Prior art boundary */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§7 — Prior Art Boundary</div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "FLIR Systems metadata", detail: "FLIR cameras embed basic metadata (EXIF-style: GPS, timestamp, serial number). This is not a processing chain receipt — it does not hash the NUC table, bind the AGC window, or link processing stages." },
              { label: "STANAG 4609 / MISB", detail: "MISB (Motion Imagery Standards Board) metadata standards bind GPS, timestamp, and sensor orientation per frame. No provision for NUC table hash, emissivity profile, AGC parameters, or palette LUT hash." },
              { label: "VeriGate CRTA-E", detail: "CRTA-E covers visible-light EO cameras — per-frame pHash, SHA-256, and GOP Merkle at capture. It does not address the thermal processing pipeline. TFC is the thermal-specific extension of the CRTA model." },
              { label: "TFC novelty", detail: "The novel construction is the per-stage processing receipt chain — each transform (NUC→emissivity→AGC→palette→fusion) issues a receipt binding input hash, parameters, and output hash. No prior art applies this CRTA chain model to the thermal processing pipeline." },
            ].map(p => (
              <div key={p.label} className="border border-border/60 rounded p-4">
                <div className="text-[9px] font-mono font-bold text-foreground mb-2">{p.label}</div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{p.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">Six processing steps. Six unanchored gaps. One receipt chain closes all of them.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            TFC runs as a software agent at the FLIR processing node — no hardware changes required to the sensor. It intercepts the processing pipeline at each stage, issues a receipt, and publishes the TFC chain head alongside the imagery. For platforms that already route through an ISR processing ground station, TFC integrates at the ground station without airframe modification.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Integration Scope
            </a>
            <Link href="/vr-frame-anchor"              className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VFA →</Link>
            <Link href="/acoustic-sensor-receipt"      className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Acoustic Chain →</Link>
            <Link href="/precision-evidence-protocol"  className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-TFC-001 Rev A · 2026</div>
          <div>GP-#308 (TFC): preparing stage — not yet filed. Platform designations (MQ-9 Reaper, RQ-4 Global Hawk, AN/DAS-1 MTS-B, EISS, RQ-7 Shadow) are programs and systems of the United States Department of Defense — no affiliation implied. Sensor technical parameters sourced from publicly available documentation. NUC cycle durations are approximate and vary by sensor model, temperature, and configuration.</div>
          <div>TFC does not claim to verify the accuracy of emissivity assumptions — it claims to declare and anchor the assumption made. The same distinction applies to all processing parameters: TFC proves what parameters were applied, not that those parameters were the scientifically optimal choice for the target material.</div>
        </div>
      </div>
    </div>
  );
}
