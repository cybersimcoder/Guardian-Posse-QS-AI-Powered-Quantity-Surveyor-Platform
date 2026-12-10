/**
 * OSHA 1910.146 Confined Space Classification & Atmospheric Testing Tool
 *
 * Step-by-step evaluation to classify a space as Non-Confined, Non-Permit
 * Confined Space (NPCS), or Permit-Required Confined Space (PRCS), plus
 * real-time atmospheric monitoring decision support and a printable entry
 * permit checklist.
 *
 * Nuclear D&D relevance: Tanks, sumps, vaults, ductwork, pump rooms, piping
 * pits, trenches, boiler interiors, and below-grade valve pits regularly
 * encountered during decommissioning must be evaluated under 29 CFR 1910.146
 * and 10 CFR 50 worker safety requirements.
 *
 * Regulatory basis:
 *   • 29 CFR 1910.146 — Permit-Required Confined Spaces (general industry)
 *   • 29 CFR 1926.1200 — Confined spaces in construction (cross-reference)
 *   • OSHA 1910.146 Appendix A — Permit-required confined space decision flow
 *   • ANSI Z117.1 — Safety requirements for confined spaces
 *   • 10 CFR 50 worker safety program requirements
 *   • NUREG-1567 — Standard review plan for decommissioning nuclear facilities
 */

import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  AlertTriangle, CheckCircle2, XCircle, ChevronDown, ChevronUp,
  BookOpen, Shield, Printer, RotateCcw, ClipboardList, Info, Wind,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

// ─── Types ────────────────────────────────────────────────────────────────────

type Answer = "yes" | "no" | null;

interface SpaceInfo {
  facility: string;
  location: string;
  spaceId: string;
  spaceDescription: string;
  evaluatedBy: string;
  date: string;
  spaceType: string;
}

interface AtmReading {
  id: string;
  parameter: string;
  unit: string;
  reading: string;
  alarmLow: number;
  alarmHigh: number | null;
  action: string;
  lowerIsWorse: boolean;
}

// ─── Classification Questions (OSHA §1910.146 Appendix A) ────────────────────

interface ClassQ {
  id: string;
  ref: string;
  question: string;
  guidance: string;
  yesLabel: string;
  noLabel: string;
}

const DEFINITION_Qs: ClassQ[] = [
  {
    id: "d1",
    ref: "§1910.146(b)",
    question: "Is the space large enough and so configured that an employee can bodily enter and perform assigned work?",
    guidance: "The space need not be comfortable to work in — it only needs to be large enough for a person to enter. Manholes, large-diameter pipes, tanks, and below-grade vaults typically qualify. Very small openings that allow only arm entry do not qualify.",
    yesLabel: "Yes — large enough to enter",
    noLabel: "No — not a confined space",
  },
  {
    id: "d2",
    ref: "§1910.146(b)",
    question: "Does the space have limited or restricted means for entry or exit?",
    guidance: "Examples include spaces accessible only through manholes, small hatches, grated openings, or openings located at the top of a structure. A standard doorway does NOT constitute a restricted means of entry/exit for this definition.",
    yesLabel: "Yes — restricted access",
    noLabel: "No — not a confined space",
  },
  {
    id: "d3",
    ref: "§1910.146(b)",
    question: "Is the space not designed for continuous employee occupancy?",
    guidance: "Spaces designed for personnel to work in continuously (offices, control rooms, labs) are excluded. Spaces designed for equipment storage, fluid containment, or process operations but not for workers to occupy continuously qualify.",
    yesLabel: "Yes — not designed for continuous occupancy",
    noLabel: "No — not a confined space",
  },
];

