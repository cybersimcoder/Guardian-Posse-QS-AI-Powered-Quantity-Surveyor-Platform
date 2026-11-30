/**
 * Hazardous Area Classification Tool
 *
 * Implements IEC 60079-10-1 (gas/vapor zones) and NEC Article 500 (Division method)
 * and NEC Article 505 (Zone method) for classification of areas where ignitable
 * concentrations of flammable gases, vapors, or combustible dusts may exist.
 *
 * Regulation basis:
 * - IEC 60079-10-1:2015 "Explosive atmospheres — Area classification — Flammable gas"
 * - NEC (NFPA 70) Article 500 — Class/Division method
 * - NEC (NFPA 70) Article 505 — Zone method for gases/vapors
 * - NEC (NFPA 70) Article 506 — Zone method for combustible dusts
 * - NFPA 497 — Classification of Flammable Liquids, Gases, or Vapors
 * - NFPA 499 — Classification of Combustible Dusts
 * - API RP 505 — Recommended Practice for Classification of Locations
 *   for Electrical Installations at Petroleum Facilities
 *
 * Output: Classification (NEC Division, NEC Zone, IEC Zone), gas group,
 * temperature class, equipment certification marks required.
 */

import { useState, useMemo } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown, AlertTriangle, Info, Flame } from "lucide-react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

// Gas Group reference data — includes representative substances
// NEC 500 Groups: A, B, C, D (gas/vapor); E, F, G (dust)
// NEC 505 / IEC Groups: IIC, IIB, IIB+H2, IIA
const GAS_GROUPS = [
  {
    nec500: "A", iec: "IIC", nec505: "IIC",
    label: "Group A / IIC — Acetylene",
    substances: "Acetylene (C₂H₂) — most sensitive; extremely low MIE",
    minIgnEnergy: "< 0.02 mJ", maxExpGap: "< 0.5 mm",
    note: "Most stringent group. Rare in practice outside chemical synthesis. IEC IIC also covers hydrogen (Group B in NEC).",
  },
  {
    nec500: "B", iec: "IIC", nec505: "IIC",
    label: "Group B / IIC — Hydrogen & HF",
    substances: "Hydrogen (H₂), hydrogen fluoride, ethylene oxide (special cases)",
    minIgnEnergy: "0.017 mJ", maxExpGap: "< 0.5 mm",
    note: "NEC Group B equipment is interchangeable with IEC Group IIC equipment. Hydrogen is the most common Group B substance.",
  },
  {
    nec500: "C", iec: "IIB", nec505: "IIB",
    label: "Group C / IIB — Ethylene & Cyclopropane",
    substances: "Ethylene (C₂H₄), cyclopropane, carbon monoxide, diethyl ether",
    minIgnEnergy: "0.082 mJ", maxExpGap: "0.5–0.9 mm",
    note: "Common in polyethylene and ethylene oxide manufacturing, refinery off-gas.",
  },
  {
    nec500: "D", iec: "IIA", nec505: "IIA",
    label: "Group D / IIA — Propane, Methane & Common Hydrocarbons",
    substances: "Methane (NG), propane (LPG), gasoline, acetone, ethanol, toluene, xylene, natural gas",
    minIgnEnergy: "0.25 mJ", maxExpGap: "> 0.9 mm",
    note: "Most common group — covers natural gas, LPG, petroleum vapors, and most common organic solvents. Least stringent gas group.",
  },
];

// Temperature class — based on maximum surface temperature vs autoignition temperature (AIT)
const T_CLASSES = [
  { tc: "T1", maxSurfTemp: 450, aitRange: "AIT > 450°C", note: "Suitable for most substances including methane (537°C AIT)" },
  { tc: "T2", maxSurfTemp: 300, aitRange: "300°C < AIT ≤ 450°C", note: "Required for substances like acetylene (305°C), ethylene (490°C→T2 not needed), carbon disulfide" },
  { tc: "T3", maxSurfTemp: 200, aitRange: "200°C < AIT ≤ 300°C", note: "Common requirement; covers hydrogen sulfide (260°C), gasoline (~280°C), ethylene (490°C unnecessary)" },
  { tc: "T4", maxSurfTemp: 135, aitRange: "135°C < AIT ≤ 200°C", note: "Covers acetaldehyde (175°C), ethyl ether (160°C)" },
  { tc: "T5", maxSurfTemp: 100, aitRange: "100°C < AIT ≤ 135°C", note: "Uncommon; covers carbon disulfide (90°C AIT → T6 needed)" },
  { tc: "T6", maxSurfTemp:  85, aitRange: "AIT ≤ 100°C",          note: "Carbon disulfide (90°C), diethyl ether (~160°C → T4 sufficient). Most restrictive T-class." },
];

