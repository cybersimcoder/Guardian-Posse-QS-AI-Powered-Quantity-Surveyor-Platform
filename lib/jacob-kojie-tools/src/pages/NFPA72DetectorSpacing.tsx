/**
 * NFPA 72 Fire Detection Spacing Calculator
 *
 * Calculates required detector quantities, grid spacing, and placement
 * for spot-type heat and smoke detectors in rectangular compartments.
 * Applies NFPA 72 ceiling-height correction factors, slope adjustments,
 * and beam-pocket rules, producing an NRC-inspectable coverage record.
 *
 * Regulatory basis:
 *   • NFPA 72-2019 Chapter 17 — Initiating Devices
 *   • NFPA 72 §17.6 — Heat detectors (spot-type)
 *   • NFPA 72 §17.7 — Smoke detectors (spot-type)
 *   • NFPA 72 Table 17.6.3.5.1 — Ceiling-height correction factors (heat)
 *   • 10 CFR 50 Appendix R — Fire protection at nuclear power plants
 *   • NUREG-0800 §9.5.1 — SRP fire protection review criteria
 *   • NFPA 805 — Performance-based standard for fire protection at NPPs
 */

import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  Flame, Plus, Trash2, Printer, ChevronDown, ChevronUp,
  AlertTriangle, CheckCircle2, BookOpen, Shield, Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

// ─── NFPA 72 Table 17.6.3.5.1 — Heat Detector Ceiling-Height Correction ─────

const HEAT_CF: { maxFt: number; cf: number }[] = [
  { maxFt: 10, cf: 1.00 },
  { maxFt: 12, cf: 0.91 },
  { maxFt: 14, cf: 0.84 },
  { maxFt: 16, cf: 0.77 },
  { maxFt: 18, cf: 0.71 },
  { maxFt: 20, cf: 0.64 },
  { maxFt: 22, cf: 0.58 },
  { maxFt: 24, cf: 0.52 },
  { maxFt: 26, cf: 0.47 },
  { maxFt: 28, cf: 0.43 },
  { maxFt: 30, cf: 0.39 },
];

function heatCF(ft: number): number {
  for (const row of HEAT_CF) if (ft <= row.maxFt) return row.cf;
  return 0.39; // conservative floor for ceilings > 30 ft
}

// Smoke detector: NFPA 72 §17.7.3 — listed spacing applies ≤10 ft; above 10 ft
// use simplified factor: CF = (10 / h)^0.5 per engineering guidance (conservative)
function smokeCF(ft: number): number {
  if (ft <= 10) return 1.0;
  return Math.sqrt(10 / ft);
}

// Slope correction: S_eff = S_level / cos(θ) per NFPA 72 §17.6.3.4
function slopeCF(degrees: number): number {
  const rad = (degrees * Math.PI) / 180;
  return Math.cos(rad);
}

// ─── Types ────────────────────────────────────────────────────────────────────

type DetectorType = "heat-spot" | "smoke-spot" | "linear-heat";
type HeatClass = "ordinary" | "intermediate" | "high" | "extra-high" | "very-extra-high";
type HeatDetectorMode = "fixed" | "ror" | "combination";
type OccupancyType = "production" | "mechanical" | "electrical" | "corridor" | "office" |
  "storage" | "maintenance" | "control-room" | "cable-spread" | "pump-room" | "other";

interface Room {
  id: string;
  name: string;
  occupancy: OccupancyType;
  lengthFt: string;
  widthFt: string;
  heightFt: string;
  slopeDeg: string;
  beamedCeiling: boolean;
  beamDepthIn: string;
  beamSpacingFt: string;
  detectorType: DetectorType;
  listedSpacingFt: string;
  heatClass: HeatClass;
  heatMode: HeatDetectorMode;
}