const HAZARD_Qs: ClassQ[] = [
  {
    id: "h1",
    ref: "§1910.146(b)(1)",
    question: "Does the space contain or have a potential to contain a hazardous atmosphere?",
    guidance: "Hazardous atmosphere: O₂ < 19.5% or > 23.5%; flammable gas/vapor/mist > 10% LEL; airborne combustible dust ≥ LFL; any substance > IDLH; or any other atmosphere that could cause death, incapacitation, or acute illness. In D&D environments, consider radionuclide airborne contamination (DAC-hours).",
    yesLabel: "Yes — hazardous atmosphere possible",
    noLabel: "No",
  },
  {
    id: "h2",
    ref: "§1910.146(b)(2)",
    question: "Does the space contain a material that has the potential for engulfing an entrant?",
    guidance: "Solid or liquid materials that could surge, flow, or collapse to engulf a worker — grain, sand, slurry, water, liquefied process material. Includes pump sumps that could fill and tanks with residual liquid.",
    yesLabel: "Yes — engulfment hazard",
    noLabel: "No",
  },
  {
    id: "h3",
    ref: "§1910.146(b)(3)",
    question: "Does the space have an internal configuration that could trap or asphyxiate a worker (converging walls, sloping floor, inwardly projecting equipment)?",
    guidance: "Spaces whose configuration could trap a worker — converging walls, inwardly converging openings, floors that slope to smaller cross-sections, or protruding fixtures that could prevent egress if a worker lost consciousness or became disoriented.",
    yesLabel: "Yes — entrapment/asphyxia configuration",
    noLabel: "No",
  },
  {
    id: "h4",
    ref: "§1910.146(b)(4)",
    question: "Does the space contain any other recognized serious safety or health hazard?",
    guidance: "Examples: energized electrical equipment, moving mechanical parts, extreme temperatures, radiation fields above occupational limits, chemical residue, or flooding potential. In nuclear D&D, elevated radiation fields (> 2 mrem/hr area posting threshold per 10 CFR 835) are typically listed here.",
    yesLabel: "Yes — other serious hazard",
    noLabel: "No",
  },
];

// ─── Atmospheric Monitoring Parameters ───────────────────────────────────────

const ATM_PARAMS: AtmReading[] = [
  { id: "o2",  parameter: "Oxygen (O₂)",               unit: "% vol",   reading: "", alarmLow: 19.5, alarmHigh: 23.5,  action: "Ventilate — do not enter below 19.5% or above 23.5% (OSHA §1910.146(c)(5)(ii)(A))",  lowerIsWorse: true  },
  { id: "lel", parameter: "Flammable Gas/Vapor",        unit: "% LEL",   reading: "", alarmLow: 0,    alarmHigh: 10,    action: "Do not enter above 10% LEL. Cease hot work above 10% LEL. Evacuate above 25% LEL (§1910.146(b)(1)(ii))", lowerIsWorse: false },
  { id: "co",  parameter: "Carbon Monoxide (CO)",       unit: "ppm",     reading: "", alarmLow: 0,    alarmHigh: 35,    action: "PEL = 50 ppm (8-hr TWA) · IDLH = 1,200 ppm. Alarm at 35 ppm TLV-TWA (§1910.1000 Table Z-1)", lowerIsWorse: false },
  { id: "h2s", parameter: "Hydrogen Sulfide (H₂S)",    unit: "ppm",     reading: "", alarmLow: 0,    alarmHigh: 1,     action: "PEL = 20 ppm ceiling · IDLH = 50 ppm. Alarm at 1 ppm TLV-C. Common in pump sumps/sewers.",          lowerIsWorse: false },
];

type HazardLevel = "safe" | "caution" | "danger" | "idlh" | null;

function assessO2(pct: number): HazardLevel {
  if (pct < 16) return "idlh";
  if (pct < 19.5 || pct > 23.5) return "danger";
  if (pct < 20.5 || pct > 22.5) return "caution";
  return "safe";
}
function assessLEL(pct: number): HazardLevel {
  if (pct >= 25) return "idlh";
  if (pct >= 10) return "danger";
  if (pct >= 5) return "caution";
  return "safe";
}
function assessPPM(ppm: number, twa: number, ceiling: number | null, idlh: number): HazardLevel {
  if (ppm >= idlh) return "idlh";
  if (ceiling !== null && ppm >= ceiling) return "danger";
  if (ppm >= twa) return "danger";
  if (ppm >= twa * 0.5) return "caution";
  return "safe";
}

function getAtmStatus(id: string, val: number): { level: HazardLevel; label: string } {
  if (isNaN(val)) return { level: null, label: "Enter reading" };
  if (id === "o2") {
    const lv = assessO2(val);
    const labels: Record<string, string> = { safe: "Acceptable", caution: "Marginal — monitor closely", danger: "HAZARDOUS — do not enter", idlh: "IDLH — immediate danger", };
    return { level: lv, label: labels[lv ?? "safe"] };
  }
  if (id === "lel") {
    const lv = assessLEL(val);
    const labels: Record<string, string> = { safe: "Acceptable", caution: "Warning — ventilate", danger: "HAZARDOUS — do not enter", idlh: "EVACUATE", };
    return { level: lv, label: labels[lv ?? "safe"] };
  }
  if (id === "co") {
    const lv = assessPPM(val, 35, null, 1200);
    const labels: Record<string, string> = { safe: "Acceptable", caution: "Warning — investigate source", danger: "HAZARDOUS — evacuate", idlh: "IDLH — evacuate immediately", };
    return { level: lv, label: labels[lv ?? "safe"] };
  }
  if (id === "h2s") {
    const lv = assessPPM(val, 1, 20, 50);
    const labels: Record<string, string> = { safe: "Acceptable", caution: "Warning — protective equipment required", danger: "HAZARDOUS — evacuate", idlh: "IDLH — evacuate immediately", };
    return { level: lv, label: labels[lv ?? "safe"] };
  }
  return { level: null, label: "" };
}

