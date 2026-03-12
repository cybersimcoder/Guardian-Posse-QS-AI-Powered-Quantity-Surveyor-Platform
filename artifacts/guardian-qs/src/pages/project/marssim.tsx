import { useState } from "react";
import { useRoute } from "wouter";
import {
  Radiation, Activity, CheckCircle, AlertTriangle, BookOpen,
  Plus, Bot, ChevronRight, BarChart2, Map, FlaskConical, Shield
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AiAssistModal } from "@/components/AiAssistModal";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const DEMO_SURVEYS = [
  {
    id: 1,
    surveyName: "Building 1 Final Status Survey",
    surveyType: "final_status",
    regulatoryFramework: "nrc_10cfr20",
    releaseScenario: "unrestricted",
    status: "survey_in_progress",
    dcglW: 5000,
    dcglEmc: 15000,
    dcglUnit: "dpm/100cm²",
    alphaValue: 0.05,
    betaValue: 0.10,
    totalSurveyUnits: 6,
    passingUnits: 3,
    failingUnits: 1,
    inconclusiveUnits: 2,
  },
  {
    id: 2,
    surveyName: "Site Soil Characterization Survey",
    surveyType: "characterization",
    regulatoryFramework: "epa_nirma",
    releaseScenario: "unrestricted",
    status: "data_analysis",
    dcglW: 5,
    dcglEmc: 15,
    dcglUnit: "pCi/g",
    alphaValue: 0.05,
    betaValue: 0.10,
    totalSurveyUnits: 12,
    passingUnits: 10,
    failingUnits: 0,
    inconclusiveUnits: 2,
  },
];

const DEMO_UNITS = [
  { id: 1, surveyId: 1, unitName: "Hot Cell Room A", classification: "class_1", unitType: "structure", areaM2: 85, minSampleCount: 7, actualSampleCount: 7, scanCoverage: 100, status: "pass" },
  { id: 2, surveyId: 1, unitName: "Storage Room B", classification: "class_1", unitType: "structure", areaM2: 45, minSampleCount: 7, actualSampleCount: 5, scanCoverage: 71, status: "in_progress" },
  { id: 3, surveyId: 1, unitName: "Corridor C", classification: "class_2", unitType: "structure", areaM2: 120, minSampleCount: 5, actualSampleCount: 5, scanCoverage: 25, status: "pass" },
  { id: 4, surveyId: 1, unitName: "Control Room D", classification: "class_2", unitType: "structure", areaM2: 200, minSampleCount: 5, actualSampleCount: 5, scanCoverage: 30, status: "fail" },
  { id: 5, surveyId: 1, unitName: "Office Area E", classification: "class_3", unitType: "structure", areaM2: 350, minSampleCount: 4, actualSampleCount: 4, scanCoverage: 10, status: "pass" },
  { id: 6, surveyId: 1, unitName: "Loading Dock F", classification: "class_1", unitType: "structure", areaM2: 75, minSampleCount: 7, actualSampleCount: 3, scanCoverage: 43, status: "in_progress" },
];

const REGULATORY_FRAMEWORKS = [
  { id: "epa_nirma", label: "EPA MARSSIM / NIRMA", agency: "EPA/NRC/DOE/DOD" },
  { id: "nrc_10cfr20", label: "NRC 10 CFR 20", agency: "Nuclear Regulatory Commission" },
  { id: "doe_doe_std_1098", label: "DOE-STD-1098", agency: "Department of Energy" },
  { id: "dod_arar", label: "DoD ARAR", agency: "Department of Defense" },
];

const statusConfig: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  pass: { label: "PASS", color: "bg-green-500/20 text-green-400 border-green-500/30", icon: <CheckCircle className="w-3 h-3" /> },
  fail: { label: "FAIL", color: "bg-destructive/20 text-destructive border-destructive/30", icon: <AlertTriangle className="w-3 h-3" /> },
  in_progress: { label: "In Progress", color: "bg-primary/20 text-primary border-primary/30", icon: <Activity className="w-3 h-3" /> },
  planned: { label: "Planned", color: "bg-border text-muted-foreground border-border", icon: <Map className="w-3 h-3" /> },
  inconclusive: { label: "Inconclusive", color: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30", icon: <AlertTriangle className="w-3 h-3" /> },
  complete: { label: "Complete", color: "bg-cyan-500/20 text-cyan-400 border-cyan-500/30", icon: <CheckCircle className="w-3 h-3" /> },
};