interface RoomResult {
  room: Room;
  effectiveSpacingFt: number;
  heightCF: number;
  slopeCF: number;
  beamReduction: boolean;
  rows: number;
  cols: number;
  count: number;
  maxWallDistFt: number;
  wallDistOk: boolean;
  warnings: string[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const HEAT_CLASSES: Record<HeatClass, { label: string; tempF: number; color: string }> = {
  "ordinary":       { label: "Ordinary (Fixed 135°F)",   tempF: 135, color: "text-green-400" },
  "intermediate":   { label: "Intermediate (150°F)",     tempF: 150, color: "text-yellow-400" },
  "high":           { label: "High (175°F)",              tempF: 175, color: "text-orange-400" },
  "extra-high":     { label: "Extra High (212°F)",        tempF: 212, color: "text-red-400" },
  "very-extra-high":{ label: "Very Extra High (250°F)",   tempF: 250, color: "text-red-500" },
};

const OCCUPANCY_LABELS: Record<OccupancyType, string> = {
  "production":    "Production / Process",
  "mechanical":    "Mechanical Room",
  "electrical":    "Electrical / Switchgear Room",
  "corridor":      "Corridor",
  "office":        "Office",
  "storage":       "Storage / Warehouse",
  "maintenance":   "Maintenance Shop",
  "control-room":  "Control Room",
  "cable-spread":  "Cable Spread Room",
  "pump-room":     "Pump Room",
  "other":         "Other",
};

const DETECTOR_LABELS: Record<DetectorType, string> = {
  "heat-spot":     "Spot-Type Heat Detector",
  "smoke-spot":    "Spot-Type Smoke Detector",
  "linear-heat":   "Linear Heat Detection (LHD)",
};

const DEFAULT_SPACING: Record<DetectorType, number> = {
  "heat-spot":  50,
  "smoke-spot": 30,
  "linear-heat":30,
};

let nextId = 1;
function makeRoom(): Room {
  return {
    id: String(nextId++),
    name: "", occupancy: "mechanical",
    lengthFt: "", widthFt: "", heightFt: "10",
    slopeDeg: "0",
    beamedCeiling: false, beamDepthIn: "6", beamSpacingFt: "10",
    detectorType: "heat-spot",
    listedSpacingFt: "50",
    heatClass: "ordinary", heatMode: "combination",
  };
}

// ─── Calculation ──────────────────────────────────────────────────────────────

function calcRoom(room: Room): RoomResult | null {
  const L = parseFloat(room.lengthFt);
  const W = parseFloat(room.widthFt);
  const H = parseFloat(room.heightFt);
  const slope = parseFloat(room.slopeDeg) || 0;
  const listed = parseFloat(room.listedSpacingFt);
  if (!L || !W || !H || !listed || isNaN(L) || isNaN(W)) return null;

  const warnings: string[] = [];

  // Ceiling-height correction
  const hCF = room.detectorType === "heat-spot" ? heatCF(H)
    : room.detectorType === "smoke-spot" ? smokeCF(H)
    : 1.0; // LHD: manufacturer-defined, treat as no correction here

  // Slope correction (NFPA 72 §17.6.3.4) — applies to heat detectors
  const sCF = room.detectorType === "heat-spot" ? slopeCF(slope) : 1.0;

  if (slope > 7 && room.detectorType === "heat-spot") {
    warnings.push("Slope > 7° — NFPA 72 §17.6.3.4: place a row of detectors within 3 ft of the ridge (peak).");
  }
  if (slope > 7 && room.detectorType === "smoke-spot") {
    warnings.push("Slope > 7° — NFPA 72 §17.7.3.6: place detectors at or near the ceiling peak.");
  }

  // Beamed ceiling reduction (NFPA 72 §17.6.3.5.4 / §17.7.3.7)
  let beamReduction = false;
  if (room.beamedCeiling) {
    const bd = parseFloat(room.beamDepthIn);
    const bs = parseFloat(room.beamSpacingFt);
    if (bd > 4 && bs > 8) {
      beamReduction = true;
      warnings.push(`Beamed ceiling: beams > 4 in deep and > 8 ft apart — detectors required in each beam pocket (NFPA 72 §17.6.3.5.4). Spacing reduced to 2/3 of listed spacing per beam pocket rule.`);
    }
  }

  const effectiveSpacingFt = listed * hCF * sCF * (beamReduction ? 2 / 3 : 1);

  // Grid — NFPA 72 places first row at S/2 from wall, then at S intervals
  // Min detectors per axis = ceil(dim / S) but ensure max wall dist ≤ S/2
  const rows = Math.ceil(L / effectiveSpacingFt);
  const cols = Math.ceil(W / effectiveSpacingFt);
  const count = rows * cols;
  const maxWallDistFt = effectiveSpacingFt / 2;
  const wallDistOk = (L / rows / 2) <= maxWallDistFt && (W / cols / 2) <= maxWallDistFt;

  if (H > 30 && room.detectorType === "heat-spot") {
    warnings.push("Ceiling > 30 ft — NFPA 72 Table 17.6.3.5.1 does not list correction factors above 30 ft. Consult AHJ and use special listed devices.");
  }
  if (H > 20 && room.detectorType === "smoke-spot") {
    warnings.push("Ceiling > 20 ft — standard smoke detectors may be ineffective at this height. Consider beam detectors or aspirating smoke detection (NFPA 72 §17.7.5).");
  }
  if (listed > 50 && room.detectorType === "heat-spot") {
    warnings.push("Listed spacing > 50 ft is unusual for heat detectors. Verify manufacturer listing documentation.");
  }

  return { room, effectiveSpacingFt, heightCF: hCF, slopeCF: sCF, beamReduction, rows, cols, count, maxWallDistFt, wallDistOk, warnings };
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function NFPA72DetectorSpacing() {
  const [rooms, setRooms] = useState<Room[]>([makeRoom()]);
  const [showRef, setShowRef] = useState(false);
  const [showCFTable, setShowCFTable] = useState(false);

  const results = useMemo(() => rooms.map(calcRoom), [rooms]);
  const totalHeat = results.filter(r => r && r.room.detectorType === "heat-spot").reduce((s, r) => s + (r?.count ?? 0), 0);
  const totalSmoke = results.filter(r => r && r.room.detectorType === "smoke-spot").reduce((s, r) => s + (r?.count ?? 0), 0);
  const totalLHD = results.filter(r => r && r.room.detectorType === "linear-heat").reduce((s, r) => s + (r?.count ?? 0), 0);
  const totalDetectors = totalHeat + totalSmoke + totalLHD;

  const updateRoom = (id: string, patch: Partial<Room>) =>
    setRooms(rs => rs.map(r => r.id === id ? { ...r, ...patch } : r));

  const removeRoom = (id: string) => setRooms(rs => rs.filter(r => r.id !== id));

  const handlePrint = () => {
    const lines = [
      "NFPA 72 FIRE DETECTOR SPACING — COVERAGE CALCULATION",
      "=".repeat(60),
      `Date: ${new Date().toLocaleDateString()}`,
      `Regulatory Basis: NFPA 72-2019 Ch. 17 | 10 CFR 50 App. R | NUREG-0800 §9.5.1`,
      "",
    ];
    results.forEach((res, i) => {
      if (!res) return;
      const r = res.room;
      lines.push(`AREA ${i + 1}: ${r.name || "Unnamed"}`);
      lines.push(`  Occupancy: ${OCCUPANCY_LABELS[r.occupancy]}`);
      lines.push(`  Dimensions: ${r.lengthFt} ft × ${r.widthFt} ft | Ceiling: ${r.heightFt} ft | Slope: ${r.slopeDeg}°`);
      lines.push(`  Detector: ${DETECTOR_LABELS[r.detectorType]} | Listed spacing: ${r.listedSpacingFt} ft`);
      lines.push(`  Height CF: ${res.heightCF.toFixed(2)} | Slope CF: ${res.slopeCF.toFixed(3)}`);
      lines.push(`  Effective spacing: ${res.effectiveSpacingFt.toFixed(1)} ft`);
      lines.push(`  Grid: ${res.rows} rows × ${res.cols} cols = ${res.count} detectors`);
      lines.push(`  Max wall distance: ${res.maxWallDistFt.toFixed(1)} ft — ${res.wallDistOk ? "PASS" : "REVIEW"}`);
      if (res.warnings.length) res.warnings.forEach(w => lines.push(`  ⚠ ${w}`));
      lines.push("");
    });
    lines.push("SUMMARY");
    lines.push(`  Heat Detectors: ${totalHeat}`);
    lines.push(`  Smoke Detectors: ${totalSmoke}`);
    lines.push(`  Linear Heat Detection: ${totalLHD} sections`);
    lines.push(`  TOTAL: ${totalDetectors} initiating devices`);
    lines.push("");
    lines.push("This calculation is for design reference only. Field placement must satisfy NFPA 72 and AHJ approval.");
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<pre style="font-family:monospace;font-size:13px;padding:24px;white-space:pre-wrap">${lines.join("\n")}</pre>`);
    w.document.close();
    w.print();
  };

  return (
    <>
      <SiteMeta
        title="NFPA 72 Smoke & Heat Detector Spacing Calculator · Kojie Tools"
        description="Licensed NFPA 72 smoke and heat detector spacing calculator. Determines required detector spacing for smooth and beam ceilings, applies high-ceiling and beam-pocket adjustments per Annex B of NFPA 72 (current edition)."
        keywords="NFPA 72 detector spacing, smoke detector spacing calculator, heat detector spacing, beam ceiling detectors, fire alarm detector layout"
        path="/nfpa72-detector-spacing"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "NFPA 72 Detector Spacing Calculator",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web",
          "isAccessibleForFree": true,
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />
    <div className="max-w-4xl mx-auto px-4 py-10">

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-2">
          <Flame className="w-5 h-5 text-orange-400" />
          <span className="text-xs font-bold tracking-widest uppercase text-orange-400">Fire Protection Engineering</span>
        </div>
        <h1 className="text-2xl font-black text-foreground tracking-tight mb-1">NFPA 72 Detector Spacing</h1>
        <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
          Calculates detector count, effective spacing, and grid layout for spot-type heat and smoke detectors.
          Applies NFPA 72 Chapter 17 ceiling-height correction factors (Table 17.6.3.5.1), slope adjustments,
          and beamed-ceiling pocket rules. Required for 10 CFR 50 App. R fire protection submittals.
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          {["NFPA 72-2019 Ch. 17", "10 CFR 50 App. R", "NUREG-0800 §9.5.1", "NFPA 805"].map(r => (
            <span key={r} className="text-[13px] font-mono font-bold px-2 py-0.5 rounded border border-orange-400/30 bg-orange-400/5 text-orange-300">{r}</span>
          ))}
        </div>
      </div>

      {/* Ceiling Height CF Table — collapsible */}
      <div className="mb-6 bg-card border border-border rounded-xl overflow-hidden">
        <button onClick={() => setShowCFTable(!showCFTable)}
          className="w-full flex items-center justify-between px-5 py-3 text-xs font-semibold text-foreground hover:bg-foreground/5 transition-colors">
          <span className="flex items-center gap-2"><BookOpen className="w-3.5 h-3.5 text-orange-400" /> NFPA 72 Table 17.6.3.5.1 — Heat Detector Ceiling-Height Correction Factors</span>
          {showCFTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
        {showCFTable && (
          <div className="px-5 pb-5 pt-0 border-t border-border">
            <div className="mt-4 grid grid-cols-4 sm:grid-cols-6 gap-2">
              {HEAT_CF.map(({ maxFt, cf }) => (
                <div key={maxFt} className="bg-muted rounded-lg p-2 text-center">
                  <p className="text-[13px] text-muted-foreground font-mono">≤ {maxFt} ft</p>
                  <p className="text-sm font-black text-foreground font-mono">{cf.toFixed(2)}</p>
                </div>
              ))}
            </div>
            <p className="text-[13px] text-muted-foreground mt-3 leading-relaxed">
              Multiply the manufacturer's listed spacing by this factor to obtain the allowable spacing at the given ceiling height.
              For smoke detectors above 10 ft, this tool uses CF = √(10/h) per conservative engineering practice (NFPA 72 §17.7.3 does not publish an equivalent table).
            </p>
          </div>
        )}
      </div>

      {/* Rooms */}
      <div className="space-y-5">
        {rooms.map((room, idx) => {
          const res = results[idx];
          return (
            <div key={room.id} className="bg-card border border-border rounded-xl overflow-hidden">
              {/* Room header */}
              <div className="flex items-center gap-3 px-5 py-3 border-b border-border bg-muted/30">
                <span className="text-[13px] font-mono font-bold text-muted-foreground bg-muted rounded px-1.5 py-0.5">AREA {idx + 1}</span>
                <Input
                  className="text-sm font-semibold h-7 border-0 bg-transparent p-0 focus-visible:ring-0 focus-visible:border-b focus-visible:border-border text-foreground"
                  placeholder="Area / room name…"
                  value={room.name}
                  onChange={e => updateRoom(room.id, { name: e.target.value })}
                />
                {rooms.length > 1 && (
                  <button onClick={() => removeRoom(room.id)}
                    className="ml-auto text-muted-foreground hover:text-red-400 transition-colors shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="p-5 space-y-5">
                {/* Geometry */}
                <div>
                  <p className="text-[13px] font-bold text-muted-foreground uppercase tracking-wider mb-3">Room Geometry</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Length (ft)</Label>
                      <Input className="text-sm" placeholder="e.g. 40"
                        value={room.lengthFt} onChange={e => updateRoom(room.id, { lengthFt: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Width (ft)</Label>
                      <Input className="text-sm" placeholder="e.g. 30"
                        value={room.widthFt} onChange={e => updateRoom(room.id, { widthFt: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Ceiling Height (ft)</Label>
                      <Input className="text-sm" placeholder="e.g. 12"
                        value={room.heightFt} onChange={e => updateRoom(room.id, { heightFt: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Roof Slope (°)</Label>
                      <Input className="text-sm" placeholder="0 = flat"
                        value={room.slopeDeg} onChange={e => updateRoom(room.id, { slopeDeg: e.target.value })} />
                    </div>
                  </div>
                </div>

                {/* Occupancy */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Occupancy / Area Type</Label>
                    <Select value={room.occupancy} onValueChange={v => updateRoom(room.id, { occupancy: v as OccupancyType })}>
                      <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {(Object.keys(OCCUPANCY_LABELS) as OccupancyType[]).map(k => (
                          <SelectItem key={k} value={k}>{OCCUPANCY_LABELS[k]}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Detector Type</Label>
                    <Select value={room.detectorType} onValueChange={v => updateRoom(room.id, {
                      detectorType: v as DetectorType,
                      listedSpacingFt: String(DEFAULT_SPACING[v as DetectorType]),
                    })}>
                      <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="heat-spot">Spot-Type Heat Detector</SelectItem>
                        <SelectItem value="smoke-spot">Spot-Type Smoke Detector</SelectItem>
                        <SelectItem value="linear-heat">Linear Heat Detection (LHD)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Detector options */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Listed Spacing (ft) <span className="text-orange-400">*</span></Label>
                    <Input className="text-sm" placeholder="From manufacturer listing"
                      value={room.listedSpacingFt} onChange={e => updateRoom(room.id, { listedSpacingFt: e.target.value })} />
                    <p className="text-[13px] text-muted-foreground leading-tight">
                      {room.detectorType === "heat-spot" ? "Max 50 ft for standard listing · NFPA 72 §17.6.3.5"
                       : room.detectorType === "smoke-spot" ? "Typically 30 ft for standard listing · NFPA 72 §17.7.3"
                       : "Per manufacturer — zone length for LHD"}
                    </p>
                  </div>
                  {room.detectorType === "heat-spot" && (
                    <>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Temp Classification</Label>
                        <Select value={room.heatClass} onValueChange={v => updateRoom(room.id, { heatClass: v as HeatClass })}>
                          <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {(Object.keys(HEAT_CLASSES) as HeatClass[]).map(k => (
                              <SelectItem key={k} value={k}>{HEAT_CLASSES[k].label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-[13px] text-muted-foreground">Max ambient = temp class − 20°F per NFPA 72 §17.6.2.1</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Detector Mode</Label>
                        <Select value={room.heatMode} onValueChange={v => updateRoom(room.id, { heatMode: v as HeatDetectorMode })}>
                          <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="fixed">Fixed Temperature</SelectItem>
                            <SelectItem value="ror">Rate-of-Rise (ROR)</SelectItem>
                            <SelectItem value="combination">Combination (Fixed + ROR)</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-[13px] text-muted-foreground">ROR responds to ≥12°F/min rise · §17.6.5</p>
                      </div>
                    </>
                  )}
                </div>

                {/* Beamed ceiling toggle */}
                <div className="flex items-start gap-3 p-3 rounded-lg border border-border bg-muted/30">
                  <input type="checkbox" id={`beam-${room.id}`} checked={room.beamedCeiling}
                    onChange={e => updateRoom(room.id, { beamedCeiling: e.target.checked })}
                    className="mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <label htmlFor={`beam-${room.id}`} className="text-xs font-semibold text-foreground cursor-pointer">
                      Beamed / Joist Ceiling (NFPA 72 §17.6.3.5.4 / §17.7.3.7)
                    </label>
                    {room.beamedCeiling && (
                      <div className="grid grid-cols-2 gap-3 mt-3">
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Beam Depth (in)</Label>
                          <Input className="text-sm" placeholder="e.g. 8"
                            value={room.beamDepthIn} onChange={e => updateRoom(room.id, { beamDepthIn: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Beam Spacing (ft)</Label>
                          <Input className="text-sm" placeholder="e.g. 12"
                            value={room.beamSpacingFt} onChange={e => updateRoom(room.id, { beamSpacingFt: e.target.value })} />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Results */}
                {res && (
                  <div className="mt-2">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                      {[
                        { label: "Effective Spacing", val: `${res.effectiveSpacingFt.toFixed(1)} ft`, sub: `Listed: ${room.listedSpacingFt} ft × CF ${res.heightCF.toFixed(2)}` + (res.slopeCF < 1 ? ` × slope ${res.slopeCF.toFixed(3)}` : "") + (res.beamReduction ? " × 0.667" : "") },
                        { label: "Layout Grid", val: `${res.rows} × ${res.cols}`, sub: "rows × columns" },
                        { label: "Total Detectors", val: String(res.count), sub: DETECTOR_LABELS[room.detectorType] },
                        { label: "Max Wall Distance", val: `${res.maxWallDistFt.toFixed(1)} ft`, sub: res.wallDistOk ? "✓ Within S/2 limit" : "⚠ Verify placement" },
                      ].map(({ label, val, sub }) => (
                        <div key={label} className="bg-muted rounded-xl p-3">
                          <p className="text-[13px] text-muted-foreground font-semibold uppercase tracking-wide mb-1">{label}</p>
                          <p className="text-lg font-black text-foreground font-mono leading-none">{val}</p>
                          <p className="text-[13px] text-muted-foreground mt-0.5">{sub}</p>
                        </div>
                      ))}
                    </div>

                    {/* Visual grid schematic */}
                    <div className="bg-muted/40 border border-border rounded-lg p-3 mb-3">
                      <p className="text-[13px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Coverage Schematic (symbolic)</p>
                      <div className="overflow-auto max-h-40">
                        <div className="flex flex-col gap-1 w-max mx-auto">
                          {Array.from({ length: Math.min(res.rows, 8) }).map((_, row) => (
                            <div key={row} className="flex gap-1">
                              {Array.from({ length: Math.min(res.cols, 16) }).map((_, col) => (
                                <div key={col}
                                  className={`w-5 h-5 rounded flex items-center justify-center text-[13px] font-bold ${room.detectorType === "heat-spot" ? "bg-orange-500/20 text-orange-400 border border-orange-500/30" : room.detectorType === "smoke-spot" ? "bg-blue-500/20 text-blue-400 border border-blue-500/30" : "bg-purple-500/20 text-purple-400 border border-purple-500/30"}`}>
                                  {room.detectorType === "heat-spot" ? "H" : room.detectorType === "smoke-spot" ? "S" : "L"}
                                </div>
                              ))}
                              {res.cols > 16 && <span className="text-[13px] text-muted-foreground self-center">+{res.cols - 16}</span>}
                            </div>
                          ))}
                          {res.rows > 8 && <p className="text-[13px] text-muted-foreground text-center">… +{res.rows - 8} more rows</p>}
                        </div>
                      </div>
                    </div>

                    {/* Heat detector temp check */}
                    {room.detectorType === "heat-spot" && (
                      <div className="text-xs bg-muted rounded-lg p-3 flex gap-3 flex-wrap">
                        <div>
                          <span className="text-muted-foreground">Temp Class: </span>
                          <span className={`font-bold ${HEAT_CLASSES[room.heatClass].color}`}>{HEAT_CLASSES[room.heatClass].label}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Max Ambient: </span>
                          <span className="font-bold text-foreground font-mono">{HEAT_CLASSES[room.heatClass].tempF - 20}°F ({((HEAT_CLASSES[room.heatClass].tempF - 20 - 32) * 5 / 9).toFixed(0)}°C)</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Mode: </span>
                          <span className="font-bold text-foreground">{room.heatMode === "fixed" ? "Fixed Temperature" : room.heatMode === "ror" ? "Rate-of-Rise" : "Combination (ROR + Fixed)"}</span>
                        </div>
                      </div>
                    )}

                    {/* Warnings */}
                    {res.warnings.map((w, i) => (
                      <div key={i} className="mt-2 flex gap-2 text-xs bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3">
                        <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
                        <p className="text-yellow-300 leading-relaxed">{w}</p>
                      </div>
                    ))}
                  </div>
                )}

                {!res && room.lengthFt && room.widthFt && (
                  <div className="flex gap-2 text-xs bg-muted rounded-lg p-3 text-muted-foreground">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    Enter length, width, ceiling height, and listed spacing to calculate.
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add area button */}
      <button
        onClick={() => setRooms(rs => [...rs, makeRoom()])}
        className="mt-4 w-full flex items-center justify-center gap-2 border-2 border-dashed border-border rounded-xl py-3 text-sm text-muted-foreground hover:border-orange-400/40 hover:text-orange-400 transition-colors">
        <Plus className="w-4 h-4" /> Add Area / Room
      </button>

      {/* Summary */}
      {totalDetectors > 0 && (
        <div className="mt-6 bg-card border border-border rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">Project Summary</h3>
            <Button size="sm" variant="outline" onClick={handlePrint} className="flex items-center gap-1.5 text-xs h-7">
              <Printer className="w-3 h-3" /> Print
            </Button>
          </div>
          <div className="p-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              {[
                { label: "Heat Detectors", val: totalHeat, color: "text-orange-400" },
                { label: "Smoke Detectors", val: totalSmoke, color: "text-blue-400" },
                { label: "LHD Sections", val: totalLHD, color: "text-purple-400" },
                { label: "Total Devices", val: totalDetectors, color: "text-foreground" },
              ].map(({ label, val, color }) => (
                <div key={label} className="bg-muted rounded-xl p-4 text-center">
                  <p className="text-[13px] text-muted-foreground uppercase tracking-wider mb-1">{label}</p>
                  <p className={`text-3xl font-black font-mono ${color}`}>{val}</p>
                </div>
              ))}
            </div>

            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left font-semibold text-muted-foreground py-2 pr-3">Area</th>
                  <th className="text-left font-semibold text-muted-foreground py-2 pr-3">Type</th>
                  <th className="text-right font-semibold text-muted-foreground py-2 pr-3">Eff. Spacing</th>
                  <th className="text-right font-semibold text-muted-foreground py-2 pr-3">Grid</th>
                  <th className="text-right font-semibold text-muted-foreground py-2">Detectors</th>
                </tr>
              </thead>
              <tbody>
                {results.map((res, i) => !res ? null : (
                  <tr key={res.room.id} className="border-b border-border last:border-0">
                    <td className="py-2 pr-3 text-foreground font-semibold">{res.room.name || `Area ${i + 1}`}</td>
                    <td className="py-2 pr-3 text-muted-foreground">
                      {res.room.detectorType === "heat-spot" ? "Heat" : res.room.detectorType === "smoke-spot" ? "Smoke" : "LHD"}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-foreground">{res.effectiveSpacingFt.toFixed(1)} ft</td>
                    <td className="py-2 pr-3 text-right font-mono text-muted-foreground">{res.rows}×{res.cols}</td>
                    <td className="py-2 text-right font-black text-foreground font-mono">{res.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {results.some(r => r && r.warnings.length > 0) && (
              <div className="mt-4 flex gap-2 text-xs bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3">
                <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
                <p className="text-yellow-300 leading-relaxed">One or more areas have design warnings. Review before submitting to AHJ / NRC.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Regulatory Reference */}
      <div className="mt-8 bg-card border border-border rounded-xl overflow-hidden">
        <button onClick={() => setShowRef(!showRef)}
          className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-foreground/5 transition-colors">
          <span className="flex items-center gap-2"><BookOpen className="w-4 h-4 text-orange-400" /> Regulatory Reference</span>
          {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showRef && (
          <div className="px-5 pb-5 pt-0 border-t border-border">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 text-xs">
              {[
                { reg: "NFPA 72-2019 §17.6", desc: "Spot-type heat detectors — spacing, temperature classification, and correction factors" },
                { reg: "NFPA 72-2019 §17.7", desc: "Spot-type smoke detectors — listed spacing, ceiling height, slope, and beamed ceiling rules" },
                { reg: "NFPA 72 Table 17.6.3.5.1", desc: "Ceiling-height correction factors for heat detectors (floors 10–30 ft)" },
                { reg: "NFPA 72 §17.6.3.4", desc: "Sloped ceiling requirements — detectors within 3 ft of ridge when slope > 1.5 in/ft (7°)" },
                { reg: "NFPA 72 §17.6.3.5.4", desc: "Beamed ceilings — beam pocket rule when beams > 4 in deep and > 8 ft apart" },
                { reg: "10 CFR 50 Appendix R", desc: "Fire protection program requirements for nuclear power plants in operation" },
                { reg: "NUREG-0800 §9.5.1", desc: "Standard Review Plan — fire protection review criteria for NPP license applications" },
                { reg: "NFPA 805", desc: "Performance-based standard for fire protection at light-water reactor NPPs" },
              ].map(({ reg, desc }) => (
                <div key={reg} className="bg-muted rounded-lg p-3">
                  <p className="font-mono font-bold text-orange-400 mb-0.5">{reg}</p>
                  <p className="text-muted-foreground">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="mt-8 p-4 rounded-xl border border-border bg-muted/30 text-xs text-muted-foreground text-center leading-relaxed">
        <Shield className="w-4 h-4 mx-auto mb-1.5 text-orange-400/50" />
        This tool applies NFPA 72-2019 Chapter 17 correction factors to determine minimum detector quantities.
        Actual placement must be confirmed by a licensed fire protection engineer and approved by the Authority Having Jurisdiction (AHJ).
        Nuclear facility designs require NRC review per 10 CFR 50 Appendix R and applicable licensing basis documents.
      </div>
    </div>
    </>
  );
}