// Equipment protection levels (EPL) — IEC 60079-14:2013
const EPL_TABLE = [
  { zone: "Zone 0 / IEC Zone 0",  iecZone: "0",  necDiv: "Div 1 (continuous)",  epl: "Ga",  eqCategory: "Category 1G", protection: "ia, ma, nC (special), da" },
  { zone: "Zone 1 / IEC Zone 1",  iecZone: "1",  necDiv: "Div 1 (intermittent)", epl: "Gb",  eqCategory: "Category 2G", protection: "d, e, ia/ib, p, q, m, n, o" },
  { zone: "Zone 2 / IEC Zone 2",  iecZone: "2",  necDiv: "Div 2 (abnormal)",     epl: "Gc",  eqCategory: "Category 3G", protection: "n, ic, mc, h" },
];

// Common gas AITs for quick T-class selection
const QUICK_GASES = [
  { name: "Natural gas / Methane", ait: 537, group: "D/IIA" },
  { name: "Propane / LPG",         ait: 450, group: "D/IIA" },
  { name: "Gasoline vapors",        ait: 280, group: "D/IIA" },
  { name: "Hydrogen",               ait: 500, group: "B/IIC" },
  { name: "Hydrogen sulfide",       ait: 260, group: "C/IIB" },
  { name: "Ethylene",               ait: 490, group: "C/IIB" },
  { name: "Acetylene",              ait: 305, group: "A/IIC" },
  { name: "Ammonia",                ait: 651, group: "D/IIA" },
  { name: "Carbon disulfide",       ait:  90, group: "C/IIB" },
  { name: "Acetone",                ait: 465, group: "D/IIA" },
  { name: "Ethanol",                ait: 363, group: "D/IIA" },
  { name: "Diethyl ether",          ait: 160, group: "C/IIB" },
];

type HazMatType = "gas-vapor" | "dust" | "fiber";
type PresenceFreq = "continuous" | "intermittent" | "abnormal-only";
type Standard = "nec500-division" | "nec505-zone" | "iec60079";

