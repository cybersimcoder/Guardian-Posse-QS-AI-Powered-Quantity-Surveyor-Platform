import { useState } from "react";
import { useRoute } from "wouter";
import {
  Radiation, Activity, CheckCircle, AlertTriangle, BookOpen,
  Plus, Bot, BarChart2, FlaskConical, Shield, Clock, Building2,
  Layers, Zap, ChevronDown, ChevronRight, X, Download, History,
  Eye, Database, FileText, MapPin, Hash, User, Calendar, Gauge,
  Thermometer, Microscope, TrendingUp
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { AiAssistModal } from "@/components/AiAssistModal";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ── Constants ─────────────────────────────────────────────────────────────────
const BUILDINGS = ["B1", "B2", "B3", "B4", "Core"];
const FLOORS = ["1", "2", "3", "4", "5"];
const SURFACES = ["Floor", "Wall-N", "Wall-S", "Wall-E", "Wall-W", "Ceiling", "Equipment", "Pipe/Duct"];
const INSTRUMENTS = [
  "Ludlum 2241-2 w/ 44-9 pancake",
  "Ludlum 3 w/ 44-9",
  "Mirion RDS-31",
  "Canberra SPA-3",
  "Thermo FH-40GL",
  "Alnor 8500",
  "Bicron RSO-5",
  "Other (specify in notes)",
];
const HOT_ROOMS = ["2013 Cell", "Rm 3017", "Rm 2007"];
const ISOTOPES = ["C-14", "H-3"];

// Grid row letters A–N (14 positions covers one hot room)
const GRID_ROWS = "ABCDEFGHIJKLMN".split("");
const GRID_COLS = ["a", "b", "c", "d", "e", "f"];

// ── Demo data ─────────────────────────────────────────────────────────────────
const DEMO_SCANS = [
  { id: 1, date: "2026-03-10", building: "Core", floor: "2", room: "2013 Cell", grid: "Aa1", surveyUnit: "Core-2013-Aa1", surface: "Floor", instrument: "Ludlum 2241-2 w/ 44-9 pancake", serial: "SN-4421", surveyor: "J. Mitchell", calDate: "2026-01-15", bgCpm: 42, readingCpm: 1840, areaCovered: 3, scanType: "time_frisk", elevated: true, notes: "Hot spot centre of grid. 1-min static." },
  { id: 2, date: "2026-03-10", building: "Core", floor: "2", room: "2013 Cell", grid: "Aa2", surveyUnit: "Core-2013-Aa2", surface: "Wall-N", instrument: "Ludlum 2241-2 w/ 44-9 pancake", serial: "SN-4421", surveyor: "J. Mitchell", calDate: "2026-01-15", bgCpm: 40, readingCpm: 3120, areaCovered: 3, scanType: "time_frisk", elevated: true, notes: "" },
  { id: 3, date: "2026-03-10", building: "Core", floor: "2", room: "2013 Cell", grid: "Ab1", surveyUnit: "Core-2013-Ab1", surface: "Floor", instrument: "Ludlum 2241-2 w/ 44-9 pancake", serial: "SN-4421", surveyor: "J. Mitchell", calDate: "2026-01-15", bgCpm: 41, readingCpm: 890, areaCovered: 3, scanType: "direct_scan", elevated: false, notes: "" },
  { id: 4, date: "2026-03-11", building: "B3", floor: "3", room: "Rm 3017", grid: "Ga1", surveyUnit: "B3-3017-Ga1", surface: "Floor", instrument: "Ludlum 2241-2 w/ 44-9 pancake", serial: "SN-4421", surveyor: "R. Torres", calDate: "2026-01-15", bgCpm: 38, readingCpm: 620, areaCovered: 3, scanType: "direct_scan", elevated: false, notes: "" },
  { id: 5, date: "2026-03-11", building: "B2", floor: "2", room: "Rm 2007", grid: "Ca1", surveyUnit: "B2-2007-Ca1", surface: "Ceiling", instrument: "Ludlum 2241-2 w/ 44-9 pancake", serial: "SN-4421", surveyor: "R. Torres", calDate: "2026-01-15", bgCpm: 37, readingCpm: 480, areaCovered: 3, scanType: "direct_scan", elevated: false, notes: "" },
];

const DEMO_SMEARS = [
  { id: 1, date: "2026-03-10", building: "Core", floor: "2", room: "2013 Cell", grid: "Aa1", surveyUnit: "Core-2013-Aa1", surface: "Floor", surveyor: "J. Mitchell", calDate: "2026-01-15", bgDpm: 18, alphaDpm: 0, betaDpm: 4200, h3Dpm: 12800, c14Dpm: 3900, elevated: true, lscBatch: "LSC-2026-001", notes: "H-3 elevated. C-14 at DCGL." },
  { id: 2, date: "2026-03-10", building: "Core", floor: "2", room: "2013 Cell", grid: "Aa2", surveyUnit: "Core-2013-Aa2", surface: "Wall-N", surveyor: "J. Mitchell", calDate: "2026-01-15", bgDpm: 17, alphaDpm: 0, betaDpm: 5800, h3Dpm: 18400, c14Dpm: 5100, elevated: true, lscBatch: "LSC-2026-001", notes: "Both isotopes above DCGL_W." },
  { id: 3, date: "2026-03-11", building: "B3", floor: "3", room: "Rm 3017", grid: "Ga1", surveyUnit: "B3-3017-Ga1", surface: "Floor", surveyor: "R. Torres", calDate: "2026-01-15", bgDpm: 15, alphaDpm: 0, betaDpm: 220, h3Dpm: 890, c14Dpm: 410, elevated: false, lscBatch: "LSC-2026-002", notes: "" },
];

const DEMO_HOT_ZONE = [
  { id: 1, room: "2013 Cell", building: "Core", floor: "2", grid: "Aa1", surveyUnit: "Core-2013-Aa1", scanCpm: 1840, bgCpm: 42, netCpm: 1798, smearH3: 12800, smearC14: 3900, dcglStatus: "EXCEEDS DCGL_W", adjacent: ["Rm 2014", "Corridor 2E", "Service Shaft 2-A"], action: "Remediation required" },
  { id: 2, room: "2013 Cell", building: "Core", floor: "2", grid: "Aa2", surveyUnit: "Core-2013-Aa2", scanCpm: 3120, bgCpm: 40, netCpm: 3080, smearH3: 18400, smearC14: 5100, dcglStatus: "EXCEEDS DCGL_EMC", adjacent: ["Rm 2014", "Corridor 2E"], action: "Immediate HP notification — EMC exceeded" },
  { id: 3, room: "Rm 3017", building: "B3", floor: "3", grid: "Ga1", surveyUnit: "B3-3017-Ga1", scanCpm: 620, bgCpm: 38, netCpm: 582, smearH3: 890, smearC14: 410, dcglStatus: "BELOW DCGL_W", adjacent: ["Rm 3018", "Rm 3016", "Corridor 3B"], action: "Continue survey" },
  { id: 4, room: "Rm 2007", building: "B2", floor: "2", grid: "Ca1", surveyUnit: "B2-2007-Ca1", scanCpm: 480, bgCpm: 37, netCpm: 443, smearH3: 1200, smearC14: 380, dcglStatus: "BELOW DCGL_W", adjacent: ["Rm 2008", "Rm 2006", "Corridor 2A"], action: "Continue survey" },
];

const HISTORICAL_REPORTS = [
  { id: 1, date: "2025-11-15", title: "Scoping Survey — Building Core / Hot Cell", author: "J. Mitchell, CHP", type: "Scoping", pages: 34, status: "Approved" },
  { id: 2, date: "2026-01-20", title: "Characterisation Survey — Rm 3017 & 2007", author: "R. Torres, RSO", type: "Characterisation", pages: 62, status: "Approved" },
  { id: 3, date: "2026-02-28", title: "Interim Radiation Survey — 2013 Cell Perimeter", author: "J. Mitchell, CHP", type: "Interim", pages: 18, status: "Under Review" },
  { id: 4, date: "2026-03-01", title: "Background Reference Area Baseline — All Buildings", author: "Survey Team", type: "Reference", pages: 12, status: "Approved" },
];

// ── Types ─────────────────────────────────────────────────────────────────────
type ScanEntry = typeof DEMO_SCANS[0];
type SmearEntry = typeof DEMO_SMEARS[0];

// ── Colour helpers ─────────────────────────────────────────────────────────────
const AGENT_STYLE: Record<string, string> = {
  blue: "border-blue-500/30 bg-blue-500/10 text-blue-400",
  teal: "border-teal-500/30 bg-teal-500/10 text-teal-400",
  violet: "border-violet-500/30 bg-violet-500/10 text-violet-400",
  orange: "border-orange-500/30 bg-orange-500/10 text-orange-400",
};

const DCGL_STYLE: Record<string, string> = {
  "EXCEEDS DCGL_EMC": "bg-red-900/30 text-red-400 border-red-500/40",
  "EXCEEDS DCGL_W": "bg-orange-900/30 text-orange-400 border-orange-500/40",
  "BELOW DCGL_W": "bg-green-900/20 text-green-400 border-green-500/30",
};

// ── Helpers ────────────────────────────────────────────────────────────────────
function buildSurveyUnit(building: string, room: string, gridRow: string, gridCol: string, gridPos: string) {
  const bCode = building.replace(/\s/g, "");
  const rCode = room.replace(/[^0-9A-Za-z]/g, "");
  return `${bCode}-${rCode}-${gridRow}${gridCol}${gridPos}`;
}

// ── Empty form states ─────────────────────────────────────────────────────────
const emptyScan = () => ({
  date: new Date().toISOString().slice(0, 10),
  building: "Core", floor: "2", room: "2013 Cell",
  gridRow: "A", gridCol: "a", gridPos: "1",
  surface: "Floor", instrument: INSTRUMENTS[0], serial: "",
  surveyor: "", calDate: "", bgCpm: "", readingCpm: "", areaCovered: "3",
  scanType: "direct_scan" as "direct_scan" | "time_frisk",
  notes: "",
});

const emptySmear = () => ({
  date: new Date().toISOString().slice(0, 10),
  building: "Core", floor: "2", room: "2013 Cell",
  gridRow: "A", gridCol: "a", gridPos: "1",
  surface: "Floor", surveyor: "", calDate: "", bgDpm: "",
  alphaDpm: "", betaDpm: "", h3Dpm: "", c14Dpm: "", lscBatch: "", notes: "",
});

// ── Main Component ─────────────────────────────────────────────────────────────
export default function MarssimSurvey() {
  const [, params] = useRoute("/projects/:id/marssim");
  const projectId = params?.id ? parseInt(params.id) : 1;

  const [activeTab, setActiveTab] = useState("overview");
  const [showAiAssist, setShowAiAssist] = useState(false);

  // Sheet 1 state
  const [scans, setScans] = useState<ScanEntry[]>(DEMO_SCANS);
  const [showScanModal, setShowScanModal] = useState(false);
  const [scanForm, setScanForm] = useState(emptyScan());
  const [scanSaving, setScanSaving] = useState(false);

  // Sheet 2 state
  const [smears, setSmears] = useState<SmearEntry[]>(DEMO_SMEARS);
  const [showSmearModal, setShowSmearModal] = useState(false);
  const [smearForm, setSmearForm] = useState(emptySmear());
  const [smearSaving, setSmearSaving] = useState(false);

  // Overview intelligence state
  const [intelligenceResult, setIntelligenceResult] = useState<any>(null);
  const [runningIntelligence, setRunningIntelligence] = useState(false);
  const [surveyPhase, setSurveyPhase] = useState("characterization");
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);

  // Stats
  const elevatedScans = scans.filter(s => s.elevated).length;
  const elevatedSmears = smears.filter(s => s.elevated).length;
  const hotZoneExceedances = DEMO_HOT_ZONE.filter(h => h.dcglStatus.startsWith("EXCEEDS")).length;

  // ── Auto-compose Survey Unit ────────────────────────────────────────────────
  const scanSurveyUnit = buildSurveyUnit(scanForm.building, scanForm.room, scanForm.gridRow, scanForm.gridCol, scanForm.gridPos);
  const smearSurveyUnit = buildSurveyUnit(smearForm.building, smearForm.room, smearForm.gridRow, smearForm.gridCol, smearForm.gridPos);

  // ── Handlers ────────────────────────────────────────────────────────────────
  const runIntelligence = async () => {
    setRunningIntelligence(true);
    try {
      const res = await fetch(`${BASE_URL}/api/marssim/decommission-intelligence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buildings: 4, coreHot: true, totalSqFt: 32000, floors: 5,
          hotRooms: HOT_ROOMS, isotopes: ISOTOPES,
          scansCompleted: scans.length, smearsTaken: smears.length,
          hotZoneEntries: DEMO_HOT_ZONE.length, surveyPhase,
        }),
      });
      if (res.ok) setIntelligenceResult(await res.json());
    } finally {
      setRunningIntelligence(false);
    }
  };

  const saveScan = () => {
    setScanSaving(true);
    setTimeout(() => {
      const bg = parseInt(scanForm.bgCpm) || 0;
      const reading = parseInt(scanForm.readingCpm) || 0;
      const net = reading - bg;
      const elevated = net > 500;
      const newEntry: ScanEntry = {
        id: Date.now(),
        date: scanForm.date, building: scanForm.building, floor: scanForm.floor,
        room: scanForm.room, grid: `${scanForm.gridRow}${scanForm.gridCol}${scanForm.gridPos}`,
        surveyUnit: scanSurveyUnit, surface: scanForm.surface,
        instrument: scanForm.instrument, serial: scanForm.serial,
        surveyor: scanForm.surveyor, calDate: scanForm.calDate,
        bgCpm: bg, readingCpm: reading, areaCovered: parseFloat(scanForm.areaCovered) || 3,
        scanType: scanForm.scanType, elevated, notes: scanForm.notes,
      };
      setScans(prev => [newEntry, ...prev]);
      setScanSaving(false);
      setShowScanModal(false);
      setScanForm(emptyScan());
    }, 600);
  };

  const saveSmear = () => {
    setSmearSaving(true);
    setTimeout(() => {
      const h3 = parseInt(smearForm.h3Dpm) || 0;
      const c14 = parseInt(smearForm.c14Dpm) || 0;
      const elevated = h3 > 10000 || c14 > 5000;
      const newEntry: SmearEntry = {
        id: Date.now(),
        date: smearForm.date, building: smearForm.building, floor: smearForm.floor,
        room: smearForm.room, grid: `${smearForm.gridRow}${smearForm.gridCol}${smearForm.gridPos}`,
        surveyUnit: smearSurveyUnit, surface: smearForm.surface,
        surveyor: smearForm.surveyor, calDate: smearForm.calDate,
        bgDpm: parseInt(smearForm.bgDpm) || 0,
        alphaDpm: parseInt(smearForm.alphaDpm) || 0,
        betaDpm: parseInt(smearForm.betaDpm) || 0,
        h3Dpm: h3, c14Dpm: c14, elevated,
        lscBatch: smearForm.lscBatch, notes: smearForm.notes,
      };
      setSmears(prev => [newEntry, ...prev]);
      setSmearSaving(false);
      setShowSmearModal(false);
      setSmearForm(emptySmear());
    }, 600);
  };

  // ── Reusable form section ──────────────────────────────────────────────────
  function LocationFields({ form, setForm }: { form: any; setForm: any }) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-3">
          <div className="space-y-1.5">
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Date</Label>
            <Input type="date" value={form.date} onChange={e => setForm((p: any) => ({ ...p, date: e.target.value }))} className="bg-background/50 text-xs" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Building</Label>
            <Select value={form.building} onValueChange={v => setForm((p: any) => ({ ...p, building: v }))}>
              <SelectTrigger className="bg-background/50 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{BUILDINGS.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Floor</Label>
            <Select value={form.floor} onValueChange={v => setForm((p: any) => ({ ...p, floor: v }))}>
              <SelectTrigger className="bg-background/50 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{FLOORS.map(f => <SelectItem key={f} value={f}>Floor {f}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Room / Area</Label>
            <Input value={form.room} onChange={e => setForm((p: any) => ({ ...p, room: e.target.value }))} placeholder="e.g. 2013 Cell" className="bg-background/50 text-xs" />
          </div>
        </div>

        {/* Grid Number */}
        <div className="p-3 bg-orange-500/5 border border-orange-500/20 rounded-xl">
          <p className="text-[10px] font-mono text-orange-400 uppercase tracking-wider mb-2">Grid Position (Survey Unit)</p>
          <div className="grid grid-cols-4 gap-2">
            <div className="space-y-1">
              <Label className="text-[9px] font-mono text-muted-foreground uppercase">Row</Label>
              <Select value={form.gridRow} onValueChange={v => setForm((p: any) => ({ ...p, gridRow: v }))}>
                <SelectTrigger className="bg-background/50 text-xs h-8"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-48">{GRID_ROWS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[9px] font-mono text-muted-foreground uppercase">Col</Label>
              <Select value={form.gridCol} onValueChange={v => setForm((p: any) => ({ ...p, gridCol: v }))}>
                <SelectTrigger className="bg-background/50 text-xs h-8"><SelectValue /></SelectTrigger>
                <SelectContent>{GRID_COLS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[9px] font-mono text-muted-foreground uppercase">Pos</Label>
              <Select value={form.gridPos} onValueChange={v => setForm((p: any) => ({ ...p, gridPos: v }))}>
                <SelectTrigger className="bg-background/50 text-xs h-8"><SelectValue /></SelectTrigger>
                <SelectContent>{["1","2","3","4","5","6","7","8","9"].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[9px] font-mono text-muted-foreground uppercase">Survey Unit</Label>
              <div className="h-8 flex items-center px-3 bg-primary/10 border border-primary/30 rounded-md">
                <span className="text-xs font-mono text-primary truncate">
                  {form.building === "Core" ? "Core" : form.building}-{form.room.replace(/[^0-9A-Za-z]/g,"")}-{form.gridRow}{form.gridCol}{form.gridPos}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function InstrumentFields({ form, setForm }: { form: any; setForm: any }) {
    return (
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-[10px] font-mono text-muted-foreground uppercase">Instrument Model</Label>
          <Select value={form.instrument} onValueChange={v => setForm((p: any) => ({ ...p, instrument: v }))}>
            <SelectTrigger className="bg-background/50 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{INSTRUMENTS.map(i => <SelectItem key={i} value={i}>{i}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-[10px] font-mono text-muted-foreground uppercase">Serial Number</Label>
          <Input value={form.serial} onChange={e => setForm((p: any) => ({ ...p, serial: e.target.value }))} placeholder="e.g. SN-4421" className="bg-background/50 text-xs" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-[10px] font-mono text-muted-foreground uppercase">Surveyor Name</Label>
          <Input value={form.surveyor} onChange={e => setForm((p: any) => ({ ...p, surveyor: e.target.value }))} placeholder="Full name / credentials" className="bg-background/50 text-xs" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-[10px] font-mono text-muted-foreground uppercase">Calibration Date</Label>
          <Input type="date" value={form.calDate} onChange={e => setForm((p: any) => ({ ...p, calDate: e.target.value }))} className="bg-background/50 text-xs" />
        </div>
      </div>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5 animate-in fade-in duration-500">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 rounded-xl bg-orange-500/20 flex items-center justify-center border border-orange-500/30">
              <Shield className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-foreground">MARSSIM Radiation Survey</h1>
              <p className="text-xs text-muted-foreground">Direct Scan · Smears · Hot Zone · Decommission Intelligence</p>
            </div>
          </div>
          {/* Site profile strip */}
          <div className="flex flex-wrap gap-2 mt-2">
            <Badge className="bg-orange-500/10 text-orange-400 border-orange-500/20 text-[10px]">
              <Building2 className="w-3 h-3 mr-1" /> 5 Floors · 32,000 sqft · 4 Bldg + Core
            </Badge>
            <Badge className="bg-red-500/10 text-red-400 border-red-500/20 text-[10px]">
              <Thermometer className="w-3 h-3 mr-1" /> C-14 · H-3 · 2013 Cell HOT
            </Badge>
            <Badge className="bg-cyan-500/10 text-cyan-400 border-cyan-500/20 text-[10px]">
              <BookOpen className="w-3 h-3 mr-1" /> NUREG-1757
            </Badge>
            <Badge className="bg-cyan-500/10 text-cyan-400 border-cyan-500/20 text-[10px]">
              <BookOpen className="w-3 h-3 mr-1" /> NUREG-1575
            </Badge>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => setShowAiAssist(true)} className="border-primary/30 text-primary hover:bg-primary/10 text-xs">
            <Bot className="w-3.5 h-3.5 mr-1" /> AI Guide
          </Button>
        </div>
      </div>

      {/* ── Stats bar ──────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: "Direct Scans", value: scans.length, color: "text-primary", icon: Gauge },
          { label: "Elevated Scans", value: elevatedScans, color: "text-orange-400", icon: AlertTriangle },
          { label: "Smears Taken", value: smears.length, color: "text-cyan-400", icon: Microscope },
          { label: "Elevated Smears", value: elevatedSmears, color: "text-orange-400", icon: AlertTriangle },
          { label: "EMC Exceedances", value: hotZoneExceedances, color: "text-red-400", icon: Radiation },
        ].map(s => (
          <div key={s.label} className="glass-panel rounded-xl p-3 border border-border/50">
            <s.icon className={`w-4 h-4 mb-1.5 ${s.color}`} />
            <p className={`text-xl font-mono font-bold ${s.color}`}>{s.value}</p>
            <p className="text-[10px] font-mono text-muted-foreground uppercase mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* ── Main tabs ──────────────────────────────────────────────────────── */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-card border border-border w-full justify-start gap-1 p-1 h-auto flex-wrap">
          {[
            { value: "overview", label: "Overview & Intelligence", icon: TrendingUp },
            { value: "scan", label: "Sheet 1 · Direct Scan / Frisk", icon: Gauge },
            { value: "smears", label: "Sheet 2 · Smears & Swipes", icon: Microscope },
            { value: "hotzones", label: "Sheet 3 · Hot Zones", icon: Radiation },
          ].map(t => (
            <TabsTrigger key={t.value} value={t.value} className="text-xs data-[state=active]:bg-orange-500/20 data-[state=active]:text-orange-400 flex items-center gap-1.5">
              <t.icon className="w-3.5 h-3.5" /> {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ── TAB 1: Overview & Intelligence ─────────────────────────────── */}
        <TabsContent value="overview" className="space-y-5 mt-4">

          {/* Building map */}
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3">Site Map — 5-Story Building Complex</p>
            <div className="grid grid-cols-5 gap-2">
              {BUILDINGS.map(bldg => (
                <div key={bldg} className={`rounded-xl border p-3 text-center ${bldg === "Core" ? "border-red-500/50 bg-red-500/10" : "border-border bg-card/50"}`}>
                  <Building2 className={`w-5 h-5 mx-auto mb-1.5 ${bldg === "Core" ? "text-red-400" : "text-muted-foreground"}`} />
                  <p className={`text-xs font-bold ${bldg === "Core" ? "text-red-400" : "text-foreground"}`}>{bldg}</p>
                  {bldg === "Core" && <Badge className="text-[9px] bg-red-500/20 text-red-400 border-red-500/30 mt-1">HOT</Badge>}
                  <p className="text-[9px] text-muted-foreground mt-1">5 floors</p>
                </div>
              ))}
            </div>
            {/* Hot rooms */}
            <div className="mt-3 flex flex-wrap gap-2">
              <p className="text-[10px] font-mono text-muted-foreground uppercase w-full">Hot Rooms (Class 1)</p>
              {HOT_ROOMS.map(rm => (
                <div key={rm} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30">
                  <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-xs font-mono text-red-400">{rm}</span>
                  <span className="text-[9px] text-muted-foreground">C-14 · H-3</span>
                </div>
              ))}
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-border/50 border border-border text-[9px] text-muted-foreground font-mono">
                NUREG-1575 §5.5.2 — adjacent rooms also Class 1
              </div>
            </div>
          </div>

          {/* Isotope profile cards */}
          <div className="grid grid-cols-2 gap-4">
            {[
              {
                iso: "C-14", halfLife: "5,730 yr", energy: "156 keV (β)", color: "orange",
                dcglW: "5,000 dpm/100cm²", dcglEmc: "15,000 dpm/100cm²",
                instrument: "Ludlum 44-9 pancake / large-area prop. counter",
                warning: "Can direct-scan. MDC must be ≤2,500 dpm/100cm² before use.",
                ref: "NUREG-1575 App. H",
              },
              {
                iso: "H-3", halfLife: "12.32 yr", energy: "18.6 keV (β)", color: "red",
                dcglW: "Facility-specific — typically 10,000–20,000 dpm/100cm²",
                dcglEmc: "3× DCGL_W",
                instrument: "LSC only (not directly scannable)",
                warning: "CANNOT be directly scanned. Wipe tests + LSC are MANDATORY for all Class 1 areas.",
                ref: "NUREG-1757 Vol.2 §3.4",
              },
            ].map(iso => (
              <div key={iso.iso} className={`rounded-xl border p-4 ${iso.color === "orange" ? "border-orange-500/30 bg-orange-500/5" : "border-red-500/30 bg-red-500/5"}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-base font-mono font-bold ${iso.color === "orange" ? "text-orange-400" : "text-red-400"}`}>{iso.iso}</span>
                  <Badge className={`text-[9px] ${iso.color === "orange" ? "bg-orange-500/10 text-orange-400 border-orange-500/20" : "bg-red-500/10 text-red-400 border-red-500/20"}`}>{iso.ref}</Badge>
                </div>
                <div className="space-y-1 text-[10px] font-mono">
                  <div className="flex justify-between"><span className="text-muted-foreground">Half-life</span><span className="text-foreground">{iso.halfLife}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Energy</span><span className="text-foreground">{iso.energy}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">DCGL_W</span><span className={iso.color === "orange" ? "text-orange-400" : "text-red-400"}>{iso.dcglW}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">DCGL_EMC</span><span className="text-foreground">{iso.dcglEmc}</span></div>
                  <div className="mt-2 pt-2 border-t border-border/50">
                    <p className="text-muted-foreground mb-0.5">Instrument</p>
                    <p className="text-foreground">{iso.instrument}</p>
                  </div>
                </div>
                <div className={`mt-2 p-2 rounded-lg text-[9px] leading-relaxed ${iso.color === "orange" ? "bg-orange-500/10 text-orange-300" : "bg-red-500/10 text-red-300 font-bold"}`}>
                  ⚠ {iso.warning}
                </div>
              </div>
            ))}
          </div>

          {/* Decommission Timeline Intelligence */}
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-primary" />
                <p className="text-sm font-bold text-foreground">Decommission Timeline Intelligence</p>
                <Badge className="text-[9px] bg-primary/10 text-primary border-primary/20">4-Agent Consensus</Badge>
              </div>
              <div className="flex items-center gap-2">
                <Select value={surveyPhase} onValueChange={setSurveyPhase}>
                  <SelectTrigger className="w-44 h-7 text-xs bg-background/50">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="scoping">Scoping</SelectItem>
                    <SelectItem value="characterization">Characterisation</SelectItem>
                    <SelectItem value="remediation">Remediation</SelectItem>
                    <SelectItem value="final_status">Final Status Survey</SelectItem>
                    <SelectItem value="license_termination">Licence Termination</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  onClick={runIntelligence}
                  disabled={runningIntelligence}
                  className="bg-primary text-primary-foreground text-xs h-7"
                >
                  {runningIntelligence ? (
                    <><div className="w-3 h-3 border border-primary-foreground border-t-transparent rounded-full animate-spin mr-1" /> Analysing…</>
                  ) : (
                    <><Sparkle /> Run Analysis</>
                  )}
                </Button>
              </div>
            </div>

            {runningIntelligence && (
              <div className="flex items-center gap-4 py-3">
                {["SecuritySentinel", "AiOracle", "DataWizard", "ComplianceChief"].map((name, i) => (
                  <span key={name} className={`text-[10px] font-mono animate-pulse ${
                    i === 0 ? "text-orange-400" : i === 1 ? "text-blue-400" : i === 2 ? "text-teal-400" : "text-violet-400"
                  }`}>{name}…</span>
                ))}
              </div>
            )}

            {!intelligenceResult && !runningIntelligence && (
              <p className="text-xs text-muted-foreground py-4 text-center">Set current survey phase and run analysis to generate 4-agent decommissioning intelligence.</p>
            )}

            {intelligenceResult && (
              <div className="space-y-4">
                {/* Timeline phases */}
                <div className="space-y-2">
                  {intelligenceResult.timeline.phases.map((phase: any) => (
                    <div key={phase.phase} className="flex items-center gap-3">
                      <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        phase.status === "active" ? "bg-primary animate-pulse" :
                        phase.status === "complete" ? "bg-green-500" : "bg-border"
                      }`} />
                      <span className={`text-xs flex-1 ${phase.status === "active" ? "text-foreground font-bold" : phase.status === "complete" ? "text-muted-foreground line-through" : "text-muted-foreground"}`}>
                        {phase.phase}
                      </span>
                      <Badge className={`text-[9px] ${
                        phase.status === "active" ? "bg-primary/10 text-primary border-primary/20" :
                        phase.status === "complete" ? "bg-green-500/10 text-green-400 border-green-500/20" :
                        "bg-border text-muted-foreground border-border"
                      }`}>{phase.eta}</Badge>
                    </div>
                  ))}
                  <div className="text-[10px] font-mono text-muted-foreground mt-1 pl-5">
                    Total estimate: <span className="text-primary font-bold">{intelligenceResult.timeline.totalEstimate}</span>
                  </div>
                </div>

                {/* Grid planning */}
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "Grid Centres", value: intelligenceResult.gridPlanning.totalGridCentres.toLocaleString(), color: "text-primary" },
                    { label: "Hot Room Positions", value: intelligenceResult.gridPlanning.hotRoomPositions, color: "text-orange-400" },
                    { label: "Smears Required", value: intelligenceResult.gridPlanning.smearPointsRequired, color: "text-cyan-400" },
                  ].map(s => (
                    <div key={s.label} className="bg-background/50 rounded-lg p-3 text-center">
                      <p className={`text-lg font-mono font-bold ${s.color}`}>{s.value}</p>
                      <p className="text-[9px] text-muted-foreground mt-0.5">{s.label}</p>
                    </div>
                  ))}
                </div>

                {/* Regulatory flags */}
                <div className="space-y-1.5">
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Regulatory Flags</p>
                  {intelligenceResult.regulatoryFlags.map((flag: any) => (
                    <div key={flag.ref} className={`flex items-start gap-2 p-2.5 rounded-lg border text-[10px] ${
                      flag.severity === "critical" ? "bg-red-500/10 border-red-500/30 text-red-300" :
                      flag.severity === "high" ? "bg-orange-500/10 border-orange-500/30 text-orange-300" :
                      "bg-primary/5 border-primary/20 text-primary"
                    }`}>
                      <span className="font-mono font-bold shrink-0">[{flag.ref}]</span>
                      <span>{flag.flag}</span>
                    </div>
                  ))}
                </div>

                {/* 4 agent findings */}
                <div className="space-y-2">
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">4-Agent Findings</p>
                  {intelligenceResult.agents.map((agent: any) => (
                    <div key={agent.agentName} className={`rounded-xl border ${AGENT_STYLE[agent.color]}`}>
                      <button
                        className="w-full flex items-center justify-between p-3 text-left"
                        onClick={() => setExpandedAgent(expandedAgent === agent.agentName ? null : agent.agentName)}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold">{agent.agentName}</span>
                          <span className="text-[9px] opacity-60 font-mono">{agent.model}</span>
                          <Badge className="text-[9px] border bg-background/20 border-current">{agent.confidence}%</Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[9px] opacity-60 hidden md:block">{agent.role}</span>
                          {expandedAgent === agent.agentName ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        </div>
                      </button>
                      {expandedAgent === agent.agentName && (
                        <div className="px-3 pb-3 space-y-1.5 border-t border-current/20 pt-2">
                          {agent.findings.map((f: string, i: number) => (
                            <p key={i} className="text-[10px] leading-relaxed opacity-85">{f}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Historical reports */}
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <History className="w-4 h-4 text-primary" />
              <p className="text-sm font-bold text-foreground">Historical Survey Reports</p>
            </div>
            <div className="space-y-2">
              {HISTORICAL_REPORTS.map(r => (
                <div key={r.id} className="flex items-center justify-between p-3 rounded-lg bg-background/50 border border-border/50 hover:border-border transition-colors">
                  <div className="flex items-center gap-3">
                    <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-foreground">{r.title}</p>
                      <p className="text-[10px] text-muted-foreground">{r.date} · {r.author} · {r.pages} pp</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge className={`text-[9px] ${r.type === "Scoping" ? "bg-blue-500/10 text-blue-400 border-blue-500/20" : r.type === "Characterisation" ? "bg-orange-500/10 text-orange-400 border-orange-500/20" : r.type === "Interim" ? "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" : "bg-muted/20 text-muted-foreground border-border"}`}>
                      {r.type}
                    </Badge>
                    <Badge className={`text-[9px] ${r.status === "Approved" ? "bg-green-500/10 text-green-400 border-green-500/20" : "bg-yellow-500/10 text-yellow-400 border-yellow-500/20"}`}>
                      {r.status}
                    </Badge>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground hover:text-primary">
                      <Download className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* ── TAB 2: Direct Scan / Time Frisk ─────────────────────────────── */}
        <TabsContent value="scan" className="space-y-4 mt-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-foreground">Sheet 1 — Direct Scan / Time Direct Frisk</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">100% surface coverage: floor, walls (N/S/E/W), ceiling. Grid centred. 1-minute static frisk at grid centre for Time Direct Frisk entries.</p>
            </div>
            <Button onClick={() => setShowScanModal(true)} size="sm" className="bg-orange-500 hover:bg-orange-600 text-white font-bold">
              <Plus className="w-3.5 h-3.5 mr-1" /> New Scan Entry
            </Button>
          </div>

          {/* Info strip */}
          <div className="grid grid-cols-3 gap-3 text-[10px] font-mono">
            <div className="p-2.5 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-400">
              <p className="font-bold mb-0.5">Direct Scan</p>
              <p className="text-orange-300 opacity-80">Continuous scan, ≤0.1 m/s. Record grid centre reading. 3 m² per grid.</p>
            </div>
            <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/20 text-primary">
              <p className="font-bold mb-0.5">Time Direct Frisk</p>
              <p className="text-primary opacity-80">Static 1-min scan in grid centre. Record integrated count ÷ 60 = cpm. Elevated → document all 14+ positions.</p>
            </div>
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400">
              <p className="font-bold mb-0.5">H-3 Note</p>
              <p className="text-red-300 opacity-80">H-3 NOT detectable by direct scan. Log scan as "N/A-H3" and use Sheet 2 smears for all H-3 areas.</p>
            </div>
          </div>

          {/* Scan table */}
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-[10px] font-mono">
              <thead>
                <tr className="bg-card border-b border-border">
                  {["Date","Bldg","Fl","Room","Survey Unit","Surface","Instrument","Surveyor","Cal Date","BG (cpm)","Reading","Net","Area m²","Type","Status"].map(h => (
                    <th key={h} className="text-left px-3 py-2 text-muted-foreground font-medium whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {scans.map(s => {
                  const net = s.readingCpm - s.bgCpm;
                  return (
                    <tr key={s.id} className={`border-b border-border/50 hover:bg-muted/20 transition-colors ${s.elevated ? "bg-orange-500/5" : ""}`}>
                      <td className="px-3 py-2 text-muted-foreground">{s.date}</td>
                      <td className="px-3 py-2 font-bold text-foreground">{s.building}</td>
                      <td className="px-3 py-2">{s.floor}</td>
                      <td className="px-3 py-2">{s.room}</td>
                      <td className="px-3 py-2 text-primary">{s.surveyUnit}</td>
                      <td className="px-3 py-2">{s.surface}</td>
                      <td className="px-3 py-2 text-muted-foreground truncate max-w-32">{s.instrument.split(" w/")[0]}</td>
                      <td className="px-3 py-2">{s.surveyor}</td>
                      <td className="px-3 py-2 text-muted-foreground">{s.calDate}</td>
                      <td className="px-3 py-2">{s.bgCpm}</td>
                      <td className="px-3 py-2 font-bold text-foreground">{s.readingCpm}</td>
                      <td className={`px-3 py-2 font-bold ${net > 500 ? "text-orange-400" : "text-foreground"}`}>{net}</td>
                      <td className="px-3 py-2">{s.areaCovered}</td>
                      <td className="px-3 py-2">
                        <Badge className={`text-[8px] ${s.scanType === "time_frisk" ? "bg-primary/10 text-primary border-primary/20" : "bg-muted/20 text-muted-foreground border-border"}`}>
                          {s.scanType === "time_frisk" ? "Frisk" : "Scan"}
                        </Badge>
                      </td>
                      <td className="px-3 py-2">
                        {s.elevated ? (
                          <Badge className="bg-orange-500/20 text-orange-400 border-orange-500/30 text-[8px]">ELEVATED</Badge>
                        ) : (
                          <Badge className="bg-green-500/10 text-green-400 border-green-500/20 text-[8px]">OK</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* ── TAB 3: Smears & Swipes ──────────────────────────────────────── */}
        <TabsContent value="smears" className="space-y-4 mt-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-foreground">Sheet 2 — Smears & Swipe Tests</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Required for H-3 (LSC mandatory). C-14 wipe confirms direct scan. Same grid location as Sheet 1.</p>
            </div>
            <Button onClick={() => setShowSmearModal(true)} size="sm" className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold">
              <Plus className="w-3.5 h-3.5 mr-1" /> New Smear Entry
            </Button>
          </div>

          {/* Info strip */}
          <div className="grid grid-cols-2 gap-3 text-[10px] font-mono">
            <div className="p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
              <p className="font-bold mb-0.5">LSC Batch Protocol</p>
              <p className="text-cyan-300 opacity-80">Group smears into batches of ≤50. Submit to certified lab. Allow 5–10 business days. Record batch ID on each smear entry.</p>
            </div>
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400">
              <p className="font-bold mb-0.5">H-3 DCGL Reference</p>
              <p className="text-red-300 opacity-80">NUREG-1757 Vol.2 §3.4: H-3 facility-specific DCGL_W. Typical 10,000–20,000 dpm/100cm². Values exceeding DCGL_EMC (3× DCGL_W) require immediate HP notification.</p>
            </div>
          </div>

          {/* Smear table */}
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-[10px] font-mono">
              <thead>
                <tr className="bg-card border-b border-border">
                  {["Date","Bldg","Fl","Room","Survey Unit","Surface","Surveyor","Cal Date","BG (dpm)","α dpm","β dpm","H-3 dpm","C-14 dpm","LSC Batch","Status"].map(h => (
                    <th key={h} className="text-left px-3 py-2 text-muted-foreground font-medium whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {smears.map(s => (
                  <tr key={s.id} className={`border-b border-border/50 hover:bg-muted/20 transition-colors ${s.elevated ? "bg-red-500/5" : ""}`}>
                    <td className="px-3 py-2 text-muted-foreground">{s.date}</td>
                    <td className="px-3 py-2 font-bold text-foreground">{s.building}</td>
                    <td className="px-3 py-2">{s.floor}</td>
                    <td className="px-3 py-2">{s.room}</td>
                    <td className="px-3 py-2 text-primary">{s.surveyUnit}</td>
                    <td className="px-3 py-2">{s.surface}</td>
                    <td className="px-3 py-2">{s.surveyor}</td>
                    <td className="px-3 py-2 text-muted-foreground">{s.calDate}</td>
                    <td className="px-3 py-2">{s.bgDpm}</td>
                    <td className="px-3 py-2">{s.alphaDpm}</td>
                    <td className="px-3 py-2 font-bold text-foreground">{s.betaDpm.toLocaleString()}</td>
                    <td className={`px-3 py-2 font-bold ${s.h3Dpm > 10000 ? "text-red-400" : "text-foreground"}`}>{s.h3Dpm.toLocaleString()}</td>
                    <td className={`px-3 py-2 font-bold ${s.c14Dpm > 5000 ? "text-orange-400" : "text-foreground"}`}>{s.c14Dpm.toLocaleString()}</td>
                    <td className="px-3 py-2 text-muted-foreground">{s.lscBatch}</td>
                    <td className="px-3 py-2">
                      {s.elevated ? (
                        <Badge className="bg-red-500/20 text-red-400 border-red-500/30 text-[8px]">ELEVATED</Badge>
                      ) : (
                        <Badge className="bg-green-500/10 text-green-400 border-green-500/20 text-[8px]">OK</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* ── TAB 4: Hot Zones ────────────────────────────────────────────── */}
        <TabsContent value="hotzones" className="space-y-4 mt-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-foreground">Sheet 3 — Hot Zone Records</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Elevated areas consolidated from Sheets 1 & 2. NUREG-1575 §5.5.2 grid compliance. Adjacent rooms tracked for Class 1 extension.</p>
            </div>
          </div>

          {/* NUREG compliance note */}
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-[10px] font-mono text-red-300 space-y-1">
            <p className="font-bold text-red-400">NUREG-1575 §5.5.2 Hot Zone Grid Requirements</p>
            <p>• Grid spacing in hot areas: systematic placement, minimum 14 positions per room (each 3 m² grid centre).</p>
            <p>• All surfaces surveyed: floor, all 4 walls, ceiling — no surface omitted.</p>
            <p>• Adjacent rooms (sharing any wall/floor/ceiling with hot room) must be assigned Class 1 and fully surveyed.</p>
            <p>• NUREG-1757 Vol.1 §4.3: chain-of-custody logs required for all hot zone instrument entries.</p>
          </div>

          {/* Hot zone entries */}
          <div className="space-y-4">
            {HOT_ROOMS.map(hotRoom => {
              const entries = DEMO_HOT_ZONE.filter(h => h.room === hotRoom);
              const hasExceedance = entries.some(e => e.dcglStatus.startsWith("EXCEEDS"));
              return (
                <div key={hotRoom} className={`rounded-xl border ${hasExceedance ? "border-red-500/40" : "border-orange-500/30"}`}>
                  <div className={`flex items-center justify-between px-4 py-3 rounded-t-xl ${hasExceedance ? "bg-red-500/10" : "bg-orange-500/10"}`}>
                    <div className="flex items-center gap-2">
                      <div className={`w-2.5 h-2.5 rounded-full ${hasExceedance ? "bg-red-500 animate-pulse" : "bg-orange-400"}`} />
                      <span className={`text-sm font-bold ${hasExceedance ? "text-red-400" : "text-orange-400"}`}>{hotRoom}</span>
                      <Badge className="text-[9px] bg-orange-500/10 text-orange-400 border-orange-500/20">Class 1 · C-14 · H-3</Badge>
                      {hasExceedance && <Badge className="text-[9px] bg-red-500/20 text-red-400 border-red-500/30">DCGL EXCEEDANCE</Badge>}
                    </div>
                    <span className="text-[10px] text-muted-foreground font-mono">{entries.length} grid positions logged</span>
                  </div>

                  <div className="divide-y divide-border/50">
                    {entries.map(entry => (
                      <div key={entry.id} className="p-4">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                          <div>
                            <p className="text-[9px] font-mono text-muted-foreground uppercase">Survey Unit</p>
                            <p className="text-xs font-mono text-primary font-bold">{entry.surveyUnit}</p>
                          </div>
                          <div>
                            <p className="text-[9px] font-mono text-muted-foreground uppercase">Net Scan (cpm)</p>
                            <p className={`text-xs font-mono font-bold ${entry.netCpm > 1000 ? "text-red-400" : "text-orange-400"}`}>{entry.netCpm.toLocaleString()}</p>
                          </div>
                          <div>
                            <p className="text-[9px] font-mono text-muted-foreground uppercase">H-3 Smear (dpm)</p>
                            <p className={`text-xs font-mono font-bold ${entry.smearH3 > 10000 ? "text-red-400" : "text-foreground"}`}>{entry.smearH3.toLocaleString()}</p>
                          </div>
                          <div>
                            <p className="text-[9px] font-mono text-muted-foreground uppercase">C-14 Smear (dpm)</p>
                            <p className={`text-xs font-mono font-bold ${entry.smearC14 > 5000 ? "text-orange-400" : "text-foreground"}`}>{entry.smearC14.toLocaleString()}</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <Badge className={`text-[9px] border ${DCGL_STYLE[entry.dcglStatus] || "bg-border text-muted-foreground border-border"}`}>
                            {entry.dcglStatus}
                          </Badge>
                          <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-mono">
                            <MapPin className="w-3 h-3" />
                            Action: <span className={entry.dcglStatus.startsWith("EXCEEDS") ? "text-orange-400 font-bold" : "text-foreground"}>{entry.action}</span>
                          </div>
                        </div>

                        {/* Adjacent rooms */}
                        <div className="mt-2 pt-2 border-t border-border/30">
                          <p className="text-[9px] font-mono text-muted-foreground uppercase mb-1">Adjacent Rooms (NUREG-1575 Class 1 Extension)</p>
                          <div className="flex flex-wrap gap-1">
                            {entry.adjacent.map(adj => (
                              <Badge key={adj} className="text-[9px] bg-yellow-500/10 text-yellow-400 border-yellow-500/20">
                                {adj}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* ── Sheet 1 Modal: New Scan Entry ──────────────────────────────────── */}
      <Dialog open={showScanModal} onOpenChange={setShowScanModal}>
        <DialogContent className="max-w-2xl bg-[#0a0f1c] border border-border text-foreground p-0">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-border bg-[#0d1424]">
            <div className="flex items-center justify-between">
              <DialogTitle className="font-display text-base flex items-center gap-3">
                <Gauge className="w-5 h-5 text-orange-400" />
                New Direct Scan / Time Frisk Entry
              </DialogTitle>
              <button onClick={() => setShowScanModal(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
          </DialogHeader>

          <ScrollArea className="max-h-[75vh]">
            <div className="p-6 space-y-5">
              {/* Scan type */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { value: "direct_scan", label: "Direct Scan", desc: "Continuous scan ≤0.1 m/s · full grid" },
                  { value: "time_frisk", label: "Time Direct Frisk", desc: "1-min static at grid centre · cpm avg" },
                ].map(t => (
                  <button key={t.value} onClick={() => setScanForm(p => ({ ...p, scanType: t.value as any }))}
                    className={`p-3 rounded-xl border text-left text-xs transition-all ${scanForm.scanType === t.value ? "border-orange-500 bg-orange-500/10" : "border-border bg-card hover:border-border/80"}`}>
                    <p className={`font-bold ${scanForm.scanType === t.value ? "text-orange-400" : "text-foreground"}`}>{t.label}</p>
                    <p className="text-muted-foreground text-[10px] mt-0.5">{t.desc}</p>
                  </button>
                ))}
              </div>

              <LocationFields form={scanForm} setForm={setScanForm} />

              {/* Surface */}
              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono text-muted-foreground uppercase">Surface Type</Label>
                <Select value={scanForm.surface} onValueChange={v => setScanForm(p => ({ ...p, surface: v }))}>
                  <SelectTrigger className="bg-background/50 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{SURFACES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>

              <InstrumentFields form={scanForm} setForm={setScanForm} />

              {/* Counts */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-mono text-muted-foreground uppercase">Background (cpm)</Label>
                  <Input type="number" value={scanForm.bgCpm} onChange={e => setScanForm(p => ({ ...p, bgCpm: e.target.value }))} placeholder="e.g. 42" className="bg-background/50 text-xs" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-mono text-muted-foreground uppercase">Reading (cpm)</Label>
                  <Input type="number" value={scanForm.readingCpm} onChange={e => setScanForm(p => ({ ...p, readingCpm: e.target.value }))} placeholder="e.g. 1840" className="bg-background/50 text-xs" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-mono text-muted-foreground uppercase">Area Covered (m²)</Label>
                  <Input type="number" step="0.5" value={scanForm.areaCovered} onChange={e => setScanForm(p => ({ ...p, areaCovered: e.target.value }))} placeholder="3" className="bg-background/50 text-xs" />
                </div>
              </div>

              {/* Net display */}
              {scanForm.bgCpm && scanForm.readingCpm && (
                <div className={`flex items-center gap-3 p-3 rounded-lg border ${parseInt(scanForm.readingCpm) - parseInt(scanForm.bgCpm) > 500 ? "border-orange-500/40 bg-orange-500/10" : "border-green-500/30 bg-green-500/10"}`}>
                  <Activity className={`w-4 h-4 ${parseInt(scanForm.readingCpm) - parseInt(scanForm.bgCpm) > 500 ? "text-orange-400" : "text-green-400"}`} />
                  <div>
                    <p className="text-[10px] font-mono text-muted-foreground">Net Reading</p>
                    <p className={`text-lg font-mono font-bold ${parseInt(scanForm.readingCpm) - parseInt(scanForm.bgCpm) > 500 ? "text-orange-400" : "text-green-400"}`}>
                      {(parseInt(scanForm.readingCpm) || 0) - (parseInt(scanForm.bgCpm) || 0)} cpm
                      {(parseInt(scanForm.readingCpm) || 0) - (parseInt(scanForm.bgCpm) || 0) > 500 && " ⚠ ELEVATED"}
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono text-muted-foreground uppercase">Notes</Label>
                <Textarea value={scanForm.notes} onChange={e => setScanForm(p => ({ ...p, notes: e.target.value }))} placeholder="Observations, hot spot description, scan direction, etc." className="bg-background/50 text-xs h-16 resize-none" />
              </div>

              <div className="flex gap-3 pt-1">
                <Button variant="outline" onClick={() => setShowScanModal(false)} className="flex-1 border-border text-xs">Cancel</Button>
                <Button onClick={saveScan} disabled={scanSaving} className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs">
                  {scanSaving ? <><div className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin mr-2" />Saving…</> : "Save Entry"}
                </Button>
              </div>
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* ── Sheet 2 Modal: New Smear Entry ────────────────────────────────── */}
      <Dialog open={showSmearModal} onOpenChange={setShowSmearModal}>
        <DialogContent className="max-w-2xl bg-[#0a0f1c] border border-border text-foreground p-0">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-border bg-[#0d1424]">
            <div className="flex items-center justify-between">
              <DialogTitle className="font-display text-base flex items-center gap-3">
                <Microscope className="w-5 h-5 text-cyan-400" />
                New Smear / Swipe Entry
              </DialogTitle>
              <button onClick={() => setShowSmearModal(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
          </DialogHeader>

          <ScrollArea className="max-h-[75vh]">
            <div className="p-6 space-y-5">
              <LocationFields form={smearForm} setForm={setSmearForm} />

              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono text-muted-foreground uppercase">Surface Type</Label>
                <Select value={smearForm.surface} onValueChange={v => setSmearForm(p => ({ ...p, surface: v }))}>
                  <SelectTrigger className="bg-background/50 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{SURFACES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>

              <InstrumentFields form={smearForm} setForm={setSmearForm} />

              {/* Counts */}
              <div className="space-y-2">
                <p className="text-[10px] font-mono text-muted-foreground uppercase">Count Results (dpm/100cm²)</p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {[
                    { key: "bgDpm", label: "Background (dpm)", placeholder: "e.g. 18" },
                    { key: "alphaDpm", label: "Alpha (dpm)", placeholder: "e.g. 0" },
                    { key: "betaDpm", label: "Beta (dpm)", placeholder: "e.g. 4200" },
                    { key: "h3Dpm", label: "H-3 (dpm) — LSC", placeholder: "e.g. 12800" },
                    { key: "c14Dpm", label: "C-14 (dpm) — LSC", placeholder: "e.g. 3900" },
                    { key: "lscBatch", label: "LSC Batch ID", placeholder: "e.g. LSC-2026-003" },
                  ].map(f => (
                    <div key={f.key} className="space-y-1.5">
                      <Label className="text-[10px] font-mono text-muted-foreground uppercase">{f.label}</Label>
                      <Input
                        type={f.key === "lscBatch" ? "text" : "number"}
                        value={(smearForm as any)[f.key]}
                        onChange={e => setSmearForm(p => ({ ...p, [f.key]: e.target.value }))}
                        placeholder={f.placeholder}
                        className={`bg-background/50 text-xs ${f.key === "h3Dpm" ? "border-red-500/30 focus-visible:ring-red-500/30" : f.key === "c14Dpm" ? "border-orange-500/30 focus-visible:ring-orange-500/30" : ""}`}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* DCGL indicator */}
              {(smearForm.h3Dpm || smearForm.c14Dpm) && (
                <div className="space-y-1">
                  {smearForm.h3Dpm && parseInt(smearForm.h3Dpm) > 10000 && (
                    <div className="flex items-center gap-2 p-2 rounded-lg bg-red-500/10 border border-red-500/30 text-[10px] font-mono text-red-400">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      H-3 {parseInt(smearForm.h3Dpm).toLocaleString()} dpm exceeds indicative DCGL_W — verify against facility-specific limit. Notify HP.
                    </div>
                  )}
                  {smearForm.c14Dpm && parseInt(smearForm.c14Dpm) > 5000 && (
                    <div className="flex items-center gap-2 p-2 rounded-lg bg-orange-500/10 border border-orange-500/30 text-[10px] font-mono text-orange-400">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      C-14 {parseInt(smearForm.c14Dpm).toLocaleString()} dpm exceeds DCGL_W 5,000 dpm/100cm² (NUREG-1575 App. H).
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono text-muted-foreground uppercase">Notes</Label>
                <Textarea value={smearForm.notes} onChange={e => setSmearForm(p => ({ ...p, notes: e.target.value }))} placeholder="Smear method, area wiped, sample condition, etc." className="bg-background/50 text-xs h-16 resize-none" />
              </div>

              <div className="flex gap-3 pt-1">
                <Button variant="outline" onClick={() => setShowSmearModal(false)} className="flex-1 border-border text-xs">Cancel</Button>
                <Button onClick={saveSmear} disabled={smearSaving} className="flex-1 bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs">
                  {smearSaving ? <><div className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin mr-2" />Saving…</> : "Save Smear Entry"}
                </Button>
              </div>
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <AiAssistModal open={showAiAssist} onClose={() => setShowAiAssist(false)} context="marssim" contextLabel="MARSSIM Survey" />
    </div>
  );
}

function Sparkle() {
  return <Zap className="w-3.5 h-3.5 mr-1" />;
}
