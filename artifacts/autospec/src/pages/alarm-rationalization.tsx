import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, ChevronDown, Plus, Trash2, FileText, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

// ISA-18.2-2016 §5.4 alarm priority classification
const PRIORITIES = [
  { key: "critical",  label: "Critical",  color: "text-red-400",    bg: "bg-red-400/10 border-red-400/30",    maxResponse: 5,   description: "Operator action required within 5 min; safe state may not be achievable" },
  { key: "high",      label: "High",      color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/30", maxResponse: 10, description: "Operator action required within 10 min to prevent or mitigate consequence" },
  { key: "medium",    label: "Medium",    color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/30", maxResponse: 30, description: "Operator action within 30 min; approaching operational limits" },
  { key: "low",       label: "Low",       color: "text-blue-400",   bg: "bg-blue-400/10 border-blue-400/30",   maxResponse: 999, description: "No immediate action required; informational / advisory" },
];

// ISA-18.2 §5.5 consequence classes that guide priority
const CONSEQUENCE_CLASSES = [
  "Safety — potential for personnel injury or fatality",
  "Environmental — potential regulatory violation / release",
  "Equipment — potential major equipment damage",
  "Quality / Production — significant production loss",
  "Informational — no direct consequence",
];

interface AlarmRow {
  id: number;
  tag: string;           // ISA-5.1 tag, e.g. PAH-101
  description: string;
  pv: string;            // process variable
  euLow: string;         // engineering unit range low
  euHigh: string;        // engineering unit range high
  eu: string;            // units (°F, psig, %)
  setpoint: string;      // alarm setpoint
  deadband: string;      // hysteresis
  priority: string;      // critical/high/medium/low
  pst: string;           // process safety time (min)
  responseTime: string;  // operator response time budget (min)
  consequence: string;   // consequence class
  correctiveAction: string;
}

let nextId = 10;

const DEFAULT_ALARMS: AlarmRow[] = [
  {
    id: 1, tag: "PAH-101", description: "Reactor vessel high pressure", pv: "Reactor pressure",
    euLow: "0", euHigh: "300", eu: "psig", setpoint: "250", deadband: "5",
    priority: "critical", pst: "10", responseTime: "5",
    consequence: "Safety — potential for personnel injury or fatality",
    correctiveAction: "Reduce feed rate; open bypass valve PV-101B; initiate ESD if pressure exceeds 270 psig",
  },
  {
    id: 2, tag: "TAHH-205", description: "Furnace tube high-high temperature", pv: "Tube skin temperature",
    euLow: "100", euHigh: "1200", eu: "°F", setpoint: "1050", deadband: "15",
    priority: "high", pst: "15", responseTime: "8",
    consequence: "Equipment — potential major equipment damage",
    correctiveAction: "Reduce fuel gas flow via FC-201; check TIC-205 output; prepare for controlled shutdown",
  },
  {
    id: 3, tag: "LAL-312", description: "Reflux drum low level", pv: "Drum level",
    euLow: "0", euHigh: "100", eu: "%", setpoint: "20", deadband: "3",
    priority: "medium", pst: "45", responseTime: "25",
    consequence: "Quality / Production — significant production loss",
    correctiveAction: "Increase reflux rate from FIC-312; check overhead condenser duty; reduce distillate rate",
  },
];

function validateTag(tag: string): { valid: boolean; decoded: string } {
  // ISA-5.1 tag structure: [Variable][Modifier][Function]-[Loop]-[Suffix]
  const match = tag.match(/^([A-Z]{1,2})([A-Z]?)([A-Z]{1,3})-?(\d{1,5})([A-Z]?)$/);
  if (!match) return { valid: false, decoded: "Invalid ISA-5.1 tag format" };

  const varMap: Record<string, string> = {
    A: "Analysis", B: "Burner", C: "Conductivity", D: "Density", E: "Voltage",
    F: "Flow", G: "Gauging", H: "Hand", I: "Current", J: "Power", K: "Time",
    L: "Level", M: "Moisture", N: "User-defined", P: "Pressure", Q: "Quantity",
    R: "Radiation", S: "Speed", T: "Temperature", U: "Multi-variable",
    V: "Vibration", W: "Weight", X: "Unclassified", Y: "Event", Z: "Position",
  };
  const funcMap: Record<string, string> = {
    A: "Alarm", C: "Controller", E: "Element", H: "High", HH: "High-High",
    I: "Indicator", L: "Low", LL: "Low-Low", R: "Recorder", S: "Switch",
    T: "Transmitter", V: "Valve", Y: "Relay",
  };
  const variable = varMap[match[1]] ?? match[1];
  const func = funcMap[match[3]] ?? match[3];
  const loop = match[4];
  const suffix = match[5] ? `, suffix ${match[5]}` : "";
  return { valid: true, decoded: `${variable} ${func}, Loop ${loop}${suffix}` };
}

function priorityFromConsequence(consequence: string): string {
  if (consequence.startsWith("Safety")) return "critical";
  if (consequence.startsWith("Environmental")) return "high";
  if (consequence.startsWith("Equipment")) return "high";
  if (consequence.startsWith("Quality")) return "medium";
  return "low";
}

export default function AlarmRationalization() {
  useEffect(() => { trackCalcUse("alarm-rationalization"); }, []);

  const [alarms, setAlarms] = useState<AlarmRow[]>(DEFAULT_ALARMS);
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [editId, setEditId]           = useState<number | null>(null);

  const addAlarm = () => {
    const id = nextId++;
    setAlarms(prev => [...prev, {
      id, tag: "", description: "", pv: "", euLow: "", euHigh: "", eu: "",
      setpoint: "", deadband: "", priority: "medium", pst: "", responseTime: "",
      consequence: CONSEQUENCE_CLASSES[3], correctiveAction: "",
    }]);
    setEditId(id);
  };

  const removeAlarm = (id: number) => setAlarms(prev => prev.filter(r => r.id !== id));
  const updateAlarm = (id: number, field: keyof AlarmRow, value: string) =>
    setAlarms(prev => prev.map(r => {
      if (r.id !== id) return r;
      const updated = { ...r, [field]: value };
      if (field === "consequence") updated.priority = priorityFromConsequence(value);
      return updated;
    }));

  const stats = useMemo(() => {
    const byPriority = { critical: 0, high: 0, medium: 0, low: 0 };
    let pstViolations = 0;
    let tagIssues = 0;
    let missingCorrectiveAction = 0;
    let priorityMismatches = 0;

    for (const a of alarms) {
      byPriority[a.priority as keyof typeof byPriority]++;
      const pst = parseFloat(a.pst) || 0;
      const rt  = parseFloat(a.responseTime) || 0;
      if (pst > 0 && rt > 0 && rt >= pst) pstViolations++;
      if (!validateTag(a.tag).valid && a.tag.length > 0) tagIssues++;
      if (!a.correctiveAction.trim()) missingCorrectiveAction++;
      const expectedPriority = priorityFromConsequence(a.consequence);
      if (expectedPriority !== a.priority) priorityMismatches++;
    }

    const total = alarms.length;
    // ISA-18.2 §5.3 alarm rate target: < 1 critical per 10 min → not directly checkable here
    // ISA-18.2 §5.4 distribution guidance: critical < 5%, high < 15%, medium ~70%, low ~15%
    const criticalPct = total > 0 ? (byPriority.critical / total) * 100 : 0;
    const highPct     = total > 0 ? (byPriority.high     / total) * 100 : 0;
    const criticalExcess = criticalPct > 5;
    const highExcess     = highPct > 15;

    return { byPriority, pstViolations, tagIssues, missingCorrectiveAction, priorityMismatches, total, criticalPct, highPct, criticalExcess, highExcess };
  }, [alarms]);

  const activePriority = PRIORITIES.find(p => p.key === (editId !== null ? alarms.find(a => a.id === editId)?.priority : ""));

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-3xl font-mono font-bold tracking-tighter uppercase">Alarm Rationalization</h1>
        <p className="text-muted-foreground mt-1 font-mono text-sm border-l-2 border-primary pl-3">
          ISA-18.2-2016 · alarm priority · setpoint basis · process safety time · corrective action
        </p>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {PRIORITIES.map(p => {
          const count = stats.byPriority[p.key as keyof typeof stats.byPriority];
          const pct   = stats.total > 0 ? ((count / stats.total) * 100).toFixed(0) : "0";
          return (
            <Card key={p.key} className={`border ${p.bg}`}>
              <CardContent className="pt-4 pb-3 text-center">
                <p className={`font-mono text-2xl font-bold ${p.color}`}>{count}</p>
                <p className={`font-mono text-xs uppercase ${p.color}`}>{p.label}</p>
                <p className="font-mono text-xs text-muted-foreground">{pct}% of total</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Compliance flags */}
      {(stats.pstViolations > 0 || stats.tagIssues > 0 || stats.missingCorrectiveAction > 0 || stats.priorityMismatches > 0 || stats.criticalExcess || stats.highExcess) && (
        <div className="space-y-2 mb-6">
          {stats.criticalExcess && (
            <div className="flex items-start gap-2 font-mono text-xs border border-red-400/30 bg-red-400/5 rounded-lg px-3 py-2">
              <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
              <span className="text-red-300">CRITICAL alarm count is {stats.criticalPct.toFixed(0)}% of total — ISA-18.2 §5.4 guidance targets &lt; 5%. Over-designation dilutes operator urgency. Review and reclassify as appropriate.</span>
            </div>
          )}
          {stats.highExcess && (
            <div className="flex items-start gap-2 font-mono text-xs border border-orange-400/30 bg-orange-400/5 rounded-lg px-3 py-2">
              <AlertTriangle className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
              <span className="text-orange-300">HIGH alarm count is {stats.highPct.toFixed(0)}% of total — ISA-18.2 §5.4 guidance targets &lt; 15%.</span>
            </div>
          )}
          {stats.pstViolations > 0 && (
            <div className="flex items-start gap-2 font-mono text-xs border border-yellow-400/30 bg-yellow-400/5 rounded-lg px-3 py-2">
              <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
              <span className="text-yellow-300">{stats.pstViolations} alarm(s) have operator response time ≥ Process Safety Time — ISA-18.2 §5.5 requires response time &lt; PST. Reduce setpoint gap, tighten response procedure, or reassess PST.</span>
            </div>
          )}
          {stats.priorityMismatches > 0 && (
            <div className="flex items-start gap-2 font-mono text-xs border border-yellow-400/30 bg-yellow-400/5 rounded-lg px-3 py-2">
              <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
              <span className="text-yellow-300">{stats.priorityMismatches} alarm(s) have priority inconsistent with declared consequence class — review priority assignments.</span>
            </div>
          )}
          {stats.tagIssues > 0 && (
            <div className="flex items-start gap-2 font-mono text-xs border border-blue-400/30 bg-blue-400/5 rounded-lg px-3 py-2">
              <AlertTriangle className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
              <span className="text-blue-300">{stats.tagIssues} tag(s) do not conform to ISA-5.1-2009 structure. Tags must identify measured variable, function, and loop number.</span>
            </div>
          )}
          {stats.missingCorrectiveAction > 0 && (
            <div className="flex items-start gap-2 font-mono text-xs border border-blue-400/30 bg-blue-400/5 rounded-lg px-3 py-2">
              <AlertTriangle className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
              <span className="text-blue-300">{stats.missingCorrectiveAction} alarm(s) missing documented corrective action — ISA-18.2 §5.4.4 requires a specific operator response for every alarm.</span>
            </div>
          )}
        </div>
      )}

      {/* Alarm Table */}
      <Card className="border-border mb-4">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 py-3">
          <CardTitle className="font-mono text-sm uppercase tracking-wider">Alarm Register — ISA-18.2 Rationalization Worksheet</CardTitle>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground">{stats.total} alarms</span>
            <Button size="sm" variant="outline" onClick={addAlarm} className="font-mono text-xs h-7">
              <Plus className="w-3.5 h-3.5 mr-1" />ADD ALARM
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-3 py-2 text-muted-foreground uppercase font-normal whitespace-nowrap">Tag</th>
                  <th className="text-left px-3 py-2 text-muted-foreground uppercase font-normal whitespace-nowrap">Description</th>
                  <th className="text-left px-3 py-2 text-muted-foreground uppercase font-normal whitespace-nowrap">Setpoint</th>
                  <th className="text-left px-3 py-2 text-muted-foreground uppercase font-normal whitespace-nowrap">Priority</th>
                  <th className="text-left px-3 py-2 text-muted-foreground uppercase font-normal whitespace-nowrap">PST (min)</th>
                  <th className="text-left px-3 py-2 text-muted-foreground uppercase font-normal whitespace-nowrap">Resp (min)</th>
                  <th className="text-left px-3 py-2 text-muted-foreground uppercase font-normal whitespace-nowrap">Status</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {alarms.map(alarm => {
                  const tagCheck    = validateTag(alarm.tag);
                  const pst         = parseFloat(alarm.pst) || 0;
                  const rt          = parseFloat(alarm.responseTime) || 0;
                  const pstOk       = pst > 0 && rt > 0 && rt < pst;
                  const pstFail     = pst > 0 && rt > 0 && rt >= pst;
                  const expectedPri = priorityFromConsequence(alarm.consequence);
                  const priOk       = expectedPri === alarm.priority;
                  const P           = PRIORITIES.find(p => p.key === alarm.priority)!;

                  const allOk = tagCheck.valid && (pstOk || pst === 0) && priOk && alarm.correctiveAction.trim().length > 0;

                  return (
                    <tr
                      key={alarm.id}
                      className={`cursor-pointer transition-colors ${editId === alarm.id ? "bg-primary/5" : "hover:bg-muted/20"}`}
                      onClick={() => setEditId(editId === alarm.id ? null : alarm.id)}
                    >
                      <td className="px-3 py-2.5">
                        <span className={tagCheck.valid || !alarm.tag ? "text-foreground" : "text-red-400"}>
                          {alarm.tag || <span className="text-muted-foreground italic">—</span>}
                        </span>
                        {tagCheck.valid && <p className="text-muted-foreground text-[10px]">{tagCheck.decoded}</p>}
                      </td>
                      <td className="px-3 py-2.5 max-w-[180px]">
                        <span className="line-clamp-1">{alarm.description || <span className="text-muted-foreground italic">—</span>}</span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{alarm.setpoint}{alarm.eu ? ` ${alarm.eu}` : ""}</td>
                      <td className="px-3 py-2.5">
                        <span className={`font-bold uppercase ${P.color}`}>{P.label}</span>
                        {!priOk && <p className="text-yellow-400 text-[10px]">expected {expectedPri}</p>}
                      </td>
                      <td className="px-3 py-2.5">{alarm.pst || "—"}</td>
                      <td className={`px-3 py-2.5 ${pstFail ? "text-red-400 font-bold" : ""}`}>{alarm.responseTime || "—"}</td>
                      <td className="px-3 py-2.5">
                        {allOk
                          ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400" />
                          : <XCircle className="w-3.5 h-3.5 text-yellow-400" />
                        }
                      </td>
                      <td className="px-3 py-2.5">
                        <button onClick={e => { e.stopPropagation(); removeAlarm(alarm.id); }} className="text-muted-foreground hover:text-red-400 transition-colors">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Expanded edit panel for selected alarm */}
      {editId !== null && (() => {
        const alarm = alarms.find(a => a.id === editId);
        if (!alarm) return null;
        const P = PRIORITIES.find(p => p.key === alarm.priority)!;
        const tagCheck = validateTag(alarm.tag);
        const pst = parseFloat(alarm.pst) || 0;
        const rt  = parseFloat(alarm.responseTime) || 0;
        return (
          <Card className={`border mb-4 ${P.bg}`}>
            <CardHeader className="pb-3">
              <CardTitle className={`font-mono text-sm uppercase tracking-wider ${P.color}`}>
                Editing: {alarm.tag || "New Alarm"} — {P.label} Priority
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
              <div className="space-y-3">
                <div>
                  <Label className="text-muted-foreground uppercase">Tag (ISA-5.1)</Label>
                  <Input value={alarm.tag} onChange={e => updateAlarm(alarm.id, "tag", e.target.value)} className="font-mono text-xs mt-1" placeholder="PAH-101" />
                  <p className={`text-[10px] mt-1 ${tagCheck.valid ? "text-green-400" : alarm.tag ? "text-red-400" : "text-muted-foreground"}`}>
                    {alarm.tag ? tagCheck.decoded : "Enter ISA-5.1 formatted tag"}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground uppercase">Description</Label>
                  <Input value={alarm.description} onChange={e => updateAlarm(alarm.id, "description", e.target.value)} className="font-mono text-xs mt-1" placeholder="Reactor vessel high pressure" />
                </div>
                <div>
                  <Label className="text-muted-foreground uppercase">Process Variable</Label>
                  <Input value={alarm.pv} onChange={e => updateAlarm(alarm.id, "pv", e.target.value)} className="font-mono text-xs mt-1" placeholder="Reactor pressure" />
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <Label className="text-muted-foreground uppercase">EU Low</Label>
                    <Input value={alarm.euLow} onChange={e => updateAlarm(alarm.id, "euLow", e.target.value)} className="font-mono text-xs mt-1" type="number" />
                  </div>
                  <div className="flex-1">
                    <Label className="text-muted-foreground uppercase">EU High</Label>
                    <Input value={alarm.euHigh} onChange={e => updateAlarm(alarm.id, "euHigh", e.target.value)} className="font-mono text-xs mt-1" type="number" />
                  </div>
                  <div className="w-20">
                    <Label className="text-muted-foreground uppercase">Units</Label>
                    <Input value={alarm.eu} onChange={e => updateAlarm(alarm.id, "eu", e.target.value)} className="font-mono text-xs mt-1" placeholder="psig" />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex gap-2">
                  <div className="flex-1">
                    <Label className="text-muted-foreground uppercase">Setpoint</Label>
                    <Input value={alarm.setpoint} onChange={e => updateAlarm(alarm.id, "setpoint", e.target.value)} className="font-mono text-xs mt-1" type="number" />
                  </div>
                  <div className="w-24">
                    <Label className="text-muted-foreground uppercase">Deadband</Label>
                    <Input value={alarm.deadband} onChange={e => updateAlarm(alarm.id, "deadband", e.target.value)} className="font-mono text-xs mt-1" type="number" />
                  </div>
                </div>
                <div>
                  <Label className="text-muted-foreground uppercase">Consequence Class</Label>
                  <Select value={alarm.consequence} onValueChange={v => updateAlarm(alarm.id, "consequence", v)}>
                    <SelectTrigger className="font-mono text-xs mt-1 h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CONSEQUENCE_CLASSES.map(c => <SelectItem key={c} value={c} className="font-mono text-xs">{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-muted-foreground uppercase">Priority (ISA-18.2 §5.4)</Label>
                  <Select value={alarm.priority} onValueChange={v => updateAlarm(alarm.id, "priority", v)}>
                    <SelectTrigger className="font-mono text-xs mt-1 h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIORITIES.map(p => <SelectItem key={p.key} value={p.key} className="font-mono text-xs">{p.label} — {p.description.slice(0, 55)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <Label className="text-muted-foreground uppercase">Process Safety Time (min)</Label>
                    <Input value={alarm.pst} onChange={e => updateAlarm(alarm.id, "pst", e.target.value)} className="font-mono text-xs mt-1" type="number" />
                    <p className="text-[10px] text-muted-foreground mt-1">Time from initiating event to consequence</p>
                  </div>
                  <div className="flex-1">
                    <Label className={`uppercase ${pst > 0 && rt >= pst ? "text-red-400" : "text-muted-foreground"}`}>Response Budget (min)</Label>
                    <Input value={alarm.responseTime} onChange={e => updateAlarm(alarm.id, "responseTime", e.target.value)} className={`font-mono text-xs mt-1 ${pst > 0 && rt >= pst ? "border-red-400" : ""}`} type="number" />
                    {pst > 0 && rt > 0 && (
                      <p className={`text-[10px] mt-1 ${rt < pst ? "text-green-400" : "text-red-400"}`}>
                        {rt < pst ? `✓ ${(pst - rt).toFixed(0)} min margin to PST` : `✗ Response exceeds PST by ${(rt - pst).toFixed(0)} min`}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <Label className="text-muted-foreground uppercase">Corrective Action (ISA-18.2 §5.4.4)</Label>
                  <textarea
                    value={alarm.correctiveAction}
                    onChange={e => updateAlarm(alarm.id, "correctiveAction", e.target.value)}
                    className="w-full mt-1 bg-background border border-input rounded-md px-3 py-2 font-mono text-xs resize-none focus:outline-none focus:ring-1 focus:ring-ring"
                    rows={5}
                    placeholder="Describe the specific operator actions required when this alarm activates. Be explicit: which valve, which setpoint, which sequence. Operators must be able to act from this description alone."
                  />
                  {!alarm.correctiveAction.trim() && (
                    <p className="text-[10px] text-yellow-400 mt-1">Required — ISA-18.2 mandates documented corrective action for every alarm.</p>
                  )}
                </div>
                {/* Priority guidance */}
                <div className={`rounded-lg px-3 py-2 text-[10px] ${P.bg} font-mono`}>
                  <p className={`font-bold uppercase ${P.color}`}>{P.label} — Max response: {P.maxResponse === 999 ? "flexible" : `${P.maxResponse} min`}</p>
                  <p className="text-muted-foreground mt-0.5">{P.description}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })()}

      {/* Formula reference */}
      <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors w-full py-2">
          <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
          ISA-18.2 ALARM MANAGEMENT STANDARD REFERENCE
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Card className="border-border mt-2">
            <CardContent className="pt-4 font-mono text-xs space-y-3 text-muted-foreground">
              <div>
                <p className="text-foreground font-bold mb-1">ISA-18.2 §5.4 — Priority Classification</p>
                <p>Critical: operator response required &lt; 5 min to prevent consequence</p>
                <p>High: response required &lt; 10 min; approaching trip or equipment limit</p>
                <p>Medium: response required &lt; 30 min; approaching operational boundary</p>
                <p>Low: advisory; no time-critical action required</p>
              </div>
              <div>
                <p className="text-foreground font-bold mb-1">ISA-18.2 §5.4 — Priority Distribution Targets</p>
                <p>Critical: &lt; 5% of all alarms | High: &lt; 15% | Medium/Low: remaining ~80%</p>
                <p>If critical alarms exceed 5%, operators face alarm flood conditions.</p>
              </div>
              <div>
                <p className="text-foreground font-bold mb-1">ISA-18.2 §5.5 — Process Safety Time (PST)</p>
                <p>PST = time from initiating event to point of no return for the consequence.</p>
                <p>Operator response time budget must be &lt; PST. Budget includes: alarm detection, operator recognition, decision, and physical action time.</p>
              </div>
              <div>
                <p className="text-foreground font-bold mb-1">ISA-5.1-2009 — Instrument Tag Format</p>
                <p>Format: [Measured Variable][Modifier][Function]-[Loop Number][Suffix]</p>
                <p>Examples: PAH-101 (Pressure Alarm High, Loop 101); TAHH-205A (Temperature Alarm High-High, Loop 205, Suffix A)</p>
              </div>
              <p className="pt-1 border-t border-border/50">Standards: ISA-18.2-2016 "Management of Alarm Systems for the Process Industries"; ISA-5.1-2009 "Instrumentation Symbols and Identification".</p>
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>
      <div className="flex justify-end pt-1 max-w-5xl mx-auto px-6">
        <CitationExport
          toolName="Alarm Rationalization Worksheet"
          standard="Management of Alarm Systems for the Process Industries"
          standardCode="ISA-18.2 / IEC 62682"
          calcSummary={`Total alarms: ${stats.total}, Critical: ${stats.byPriority.critical}, High: ${stats.byPriority.high}, PST violations: ${stats.pstViolations}`}
        />
      </div>

      <AutoSpecAIPanel
        toolName="ISA-18.2 Alarm Rationalization"
        context={`Total alarms: ${stats.total}. Critical: ${stats.byPriority.critical}, High: ${stats.byPriority.high}, Medium: ${stats.byPriority.medium}, Low: ${stats.byPriority.low}. PST violations: ${stats.pstViolations}. Tag issues: ${stats.tagIssues}. Missing corrective actions: ${stats.missingCorrectiveAction}.`}
      />
    </div>
  );
}
