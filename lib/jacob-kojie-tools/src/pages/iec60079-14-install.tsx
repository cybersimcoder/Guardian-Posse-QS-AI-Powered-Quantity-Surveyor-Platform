/**
 * IEC 60079-14 Hazardous Area Installation Verification
 *
 * IEC 60079-14 governs the design, selection, and installation of electrical
 * installations in explosive atmospheres. This tool operationalizes the three
 * primary verification workflows in the standard.
 *
 * Tab A — Ex Equipment Marking Verification
 *   Decodes an Ex equipment marking string, verifies EPL/Zone compatibility,
 *   gas group sufficiency, and T-class adequacy against the gas AIT.
 *
 * Tab B — Cable Gland & Entry Device Selection
 *   Given protection concept and cable type, determines required gland
 *   construction, IP rating, and ATEX/IECEx marking requirements.
 *
 * Tab C — Initial Inspection Checklist
 *   55-item IEC 60079-14 §10.2 initial inspection record (Close Visual /
 *   Visual / Detailed / Thorough levels).
 *
 * Regulatory basis:
 *   • IEC 60079-14:2013 Ed. 5 — Explosive atmospheres: Electrical installations
 *   • IEC 60079-0:2017 — General requirements for Ex equipment
 *   • IEC 60079-17 — Inspection and maintenance
 *   • NEC Article 505 (IEC Zone system) / Article 500 (Division system)
 *   • NFPA 70E — Electrical safety in the workplace
 *   • ATEX Directive 2014/34/EU / IECEx certification scheme
 *   • OSHA 29 CFR 1910.119 — PSM / hazardous energy control
 */

import { useState, useMemo } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, ShieldCheck, Cable, ClipboardCheck, XCircle } from "lucide-react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

// ─── IEC 60079 Data Tables ─────────────────────────────────────────────────

// Zone → minimum required EPL  (IEC 60079-14 Table 2)
const ZONE_EPL: Record<string, { minEPL: string[]; desc: string }> = {
  "Zone 0":  { minEPL: ["Ga"],          desc: "Continuous presence of explosive gas — very high protection" },
  "Zone 1":  { minEPL: ["Ga", "Gb"],    desc: "Likely presence under normal operation — high protection" },
  "Zone 2":  { minEPL: ["Ga", "Gb", "Gc"], desc: "Unlikely presence — enhanced protection" },
  "Zone 20": { minEPL: ["Da"],          desc: "Combustible dust — continuous (very high)" },
  "Zone 21": { minEPL: ["Da", "Db"],    desc: "Combustible dust — likely (high)" },
  "Zone 22": { minEPL: ["Da", "Db", "Dc"], desc: "Combustible dust — unlikely (enhanced)" },
};

// EPL hierarchy — a higher EPL can always be used in a lower requirement zone
const EPL_RANK: Record<string, number> = {
  Ga: 3, Gb: 2, Gc: 1, Da: 3, Db: 2, Dc: 1,
};

// Protection concept → typical EPL and zone applicability  (IEC 60079-14 §7)
const PROT_CONCEPTS: {
  code: string; name: string; epls: string[]; zones: string[]; desc: string;
}[] = [
  { code: "ia",  name: "Intrinsic Safety ia",      epls: ["Ga","Gb"], zones: ["Zone 0","Zone 1","Zone 2"], desc: "Two-fault tolerant, energy limited circuits. Most common for field instruments." },
  { code: "ib",  name: "Intrinsic Safety ib",      epls: ["Gb"],       zones: ["Zone 1","Zone 2"],         desc: "Single-fault tolerant intrinsic safety." },
  { code: "ic",  name: "Intrinsic Safety ic",      epls: ["Gc"],       zones: ["Zone 2"],                  desc: "Normal operation intrinsic safety, Zone 2 only." },
  { code: "d",   name: "Flameproof Ex d",           epls: ["Gb","Gc"], zones: ["Zone 1","Zone 2"],         desc: "Enclosure containing and quenching internal ignition. Common for motors, switchgear." },
  { code: "db",  name: "Flameproof Ex db",          epls: ["Gb"],       zones: ["Zone 1","Zone 2"],         desc: "IEC 60079-1 flameproof, EPL Gb designation." },
  { code: "e",   name: "Increased Safety Ex e",     epls: ["Gb","Gc"], zones: ["Zone 1","Zone 2"],         desc: "Additional measures to prevent sparks/arcs in normal operation. Junction boxes, motors." },
  { code: "eb",  name: "Increased Safety Ex eb",    epls: ["Gb"],       zones: ["Zone 1","Zone 2"],         desc: "IEC 60079-7 increased safety, EPL Gb." },
  { code: "ec",  name: "Increased Safety Ex ec",    epls: ["Gc"],       zones: ["Zone 2"],                  desc: "IEC 60079-7 increased safety, EPL Gc (Zone 2 only)." },
  { code: "n",   name: "Non-sparking Ex n / nA",    epls: ["Gc"],       zones: ["Zone 2"],                  desc: "Equipment does not produce arcs/sparks in normal operation. Zone 2 only." },
  { code: "p",   name: "Pressurization Ex p",       epls: ["Gb","Gc"], zones: ["Zone 1","Zone 2"],         desc: "Purge/pressurize enclosure with clean air/inert gas. Suitable for complex electronics." },
  { code: "px",  name: "Pressurization Ex px",      epls: ["Gb"],       zones: ["Zone 1","Zone 2"],         desc: "Type X purge — power cut before purge reaches p2 level." },
  { code: "py",  name: "Pressurization Ex py",      epls: ["Gb"],       zones: ["Zone 1","Zone 2"],         desc: "Type Y purge — power maintained throughout." },
  { code: "pz",  name: "Pressurization Ex pz",      epls: ["Gc"],       zones: ["Zone 2"],                  desc: "Type Z purge — Zone 2 only." },
  { code: "ma",  name: "Encapsulation Ex ma",       epls: ["Ga","Gb"], zones: ["Zone 0","Zone 1","Zone 2"],desc: "Encapsulated in compound — immovable parts. Zone 0 capable." },
  { code: "mb",  name: "Encapsulation Ex mb",       epls: ["Gb"],       zones: ["Zone 1","Zone 2"],         desc: "Encapsulated, EPL Gb." },
  { code: "o",   name: "Oil Immersion Ex o",        epls: ["Gb","Gc"], zones: ["Zone 1","Zone 2"],         desc: "Equipment immersed in oil preventing contact with atmosphere." },
  { code: "q",   name: "Powder Filling Ex q",       epls: ["Gb","Gc"], zones: ["Zone 1","Zone 2"],         desc: "Enclosure filled with quartz or glass powder." },
  { code: "t",   name: "Dust Ignition Protection",  epls: ["Da","Db","Dc"], zones: ["Zone 20","Zone 21","Zone 22"], desc: "Surface temperature limited, IP6X for Zone 20/21." },
];