const classConfig: Record<string, { color: string; bg: string }> = {
  class_1: { color: "text-orange-400", bg: "bg-orange-500/10 border-orange-500/30" },
  class_2: { color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/30" },
  class_3: { color: "text-green-400", bg: "bg-green-500/10 border-green-500/30" },
};

export default function MarssimSurvey() {
  const [match, params] = useRoute("/projects/:id/marssim");
  const projectId = params?.id ? parseInt(params.id) : 1;

  const [activeSurvey, setActiveSurvey] = useState(DEMO_SURVEYS[0]);
  const [showNewSurvey, setShowNewSurvey] = useState(false);
  const [showNewUnit, setShowNewUnit] = useState(false);
  const [showRegulations, setShowRegulations] = useState(false);
  const [showAiAssist, setShowAiAssist] = useState(false);
  const [aiContext, setAiContext] = useState("new_survey");
  const [selectedUnit, setSelectedUnit] = useState<typeof DEMO_UNITS[0] | null>(null);

  // New survey form
  const [newSurvey, setNewSurvey] = useState({
    surveyName: "",
    surveyType: "final_status",
    regulatoryFramework: "epa_nirma",
    releaseScenario: "unrestricted",
    dcglW: "",
    dcglEmc: "",
    dcglUnit: "dpm/100cm²",
    alphaValue: "0.05",
    betaValue: "0.10",
    siteDescription: "",
  });

  // New unit form
  const [newUnit, setNewUnit] = useState({
    unitName: "",
    classification: "class_1",
    unitType: "structure",
    areaM2: "",
    location: "",
    notes: "",
  });

  const surveyUnits = DEMO_UNITS.filter(u => u.surveyId === activeSurvey.id);
  const completionPct = Math.round((activeSurvey.passingUnits / activeSurvey.totalSurveyUnits) * 100);

  const handleCreateSurvey = async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/projects/${projectId}/marssim/surveys`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newSurvey,
          dcglW: newSurvey.dcglW ? parseFloat(newSurvey.dcglW) : undefined,
          dcglEmc: newSurvey.dcglEmc ? parseFloat(newSurvey.dcglEmc) : undefined,
          alphaValue: parseFloat(newSurvey.alphaValue),
          betaValue: parseFloat(newSurvey.betaValue),
        }),
      });
      if (res.ok) setShowNewSurvey(false);
    } catch (err) {
      console.error("Failed to create survey:", err);
    }
  };

  const handleCreateUnit = async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/marssim/surveys/${activeSurvey.id}/units`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newUnit,
          areaM2: newUnit.areaM2 ? parseFloat(newUnit.areaM2) : undefined,
        }),
      });
      if (res.ok) setShowNewUnit(false);
    } catch (err) {
      console.error("Failed to create unit:", err);
    }
  };

  const handleRunTest = async (unitId: number) => {
    try {
      await fetch(`${BASE_URL}/api/marssim/units/${unitId}/statistical-test`, { method: "POST" });
    } catch (err) {
      console.error("Failed to run test:", err);
    }
  };

  const openAiAssist = (ctx: string) => {
    setAiContext(ctx);
    setShowAiAssist(true);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/20 flex items-center justify-center border border-orange-500/30">
              <Shield className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <h1 className="text-3xl font-display font-bold text-foreground">MARSSIM Surveys</h1>
              <p className="text-muted-foreground text-sm">Multi-Agency Radiation Survey & Site Investigation</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => setShowRegulations(true)} className="border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10">
            <BookOpen className="w-4 h-4 mr-2" /> Regulations
          </Button>
          <Button variant="outline" size="sm" onClick={() => openAiAssist("new_survey")} className="border-primary/30 text-primary hover:bg-primary/10">
            <Bot className="w-4 h-4 mr-2" /> AI Guide
          </Button>
          <Button onClick={() => setShowNewSurvey(true)} className="bg-orange-500 hover:bg-orange-600 text-white font-bold">
            <Plus className="w-4 h-4 mr-2" /> New Survey
          </Button>
        </div>
      </div>

      {/* Survey selector + stats */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Survey list */}
        <div className="space-y-3">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Active Surveys</p>
          {DEMO_SURVEYS.map(survey => (
            <button
              key={survey.id}
              onClick={() => setActiveSurvey(survey)}
              className={`w-full text-left p-4 rounded-xl border transition-all ${
                activeSurvey.id === survey.id
                  ? "border-orange-500/50 bg-orange-500/10"
                  : "border-border bg-card hover:border-border/80"
              }`}
            >
              <p className={`text-sm font-bold truncate ${activeSurvey.id === survey.id ? "text-orange-400" : "text-foreground"}`}>
                {survey.surveyName}
              </p>
              <div className="flex items-center gap-2 mt-1.5">
                <Badge className={`text-[10px] ${survey.surveyType === "final_status" ? "bg-orange-500/20 text-orange-400 border-orange-500/30" : "bg-blue-500/20 text-blue-400 border-blue-500/30"}`}>
                  {survey.surveyType === "final_status" ? "FSS" : survey.surveyType === "characterization" ? "Char." : "Scope"}
                </Badge>
                <span className="text-[10px] font-mono text-muted-foreground">{survey.totalSurveyUnits} units</span>
              </div>
              <Progress
                value={Math.round((survey.passingUnits / survey.totalSurveyUnits) * 100)}
                className="h-1 mt-2"
              />
            </button>
          ))}
        </div>

        {/* Survey details */}
        <div className="lg:col-span-3 space-y-6">
          {/* Summary cards */}
          <div className="grid grid-cols-4 gap-4">
            {[
              { label: "Total Units", value: activeSurvey.totalSurveyUnits, color: "text-foreground", icon: Map },
              { label: "Passing", value: activeSurvey.passingUnits, color: "text-green-400", icon: CheckCircle },
              { label: "Failing", value: activeSurvey.failingUnits, color: "text-destructive", icon: AlertTriangle },
              { label: "Inconclusive", value: activeSurvey.inconclusiveUnits, color: "text-yellow-400", icon: Activity },
            ].map(s => (
              <Card key={s.label} className="glass-panel border-border/50">
                <CardContent className="p-4">
                  <s.icon className={`w-4 h-4 mb-2 ${s.color}`} />
                  <p className={`text-2xl font-mono font-bold ${s.color}`}>{s.value}</p>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase mt-1">{s.label}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Survey metadata */}
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">Framework</p>
                  <p className="font-bold text-foreground">{REGULATORY_FRAMEWORKS.find(f => f.id === activeSurvey.regulatoryFramework)?.label || activeSurvey.regulatoryFramework}</p>
                </div>
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">Release Scenario</p>
                  <Badge className="bg-primary/10 text-primary border-primary/20 text-xs capitalize">{activeSurvey.releaseScenario.replace(/_/g, " ")}</Badge>
                </div>
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">DCGL_W</p>
                  <p className="font-mono font-bold text-orange-400">{activeSurvey.dcglW} {activeSurvey.dcglUnit}</p>
                </div>
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">DCGL_EMC</p>
                  <p className="font-mono font-bold text-orange-400">{activeSurvey.dcglEmc} {activeSurvey.dcglUnit}</p>
                </div>
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">α (Type I error)</p>
                  <p className="font-mono text-foreground">{activeSurvey.alphaValue}</p>
                </div>
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">β (Type II error)</p>
                  <p className="font-mono text-foreground">{activeSurvey.betaValue}</p>
                </div>
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">Survey Completion</p>
                  <p className="font-mono font-bold text-primary">{completionPct}%</p>
                </div>
                <div className="flex items-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openAiAssist("statistical_test")}
                    className="border-primary/30 text-primary hover:bg-primary/10 h-8 text-xs"
                  >
                    <Bot className="w-3 h-3 mr-1" /> Interpret Results
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Survey Units Table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Survey Units</h3>
              <Button
                size="sm"
                onClick={() => setShowNewUnit(true)}
                variant="outline"
                className="border-orange-500/30 text-orange-400 hover:bg-orange-500/10"
              >
                <Plus className="w-4 h-4 mr-1" /> Add Unit
              </Button>
            </div>

            <div className="space-y-2">
              {surveyUnits.map(unit => {
                const sc = statusConfig[unit.status] || statusConfig.planned;
                const cc = classConfig[unit.classification];
                const samplePct = Math.round((unit.actualSampleCount / unit.minSampleCount) * 100);

                return (
                  <div
                    key={unit.id}
                    className="bg-card border border-border rounded-xl p-4 hover:border-border/80 transition-colors cursor-pointer"
                    onClick={() => setSelectedUnit(selectedUnit?.id === unit.id ? null : unit)}
                  >
                    <div className="flex flex-col md:flex-row md:items-center gap-4">
                      {/* Class badge + name */}
                      <div className="flex items-center gap-3 flex-1">
                        <Badge className={`${cc.bg} ${cc.color} border text-[10px] font-mono shrink-0`}>
                          {unit.classification.replace("_", " ").toUpperCase()}
                        </Badge>
                        <div>
                          <p className="font-bold text-foreground">{unit.unitName}</p>
                          <p className="text-xs text-muted-foreground">{unit.unitType === "structure" ? "🏗 Structure" : "🌿 Land"} · {unit.areaM2} m²</p>
                        </div>
                      </div>

                      {/* Sample progress */}
                      <div className="flex-1 min-w-[160px]">
                        <div className="flex justify-between text-xs mb-1 font-mono">
                          <span className="text-muted-foreground">Samples</span>
                          <span className={samplePct >= 100 ? "text-primary" : "text-foreground"}>
                            {unit.actualSampleCount}/{unit.minSampleCount}
                          </span>
                        </div>
                        <Progress value={Math.min(samplePct, 100)} className="h-1.5" />
                      </div>

                      {/* Scan coverage */}
                      <div className="min-w-[120px]">
                        <div className="flex justify-between text-xs mb-1 font-mono">
                          <span className="text-muted-foreground">Scan</span>
                          <span>{unit.scanCoverage}%</span>
                        </div>
                        <Progress value={unit.scanCoverage} className="h-1.5" />
                      </div>

                      {/* Status + actions */}
                      <div className="flex items-center gap-3 shrink-0">
                        <Badge className={`${sc.color} text-[10px] flex items-center gap-1 border`}>
                          {sc.icon} {sc.label}
                        </Badge>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={e => { e.stopPropagation(); openAiAssist("classification"); }}
                          className="h-7 px-2 text-xs text-muted-foreground hover:text-primary"
                        >
                          <Bot className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>

                    {/* Expanded detail */}
                    {selectedUnit?.id === unit.id && (
                      <div className="mt-4 pt-4 border-t border-border grid grid-cols-2 md:grid-cols-4 gap-4 animate-in slide-in-from-top-2 duration-200">
                        <div>
                          <p className="text-[10px] font-mono text-muted-foreground uppercase">Min Samples Required</p>
                          <p className="font-mono font-bold text-foreground">{unit.minSampleCount}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-mono text-muted-foreground uppercase">Scan Coverage</p>
                          <p className="font-mono font-bold text-foreground">{unit.scanCoverage}%</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-mono text-muted-foreground uppercase">Area</p>
                          <p className="font-mono font-bold text-foreground">{unit.areaM2} m²</p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={e => { e.stopPropagation(); handleRunTest(unit.id); }}
                            className="h-8 text-xs bg-orange-500/20 text-orange-400 border border-orange-500/30 hover:bg-orange-500/30"
                            variant="outline"
                          >
                            <FlaskConical className="w-3 h-3 mr-1" /> Run WRS Test
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={e => { e.stopPropagation(); openAiAssist("measurement"); }}
                            className="h-8 text-xs border border-border hover:border-primary/30 hover:text-primary"
                          >
                            <Bot className="w-3 h-3 mr-1" /> Guidance
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* New Survey Modal */}
      <Dialog open={showNewSurvey} onOpenChange={setShowNewSurvey}>
        <DialogContent className="max-w-2xl bg-[#0d1424] border border-border max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="font-display text-xl flex items-center gap-3">
                <Shield className="w-5 h-5 text-orange-400" />
                New MARSSIM Survey
              </DialogTitle>
              <Button variant="ghost" size="icon" onClick={() => openAiAssist("new_survey")} className="text-primary hover:bg-primary/10">
                <Bot className="w-5 h-5" />
              </Button>
            </div>
          </DialogHeader>

          <div className="space-y-5 mt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase">Survey Name</Label>
              <Input
                value={newSurvey.surveyName}
                onChange={e => setNewSurvey(p => ({ ...p, surveyName: e.target.value }))}
                placeholder="e.g., Building 1 Final Status Survey"
                className="bg-background/50"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase">Survey Type</Label>
                <Select value={newSurvey.surveyType} onValueChange={v => setNewSurvey(p => ({ ...p, surveyType: v }))}>
                  <SelectTrigger className="bg-background/50">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="scoping">Scoping Survey</SelectItem>
                    <SelectItem value="characterization">Characterization Survey</SelectItem>
                    <SelectItem value="final_status">Final Status Survey (FSS)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase">Release Scenario</Label>
                <Select value={newSurvey.releaseScenario} onValueChange={v => setNewSurvey(p => ({ ...p, releaseScenario: v }))}>
                  <SelectTrigger className="bg-background/50">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unrestricted">Unrestricted (Residential) — 25 mrem/yr</SelectItem>
                    <SelectItem value="restricted_industrial">Restricted Industrial — 100 mrem/yr</SelectItem>
                    <SelectItem value="restricted_residential">Restricted Residential — 25 mrem/yr + ICs</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-mono text-muted-foreground uppercase">Regulatory Framework</Label>
                <Button variant="ghost" size="sm" onClick={() => openAiAssist("new_survey")} className="h-6 text-xs text-primary hover:bg-primary/10">
                  <Bot className="w-3 h-3 mr-1" /> Which applies?
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {REGULATORY_FRAMEWORKS.map(fw => (
                  <button
                    key={fw.id}
                    onClick={() => setNewSurvey(p => ({ ...p, regulatoryFramework: fw.id }))}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      newSurvey.regulatoryFramework === fw.id
                        ? "border-orange-500/50 bg-orange-500/10"
                        : "border-border hover:border-border/80 bg-card"
                    }`}
                  >
                    <p className={`text-sm font-bold ${newSurvey.regulatoryFramework === fw.id ? "text-orange-400" : "text-foreground"}`}>{fw.label}</p>
                    <p className="text-[10px] text-muted-foreground">{fw.agency}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 bg-orange-500/10 border border-orange-500/20 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-mono text-orange-400 uppercase tracking-wider">DCGL Parameters</p>
                <Button variant="ghost" size="sm" onClick={() => openAiAssist("measurement")} className="h-6 text-xs text-primary">
                  <Bot className="w-3 h-3 mr-1" /> What values?
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-mono text-muted-foreground uppercase">DCGL_W</Label>
                  <Input
                    value={newSurvey.dcglW}
                    onChange={e => setNewSurvey(p => ({ ...p, dcglW: e.target.value }))}
                    placeholder="e.g., 5000"
                    type="number"
                    className="bg-background/50 h-8 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-mono text-muted-foreground uppercase">DCGL_EMC</Label>
                  <Input
                    value={newSurvey.dcglEmc}
                    onChange={e => setNewSurvey(p => ({ ...p, dcglEmc: e.target.value }))}
                    placeholder="e.g., 15000"
                    type="number"
                    className="bg-background/50 h-8 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-mono text-muted-foreground uppercase">Unit</Label>
                  <Select value={newSurvey.dcglUnit} onValueChange={v => setNewSurvey(p => ({ ...p, dcglUnit: v }))}>
                    <SelectTrigger className="bg-background/50 h-8 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dpm/100cm²">dpm/100cm² (surface)</SelectItem>
                      <SelectItem value="pCi/g">pCi/g (soil)</SelectItem>
                      <SelectItem value="mrem/yr">mrem/yr (dose)</SelectItem>
                      <SelectItem value="Bq/cm²">Bq/cm² (SI)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase">α (Type I error rate)</Label>
                <Input
                  value={newSurvey.alphaValue}
                  onChange={e => setNewSurvey(p => ({ ...p, alphaValue: e.target.value }))}
                  placeholder="0.05"
                  type="number"
                  step="0.01"
                  className="bg-background/50"
                />
                <p className="text-[10px] text-muted-foreground">Standard: 0.05 (5% false positive rate)</p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase">β (Type II error rate)</Label>
                <Input
                  value={newSurvey.betaValue}
                  onChange={e => setNewSurvey(p => ({ ...p, betaValue: e.target.value }))}
                  placeholder="0.10"
                  type="number"
                  step="0.01"
                  className="bg-background/50"
                />
                <p className="text-[10px] text-muted-foreground">Standard: 0.10 (10% false negative rate)</p>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => setShowNewSurvey(false)} className="flex-1">Cancel</Button>
              <Button onClick={handleCreateSurvey} className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold">
                <Shield className="w-4 h-4 mr-2" /> Create Survey
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* New Survey Unit Modal */}
      <Dialog open={showNewUnit} onOpenChange={setShowNewUnit}>
        <DialogContent className="bg-[#0d1424] border border-border max-w-lg">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="font-display text-xl">Add Survey Unit</DialogTitle>
              <Button variant="ghost" size="icon" onClick={() => openAiAssist("survey_unit")} className="text-primary hover:bg-primary/10">
                <Bot className="w-5 h-5" />
              </Button>
            </div>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase">Unit Name</Label>
              <Input
                value={newUnit.unitName}
                onChange={e => setNewUnit(p => ({ ...p, unitName: e.target.value }))}
                placeholder="e.g., Hot Cell Room A"
                className="bg-background/50"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-mono text-muted-foreground uppercase">Classification</Label>
                  <Button variant="ghost" size="sm" onClick={() => openAiAssist("classification")} className="h-5 text-[10px] text-primary">
                    <Bot className="w-3 h-3 mr-1" /> Help
                  </Button>
                </div>
                <Select value={newUnit.classification} onValueChange={v => setNewUnit(p => ({ ...p, classification: v }))}>
                  <SelectTrigger className="bg-background/50">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="class_1">Class 1 — Highest potential (≤100 m² structure, ≤1,000 m² land)</SelectItem>
                    <SelectItem value="class_2">Class 2 — Low potential (≤400 m² structure)</SelectItem>
                    <SelectItem value="class_3">Class 3 — Negligible potential</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase">Unit Type</Label>
                <Select value={newUnit.unitType} onValueChange={v => setNewUnit(p => ({ ...p, unitType: v }))}>
                  <SelectTrigger className="bg-background/50">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="structure">Structure (building interior/surface)</SelectItem>
                    <SelectItem value="land">Land (soil/surface area)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Classification guidance card */}
            <div className={`p-3 rounded-lg border ${classConfig[newUnit.classification]?.bg}`}>
              <p className={`text-xs font-mono uppercase font-bold ${classConfig[newUnit.classification]?.color}`}>
                {newUnit.classification.replace("_", " ").toUpperCase()} — Minimum Requirements
              </p>
              <div className="grid grid-cols-3 gap-2 mt-2 text-[10px] font-mono text-muted-foreground">
                {newUnit.classification === "class_1" && <>
                  <span>Min samples: 7 (struct) / 10 (land)</span>
                  <span>Scan coverage: 100%</span>
                  <span>Max area: 100 m² / 1,000 m²</span>
                </>}
                {newUnit.classification === "class_2" && <>
                  <span>Min samples: 5 (struct) / 7 (land)</span>
                  <span>Scan coverage: 25%</span>
                  <span>Max area: 400 m² / 4,000 m²</span>
                </>}
                {newUnit.classification === "class_3" && <>
                  <span>Min samples: 4</span>
                  <span>Scan coverage: Judgmental</span>
                  <span>No prescribed max area</span>
                </>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase">Area (m²)</Label>
                <Input
                  value={newUnit.areaM2}
                  onChange={e => setNewUnit(p => ({ ...p, areaM2: e.target.value }))}
                  placeholder="e.g., 85"
                  type="number"
                  className="bg-background/50"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase">Location</Label>
                <Input
                  value={newUnit.location}
                  onChange={e => setNewUnit(p => ({ ...p, location: e.target.value }))}
                  placeholder="e.g., Building 1, Floor 2"
                  className="bg-background/50"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => setShowNewUnit(false)} className="flex-1">Cancel</Button>
              <Button onClick={handleCreateUnit} className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold">
                <Plus className="w-4 h-4 mr-2" /> Add Unit
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Regulations Panel */}
      <Dialog open={showRegulations} onOpenChange={setShowRegulations}>
        <DialogContent className="max-w-4xl bg-[#0d1424] border border-border max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-3">
              <BookOpen className="w-5 h-5 text-cyan-400" />
              MARSSIM Regulatory Reference
            </DialogTitle>
          </DialogHeader>

          <Tabs defaultValue="frameworks" className="mt-2">
            <TabsList className="bg-background/50 w-full">
              <TabsTrigger value="frameworks" className="flex-1 text-xs">Frameworks</TabsTrigger>
              <TabsTrigger value="criteria" className="flex-1 text-xs">Release Criteria</TabsTrigger>
              <TabsTrigger value="classification" className="flex-1 text-xs">Classification Guide</TabsTrigger>
              <TabsTrigger value="dcgls" className="flex-1 text-xs">Typical DCGLs</TabsTrigger>
            </TabsList>

            <TabsContent value="frameworks" className="mt-4 overflow-y-auto max-h-[50vh]">
              <div className="space-y-4">
                {[
                  { id: "epa_nirma", name: "EPA MARSSIM / NIRMA", agency: "EPA / NRC / DOE / DOD", limit: "Site-specific dose-based DCGLs", ref: "MARSSIM Rev. 1 (2000); EPA 402-R-20-001", desc: "The authoritative multi-agency framework for radiation surveys. Provides a graded approach based on site class (1, 2, 3). Used for NRC license terminations, EPA Superfund sites, and DOE facility releases." },
                  { id: "nrc_10cfr20", name: "NRC 10 CFR Part 20", agency: "Nuclear Regulatory Commission", limit: "25 mrem/yr (unrestricted) / 100 mrem/yr (restricted)", ref: "10 CFR 20 Subpart E; NRC Reg. Guide 1.179; NUREG-1700", desc: "Applies to NRC-licensed facilities seeking decommissioning and license termination. Uses the DandD dose modeling code to derive site-specific DCGLs. Final Status Survey Report required." },
                  { id: "doe_doe_std_1098", name: "DOE-STD-1098 / Order 458.1", agency: "Department of Energy", limit: "100 mrem/yr (all pathways); DOE derived concentration standards", ref: "DOE-STD-1098-2008; DOE Order 458.1; RESRAD code", desc: "Governs DOE facilities including the legacy weapons complex. Uses RESRAD dose modeling. Derived concentration standards (DCS) for surface and soil are nuclide-specific. Complex mixtures require sum-of-fractions analysis." },
                  { id: "dod_arar", name: "DoD ARAR Framework", agency: "Department of Defense", limit: "10⁻⁴ to 10⁻⁶ excess cancer risk; ≤1 rem/yr", ref: "DODI 4715.27; CERCLA Section 121; DoD UFP-QAPP", desc: "DoD sites use CERCLA Applicable or Relevant and Appropriate Requirements. Risk-based cleanup goals (10-4 to 10-6 excess cancer risk). Common contaminants: DU, radium dial paint, fission products, tritium." },
                ].map(fw => (
                  <div key={fw.id} className="bg-card border border-border rounded-xl p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-foreground">{fw.name}</p>
                        <p className="text-xs text-muted-foreground">{fw.agency}</p>
                      </div>
                      <Badge className="bg-cyan-500/20 text-cyan-400 border-cyan-500/30 text-[10px] shrink-0">{fw.limit}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{fw.desc}</p>
                    <p className="text-[10px] font-mono text-primary/70">📚 {fw.ref}</p>
                  </div>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="criteria" className="mt-4 overflow-y-auto max-h-[50vh]">
              <div className="space-y-4">
                {[
                  { scenario: "Unrestricted Release", limit: "25 mrem/yr", surface: "5,000 dpm/100cm² (β/γ) | 1,000 dpm/100cm² (α)", soil: "Nuclide-specific; e.g., Ra-226: 5 pCi/g, Th-230: 15 pCi/g", ic: "None required", badge: "bg-green-500/20 text-green-400" },
                  { scenario: "Restricted Industrial Release", limit: "100 mrem/yr", surface: "Higher DCGLs from site-specific modeling", soil: "Higher DCGLs with institutional controls", ic: "Required — deed restrictions, access control, 5-yr review", badge: "bg-yellow-500/20 text-yellow-400" },
                  { scenario: "NRC License Termination (Unrestricted)", limit: "25 mrem/yr above background", surface: "DandD model-derived; typically same as above", soil: "DandD model-derived; site-specific", ic: "None (unrestricted); groundwater ICs may apply", badge: "bg-primary/20 text-primary" },
                ].map(sc => (
                  <div key={sc.scenario} className="bg-card border border-border rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-foreground">{sc.scenario}</p>
                      <Badge className={`${sc.badge} border text-[10px]`}>{sc.limit}</Badge>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div className="bg-background/50 rounded-lg p-2">
                        <p className="font-mono text-muted-foreground mb-1 uppercase text-[10px]">Surface Limits</p>
                        <p className="text-foreground">{sc.surface}</p>
                      </div>
                      <div className="bg-background/50 rounded-lg p-2">
                        <p className="font-mono text-muted-foreground mb-1 uppercase text-[10px]">Soil Limits</p>
                        <p className="text-foreground">{sc.soil}</p>
                      </div>
                      <div className="bg-background/50 rounded-lg p-2">
                        <p className="font-mono text-muted-foreground mb-1 uppercase text-[10px]">Institutional Controls</p>
                        <p className="text-foreground">{sc.ic}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="classification" className="mt-4 overflow-y-auto max-h-[50vh]">
              <div className="space-y-4">
                {[
                  { class: "Class 1", color: "text-orange-400 border-orange-500/30 bg-orange-500/10", potential: "Highest", minStructure: 7, minLand: 10, scan: "100%", maxArea: "≤100 m² (structure) / ≤1,000 m² (land)", examples: ["Hot cells", "Rooms with contamination above background", "Radioactive waste storage", "Areas with spills/incidents", "Reactor coolant system areas"] },
                  { class: "Class 2", color: "text-yellow-400 border-yellow-500/30 bg-yellow-500/10", potential: "Low", minStructure: 5, minLand: 7, scan: "≥25%", maxArea: "≤400 m² (structure) / ≤4,000 m² (land)", examples: ["Adjacent to high-activity areas", "Occasional low-level RAD use", "Office areas in nuclear facilities", "Areas where RAD passed through", "Perimeter facility areas"] },
                  { class: "Class 3", color: "text-green-400 border-green-500/30 bg-green-500/10", potential: "Negligible", minStructure: 4, minLand: 4, scan: "Judgmental", maxArea: "No prescribed limit", examples: ["Parking lots remote from operations", "Administrative buildings (no RAD use)", "Grounds remote from operations", "Buffer zones", "Clean rooms with no contamination history"] },
                ].map(cls => (
                  <div key={cls.class} className={`border rounded-xl p-4 space-y-3 ${cls.color}`}>
                    <div className="flex items-center justify-between">
                      <p className={`font-bold font-display text-lg ${cls.color.split(" ")[0]}`}>{cls.class}</p>
                      <Badge className={`${cls.color} border text-[10px]`}>{cls.potential} Contamination Potential</Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div className="bg-background/30 rounded-lg p-2">
                        <p className="text-muted-foreground mb-1 text-[10px] uppercase font-mono">Min Samples</p>
                        <p className="font-mono font-bold">{cls.minStructure} (structure) / {cls.minLand} (land)</p>
                      </div>
                      <div className="bg-background/30 rounded-lg p-2">
                        <p className="text-muted-foreground mb-1 text-[10px] uppercase font-mono">Scan Coverage</p>
                        <p className="font-mono font-bold">{cls.scan}</p>
                      </div>
                      <div className="bg-background/30 rounded-lg p-2">
                        <p className="text-muted-foreground mb-1 text-[10px] uppercase font-mono">Max Area (guidance)</p>
                        <p className="font-mono">{cls.maxArea}</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-mono text-muted-foreground mb-1">Examples</p>
                      <div className="flex flex-wrap gap-1.5">
                        {cls.examples.map(ex => (
                          <span key={ex} className="text-[10px] px-2 py-0.5 bg-background/30 rounded-full">{ex}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="dcgls" className="mt-4 overflow-y-auto max-h-[50vh]">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left font-mono text-[10px] text-muted-foreground uppercase py-2 pr-3">Nuclide</th>
                      <th className="text-left font-mono text-[10px] text-muted-foreground uppercase py-2 pr-3">Type</th>
                      <th className="text-left font-mono text-[10px] text-muted-foreground uppercase py-2 pr-3">DCGL_W Surface (dpm/100cm²)</th>
                      <th className="text-left font-mono text-[10px] text-muted-foreground uppercase py-2 pr-3">Soil DCGL (pCi/g)</th>
                      <th className="text-left font-mono text-[10px] text-muted-foreground uppercase py-2">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { n: "Cs-137", t: "β/γ", surf: "5,000", soil: "3–15", note: "Most common; NaI or GM detection" },
                      { n: "Co-60", t: "β/γ", surf: "5,000", soil: "2–10", note: "Activation product in steel" },
                      { n: "Ra-226", t: "α + γ", surf: "1,000", soil: "5 (40 CFR §192)", note: "Radon progeny — ventilation concern" },
                      { n: "Th-230", t: "α", surf: "1,000", soil: "15 (40 CFR §192)", note: "Uranium mill tailings" },
                      { n: "U-238 (natural)", t: "α", surf: "1,000", soil: "35 pCi/g (NRC)", note: "Distinguish natural vs. enriched" },
                      { n: "Pu-239/240", t: "α", surf: "200", soil: "0.2–2", note: "Very low DCGL; field measurement difficult" },
                      { n: "Sr-90", t: "β", surf: "5,000", soil: "1–10", note: "Pure beta; proportional counter required" },
                      { n: "H-3 (Tritium)", t: "β (very low E)", surf: "N/A (gaseous)", soil: "20,000 pCi/L (water)", note: "Groundwater pathway dominant" },
                    ].map((row, i) => (
                      <tr key={i} className="border-b border-border/50 hover:bg-card/50">
                        <td className="py-2 pr-3 font-mono font-bold text-primary">{row.n}</td>
                        <td className="py-2 pr-3"><Badge variant="outline" className="text-[10px] font-mono">{row.t}</Badge></td>
                        <td className="py-2 pr-3 font-mono">{row.surf}</td>
                        <td className="py-2 pr-3 font-mono">{row.soil}</td>
                        <td className="py-2 text-xs text-muted-foreground">{row.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[10px] text-muted-foreground mt-4 p-3 bg-card rounded-lg border border-border">
                ⚠️ These are typical/guidance values. Site-specific DCGLs must be derived using approved dose modeling software (DandD, RESRAD, RESRAD-ONSITE) for the specific radionuclide mixture, site conditions, and release scenario. Always consult a qualified health physicist.
              </p>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* AI Assist Modal */}
      <AiAssistModal
        open={showAiAssist}
        onClose={() => setShowAiAssist(false)}
        context={aiContext}
        contextLabel={aiContext === "new_survey" ? "New Survey" : aiContext === "classification" ? "Classification" : aiContext === "measurement" ? "Measurements" : "Statistical Test"}
        currentData={selectedUnit ? { classification: selectedUnit.classification, unitType: selectedUnit.unitType } : undefined}
      />
    </div>
  );
}