export default function HazAreaClass() {
  const [matType,      setMatType]       = useState<HazMatType>("gas-vapor");
  const [freq,         setFreq]          = useState<PresenceFreq>("intermittent");
  const [gasGroupIdx,  setGasGroupIdx]   = useState(3); // Group D default
  const [aitInput,     setAitInput]      = useState("537");
  const [quickGasIdx,  setQuickGasIdx]   = useState(-1);
  const [standard,     setStandard]      = useState<Standard>("nec500-division");
  const [areaDesc,     setAreaDesc]      = useState("");
  const [formulaOpen,  setFormulaOpen]   = useState(false);

  const ait = parseFloat(aitInput) || 0;

  // Determine T-class from AIT
  const tClass = useMemo(() => {
    if (ait <= 0) return null;
    if (ait > 450)  return T_CLASSES[0]; // T1
    if (ait > 300)  return T_CLASSES[1]; // T2
    if (ait > 200)  return T_CLASSES[2]; // T3
    if (ait > 135)  return T_CLASSES[3]; // T4
    if (ait > 100)  return T_CLASSES[4]; // T5
    return T_CLASSES[5];                  // T6
  }, [ait]);

  // Determine classification based on frequency and type
  const classification = useMemo(() => {
    if (matType === "gas-vapor") {
      if (freq === "continuous") {
        return { necDiv: "Class I, Division 1", iecZone: "Zone 0", nec505: "Zone 0", epl: "Ga", category: "Cat. 1G (ATEX/IECEx)", color: "red" };
      } else if (freq === "intermittent") {
        return { necDiv: "Class I, Division 1", iecZone: "Zone 1", nec505: "Zone 1", epl: "Gb", category: "Cat. 2G (ATEX/IECEx)", color: "orange" };
      } else {
        return { necDiv: "Class I, Division 2", iecZone: "Zone 2", nec505: "Zone 2", epl: "Gc", category: "Cat. 3G (ATEX/IECEx)", color: "yellow" };
      }
    } else if (matType === "dust") {
      if (freq === "continuous") {
        return { necDiv: "Class II, Division 1", iecZone: "Zone 20", nec505: "Zone 20", epl: "Da", category: "Cat. 1D (ATEX/IECEx)", color: "red" };
      } else if (freq === "intermittent") {
        return { necDiv: "Class II, Division 1", iecZone: "Zone 21", nec505: "Zone 21", epl: "Db", category: "Cat. 2D (ATEX/IECEx)", color: "orange" };
      } else {
        return { necDiv: "Class II, Division 2", iecZone: "Zone 22", nec505: "Zone 22", epl: "Dc", category: "Cat. 3D (ATEX/IECEx)", color: "yellow" };
      }
    } else {
      // Fibers — only Division system (Class III)
      if (freq === "intermittent" || freq === "continuous") {
        return { necDiv: "Class III, Division 1", iecZone: "N/A", nec505: "N/A", epl: "N/A", category: "N/A (US only)", color: "orange" };
      } else {
        return { necDiv: "Class III, Division 2", iecZone: "N/A", nec505: "N/A", epl: "N/A", category: "N/A (US only)", color: "yellow" };
      }
    }
  }, [matType, freq]);

  const group = GAS_GROUPS[gasGroupIdx];

  useMemo(() => { trackCalcUse("haz-area-class"); }, []);

  const colorClass = {
    red:    "border-red-700/60 bg-red-950/30 text-red-300",
    orange: "border-orange-700/60 bg-orange-950/30 text-orange-300",
    yellow: "border-yellow-700/60 bg-yellow-950/30 text-yellow-300",
  }[classification.color] ?? "border-border bg-card";

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div className="border-l-2 border-orange-500 pl-4">
        <h1 className="text-2xl font-bold font-mono tracking-tight uppercase">Hazardous Area Classification</h1>
        <p className="text-muted-foreground text-sm mt-1">
          IEC 60079-10-1 · NEC Article 500 (Division) · NEC Article 505 (Zone) · NFPA 497/499
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
        {[
          { label: "Gas/Vapor Standard",  value: "IEC 60079-10-1:2015" },
          { label: "NEC Division",        value: "NFPA 70 Art. 500" },
          { label: "NEC / IEC Zone",      value: "NFPA 70 Art. 505 / IEC 60079" },
        ].map(b => (
          <div key={b.label} className="border border-border/50 rounded p-3 bg-card/50">
            <p className="text-muted-foreground uppercase text-[10px] mb-1">{b.label}</p>
            <p className="font-semibold text-foreground">{b.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left — Inputs */}
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-mono uppercase tracking-widest">Area Inputs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-xs text-muted-foreground">Area / Location Description</Label>
              <Input value={areaDesc} onChange={e => setAreaDesc(e.target.value)} placeholder="e.g., Propane compressor suction skid" className="bg-background border-border mt-1 text-sm" />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Hazardous Material Type</Label>
              <Select value={matType} onValueChange={v => setMatType(v as HazMatType)}>
                <SelectTrigger className="bg-background border-border mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="gas-vapor">Flammable Gas or Vapor (Class I / IEC Gas Zone)</SelectItem>
                  <SelectItem value="dust">Combustible Dust (Class II / IEC Dust Zone)</SelectItem>
                  <SelectItem value="fiber">Ignitable Fibers (Class III — NEC only)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {matType === "gas-vapor" && (
              <>
                <div>
                  <Label className="text-xs text-muted-foreground">Frequency of Hazardous Atmosphere</Label>
                  <Select value={freq} onValueChange={v => setFreq(v as PresenceFreq)}>
                    <SelectTrigger className="bg-background border-border mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="continuous">Continuous or long periods during normal operation (Zone 0 / Div 1 worst)</SelectItem>
                      <SelectItem value="intermittent">Occasionally during normal operation (Zone 1 / Div 1)</SelectItem>
                      <SelectItem value="abnormal-only">Only under abnormal conditions (Zone 2 / Div 2)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">
                    "Continuous" = present &gt;1000 hr/yr. "Intermittent" = 10–1000 hr/yr normal ops. "Abnormal" = &lt;10 hr/yr, only from equipment failure.
                  </p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Gas/Vapor Group (NEC 500 / IEC)</Label>
                  <Select value={String(gasGroupIdx)} onValueChange={v => setGasGroupIdx(Number(v))}>
                    <SelectTrigger className="bg-background border-border mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {GAS_GROUPS.map((g, i) => (
                        <SelectItem key={i} value={String(i)} className="text-xs">{g.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">{group.substances}</p>
                </div>
              </>
            )}
            {matType === "dust" && (
              <div>
                <Label className="text-xs text-muted-foreground">Frequency of Dust Cloud / Atmosphere</Label>
                <Select value={freq} onValueChange={v => setFreq(v as PresenceFreq)}>
                  <SelectTrigger className="bg-background border-border mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="continuous">Continuously (Zone 20 / Div 1)</SelectItem>
                    <SelectItem value="intermittent">During normal operations (Zone 21 / Div 1)</SelectItem>
                    <SelectItem value="abnormal-only">Only during abnormal conditions (Zone 22 / Div 2)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            {matType === "fiber" && (
              <div>
                <Label className="text-xs text-muted-foreground">Presence of Ignitable Fibers</Label>
                <Select value={freq} onValueChange={v => setFreq(v as PresenceFreq)}>
                  <SelectTrigger className="bg-background border-border mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="intermittent">During handling / processing (Division 1)</SelectItem>
                    <SelectItem value="abnormal-only">Storage only (Division 2)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {matType === "gas-vapor" && (
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Autoignition Temperature — AIT (°C)</Label>
                <div className="flex gap-2">
                  <Input value={aitInput} onChange={e => setAitInput(e.target.value)} type="number" placeholder="537" className="bg-background border-border text-sm flex-1" />
                  <Select value={String(quickGasIdx)} onValueChange={v => {
                    const idx = Number(v);
                    setQuickGasIdx(idx);
                    if (idx >= 0) setAitInput(String(QUICK_GASES[idx].ait));
                  }}>
                    <SelectTrigger className="bg-background border-border w-36 text-xs"><SelectValue placeholder="Quick select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="-1" className="text-xs">Quick gas select…</SelectItem>
                      {QUICK_GASES.map((g, i) => (
                        <SelectItem key={i} value={String(i)} className="text-xs">{g.name} ({g.ait}°C)</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {tClass && (
                  <p className="text-xs text-muted-foreground">
                    AIT = {ait}°C → <strong className="text-foreground">{tClass.tc}</strong> (max surface temp {tClass.maxSurfTemp}°C) · {tClass.aitRange}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right — Classification Results */}
        <div className="space-y-4">
          <Card className={`border ${colorClass.split(" ").slice(0,2).join(" ")} bg-card/80`}>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-mono uppercase tracking-widest flex items-center gap-2">
                <Flame className="h-4 w-4 text-orange-400" />Classification Result
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 gap-3">
                <div className={`rounded-lg p-4 border ${colorClass} text-center`}>
                  <p className="text-xs uppercase opacity-70 mb-1">NEC 500 — Division Method</p>
                  <p className="text-2xl font-bold font-mono">{classification.necDiv}</p>
                </div>
                {matType !== "fiber" && (
                  <>
                    <div className={`rounded-lg p-3 border ${colorClass} text-center`}>
                      <p className="text-xs uppercase opacity-70 mb-1">NEC 505 / IEC 60079 — Zone Method</p>
                      <p className="text-xl font-bold font-mono">{matType === "gas-vapor" ? `Zone ${classification.iecZone}` : classification.iecZone}</p>
                    </div>
                    <div className={`rounded-lg p-3 border ${colorClass} text-center`}>
                      <p className="text-xs uppercase opacity-70 mb-1">ATEX / IECEx Category & EPL</p>
                      <p className="text-lg font-bold font-mono">{classification.category} · EPL {classification.epl}</p>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          {matType === "gas-vapor" && (
            <Card className="border-border/50 bg-card/50">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-mono uppercase tracking-widest">Equipment Requirements</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-muted-foreground font-mono">
                <div className="grid grid-cols-2 gap-2">
                  <div className="border border-border/40 rounded p-2">
                    <p className="text-foreground font-semibold">Gas Group</p>
                    <p>NEC: Group {group.nec500}</p>
                    <p>IEC: Group {group.iec}</p>
                    <p className="text-[10px] mt-1 opacity-70">Max exp. gap: {group.maxExpGap}</p>
                  </div>
                  <div className="border border-border/40 rounded p-2">
                    <p className="text-foreground font-semibold">Temperature Class</p>
                    {tClass ? (
                      <>
                        <p>{tClass.tc} (≤ {tClass.maxSurfTemp}°C surface)</p>
                        <p className="text-[10px] mt-1 opacity-70">{tClass.note}</p>
                      </>
                    ) : (
                      <p className="text-muted-foreground">Enter AIT above</p>
                    )}
                  </div>
                </div>
                <div className="border border-border/40 rounded p-2">
                  <p className="text-foreground font-semibold mb-1">Equipment Marking Required</p>
                  {classification.iecZone !== "N/A" && (
                    <p>
                      <span className="text-foreground">NEC (US):</span> {classification.necDiv}, Group {group.nec500}{tClass ? `, ${tClass.tc}` : ""}
                    </p>
                  )}
                  <p>
                    <span className="text-foreground">ATEX/IECEx:</span> ⓔx {classification.epl} II{group.iec.slice(2)} {tClass?.tc ?? "Tx"}
                  </p>
                  <p className="text-[10px] mt-1 opacity-70">{group.note}</p>
                </div>
                <div className="p-2 bg-amber-950/30 border border-amber-700/30 rounded text-amber-300 text-[10px]">
                  <AlertTriangle className="h-3 w-3 inline mr-1" />
                  This classification is for the area only. Equipment must additionally be rated for the specific protection method (Ex d, Ex e, Ex ia, etc.) required for the EPL. Always verify against the authority having jurisdiction (AHJ) and applicable installation standard (NEC, IEC 60079-14).
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Dust group note */}
      {matType === "dust" && (
        <Card className="border-border/50 bg-card/50">
          <CardContent className="pt-4 text-xs text-muted-foreground space-y-2">
            <p className="text-foreground font-semibold text-sm">NEC 500 Dust Classification Groups</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { g: "E", desc: "Metal dusts including aluminum, magnesium, and their alloys. Most conductive / highest risk." },
                { g: "F", desc: "Coal, carbon black, coke, charcoal. Moderately conductive." },
                { g: "G", desc: "Flour, starch, grain, wood, plastics, chemicals. Non-conducting; most common." },
              ].map(d => (
                <div key={d.g} className="border border-border/40 rounded p-2">
                  <p className="font-mono font-bold text-foreground">Group {d.g}</p>
                  <p>{d.desc}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Formula Reference */}
      <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors py-2 w-full">
          <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
          REGULATORY REFERENCE — IEC 60079-10-1 / NEC ARTICLE 500 / 505
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Card className="border-border/50 bg-card/50 mt-2">
            <CardContent className="pt-5 text-xs font-mono text-muted-foreground space-y-3">
              <div><p className="text-foreground mb-1">Zone 0 (IEC) / Division 1-continuous (NEC)</p><p>Ignitible concentration present continuously or for long periods during normal operation. &gt;1000 hr/yr typical. EPL Ga required (highest integrity).</p></div>
              <div><p className="text-foreground mb-1">Zone 1 (IEC) / Division 1-intermittent (NEC)</p><p>Ignitible concentration likely to occur during normal operation. 10–1000 hr/yr. EPL Gb required. Most common classification for process equipment proximity zones.</p></div>
              <div><p className="text-foreground mb-1">Zone 2 (IEC) / Division 2 (NEC)</p><p>Ignitible concentration not likely to occur in normal operation; if it does, it will exist only for a short period. &lt;10 hr/yr. EPL Gc required. Most common for general plant areas around Division 1 zones.</p></div>
              <div><p className="text-foreground mb-1">Temperature Class Selection</p><p>Equipment T-class max surface temp must be ≤ 2/3 × AIT of substance (NFPA 497). Conservative practice: T-class ≤ 80% of lowest AIT substance present.</p></div>
              <div><p className="text-foreground mb-1">NEC 505 vs IEC 60079-10-1 Equivalence</p><p>NEC Article 505 (adopted 1996) aligns with IEC zone system. Zone 0 ↔ Div 1 (worst case), Zone 1 ↔ Div 1, Zone 2 ↔ Div 2. IEC equipment marked Ex IIC T-class is acceptable for NEC 505 applications.</p></div>
              <div><p className="text-foreground mb-1">Standards Referenced</p><p>IEC 60079-10-1:2015 · IEC 60079-14:2013 (installation) · NEC (NFPA 70) Art. 500/505/506 · NFPA 497:2022 · NFPA 499:2021 · API RP 505:1997 · FM Global DS 7-43</p></div>
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>
      <div className="flex justify-end pt-1">
        <CitationExport
          toolName="Hazardous Area Classification"
          standard="Explosive Atmospheres — Classification of Areas — Flammable Gas"
          standardCode="IEC 60079-10-1 / NEC Art. 500 / NEC Art. 505 / NFPA 497"
          calcSummary={`${areaDesc || "Area"}: ${classification.necDiv}, ${matType === "gas-vapor" ? `Zone ${classification.iecZone}, Group ${group.nec500}/${group.iec}` : classification.iecZone}${tClass ? `, ${tClass.tc}` : ""}`}
        />
      </div>

      <AutoSpecAIPanel
        toolId="haz-area-class"
        context={`Area: "${areaDesc || "unspecified"}". Material type: ${matType}. Frequency: ${freq}. Classification: ${classification.necDiv} / Zone ${classification.iecZone}. Gas group: ${matType === "gas-vapor" ? `${group.nec500}/${group.iec}` : "N/A"}. T-class: ${tClass?.tc ?? "N/A"} (AIT=${ait}°C). EPL: ${classification.epl}.`}
      />
    </div>
  );
}