// Gas groups (IEC 60079-0) — equipment group must be ≥ gas group
const GAS_GROUPS = ["IIA", "IIB", "IIC"];
const GAS_GROUP_RANK: Record<string, number> = { IIA: 1, IIB: 2, IIC: 3 };

// T-class → maximum surface temperature (°C)  (IEC 60079-0 Table 3)
const T_CLASS_TEMPS: Record<string, number> = {
  T1: 450, T2: 300, T3: 200, T4: 135, T5: 100, T6: 85,
};

// Common gases and their gas group + AIT (°C) for reference
const GAS_REFERENCE = [
  { gas: "Hydrogen (H₂)",               group: "IIC", ait: 500 },
  { gas: "Acetylene (C₂H₂)",            group: "IIC", ait: 305 },
  { gas: "Ethylene (C₂H₄)",             group: "IIB", ait: 490 },
  { gas: "Ethylene oxide",               group: "IIB", ait: 429 },
  { gas: "Propane (C₃H₈)",              group: "IIA", ait: 470 },
  { gas: "Methane (CH₄)",               group: "IIA", ait: 537 },
  { gas: "Propylene (C₃H₆)",            group: "IIA", ait: 458 },
  { gas: "Natural gas (NG)",             group: "IIA", ait: 537 },
  { gas: "Butane (C₄H₁₀)",             group: "IIA", ait: 365 },
  { gas: "Ammonia (NH₃)",               group: "IIA", ait: 630 },
  { gas: "Carbon monoxide (CO)",         group: "IIA", ait: 605 },
  { gas: "Hydrogen sulfide (H₂S)",      group: "IIB", ait: 260 },
  { gas: "Carbon disulfide (CS₂)",      group: "IIC", ait: 90  },
  { gas: "Diethyl ether",               group: "IIB", ait: 160 },
];