const hazardColor: Record<string, string> = {
  safe: "text-green-400",
  caution: "text-yellow-400",
  danger: "text-red-400",
  idlh: "text-red-500",
};
const hazardBg: Record<string, string> = {
  safe: "bg-green-500/10 border-green-500/20",
  caution: "bg-yellow-500/10 border-yellow-500/20",
  danger: "bg-red-500/10 border-red-500/30",
  idlh: "bg-red-600/20 border-red-600/50",
};

const SPACE_TYPES = [
  "Tank / Vessel", "Sump / Pit", "Below-Grade Vault", "Manhole / Utility Vault",
  "Large-Diameter Pipe", "Ductwork / HVAC Plenum", "Pump Room (below grade)",
  "Cable Trench / Chase", "Boiler Interior", "Fuel Storage Tank",
  "Process Vessel", "Trench / Excavation", "Other",
];

// ─── Component ────────────────────────────────────────────────────────────────

export default function ConfinedSpaceClassifier() {
  const [step, setStep] = useState<"info" | "classify" | "atm" | "permit">("info");
  const [showRef, setShowRef] = useState(false);

  const [info, setInfo] = useState<SpaceInfo>({
    facility: "", location: "", spaceId: "", spaceDescription: "",
    evaluatedBy: "", date: "", spaceType: "",
  });

  const [defAnswers, setDefAnswers] = useState<Record<string, Answer>>({});
  const [hazAnswers, setHazAnswers] = useState<Record<string, Answer>>({});
  const [atmReadings, setAtmReadings] = useState<Record<string, string>>({});
  const [controlMeasures, setControlMeasures] = useState("");
  const [permit, setPermit] = useState<Record<string, boolean>>({});

  // ── Classification logic ───────────────────────────────────────────────────
  const isConfinedSpace = DEFINITION_Qs.every(q => defAnswers[q.id] === "yes");
  const allDefAnswered = DEFINITION_Qs.every(q => defAnswers[q.id] !== null && defAnswers[q.id] !== undefined);
  const notConfinedSpace = allDefAnswered && !isConfinedSpace;
  const anyHazard = HAZARD_Qs.some(q => hazAnswers[q.id] === "yes");
  const allHazAnswered = HAZARD_Qs.every(q => hazAnswers[q.id] !== null && hazAnswers[q.id] !== undefined);

  const classification = useMemo(() => {
    if (!allDefAnswered) return null;
    if (!isConfinedSpace) return "NOT_CONFINED";
    if (!allHazAnswered) return null;
    if (anyHazard) return "PRCS";
    return "NPCS";
  }, [allDefAnswered, isConfinedSpace, allHazAnswered, anyHazard]);

  // ── Atmospheric monitoring overall status ──────────────────────────────────
  const atmStatuses = ATM_PARAMS.map(p => {
    const val = parseFloat(atmReadings[p.id] ?? "");
    return getAtmStatus(p.id, val);
  });
  const overallAtmOk = atmStatuses.every(s => s.level === "safe");
  const anyAtmDanger = atmStatuses.some(s => s.level === "danger" || s.level === "idlh");

  // ── Permit checklist items ─────────────────────────────────────────────────
  const PERMIT_ITEMS = [
    { id: "p1",  section: "§1910.146(f)(1)",  label: "Space identification and location documented" },
    { id: "p2",  section: "§1910.146(f)(2)",  label: "Purpose of entry and work to be performed" },
    { id: "p3",  section: "§1910.146(f)(3)",  label: "Authorized entrants listed and signed" },
    { id: "p4",  section: "§1910.146(f)(3)",  label: "Entry supervisor identified and signed" },
    { id: "p5",  section: "§1910.146(f)(3)",  label: "Attendants listed and assigned (one minimum)" },
    { id: "p6",  section: "§1910.146(f)(4)",  label: "Hazards of permit space identified" },
    { id: "p7",  section: "§1910.146(f)(5)",  label: "Measures to isolate hazards (LOTO, blanking, purging)" },
    { id: "p8",  section: "§1910.146(f)(6)",  label: "Acceptable entry conditions specified" },
    { id: "p9",  section: "§1910.146(f)(7)",  label: "Atmospheric testing results recorded (pre-entry)" },
    { id: "p10", section: "§1910.146(f)(7)",  label: "Atmospheric testing to be performed periodically during entry" },
    { id: "p11", section: "§1910.146(f)(8)",  label: "Rescue and emergency services identified" },
    { id: "p12", section: "§1910.146(f)(8)",  label: "Rescue phone numbers / communication system specified" },
    { id: "p13", section: "§1910.146(f)(9)",  label: "Equipment required: PPE, lighting, ventilation, communication" },
    { id: "p14", section: "§1910.146(f)(9)",  label: "Retrieval system available (lifelines, tripod, winch)" },
    { id: "p15", section: "§1910.146(f)(10)", label: "Any other permit information (permit duration, re-entry conditions)" },
  ];

  const completedItems = PERMIT_ITEMS.filter(p => permit[p.id]).length;

  const handleReset = () => {
    setStep("info");
    setInfo({ facility: "", location: "", spaceId: "", spaceDescription: "", evaluatedBy: "", date: "", spaceType: "" });
    setDefAnswers({});
    setHazAnswers({});
    setAtmReadings({});
    setControlMeasures("");
    setPermit({});
  };

  const handlePrint = () => {
    const lines = [
      "OSHA 1910.146 CONFINED SPACE EVALUATION",
      "=".repeat(60),
      `Facility: ${info.facility || "N/A"}   Space ID: ${info.spaceId || "N/A"}`,
      `Location: ${info.location || "N/A"}`,
      `Evaluated By: ${info.evaluatedBy || "N/A"}   Date: ${info.date || "N/A"}`,
      `Space Type: ${info.spaceType || "N/A"}`,
      "",
      "DESCRIPTION", info.spaceDescription || "N/A", "",
      "CLASSIFICATION",
      "-".repeat(40),
      `Result: ${classification === "PRCS" ? "PERMIT-REQUIRED CONFINED SPACE (PRCS)" : classification === "NPCS" ? "NON-PERMIT CONFINED SPACE (NPCS)" : classification === "NOT_CONFINED" ? "NOT A CONFINED SPACE" : "INCOMPLETE"}`,
      "",
      "ATMOSPHERIC READINGS",
      "-".repeat(40),
    ];
    ATM_PARAMS.forEach(p => {
      lines.push(`${p.parameter}: ${atmReadings[p.id] || "N/A"} ${p.unit}`);
    });
    lines.push("");
    lines.push("CONTROL MEASURES / NOTES");
    lines.push(controlMeasures || "None noted");
    lines.push("");
    lines.push("PERMIT CHECKLIST");
    PERMIT_ITEMS.forEach(p => lines.push(`[${permit[p.id] ? "X" : " "}] ${p.label} (${p.section})`));
    lines.push("");
    lines.push("Regulatory basis: 29 CFR 1910.146 | ANSI Z117.1 | 10 CFR 50 worker safety");

    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<pre style="font-family:monospace;font-size:12px;padding:24px;white-space:pre-wrap">${lines.join("\n")}</pre>`);
    w.document.close();
    w.print();
  };

  const AnswerBtn = ({ qId, val, dict, setDict, color }: {
    qId: string; val: Answer; dict: Record<string, Answer>;
    setDict: React.Dispatch<React.SetStateAction<Record<string, Answer>>>; color: string;
  }) => (
    <button
      className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${dict[qId] === val ? color : "border-border text-muted-foreground hover:bg-foreground/5"}`}
      onClick={() => setDict(p => ({ ...p, [qId]: p[qId] === val ? null : val }))}>
      {val === "yes" ? "YES" : "NO"}
    </button>
  );

  return (
    <>
      <SiteMeta
        title="OSHA Confined Space Classifier — 29 CFR 1910.146 · Kojie Tools"
        description="Licensed OSHA confined space classifier. Determines whether a space is a Permit-Required Confined Space (PRCS) or a non-permit confined space per 29 CFR 1910.146. Evaluates atmospheric, engulfment, configuration, and other-recognized-hazard criteria."
        keywords="OSHA confined space, 29 CFR 1910.146, permit required confined space, PRCS classifier, atmospheric hazard, engulfment hazard"
        path="/confined-space-classifier"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "OSHA Confined Space Classifier",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web",
          "isAccessibleForFree": true,
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />
    <div className="max-w-3xl mx-auto px-4 py-10">

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-2">
          <Wind className="w-5 h-5 text-orange-400" />
          <span className="text-xs font-bold tracking-widest uppercase text-orange-400">Industrial Hygiene / Worker Safety</span>
        </div>
        <h1 className="text-2xl font-black text-foreground tracking-tight mb-1">OSHA 1910.146 Confined Space Classifier</h1>
        <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
          Step-by-step classification of a space as Non-Confined, Non-Permit Confined Space (NPCS), or Permit-Required
          Confined Space (PRCS) per OSHA's decision-flow in Appendix A. Includes atmospheric monitoring assessment
          and printable entry permit checklist. Essential for nuclear D&D tank entries, vault work, and below-grade excavations.
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          {["29 CFR 1910.146", "OSHA App. A", "ANSI Z117.1", "10 CFR 50 Worker Safety"].map(r => (
            <span key={r} className="text-[13px] font-mono font-bold px-2 py-0.5 rounded border border-orange-400/30 bg-orange-400/5 text-orange-300">{r}</span>
          ))}
        </div>
      </div>

      {/* Step tabs */}
      <div className="flex gap-1 mb-6 bg-muted rounded-xl p-1">
        {([
          { id: "info",    label: "1 · Space Info" },
          { id: "classify",label: "2 · Classification" },
          { id: "atm",     label: "3 · Atmosphere" },
          { id: "permit",  label: "4 · Permit Checklist" },
        ] as const).map(s => (
          <button key={s.id} onClick={() => setStep(s.id)}
            className={`flex-1 text-xs font-bold py-2 px-1 rounded-lg transition-colors ${step === s.id ? "bg-card text-foreground shadow-sm border border-border" : "text-muted-foreground hover:text-foreground"}`}>
            {s.label}
          </button>
        ))}
      </div>

      {/* ── STEP 1: Space Info ──────────────────────────────────────────── */}
      {step === "info" && (
        <div className="space-y-5">
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-orange-400" /> Space Identification
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Facility / Plant</Label>
                <Input className="text-sm" placeholder="e.g. ANO Unit 1 Turbine Bldg"
                  value={info.facility} onChange={e => setInfo(v => ({ ...v, facility: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Space ID / Tag</Label>
                <Input className="text-sm" placeholder="e.g. CS-2024-047"
                  value={info.spaceId} onChange={e => setInfo(v => ({ ...v, spaceId: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Location / Room No.</Label>
                <Input className="text-sm" placeholder="e.g. Elevation 335, Pump Room A"
                  value={info.location} onChange={e => setInfo(v => ({ ...v, location: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Space Type</Label>
                <Select value={info.spaceType} onValueChange={v => setInfo(p => ({ ...p, spaceType: v }))}>
                  <SelectTrigger className="text-sm"><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {SPACE_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Evaluated By</Label>
                <Input className="text-sm" placeholder="Name / badge number"
                  value={info.evaluatedBy} onChange={e => setInfo(v => ({ ...v, evaluatedBy: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Date</Label>
                <Input type="date" className="text-sm"
                  value={info.date} onChange={e => setInfo(v => ({ ...v, date: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Space Description</Label>
              <Textarea rows={3} className="text-sm resize-none"
                placeholder="Describe the space dimensions, contents, normal operating conditions, and any history of prior entries…"
                value={info.spaceDescription} onChange={e => setInfo(v => ({ ...v, spaceDescription: e.target.value }))} />
            </div>
          </div>
          <Button className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold"
            onClick={() => setStep("classify")}>
            Continue to Classification →
          </Button>
        </div>
      )}

      {/* ── STEP 2: Classification ──────────────────────────────────────── */}
      {step === "classify" && (
        <div className="space-y-4">
          <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 flex gap-3">
            <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <p className="text-xs text-blue-300 leading-relaxed">
              <strong>Step 1 of 2:</strong> Three definitional criteria determine whether a space qualifies as a "confined space."
              If all three are YES, proceed to Step 2 to determine if it is permit-required.
            </p>
          </div>

          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Part A — Confined Space Definition (§1910.146(b))</p>
          {DEFINITION_Qs.map((q, i) => (
            <div key={q.id} className={`bg-card border rounded-xl p-5 transition-colors ${defAnswers[q.id] === "yes" ? "border-orange-500/30" : defAnswers[q.id] === "no" ? "border-green-500/30" : "border-border"}`}>
              <div className="flex items-start gap-3 mb-3">
                <span className="text-[13px] font-mono font-bold text-muted-foreground bg-muted rounded px-1.5 py-0.5 shrink-0 mt-0.5">D{i + 1}</span>
                <div>
                  <p className="text-[13px] font-mono text-orange-400 mb-0.5">{q.ref}</p>
                  <p className="text-sm font-semibold text-foreground leading-snug">{q.question}</p>
                </div>
              </div>
              <div className="flex gap-2 mb-2 ml-8">
                <AnswerBtn qId={q.id} val="yes" dict={defAnswers} setDict={setDefAnswers}
                  color="bg-orange-500/15 border-orange-400/50 text-orange-300" />
                <AnswerBtn qId={q.id} val="no" dict={defAnswers} setDict={setDefAnswers}
                  color="bg-green-500/15 border-green-400/50 text-green-300" />
              </div>
              {defAnswers[q.id] === "no" && (
                <div className="ml-8 text-xs bg-green-500/10 border border-green-500/20 rounded-lg p-2 text-green-300 flex gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{q.noLabel} — <strong>NOT a confined space</strong>. No further evaluation required for this criterion.</span>
                </div>
              )}
              {defAnswers[q.id] && (
                <p className="ml-8 mt-2 text-[13px] text-muted-foreground leading-relaxed">{q.guidance}</p>
              )}
            </div>
          ))}

          {notConfinedSpace && (
            <div className="bg-green-500/10 border-2 border-green-500/30 rounded-2xl p-6 text-center">
              <CheckCircle2 className="w-8 h-8 text-green-400 mx-auto mb-2" />
              <h2 className="text-lg font-black text-green-300 mb-1">NOT a Confined Space</h2>
              <p className="text-sm text-green-300/80">One or more definitional criteria not met. Standard hazard assessment applies — no confined space permit required per 29 CFR 1910.146.</p>
            </div>
          )}

          {isConfinedSpace && (
            <div className="space-y-4">
              <div className="border-t border-border pt-4">
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">Part B — Permit-Required Determination (§1910.146(b))</p>
                <div className="bg-orange-500/10 border border-orange-500/20 rounded-xl p-3 mb-4 flex gap-2">
                  <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-orange-300">This space meets the confined space definition. Now determine if any serious hazard makes it permit-required.</p>
                </div>
              </div>

              {HAZARD_Qs.map((q, i) => (
                <div key={q.id} className={`bg-card border rounded-xl p-5 transition-colors ${hazAnswers[q.id] === "yes" ? "border-red-500/40" : hazAnswers[q.id] === "no" ? "border-border" : "border-border"}`}>
                  <div className="flex items-start gap-3 mb-3">
                    <span className="text-[13px] font-mono font-bold text-muted-foreground bg-muted rounded px-1.5 py-0.5 shrink-0 mt-0.5">H{i + 1}</span>
                    <div>
                      <p className="text-[13px] font-mono text-orange-400 mb-0.5">{q.ref}</p>
                      <p className="text-sm font-semibold text-foreground leading-snug">{q.question}</p>
                    </div>
                  </div>
                  <div className="flex gap-2 mb-2 ml-8">
                    <AnswerBtn qId={q.id} val="yes" dict={hazAnswers} setDict={setHazAnswers}
                      color="bg-red-500/20 border-red-400/60 text-red-300" />
                    <AnswerBtn qId={q.id} val="no" dict={hazAnswers} setDict={setHazAnswers}
                      color="bg-green-500/15 border-green-400/50 text-green-300" />
                  </div>
                  {hazAnswers[q.id] && (
                    <p className="ml-8 mt-1 text-[13px] text-muted-foreground leading-relaxed">{q.guidance}</p>
                  )}
                </div>
              ))}

              {classification === "PRCS" && (
                <div className="bg-red-500/10 border-2 border-red-500/40 rounded-2xl p-6 text-center">
                  <AlertTriangle className="w-8 h-8 text-red-400 mx-auto mb-2" />
                  <h2 className="text-lg font-black text-red-300 mb-1">Permit-Required Confined Space (PRCS)</h2>
                  <p className="text-sm text-red-300/80 max-w-sm mx-auto">This space is permit-required. Entry requires a written permit, trained attendant, atmospheric testing, and an emergency rescue plan per 29 CFR 1910.146(d).</p>
                </div>
              )}
              {classification === "NPCS" && (
                <div className="bg-yellow-500/10 border-2 border-yellow-500/30 rounded-2xl p-6 text-center">
                  <CheckCircle2 className="w-8 h-8 text-yellow-400 mx-auto mb-2" />
                  <h2 className="text-lg font-black text-yellow-300 mb-1">Non-Permit Confined Space (NPCS)</h2>
                  <p className="text-sm text-yellow-300/80 max-w-sm mx-auto">No permit required, but hazard awareness, safe work practices, and documentation of the NPCS evaluation are still required. Re-evaluate if conditions change.</p>
                </div>
              )}
            </div>
          )}

          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setStep("info")}>← Back</Button>
            <Button className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold" onClick={() => setStep("atm")}>
              Continue to Atmosphere →
            </Button>
          </div>
        </div>
      )}

      {/* ── STEP 3: Atmospheric Monitoring ─────────────────────────────── */}
      {step === "atm" && (
        <div className="space-y-4">
          <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 flex gap-3">
            <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <p className="text-xs text-blue-300 leading-relaxed">
              <strong>29 CFR 1910.146(c)(5)(ii)</strong> — Test the internal atmosphere of a permit space before any employee enters.
              Test in the order shown: O₂ first, then flammable gases, then toxic substances. Use calibrated, direct-reading instruments.
            </p>
          </div>

          {ATM_PARAMS.map((p, i) => {
            const val = parseFloat(atmReadings[p.id] ?? "");
            const { level, label } = getAtmStatus(p.id, val);
            return (
              <div key={p.id} className={`bg-card border rounded-xl p-5 transition-colors ${level ? hazardBg[level] : "border-border"}`}>
                <div className="flex items-center gap-3 mb-3">
                  <span className="text-[13px] font-mono font-bold text-muted-foreground bg-muted rounded px-1.5 py-0.5 shrink-0">{i + 1}</span>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-foreground">{p.parameter}</p>
                    <p className="text-[13px] text-muted-foreground">
                      {p.id === "o2" ? "Normal: 20.9% · Safe: 19.5–23.5% (OSHA §1910.146(b)(1)(i))"
                       : p.id === "lel" ? "Action level: 10% LEL · IDLH: 25% LEL (§1910.146(b)(1)(ii))"
                       : p.id === "co" ? "TLV-TWA: 35 ppm · PEL: 50 ppm · IDLH: 1,200 ppm"
                       : "TLV-C: 1 ppm · Ceiling: 20 ppm · IDLH: 50 ppm"}
                    </p>
                  </div>
                  {level && (
                    <Badge className={`text-[13px] font-bold shrink-0 ${level === "safe" ? "bg-green-500/20 text-green-300 border-green-500/30" : level === "caution" ? "bg-yellow-500/20 text-yellow-300 border-yellow-500/30" : "bg-red-500/20 text-red-300 border-red-500/30"}`}>
                      {label}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 flex-1 max-w-[180px]">
                    <Input className="text-sm font-mono" placeholder="Reading"
                      value={atmReadings[p.id] ?? ""}
                      onChange={e => setAtmReadings(r => ({ ...r, [p.id]: e.target.value }))} />
                    <span className="text-xs font-mono text-muted-foreground shrink-0">{p.unit}</span>
                  </div>
                  {/* Visual bar */}
                  {!isNaN(val) && p.id === "o2" && (
                    <div className="flex-1 h-3 bg-border rounded-full overflow-hidden relative">
                      <div className="absolute h-full bg-yellow-500/30 rounded-full" style={{ left: "0%", width: `${(19.5 / 30) * 100}%` }} />
                      <div className="absolute h-full bg-green-500/30 rounded-full" style={{ left: `${(19.5 / 30) * 100}%`, width: `${((23.5 - 19.5) / 30) * 100}%` }} />
                      <div className="absolute h-full w-0.5 bg-foreground/50 z-10" style={{ left: `${Math.min(100, (val / 30) * 100)}%` }} />
                    </div>
                  )}
                  {!isNaN(val) && p.id === "lel" && (
                    <div className="flex-1 h-3 bg-border rounded-full overflow-hidden relative">
                      <div className="absolute h-full bg-green-500/30 rounded-full" style={{ width: "10%" }} />
                      <div className="absolute h-full bg-yellow-500/30 rounded-full" style={{ left: "10%", width: "15%" }} />
                      <div className="absolute h-full bg-red-500/30 rounded-full" style={{ left: "25%", width: "75%" }} />
                      <div className="absolute h-full w-0.5 bg-foreground/50 z-10" style={{ left: `${Math.min(100, val)}%` }} />
                    </div>
                  )}
                </div>
                {level && level !== "safe" && (
                  <p className="mt-2 text-xs text-muted-foreground leading-relaxed bg-muted/50 rounded p-2">{p.action}</p>
                )}
              </div>
            );
          })}

          {/* Overall verdict */}
          {Object.keys(atmReadings).length > 0 && (
            <div className={`rounded-xl border p-4 flex gap-3 ${anyAtmDanger ? "bg-red-500/10 border-red-500/30" : overallAtmOk ? "bg-green-500/10 border-green-500/30" : "bg-yellow-500/10 border-yellow-500/20"}`}>
              {anyAtmDanger ? <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
               : overallAtmOk ? <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
               : <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />}
              <div>
                <p className={`text-sm font-black ${anyAtmDanger ? "text-red-300" : overallAtmOk ? "text-green-300" : "text-yellow-300"}`}>
                  {anyAtmDanger ? "DO NOT ENTER — Atmospheric Hazard Detected"
                   : overallAtmOk ? "Atmosphere Acceptable for Entry"
                   : "Caution — Review Marginal Readings"}
                </p>
                <p className={`text-xs ${anyAtmDanger ? "text-red-300/80" : overallAtmOk ? "text-green-300/80" : "text-yellow-300/80"}`}>
                  {anyAtmDanger ? "Ventilate and re-test before entry. Consult industrial hygienist."
                   : overallAtmOk ? "All monitored parameters within acceptable ranges. Continue monitoring during entry per permit."
                   : "Some parameters require attention. Ensure controls are in place before entry."}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Control Measures / IH Notes</Label>
            <Textarea rows={2} className="text-sm resize-none"
              placeholder="Ventilation method, PPE required, sampling frequency, additional hazards…"
              value={controlMeasures} onChange={e => setControlMeasures(e.target.value)} />
          </div>

          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setStep("classify")}>← Back</Button>
            <Button className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold" onClick={() => setStep("permit")}>
              Continue to Permit Checklist →
            </Button>
          </div>
        </div>
      )}

      {/* ── STEP 4: Permit Checklist ────────────────────────────────────── */}
      {step === "permit" && (
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
              <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">Entry Permit Checklist — §1910.146(f)</h3>
              <div className="flex items-center gap-2">
                <div className="h-2 w-24 bg-border rounded-full overflow-hidden">
                  <div className="h-full bg-orange-500 rounded-full transition-all" style={{ width: `${(completedItems / PERMIT_ITEMS.length) * 100}%` }} />
                </div>
                <span className="text-xs font-mono text-muted-foreground">{completedItems}/{PERMIT_ITEMS.length}</span>
              </div>
            </div>
            {PERMIT_ITEMS.map((item, i) => (
              <label key={item.id}
                className={`flex items-start gap-3 px-5 py-3 cursor-pointer transition-colors hover:bg-foreground/5 border-b border-border last:border-0 ${i % 2 === 0 ? "" : "bg-muted/10"}`}>
                <input type="checkbox" checked={!!permit[item.id]}
                  onChange={e => setPermit(p => ({ ...p, [item.id]: e.target.checked }))}
                  className="mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className={`text-sm ${permit[item.id] ? "text-foreground" : "text-foreground"}`}>{item.label}</p>
                </div>
                <span className="text-[13px] font-mono text-muted-foreground shrink-0">{item.section}</span>
              </label>
            ))}
          </div>

          {completedItems === PERMIT_ITEMS.length && (
            <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-4 flex gap-3">
              <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
              <p className="text-xs text-green-300 leading-relaxed font-semibold">All permit elements documented — ready for entry supervisor signature per §1910.146(f)(3).</p>
            </div>
          )}

          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setStep("atm")}>← Back</Button>
            <Button variant="outline" onClick={handlePrint} className="flex items-center gap-2">
              <Printer className="w-4 h-4" /> Print Permit Record
            </Button>
            <Button variant="outline" onClick={handleReset} className="flex items-center gap-2 text-muted-foreground">
              <RotateCcw className="w-4 h-4" /> New Entry
            </Button>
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
                { reg: "29 CFR 1910.146(b)", desc: "Definitions — confined space, permit-required confined space, hazardous atmosphere" },
                { reg: "29 CFR 1910.146(c)", desc: "General requirements — hazard identification, atmospheric testing, control program" },
                { reg: "29 CFR 1910.146(d)", desc: "Permit-required confined space program — written procedures, training, rescue" },
                { reg: "29 CFR 1910.146(f)", desc: "Permit system — 15 required elements for a valid entry permit" },
                { reg: "29 CFR 1910.146 App. A", desc: "Permit-required confined space decision flow (mandatory Appendix A)" },
                { reg: "29 CFR 1910.1000", desc: "Air contaminant PELs (Z-1 Table) — CO, H₂S, and other toxic substance limits" },
                { reg: "ANSI Z117.1", desc: "Safety requirements for confined spaces — industry consensus standard" },
                { reg: "10 CFR 50 / NUREG-1567", desc: "Worker safety program requirements for nuclear decommissioning facilities" },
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
        This tool guides confined space evaluation per 29 CFR 1910.146. All classifications must be confirmed by a
        competent person as defined in §1910.146(b). Atmospheric readings require calibrated, direct-reading instruments.
        Conditions can change — re-test after any interruption or ventilation change.
      </div>
    </div>
    </>
  );
}