// Cable gland requirements by protection concept  (IEC 60079-14 §12)
const GLAND_REQS: {
  concept: string; label: string; glandType: string; ipMin: string;
  armorReq: string; sealReq: string; certReq: string; notes: string;
}[] = [
  {
    concept: "d/db",     label: "Ex d / db (Flameproof)",
    glandType: "Ex d certified cable gland (IEC 60079-1)",
    ipMin: "IP54 minimum",
    armorReq: "Must grip cable armor / sheath to prevent cable pull-through",
    sealReq:  "Inner seal required to prevent passage of flammable gas into enclosure",
    certReq:  "Gland must carry Ex II 2 G (Zone 1) or II 1 G (Zone 0) marking",
    notes: "Do NOT use conduit entries with Ex d — conduit must have sealing fitting within 18 in of enclosure per IEC 60079-14 §12.2.4",
  },
  {
    concept: "e/eb/ec",  label: "Ex e / eb / ec (Increased Safety)",
    glandType: "Ex e certified cable gland (IEC 60079-7)",
    ipMin: "IP54 minimum (IP65 in wet locations)",
    armorReq: "Armor clamping required to resist cable pull-out forces per IEC 60079-7 §8.2",
    sealReq:  "Elastomeric seal between gland body and cable O.D.",
    certReq:  "Gland must carry Ex II 2 G marking; match cable O.D. to gland range",
    notes: "Minimum bending radius and cable support within 300 mm of gland required per §12.3.1",
  },
  {
    concept: "ia/ib",    label: "Ex ia / ib (Intrinsic Safety)",
    glandType: "Any suitable IP-rated cable gland; Ex certification not mandatory for gland itself",
    ipMin: "IP20 minimum (IP54 for outdoor / wet)",
    armorReq: "Armor continuity for shielded IS cables — shield earthed at one end only",
    sealReq:  "Not required for gland, but cable must be physically segregated from non-IS wiring",
    certReq:  "IS cables must be run in separate conduit/trunking or spaced ≥ 50 mm from non-IS cables",
    notes: "Blue cable sleeve / tag required for IS wiring per IEC 60079-14 §12.6. Do NOT use blue for non-IS circuits.",
  },
  {
    concept: "p/px/py/pz", label: "Ex p (Pressurization)",
    glandType: "Standard IP-rated gland — enclosure pressurization maintains atmosphere exclusion",
    ipMin: "IP54 (required to maintain enclosure integrity during purge cycle)",
    armorReq: "Standard armor clamping for cable support",
    sealReq:  "Conduit entries must use Ex d sealing fittings if conduit is used",
    certReq:  "Enclosure and purge unit carry Ex marking; cable gland itself: standard industrial",
    notes: "Power must be interlocked with purge cycle confirmation (Type X/Y only — see IEC 60079-2 §7.5)",
  },
  {
    concept: "n/nA/ec/gc", label: "Ex n / nA / ec (Zone 2 / EPL Gc)",
    glandType: "Standard industrial IP-rated cable gland (Ex certification not mandatory)",
    ipMin: "IP54 minimum",
    armorReq: "Standard armor clamping",
    sealReq:  "Standard elastomeric seal",
    certReq:  "No ATEX/IECEx gland certification required for Zone 2; document selection basis",
    notes: "Verify Ex marking shows 'c' suffix (EPL Gc) or NEC Article 500/505 Class I Div 2 listing",
  },
];

// IEC 60079-14 §10.2 Initial Inspection Items (55 items, grouped)
interface CheckItem {
  id: number; group: string; level: "CV" | "V" | "D" | "T"; item: string;
  status: "pass" | "fail" | "na" | "";
  note: string;
}

const INITIAL_CHECKS: Omit<CheckItem, "status" | "note">[] = [
  // General / Documentation
  { id: 1,  group: "Documentation",        level: "V",  item: "Ex certificate / Declaration of Conformity present on site for each Ex item" },
  { id: 2,  group: "Documentation",        level: "V",  item: "Equipment marking matches area classification (Zone, EPL, gas group, T-class)" },
  { id: 3,  group: "Documentation",        level: "V",  item: "Ex item schedule / Ex asset register is complete and current" },
  { id: 4,  group: "Documentation",        level: "D",  item: "Installation drawing approved and stamped by competent person" },
  { id: 5,  group: "Documentation",        level: "D",  item: "Cable schedule shows Ex cable type, gland reference, and routing" },
  // Enclosure condition
  { id: 6,  group: "Enclosure",            level: "CV", item: "Enclosure not visibly damaged, cracked, or corroded" },
  { id: 7,  group: "Enclosure",            level: "CV", item: "All cover bolts present and tightened (Ex d: torqued to spec)" },
  { id: 8,  group: "Enclosure",            level: "V",  item: "IP rating of enclosure adequate for location (≥ IP54 for Zone 1/2)" },
  { id: 9,  group: "Enclosure",            level: "D",  item: "Flameproof gaps (Ex d): joint surfaces clean, undamaged, within IEC 60079-1 tolerances" },
  { id: 10, group: "Enclosure",            level: "D",  item: "Breathing/drainage plugs installed where required" },
  { id: 11, group: "Enclosure",            level: "T",  item: "Enclosure internal inspection: no debris, condensation, or corrosion visible" },
  // Cable entries / glands
  { id: 12, group: "Cable Entries",        level: "V",  item: "Cable glands are of correct type for protection concept (Ex d certified for flameproof, etc.)" },
  { id: 13, group: "Cable Entries",        level: "V",  item: "All unused cable entries sealed with certified Ex stopping plugs" },
  { id: 14, group: "Cable Entries",        level: "D",  item: "Cable glands fully tightened — no cable pull-through, armor gripped correctly" },
  { id: 15, group: "Cable Entries",        level: "D",  item: "Gland seal visually intact — no cracking or extrusion" },
  { id: 16, group: "Cable Entries",        level: "D",  item: "Ex d inner seal installed (flameproof enclosures only)" },
  { id: 17, group: "Cable Entries",        level: "D",  item: "Cable bend radius ≥ manufacturer minimum within 300 mm of gland" },
  // Wiring / IS segregation
  { id: 18, group: "Wiring",               level: "V",  item: "IS cables identified with blue sleeving or tagging per IEC 60079-14 §12.6" },
  { id: 19, group: "Wiring",               level: "V",  item: "IS cables physically segregated from non-IS circuits (≥ 50 mm or barrier)" },
  { id: 20, group: "Wiring",               level: "D",  item: "IS cable shield earthed at one point only (control room end)" },
  { id: 21, group: "Wiring",               level: "D",  item: "Conductor terminations secure, no strand whiskers, insulation not displaced" },
  { id: 22, group: "Wiring",               level: "D",  item: "Terminal numbering matches drawing; no transposition errors" },
  { id: 23, group: "Wiring",               level: "T",  item: "Insulation resistance test: ≥ 1 MΩ at 500 V DC (non-IS circuits)" },
  // Earthing / bonding
  { id: 24, group: "Earthing & Bonding",   level: "V",  item: "Earthing conductor connected and continuity verified" },
  { id: 25, group: "Earthing & Bonding",   level: "D",  item: "Earth connection < 1 Ω (measured with earth loop tester)" },
  { id: 26, group: "Earthing & Bonding",   level: "D",  item: "Bonding conductors present between all Ex enclosures and pipe work" },
  { id: 27, group: "Earthing & Bonding",   level: "D",  item: "Ex d and Ex e enclosures: separate earth terminal present and labeled" },
  { id: 28, group: "Earthing & Bonding",   level: "T",  item: "Earth fault loop impedance measured — ≤ value required for protective device" },
  // Conduit systems
  { id: 29, group: "Conduit",              level: "V",  item: "Conduit sealing fittings installed within 450 mm (18 in) of Ex d enclosures" },
  { id: 30, group: "Conduit",              level: "D",  item: "Conduit sealing compound properly poured and cured — no voids, full 5/8\" fill" },
  { id: 31, group: "Conduit",              level: "D",  item: "Conduit supports at correct spacings; no sag or mechanical stress on entries" },
  // Ex d specific
  { id: 32, group: "Ex d (Flameproof)",    level: "D",  item: "Joint surfaces free of paint, grease, or damage that would increase gap width" },
  { id: 33, group: "Ex d (Flameproof)",    level: "D",  item: "Thread count / engagement meets IEC 60079-1 minimum (5 full threads)" },
  { id: 34, group: "Ex d (Flameproof)",    level: "T",  item: "Flamepath gap measurement recorded and within certificate tolerance" },
  // Ex e specific
  { id: 35, group: "Ex e (Increased Safety)", level: "D", item: "Terminals meet minimum creepage and clearance for rated voltage" },
  { id: 36, group: "Ex e (Increased Safety)", level: "D", item: "Conductor cross-section matches terminal rating (overload protection factor verified)" },
  { id: 37, group: "Ex e (Increased Safety)", level: "T", item: "tE (time to exceed T-class from overload) ≥ motor start time × 1.35" },
  // Ex i specific
  { id: 38, group: "Ex i (Intrinsic Safety)", level: "D", item: "Zener barrier / galvanic isolator is certified for the zone and gas group" },
  { id: 39, group: "Ex i (Intrinsic Safety)", level: "D", item: "Entity parameters: Ui ≥ Voc, Ii ≥ Isc, Pi ≥ Po, Ci/Li within certified values" },
  { id: 40, group: "Ex i (Intrinsic Safety)", level: "D", item: "Barrier earth < 1 Ω for Zener type; DIN rail earth checked" },
  // Ex p specific
  { id: 41, group: "Ex p (Pressurization)", level: "V",  item: "Purge unit power interlock verified — disconnects supply if purge fails" },
  { id: 42, group: "Ex p (Pressurization)", level: "D",  item: "Purge time and pre-purge volume ≥ 5× enclosure volume per IEC 60079-2 §7.4" },
  { id: 43, group: "Ex p (Pressurization)", level: "D",  item: "Protective gas flow / pressure maintained in operating mode" },
  // Instruments / analyzers
  { id: 44, group: "Instruments",          level: "V",  item: "Instrument tag matches P&ID and Ex schedule" },
  { id: 45, group: "Instruments",          level: "V",  item: "Gauge / transmitter Ex marking visible and legible" },
  { id: 46, group: "Instruments",          level: "D",  item: "Local display / junction head cover secured with all fasteners" },
  // Luminaires
  { id: 47, group: "Luminaires",           level: "CV", item: "Ex luminaire glass/globe undamaged; no cracks or chips" },
  { id: 48, group: "Luminaires",           level: "V",  item: "Lamp type/wattage matches luminaire certificate (overloading T-class risk)" },
  { id: 49, group: "Luminaires",           level: "D",  item: "Wire guard or diffuser guard intact and secured" },
  // Motors
  { id: 50, group: "Motors",               level: "V",  item: "Motor nameplate T-class ≥ zone gas T-class requirement" },
  { id: 51, group: "Motors",               level: "D",  item: "Motor drain plug installed; breathing plug orientation correct" },
  { id: 52, group: "Motors",               level: "D",  item: "Overload protection set ≤ motor FLA; tE verified if Ex eb" },
  // Final
  { id: 53, group: "Final Checks",         level: "V",  item: "No temporary repairs, tape, or non-Ex materials used in the Ex installation" },
  { id: 54, group: "Final Checks",         level: "V",  item: "Area classification drawing version matches installed conditions" },
  { id: 55, group: "Final Checks",         level: "D",  item: "Commissioning check signed off by IEC 60079-17 competent person (CompEx or equivalent)" },
];

const LEVEL_COLORS: Record<string, string> = {
  CV: "text-blue-400",
  V:  "text-green-400",
  D:  "text-yellow-400",
  T:  "text-orange-400",
};
const LEVEL_LABELS: Record<string, string> = {
  CV: "Close Visual",
  V:  "Visual",
  D:  "Detailed",
  T:  "Thorough",
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function VerBadge({ ok }: { ok: boolean }) {
  return ok
    ? <span className="inline-flex items-center gap-1 text-green-400 text-xs font-bold"><CheckCircle2 className="w-3 h-3" /> PASS</span>
    : <span className="inline-flex items-center gap-1 text-red-400 text-xs font-bold"><XCircle className="w-3 h-3" /> FAIL</span>;
}

type Tab = "marking" | "gland" | "checklist";

// ─── Component ────────────────────────────────────────────────────────────────

export default function Iec6007914Install() {
  const [tab, setTab] = useState<Tab>("marking");

  // ── Tab A: Equipment Marking Verification ─────────────────────────────────
  const [zone, setZone]           = useState("Zone 1");
  const [epLmarked, setEpLmarked] = useState("Gb");     // EPL on equipment
  const [protConcept, setProtConcept] = useState("db"); // protection concept
  const [gasGroupMarked, setGasGroupMarked] = useState("IIB");
  const [tClassMarked, setTClassMarked]     = useState("T4");
  const [gasGroupReq, setGasGroupReq]       = useState("IIB"); // gas present
  const [aitDegC, setAitDegC]               = useState("");    // AIT of gas

  const markingResult = useMemo(() => {
    // 1. EPL sufficient for zone?
    const zoneInfo = ZONE_EPL[zone];
    const eplOk = zoneInfo ? zoneInfo.minEPL.some(minEPL => {
      const markedRank = EPL_RANK[epLmarked] ?? 0;
      const reqRank    = EPL_RANK[minEPL]    ?? 99;
      return markedRank >= reqRank;
    }) : false;

    // 2. Gas group sufficient?
    const markedGroupRank = GAS_GROUP_RANK[gasGroupMarked] ?? 0;
    const reqGroupRank    = GAS_GROUP_RANK[gasGroupReq]    ?? 99;
    const groupOk = markedGroupRank >= reqGroupRank;

    // 3. T-class sufficient?
    const tMaxSurface = T_CLASS_TEMPS[tClassMarked] ?? 0;
    const ait = parseFloat(aitDegC);
    const tOk = !aitDegC ? null : tMaxSurface < ait;

    // 4. Protection concept compatible with zone?
    const concept = PROT_CONCEPTS.find(p => p.code === protConcept);
    const conceptOk = concept ? concept.zones.includes(zone) : false;

    return { eplOk, groupOk, tOk, conceptOk, concept, zoneInfo, tMaxSurface };
  }, [zone, epLmarked, protConcept, gasGroupMarked, tClassMarked, gasGroupReq, aitDegC]);

  // ── Tab B: Cable Gland ────────────────────────────────────────────────────
  const [glandConcept, setGlandConcept] = useState("d/db");
  const glandReq = GLAND_REQS.find(g => g.concept === glandConcept) ?? GLAND_REQS[0];

  // ── Tab C: Checklist ──────────────────────────────────────────────────────
  const [checks, setChecks] = useState<CheckItem[]>(
    INITIAL_CHECKS.map(c => ({ ...c, status: "", note: "" }))
  );
  const [inspectorName, setInspectorName] = useState("");
  const [equipTag, setEquipTag]           = useState("");
  const [inspDate, setInspDate]           = useState("");
  const [filterLevel, setFilterLevel]     = useState("all");

  const updateCheck = (id: number, field: "status" | "note", value: string) =>
    setChecks(cs => cs.map(c => c.id === id ? { ...c, [field]: value } : c));

  const checkSummary = useMemo(() => {
    const total = checks.length;
    const completed = checks.filter(c => c.status !== "").length;
    const passed  = checks.filter(c => c.status === "pass").length;
    const failed  = checks.filter(c => c.status === "fail").length;
    const na      = checks.filter(c => c.status === "na").length;
    return { total, completed, passed, failed, na, pct: Math.round(completed / total * 100) };
  }, [checks]);

  const filteredChecks = useMemo(() =>
    filterLevel === "all" ? checks : checks.filter(c => c.level === filterLevel),
    [checks, filterLevel]
  );

  const groups = useMemo(() => [...new Set(filteredChecks.map(c => c.group))], [filteredChecks]);

  const citationData = {
    toolName: "IEC 60079-14 Hazardous Area Installation Verification",
    inputs: { zone, epl: epLmarked, protConcept, gasGroup: gasGroupMarked, tClass: tClassMarked },
    outputs: {
      eplVerdict: markingResult.eplOk ? "PASS" : "FAIL",
      groupVerdict: markingResult.groupOk ? "PASS" : "FAIL",
      tClassVerdict: markingResult.tOk == null ? "—" : markingResult.tOk ? "PASS" : "FAIL",
      checklistPct: `${checkSummary.pct}%`,
    },
    standards: [
      "IEC 60079-14:2013 Ed. 5", "IEC 60079-0:2017", "IEC 60079-17",
      "ATEX Directive 2014/34/EU", "NEC Article 505", "OSHA 29 CFR 1910.119",
    ],
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="font-mono flex items-center gap-2 text-foreground">
            <ShieldCheck className="w-5 h-5 text-yellow-400" />
            IEC 60079-14 — Hazardous Area Installation Verification
          </CardTitle>
          <p className="text-xs text-muted-foreground font-mono leading-relaxed">
            IEC 60079-14:2013 Ed. 5 · IEC 60079-0/1/7/2 · ATEX 2014/34/EU | NEC Article 505 | OSHA 29 CFR 1910.119
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-1">
            Verify Ex equipment marking against zone requirements, select cable gland type by protection concept,
            and complete the IEC 60079-14 §10.2 initial installation inspection record.
            Complements the Hazardous Area Classification tool (IEC 60079-10-1).
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Tab bar */}
          <div className="flex gap-1 bg-muted rounded-xl p-1">
            {([
              { id: "marking",   icon: <ShieldCheck className="w-3.5 h-3.5" />,    label: "A · Ex Marking Verification" },
              { id: "gland",     icon: <Cable className="w-3.5 h-3.5" />,          label: "B · Cable Gland Selection" },
              { id: "checklist", icon: <ClipboardCheck className="w-3.5 h-3.5" />, label: "C · Installation Inspection" },
            ] as const).map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-bold py-2 rounded-lg transition-colors ${tab === t.id ? "bg-card text-foreground border border-border shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                {t.icon}{t.label}
              </button>
            ))}
          </div>

          {/* ── TAB A: Marking Verification ─────────────────────────── */}
          {tab === "marking" && (
            <div className="space-y-5">
              <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
                <p className="text-yellow-300 leading-relaxed">
                  <strong>IEC 60079-14 §7.2</strong> — Equipment must be selected to match the zone (EPL requirement),
                  the specific gas or vapor (gas group), and the gas auto-ignition temperature (T-class).
                  All three criteria must be satisfied independently.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Hazardous Zone</Label>
                  <Select value={zone} onValueChange={setZone}>
                    <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.keys(ZONE_EPL).map(z => <SelectItem key={z} value={z}>{z}</SelectItem>)}</SelectContent>
                  </Select>
                  {ZONE_EPL[zone] && <p className="text-[10px] text-muted-foreground">{ZONE_EPL[zone].desc}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label>EPL Marked on Equipment</Label>
                  <Select value={epLmarked} onValueChange={setEpLmarked}>
                    <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>{["Ga","Gb","Gc","Da","Db","Dc"].map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Protection Concept (Ex Code)</Label>
                  <Select value={protConcept} onValueChange={setProtConcept}>
                    <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>{PROT_CONCEPTS.map(p => <SelectItem key={p.code} value={p.code}>{p.code} — {p.name}</SelectItem>)}</SelectContent>
                  </Select>
                  {markingResult.concept && <p className="text-[10px] text-muted-foreground">{markingResult.concept.desc}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label>Gas Group Marked on Equipment</Label>
                  <Select value={gasGroupMarked} onValueChange={setGasGroupMarked}>
                    <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>{GAS_GROUPS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Gas Group of Specific Gas Present</Label>
                  <Select value={gasGroupReq} onValueChange={setGasGroupReq}>
                    <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>{GAS_GROUPS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>T-Class Marked on Equipment</Label>
                  <Select value={tClassMarked} onValueChange={setTClassMarked}>
                    <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.keys(T_CLASS_TEMPS).map(t => <SelectItem key={t} value={t}>{t} (≤ {T_CLASS_TEMPS[t]}°C max surface)</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Gas Auto-Ignition Temperature AIT (°C)</Label>
                  <Input className="font-mono" placeholder="e.g. 260 for H₂S" value={aitDegC} onChange={e => setAitDegC(e.target.value)} />
                </div>
              </div>

              {/* Gas reference */}
              <Collapsible>
                <CollapsibleTrigger className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <ChevronDown className="w-3 h-3" /> Common Gas Reference (gas group + AIT)
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="mt-2 grid grid-cols-2 gap-1 text-[10px]">
                    {GAS_REFERENCE.map(g => (
                      <div key={g.gas} className="bg-muted rounded p-1.5 flex justify-between">
                        <span className="text-foreground">{g.gas}</span>
                        <span className="font-mono text-muted-foreground">{g.group} · {g.ait}°C AIT</span>
                      </div>
                    ))}
                  </div>
                </CollapsibleContent>
              </Collapsible>

              {/* Results */}
              <Card className="bg-muted border-border">
                <CardContent className="pt-4 space-y-2">
                  <div className="flex justify-between items-center py-1.5 border-b border-border">
                    <span className="text-sm text-muted-foreground">EPL ({epLmarked}) meets zone ({zone}) requirement (min {ZONE_EPL[zone]?.minEPL.join(" or ")})</span>
                    <VerBadge ok={markingResult.eplOk} />
                  </div>
                  <div className="flex justify-between items-center py-1.5 border-b border-border">
                    <span className="text-sm text-muted-foreground">Protection concept ({protConcept}) valid for {zone}</span>
                    <VerBadge ok={markingResult.conceptOk} />
                  </div>
                  <div className="flex justify-between items-center py-1.5 border-b border-border">
                    <span className="text-sm text-muted-foreground">Gas group ({gasGroupMarked}) ≥ gas present ({gasGroupReq})</span>
                    <VerBadge ok={markingResult.groupOk} />
                  </div>
                  <div className="flex justify-between items-center py-1.5">
                    <span className="text-sm text-muted-foreground">
                      T-class ({tClassMarked} = ≤ {markingResult.tMaxSurface}°C) &lt; gas AIT ({aitDegC || "—"}°C)
                    </span>
                    {markingResult.tOk == null
                      ? <span className="text-xs text-muted-foreground">Enter AIT to verify</span>
                      : <VerBadge ok={markingResult.tOk} />
                    }
                  </div>
                </CardContent>
              </Card>

              {(!markingResult.eplOk || !markingResult.groupOk || !markingResult.conceptOk || markingResult.tOk === false) && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex gap-2 text-xs">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                  <p className="text-red-300 leading-relaxed">
                    One or more verification checks FAILED. Equipment must NOT be installed in this zone until
                    appropriate Ex-rated equipment is selected. Refer to IEC 60079-14 §7.2.
                  </p>
                </div>
              )}
              {markingResult.eplOk && markingResult.groupOk && markingResult.conceptOk && markingResult.tOk !== false && aitDegC && (
                <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3 flex gap-2 text-xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />
                  <p className="text-green-300 leading-relaxed">
                    All marking verification checks passed. Equipment EPL, protection concept, gas group, and T-class
                    are all adequate for {zone} with {gasGroupReq} gas. Proceed to cable gland and installation inspection.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── TAB B: Cable Gland ───────────────────────────────────── */}
          {tab === "gland" && (
            <div className="space-y-5">
              <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
                <p className="text-yellow-300 leading-relaxed">
                  <strong>IEC 60079-14 §12</strong> — Cable entries and glands must maintain the integrity of the
                  protection concept. The wrong gland type is one of the most common installation deficiencies found
                  in Ex inspections (IEC 60079-17 Annex A data).
                </p>
              </div>

              <div className="space-y-1.5">
                <Label>Protection Concept of Enclosure</Label>
                <Select value={glandConcept} onValueChange={setGlandConcept}>
                  <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>{GLAND_REQS.map(g => <SelectItem key={g.concept} value={g.concept}>{g.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>

              <div className="space-y-3">
                {[
                  { label: "Required Gland Type", value: glandReq.glandType },
                  { label: "Minimum IP Rating",   value: glandReq.ipMin },
                  { label: "Armor Requirement",   value: glandReq.armorReq },
                  { label: "Seal Requirement",    value: glandReq.sealReq },
                  { label: "Certification Mark",  value: glandReq.certReq },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-muted rounded-lg p-3">
                    <p className="text-[10px] font-bold text-muted-foreground mb-1">{label}</p>
                    <p className="text-sm text-foreground">{value}</p>
                  </div>
                ))}
                <div className="bg-orange-500/10 border border-orange-500/20 rounded-lg p-3">
                  <p className="text-[10px] font-bold text-orange-400 mb-1">Important Notes</p>
                  <p className="text-xs text-orange-300">{glandReq.notes}</p>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB C: Checklist ─────────────────────────────────────── */}
          {tab === "checklist" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Equipment Tag / Description</Label>
                  <Input className="font-mono text-xs" placeholder="e.g. P-101 pump motor" value={equipTag} onChange={e => setEquipTag(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Inspector (CompEx / Competent Person)</Label>
                  <Input className="font-mono text-xs" placeholder="Name + certification ref." value={inspectorName} onChange={e => setInspectorName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Inspection Date</Label>
                  <Input type="date" className="font-mono text-xs" value={inspDate} onChange={e => setInspDate(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Filter by Inspection Level</Label>
                  <Select value={filterLevel} onValueChange={setFilterLevel}>
                    <SelectTrigger className="font-mono text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All levels</SelectItem>
                      <SelectItem value="CV">Close Visual (CV)</SelectItem>
                      <SelectItem value="V">Visual (V)</SelectItem>
                      <SelectItem value="D">Detailed (D)</SelectItem>
                      <SelectItem value="T">Thorough (T)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Progress bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{checkSummary.completed}/{checkSummary.total} items completed</span>
                  <span className={checkSummary.failed > 0 ? "text-red-400 font-bold" : checkSummary.completed === checkSummary.total ? "text-green-400 font-bold" : ""}>
                    {checkSummary.passed} Pass · {checkSummary.failed} Fail · {checkSummary.na} N/A
                  </span>
                </div>
                <div className="w-full bg-muted rounded-full h-2">
                  <div className="bg-primary h-2 rounded-full transition-all" style={{ width: `${checkSummary.pct}%` }} />
                </div>
              </div>

              {/* Inspection level legend */}
              <div className="flex gap-3 text-[10px]">
                {Object.entries(LEVEL_LABELS).map(([k, v]) => (
                  <span key={k} className={`font-bold ${LEVEL_COLORS[k]}`}>{k} = {v}</span>
                ))}
              </div>

              {/* Items by group */}
              {groups.map(group => (
                <div key={group}>
                  <p className="text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wide">{group}</p>
                  <div className="space-y-1.5">
                    {filteredChecks.filter(c => c.group === group).map(c => (
                      <div key={c.id} className={`bg-muted rounded-lg p-3 space-y-2 border ${
                        c.status === "fail" ? "border-red-500/30"
                        : c.status === "pass" ? "border-green-500/20"
                        : "border-border"
                      }`}>
                        <div className="flex gap-2 items-start">
                          <span className={`text-[9px] font-bold mt-0.5 shrink-0 ${LEVEL_COLORS[c.level]}`}>{c.level}</span>
                          <span className="text-xs text-foreground flex-1 leading-relaxed">{c.item}</span>
                          <div className="flex gap-1 shrink-0">
                            {(["pass","fail","na"] as const).map(st => (
                              <button key={st} onClick={() => updateCheck(c.id, "status", c.status === st ? "" : st)}
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded transition-colors ${
                                  c.status === st
                                    ? st === "pass" ? "bg-green-500 text-white"
                                      : st === "fail" ? "bg-red-500 text-white"
                                      : "bg-muted-foreground text-background"
                                    : "bg-border text-muted-foreground hover:text-foreground"
                                }`}>
                                {st.toUpperCase()}
                              </button>
                            ))}
                          </div>
                        </div>
                        {c.status === "fail" && (
                          <Input className="font-mono text-xs" placeholder="Note deficiency / corrective action..." value={c.note} onChange={e => updateCheck(c.id, "note", e.target.value)} />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Regulatory Reference */}
          <Collapsible>
            <CollapsibleTrigger className="flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors w-full mt-2">
              <ChevronDown className="w-3 h-3" /> Regulatory Reference
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { r: "IEC 60079-14:2013 §7.2", d: "Equipment selection — EPL/zone, gas group, T-class, and protection concept verification" },
                  { r: "IEC 60079-14 §10.2",     d: "Initial inspection — 55-item checklist at Close Visual, Visual, Detailed, and Thorough levels" },
                  { r: "IEC 60079-14 §12",        d: "Cable entries — gland type, IP rating, inner seal, and IS segregation requirements by protection concept" },
                  { r: "IEC 60079-0:2017 Table 3",d: "T-class surface temperature limits: T1(450°C) through T6(85°C)" },
                  { r: "IEC 60079-1",             d: "Flameproof enclosures — flamepath tolerances, thread engagement, and internal ignition containment" },
                  { r: "IEC 60079-7",             d: "Increased safety — creepage/clearance, terminal ratings, and tE verification for Ex e motors" },
                  { r: "IEC 60079-17",            d: "Inspection and maintenance — inspection grades, competent person requirements, periodic intervals" },
                  { r: "ATEX 2014/34/EU / IECEx", d: "Equipment certification — equipment and protective systems for explosive atmospheres" },
                ].map(({ r, d }) => (
                  <div key={r} className="bg-muted rounded-lg p-2.5">
                    <p className="font-mono font-bold text-primary mb-0.5">{r}</p>
                    <p className="text-muted-foreground">{d}</p>
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>

          <CitationExport data={citationData} />
        </CardContent>
      </Card>

      <AutoSpecAIPanel context="IEC 60079-14 hazardous area installation, Ex equipment marking verification, ATEX/IECEx, cable gland selection, Ex d flameproof, Ex e increased safety, Ex i intrinsic safety, Zone 0/1/2 classification" />
    </div>
  );
}
