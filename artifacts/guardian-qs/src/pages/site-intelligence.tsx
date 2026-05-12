import { useState, useRef, useCallback, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Brain, Upload, CheckCircle2, AlertTriangle, Edit3, Save, X, Sparkles, FileSearch, Loader2, Radiation, RotateCcw, Copy, Database, CheckCheck, FolderOpen, ChevronDown, ArrowRight } from "lucide-react";
import { Link } from "wouter";

import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────
type AnswerSource = "default" | "document" | "manual";

interface QA {
  id: string;
  category: string;
  question: string;
  answer: string;
  source: AnswerSource;
  defaultAnswer: string;
  regulatory: string;
}

// ── WCOC Default Q&A (project-seeded intelligence) ────────────────────────────
const INITIAL_QA: QA[] = [
  {
    id: "facility",
    category: "Facility Identity",
    question: "What facility is being decommissioned, and where is it located?",
    answer: "Elk Creek Generating Station — single-unit 1,200 MWe pressurised water reactor (PWR), Wolf Creek Operating Corporation, 1 Elk Creek Plant Road, Burlington, KS 66839. ~520-acre site: Containment, Auxiliary Building, Fuel Building, Turbine Building, Radwaste Building, ISFSI pad. Plant entered SAFSTOR in 2024, active DECON in 2025.",
    defaultAnswer: "Elk Creek Generating Station — single-unit 1,200 MWe PWR, Wolf Creek Operating Corp., Burlington KS. ~520 acres, 5 major structures plus ISFSI pad. SAFSTOR 2024 → DECON 2025 → unrestricted release Q3 2027.",
    source: "default",
    regulatory: "NUREG-1757 Vol. 1 §4.2 — DSAR site description requirement",
  },
  {
    id: "license",
    category: "Facility Identity",
    question: "What is the NRC or KDHE license number governing radioactive material use at this facility?",
    answer: "WCOC operates Elk Creek under NRC Operating License NPF-42 (Part 50). Decommissioning filed under 10 CFR 50.82(a)(4)(i) — Post-Shutdown Decommissioning Activities Report (PSDAR) accepted by NRC Region IV in 2024. Kansas Agreement State (KDHE) is notified per K.A.R. 28-35 for any byproduct-material activities outside the Part 50 envelope. Upload the license document to confirm exact docket number.",
    defaultAnswer: "Elk Creek operates under NRC Operating License NPF-42 (10 CFR Part 50). Decommissioning filed under 10 CFR 50.82(a)(4)(i). NRC Region IV is the primary regulator; KDHE notified per K.A.R. 28-35 for residual byproduct-material activities.",
    source: "default",
    regulatory: "10 CFR 30.36 — License termination; K.A.R. 28-35-214",
  },
  {
    id: "isotopes",
    category: "Radionuclides & DCGLs",
    question: "Which radionuclides have been used at this facility and require decommissioning?",
    answer: "Dominant residual radionuclides (per 2024 site characterisation): Carbon-14 (C-14, T½ = 5,730 yr, β⁻ 156 keV max) and Tritium (H-3, T½ = 12.32 yr, β⁻ 18.6 keV max). Trace activation/fission products: Co-60 (in RVI hardware) and Cs-137 (spent fuel pool walls). H-3 is not detectable by direct field scanning — LSC of wipe samples is the only valid measurement method. Co-60 and Cs-137 are addressed by direct gamma scan and gamma spec.",
    defaultAnswer: "Dominant: C-14 and H-3. Trace: Co-60 (RVI), Cs-137 (SFP walls). H-3 requires LSC wipe analysis — not scannable.",
    source: "default",
    regulatory: "NUREG-1757 Vol. 2 §3.4 — H-3 LSC requirement; NUREG-1575 App. H",
  },
  {
    id: "dcgls",
    category: "Radionuclides & DCGLs",
    question: "What are the applicable Derived Concentration Guideline Levels (DCGL_W) for each radionuclide?",
    answer: "C-14: DCGL_W = 18,000 dpm/100 cm² · DCGL_EMC = 32,400 dpm/100 cm² (= 1.8× DCGL_W). H-3: DCGL_W = 350,000 dpm/100 cm² · DCGL_EMC = 630,000 dpm/100 cm². Co-60: DCGL_W = 8,200 dpm/100 cm². Cs-137: DCGL_W = 28,000 dpm/100 cm². Derived under a 15 mrem/yr TEDE design dose criterion (10 mrem/yr headroom against the 25 mrem/yr 10 CFR 20.1402 limit) using the NUREG-1757 industrial-occupancy exposure scenario appropriate to the post-LT site reuse profile.",
    defaultAnswer: "DCGL_W: C-14 = 18,000 · H-3 = 350,000 · Co-60 = 8,200 · Cs-137 = 28,000 dpm/100 cm². EMC factor 1.8. Design dose 15 mrem/yr (industrial scenario), 10 mrem/yr headroom against 25 mrem/yr 10 CFR 20.1402 limit.",
    source: "default",
    regulatory: "10 CFR 20.1402; NUREG-1757 Vol. 2 App. B; MARSSIM NUREG-1575 App. H",
  },
  {
    id: "building",
    category: "Building & Survey Units",
    question: "What is the total area and configuration of the structure being surveyed?",
    answer: "84 survey units across 5 major structures: Containment (12 units · Class 1) · Auxiliary Building (28 units · mixed Class 1/2) · Fuel Building (14 units · Class 1) · Turbine Building (18 units · Class 3) · Radwaste Building (8 units · Class 2) · plus exterior soils & ISFSI pad (4 units · Class 3). Hot zones currently active: Aux Bldg Rm 2007 (Floor 2), Rm 2013 (Floor 2 decon bay), Rm 3017 (Floor 3 sample lab) — all Class 1.",
    defaultAnswer: "84 survey units across 5 buildings + soils. 12 Class 1 · 28 Class 2 · 44 Class 3. Active hot zones: Aux Bldg Rm 2007, 2013, 3017.",
    source: "default",
    regulatory: "MARSSIM NUREG-1575 §5.5.2 — survey unit definition; NUREG-1757 Vol. 1",
  },
  {
    id: "hotzones",
    category: "Building & Survey Units",
    question: "Which rooms or areas are confirmed Class 1 hot zones, and which are Class 2 or 3?",
    answer: "Class 1 (100% scan, WRS Test): Containment interior surfaces, Aux Bldg Rm 2013 (decon bay), Rm 3017, Rm 2007, Fuel Building spent-fuel pool walls and liner, RVI work zones. Class 2 (Sign Test): Aux Bldg Rms 2014/2008/2006/3018/3016, Radwaste Building tank rooms, Auxiliary corridors with drain connections to Class 1. Class 3 (Sign Test): Turbine Building, exterior soils outside the 25 ft impact perimeter, restrooms, mechanical/electrical rooms with no contamination history.",
    defaultAnswer: "Class 1: Containment, Aux Bldg Rms 2007/2013/3017, SFP walls, RVI work zones. Class 2: Aux Bldg adjacent rooms, Radwaste tank rooms, drain-connected corridors. Class 3: Turbine Bldg, exterior soils.",
    source: "default",
    regulatory: "MARSSIM NUREG-1575 Chapter 4 — site classification; K.A.R. 28-35-282",
  },
  {
    id: "regulatory",
    category: "Regulatory Framework",
    question: "Which regulatory authorities govern this decommissioning, and what is the release criterion?",
    answer: "Primary authority: NRC Region IV (Arlington, TX) under 10 CFR Part 50 reactor licence NPF-42. License termination governed by 10 CFR 50.82, 10 CFR 50.75 (financial assurance) and 10 CFR 20 Subpart E (release criteria). Secondary: KDHE Bureau of Air and Radiation (Topeka, KS) is notified per K.A.R. 28-35-214 for any residual byproduct-material activities. Release criterion: ≤ 25 mrem/yr TEDE above background for unrestricted use (10 CFR 20.1402); restricted use at ≤ 100 mrem/yr requires institutional controls (10 CFR 20.1403).",
    defaultAnswer: "NRC Region IV under 10 CFR 50.82 (license NPF-42). KDHE notified per K.A.R. 28-35-214. Release criterion: ≤ 25 mrem/yr TEDE for unrestricted use (10 CFR 20.1402).",
    source: "default",
    regulatory: "K.A.R. 28-35-214; 10 CFR 20.1402; K.S.A. 48-1601",
  },
  {
    id: "statistics",
    category: "Regulatory Framework",
    question: "What statistical tests are required for FSS clearance in each survey class?",
    answer: "Class 1: Wilcoxon Rank Sum (WRS) Test at α = 0.05, β = 0.10, minimum n = 7 measurements, requires background reference area measurements (MARSSIM NUREG-1575 Chapter 9). Class 2 and Class 3: Sign Test at α = 0.05, minimum n = 5 (Class 2) and n = 4 (Class 3) — tests directly against DCGL_W without background reference. EMC: any single measurement ≥ DCGL_EMC requires a separate investigation and NCR regardless of WRS/Sign Test result.",
    defaultAnswer: "Class 1: WRS Test (α = 0.05, β = 0.10, n ≥ 7). Class 2: Sign Test (α = 0.05, n ≥ 5). Class 3: Sign Test (α = 0.05, n ≥ 4). EMC: individual measurement ≥ DCGL_EMC → NCR mandatory.",
    source: "default",
    regulatory: "MARSSIM NUREG-1575 Chapter 9; NUREG-1757 Vol. 2 §4.5 (EMC)",
  },
  {
    id: "instruments",
    category: "Survey Methods & Instruments",
    question: "What instruments are used for scanning, smear analysis, and isotope confirmation?",
    answer: "Beta scan (C-14, low-E β): Ludlum 2241-2 ratemeter with 44-9 pancake GM probe (≤ 0.05 m/s in Class 1; 1-min static frisk per 3 m² grid centre). Gamma scan (Co-60, Cs-137): Mirion RDS-31 micro-R meter for ambient field, Canberra SPA-3 NaI for isotope spec. H-3 (wipes only — NOT scannable): LSC. Smear sample LSC: Hidex 300 SL with quench-corrected C-14/H-3 dual-channel protocol. Calibration: 12-month maximum interval per NUREG-1757 Vol. 2 §5.1, NRC-approved calibration lab required.",
    defaultAnswer: "Beta: Ludlum 2241-2 / 44-9 ≤ 0.05 m/s. Gamma: Mirion RDS-31, Canberra SPA-3. H-3: LSC only (Hidex 300 SL). Cal interval: 12 months (NUREG-1757 Vol. 2 §5.1).",
    source: "default",
    regulatory: "NUREG-1757 Vol. 2 §4.2 (beta scan) · §3.4 (H-3 LSC) · §5.1 (calibration)",
  },
  {
    id: "team",
    category: "Project Team",
    question: "Who is the Radiation Protection Supervisor (RPS), client, and consulting organization for this project?",
    answer: "Licensee: Wolf Creek Operating Corporation. D&D Prime Consultant: Guardian Posse Federal. Principal Consultant: Andrew Petrov (andrew@guardian-qs.local). RPS / Certified Health Physicist of record: J. Mitchell, CHP. Backup RPS: R. Torres, RSO. Both named on the NRC Operating License NPF-42 administrative record per 10 CFR 50.54.",
    defaultAnswer: "Licensee: WCOC. Prime Consultant: Guardian Posse Federal (Andrew Petrov). RPS: J. Mitchell, CHP. Backup: R. Torres, RSO.",
    source: "default",
    regulatory: "10 CFR 30.36; NUREG-1757 Vol. 1 §4.2 (DSAR team identification)",
  },
  {
    id: "phase",
    category: "Project Timeline",
    question: "What is the current decommissioning phase and the target schedule for FSS and licence termination?",
    answer: "Current phase (May 2026): concurrent Decontamination & Remediation + Final Status Survey. Overall completion 38% (EV $185.25M / BAC $487.5M). Scoping & characterisation complete (84 units classified). FSS in progress: 32 of 84 units passing (38%) at ~4 units/month. Active hot zones: Aux Bldg Rm 2007, 2013, 3017. Next critical milestone: ISFSI fuel transfer 2026-03-15 (in progress). Planned unrestricted-release approval: 2027-09-30. NRC notification per 10 CFR 50.82(a)(1) was filed 2024-Q4.",
    defaultAnswer: "Phase: D&R + FSS concurrent. 38% complete · 32/84 units passing FSS · ISFSI transfer in progress · LT target 2027-09-30. 10 CFR 50.82(a)(1) notification filed 2024-Q4.",
    source: "default",
    regulatory: "10 CFR 30.36 — license termination; NUREG-1757 Vol. 1 — DSAR schedule",
  },
  {
    id: "dsar",
    category: "Project Timeline",
    question: "Has the Decommissioning Site Assessment Report (DSAR) been submitted to KDHE/NRC?",
    answer: "License Termination Plan (LTP) Rev. 3 submitted to NRC Region IV in 2025-Q3 per 10 CFR 50.82(a)(9), accepted for technical review 2025-Q4. PSDAR (Post-Shutdown Decommissioning Activities Report) submitted 2024-Q4 per 10 CFR 50.82(a)(4)(i). Both contain: site description, radionuclide inventory (C-14, H-3, Co-60, Cs-137), RESRAD-BUILD dose model, DCGL derivation, 84-unit classification scheme, FSS survey plan with WRS/Sign-Test design.",
    defaultAnswer: "LTP Rev. 3 submitted 2025-Q3 per 10 CFR 50.82(a)(9). PSDAR submitted 2024-Q4 per 10 CFR 50.82(a)(4)(i). Both under NRC review.",
    source: "default",
    regulatory: "NUREG-1757 Vol. 1 §4.2; K.A.R. 28-35-214 — KDHE notification",
  },
  {
    id: "chainofcustody",
    category: "QA / Documentation",
    question: "What chain-of-custody and documentation requirements apply to restricted zone activities?",
    answer: "Per NUREG-1757 Vol. 1 §4.3 and 10 CFR 20.1502: all personnel and instrument entries into Class 1 zones (Containment, Aux Bldg Rms 2007/2013/3017, SFP/RVI work zones) must be logged with surveyor name, date, time, instrument serial number, dosimetry assignment, and purpose. RWP (Radiation Work Permit) required for all Class 1 entries. Wipe media from restricted zones stored in sealed poly bags with chain-of-custody until LSC analysis. H-3 wipes refrigerated — H-3 is volatile and can be released as HTO (tritiated water vapour). All records retained for 10 years per 10 CFR 50.75(g).",
    defaultAnswer: "Chain-of-custody required for all Class 1 zone entries and sample handling per NUREG-1757 Vol. 1 §4.3. H-3 wipes must be refrigerated (volatile as HTO).",
    source: "default",
    regulatory: "NUREG-1757 Vol. 1 §4.3; 10 CFR 20.2001 — records requirement",
  },
  {
    id: "ncr",
    category: "QA / Documentation",
    question: "Are there any known DCGL_EMC exceedances or open Non-Conformance Reports (NCRs)?",
    answer: "3 active hot zones currently logged (HZ-001/002/003 — see MARSSIM module): Aux Bldg Rm 3017 fume hood (C-14 fixed contamination, EWO-26-118 fume-hood removal in progress) and Aux Bldg Rm 2007 floor (resolved — fixed-contamination chemical decon). Open NCRs: NCR-26-014 (C-14 DCGL exceedance investigation Rm 3017 Grid F-c), NCR-26-009 (Hot Cell ventilation differential below -0.25\" w.c.), NCR-26-022 (smear LSC batch L26-088 chain-of-custody gap). Any single measurement ≥ DCGL_EMC (C-14: ≥ 32,400 · H-3: ≥ 630,000 dpm/100 cm²) triggers an NCR + immediate HP notification per MARSSIM §9.4.",
    defaultAnswer: "3 active hot zones, 3 open NCRs (incl. NCR-26-014 C-14 DCGL investigation, NCR-26-009 Hot Cell ventilation). DCGL_EMC: C-14 ≥ 32,400 · H-3 ≥ 630,000 dpm/100 cm². Any exceedance → NCR per MARSSIM §9.4.",
    source: "default",
    regulatory: "MARSSIM NUREG-1575 §9.4 — Elevated Measurement Comparison (EMC)",
  },
  {
    id: "financial",
    category: "Financial & Legal",
    question: "What financial assurance is in place for decommissioning costs, and are all insurance obligations met?",
    answer: "Financial assurance per 10 CFR 50.75 — Decommissioning Trust Fund (DTF) of $612.4M held by Northern Trust (Chicago, IL) as escrowed fiduciary. Coverage = 1.18× current EAC ($521.84M) — exceeds 10 CFR 50.75(b) minimum. DTF performance: +4.2% YTD vs benchmark 5.1% (under-performing; trustee replacement under review). Annual DTF report filed with NRC per 10 CFR 50.75(f)(1). NUREG-1757 Vol. 3 cost-estimation methodology applied; next 5-year recompute due 2026-Q4.",
    defaultAnswer: "Decommissioning Trust Fund: $612.4M (Northern Trust). Coverage 1.18× EAC. Annual report filed per 10 CFR 50.75(f)(1). Next 5-yr recompute 2026-Q4.",
    source: "default",
    regulatory: "10 CFR 30.35 — financial assurance; NUREG-1757 Vol. 3",
  },
];

// ── Source badge config ───────────────────────────────────────────────────────
const SOURCE_CONFIG: Record<AnswerSource, { label: string; color: string }> = {
  default: { label: "Platform Intelligence", color: "text-primary/60 bg-primary/5 border-primary/15" },
  document: { label: "Extracted from Document", color: "text-orange-400 bg-orange-500/10 border-orange-500/20" },
  manual: { label: "Manually Edited", color: "text-blue-400 bg-blue-500/10 border-blue-500/20" },
};

// ── Category colors ───────────────────────────────────────────────────────────
const CAT_COLORS: Record<string, string> = {
  "Facility Identity": "text-teal-400",
  "Radionuclides & DCGLs": "text-orange-400",
  "Building & Survey Units": "text-red-400",
  "Regulatory Framework": "text-blue-400",
  "Survey Methods & Instruments": "text-yellow-400",
  "Project Team": "text-green-400",
  "Project Timeline": "text-purple-400",
  "QA / Documentation": "text-pink-400",
  "Financial & Legal": "text-cyan-400",
};

const CATEGORIES = [...new Set(INITIAL_QA.map(q => q.category))];

// ── Uploaded file record ──────────────────────────────────────────────────────
interface UploadedFile {
  name: string;
  size: number;
  fieldsExtracted: number;
  status: "parsing" | "done" | "error";
  error?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function SiteIntelligenceBrief() {
  const [qas, setQas] = useState<QA[]>(INITIAL_QA);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [showBrief, setShowBrief] = useState(false);
  const [filterCat, setFilterCat] = useState<string>("All");
  const [briefCopied, setBriefCopied] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [sibInReports, setSibInReports] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // ── Fetch available projects for scoping ────────────────────────────────
  const { data: projects = [] } = useQuery<{ id: number; name: string }[]>({
    queryKey: ["projects-list"],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects`, { headers: apiHeaders() });
      return r.ok ? r.json() : [];
    },
    staleTime: 60_000,
  });

  // ── Load saved brief whenever project scope changes ───────────────────
  useEffect(() => {
    (async () => {
      try {
        const url = selectedProjectId != null
          ? `${API_BASE}/api/site-brief?projectId=${selectedProjectId}`
          : `${API_BASE}/api/site-brief`;
        const res = await fetch(url);
        if (!res.ok) return;
        // Reset to defaults before applying saved data so switching projects is clean
        setQas(INITIAL_QA);
        const data = await res.json();
        if (!data.exists || !data.brief) return;
        const brief = data.brief;
        if (brief.answers && typeof brief.answers === "object") {
          setQas(prev => prev.map(q => {
            const saved = brief.answers[q.id];
            if (!saved) return q;
            return { ...q, answer: saved.answer, source: saved.source as AnswerSource };
          }));
        }
        if (brief.updatedAt) setLastSavedAt(brief.updatedAt);
        setSibInReports(true);
        if (brief.documentSources?.length > 0) {
          setFiles(brief.documentSources.map((name: string) => ({
            name, size: 0, fieldsExtracted: 0, status: "done" as const
          })));
        }
      } catch {}
    })();
  }, [selectedProjectId]);

  // ── Save brief to DB ──────────────────────────────────────────────────────
  const saveBrief = async () => {
    setSaveState("saving");
    try {
      const getAnswer = (id: string) => qas.find(q => q.id === id);
      const licenseAnswer = getAnswer("license")?.answer ?? "";
      const licenseMatch = licenseAnswer.match(/(?:License Number:|License:)\s*([A-Z0-9\-]{4,20})/i);

      const payload = {
        projectId: selectedProjectId,
        facilityName: "Elk Creek Generating Station (ECGS)",
        address: "1 Elk Creek Plant Road, Burlington, KS 66839",
        licenseNumber: licenseMatch?.[1] ?? "NPF-42",
        isotopes: ["C-14", "H-3", "Co-60", "Cs-137"],
        dcglValues: { "C-14": 18000, "H-3": 350000, "Co-60": 8200, "Cs-137": 28000 },
        hotRooms: ["Aux Bldg Rm 2007", "Aux Bldg Rm 2013", "Aux Bldg Rm 3017"],
        siteAcres: 520,
        buildings: ["Containment", "Aux Building", "Fuel Building", "Turbine Building", "Radwaste Building", "ISFSI Pad"],
        clientOrg: "Wolf Creek Operating Corporation",
        consultantOrg: "Guardian Posse Federal",
        rpsName: (() => {
          const teamAnswer = getAnswer("team")?.answer ?? "";
          const match = teamAnswer.match(/RPS[:\s]+([A-Z][a-z]+(?: [A-Z][a-z]+)+)/);
          return match?.[1] ?? null;
        })(),
        phase: getAnswer("phase")?.answer?.split(".")[0]?.split(":").pop()?.trim() ?? null,
        dsarStatus: (() => {
          const dsarAnswer = getAnswer("dsar")?.answer ?? "";
          if (/submitted|approved|complete/i.test(dsarAnswer)) return "Submitted";
          if (/pending|confirm/i.test(dsarAnswer)) return "Pending confirmation";
          return "Not yet submitted";
        })(),
        ncrCount: qas.filter(q => q.id === "ncr" && /no confirmed|no known/i.test(q.answer)).length === 0 ? 1 : 0,
        answers: Object.fromEntries(qas.map(q => [q.id, { answer: q.answer, source: q.source }])),
        documentSources: files.filter(f => f.status === "done").map(f => f.name),
      };

      const res = await fetch(`${API_BASE}/api/site-brief`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      const data = await res.json();
      setLastSavedAt(data.brief?.updatedAt ?? new Date().toISOString());
      setSibInReports(true);
      setSaveState("saved");
      setTimeout(() => setSaveState("idle"), 3000);
    } catch {
      setSaveState("error");
      setTimeout(() => setSaveState("idle"), 3000);
    }
  };

  const documentCount = files.filter(f => f.status === "done").length;
  const extractedCount = files.filter(f => f.status === "done").reduce((s, f) => s + f.fieldsExtracted, 0);
  const documentAnswers = qas.filter(q => q.source === "document").length;
  const manualAnswers = qas.filter(q => q.source === "manual").length;

  // ── Edit handlers ─────────────────────────────────────────────────────────
  const startEdit = (qa: QA) => { setEditingId(qa.id); setEditDraft(qa.answer); };
  const saveEdit = (id: string) => {
    setQas(prev => prev.map(q => q.id === id ? { ...q, answer: editDraft, source: "manual" } : q));
    setEditingId(null);
  };
  const resetAnswer = (id: string) => {
    setQas(prev => prev.map(q => q.id === id ? { ...q, answer: q.defaultAnswer, source: "default" } : q));
  };

  // ── Document parsing ──────────────────────────────────────────────────────
  const parseFile = useCallback(async (file: File) => {
    const fileEntry: UploadedFile = { name: file.name, size: file.size, fieldsExtracted: 0, status: "parsing" };
    setFiles(prev => [...prev, fileEntry]);

    try {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target?.result as string ?? "");
        reader.onerror = () => reject(new Error("Could not read file"));
        reader.readAsText(file);
      });

      const res = await fetch(`${API_BASE}/api/intake/parse`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ content, filename: file.name }),
      });

      if (!res.ok) throw new Error(`Server error ${res.status}`);
      const data = await res.json();
      const extracted = data.extracted as Record<string, any>;

      // Map extracted fields → Q&A answers
      const updates: Partial<Record<string, string>> = {};

      if (extracted.licenseNumber)
        updates.license = `NRC License Number: ${extracted.licenseNumber} (extracted from ${file.name}). Decommissioning under 10 CFR 50.82.`;

      if (extracted.isotopes?.length > 0)
        updates.isotopes = `Isotopes identified from document: ${(extracted.isotopes as string[]).join(", ")}. Elk Creek baseline: C-14, H-3, Co-60 (trace), Cs-137 (trace).`;

      if (extracted.sqft || extracted.floors) {
        const sqft = extracted.sqft ? `${extracted.sqft.toLocaleString()} sqft` : "area: confirm";
        const floors = extracted.floors ? `${extracted.floors} level${extracted.floors > 1 ? "s" : ""}` : "levels: confirm";
        updates.building = `From ${file.name}: ${sqft}, ${floors}. Confirm against site plot plans and 84-unit classification map.`;
      }

      if (extracted.hotRooms?.length > 0)
        updates.hotzones = `Rooms identified in document: ${(extracted.hotRooms as string[]).join(", ")}. Classify as Class 1/2/3 based on historical operational records.`;

      if (extracted.rpsName)
        updates.team = `RPS identified: ${extracted.rpsName} (from ${file.name}). Licensee: WCOC. Prime Consultant: Guardian Posse Federal.`;

      if (extracted.address)
        updates.facility = `Facility address from document: ${extracted.address}. Elk Creek Generating Station, WCOC.`;

      if (extracted.phase)
        updates.phase = `Decommissioning phase identified: ${extracted.phase} (from ${file.name}).`;

      const fieldsExtracted = Object.keys(updates).length;

      setQas(prev => prev.map(q => {
        if (updates[q.id]) return { ...q, answer: updates[q.id]!, source: "document" };
        return q;
      }));

      setFiles(prev => prev.map(f =>
        f.name === file.name ? { ...f, status: "done", fieldsExtracted } : f
      ));
    } catch (err: any) {
      setFiles(prev => prev.map(f =>
        f.name === file.name ? { ...f, status: "error", error: err.message } : f
      ));
    }
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    [...e.dataTransfer.files].forEach(parseFile);
  }, [parseFile]);

  const onFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    [...(e.target.files ?? [])].forEach(parseFile);
    e.target.value = "";
  };

  // ── Brief generation ──────────────────────────────────────────────────────
  const briefText = `SITE INTELLIGENCE BRIEF
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Project: WCOC Elk Creek Generating Station Decommissioning
Platform: Verified AI Systems · Guardian QS · by Guardian Posse, LLC
Generated: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
Document Sources: ${documentCount > 0 ? files.filter(f => f.status === "done").map(f => f.name).join(", ") : "Platform intelligence (no documents uploaded)"}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

${qas.map(q => `${q.category.toUpperCase()}
Q: ${q.question}
A: ${q.answer}
Regulatory Reference: ${q.regulatory}
Source: ${SOURCE_CONFIG[q.source].label}
`).join("\n")}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
This Site Intelligence Brief is generated by the Kojie platform for planning purposes.
All regulatory compliance determinations must be confirmed with KDHE and NRC.
Guardian Posse Federal retains responsibility for all regulatory submissions.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`;

  const copyBrief = async () => {
    await navigator.clipboard.writeText(briefText);
    setBriefCopied(true);
    setTimeout(() => setBriefCopied(false), 2500);
  };

  const visibleQas = filterCat === "All" ? qas : qas.filter(q => q.category === filterCat);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-16">

      {/* Header */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-8">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-orange-500/5" />
        <div className="relative flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                <Brain className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl font-display font-bold text-foreground tracking-wide">Site Intelligence Brief</h1>
                <p className="text-xs font-mono text-muted-foreground">Guardian Posse Federal · Powered by Kojie</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground max-w-xl leading-relaxed">
              Structured regulatory Q&amp;A for your decommissioning project — pre-loaded with WCOC project intelligence.
              Upload NRC licence documents, floor plans, or historical surveys to auto-populate answers from document content.
              Every answer is fully editable.
            </p>

            {/* Project scope selector */}
            <div className="mt-4 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-primary/60 shrink-0" />
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Brief scope:</span>
              <div className="relative">
                <select
                  value={selectedProjectId ?? ""}
                  onChange={e => {
                    const v = e.target.value;
                    setSelectedProjectId(v === "" ? null : Number(v));
                    setSibInReports(false);
                    setLastSavedAt(null);
                    setFiles([]);
                  }}
                  className="appearance-none bg-background/60 border border-border rounded-lg pl-3 pr-8 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-primary/40 cursor-pointer"
                >
                  <option value="">Global (all projects)</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground pointer-events-none" />
              </div>
              {selectedProjectId != null && (
                <span className="text-[10px] font-mono text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">
                  project-scoped
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-2 shrink-0 text-right">
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Q&A Items", value: qas.length, color: "text-foreground" },
                { label: "From Docs", value: documentAnswers, color: "text-orange-400" },
                { label: "Edited", value: manualAnswers, color: "text-blue-400" },
              ].map(s => (
                <div key={s.label} className="text-center p-2 bg-background/40 rounded-xl border border-border">
                  <p className={`text-xl font-display font-bold ${s.color}`}>{s.value}</p>
                  <p className="text-[9px] text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>
            {/* Live in Reports indicator */}
            {sibInReports && (
              <div className="flex items-center gap-1.5 justify-end">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                <span className="text-[9px] font-mono text-primary">Live in System Reports</span>
                {lastSavedAt && (
                  <span className="text-[9px] font-mono text-muted-foreground/60">
                    · saved {new Date(lastSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
              </div>
            )}
            <div className="flex items-center gap-2">
              {/* Save to Reports button */}
              <button
                onClick={saveBrief}
                disabled={saveState === "saving"}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-bold transition-colors ${
                  saveState === "saved"
                    ? "bg-green-500/10 border-green-500/30 text-green-400"
                    : saveState === "error"
                    ? "bg-red-500/10 border-red-500/30 text-red-400"
                    : "bg-orange-500/10 border-orange-500/30 text-orange-400 hover:bg-orange-500/20"
                }`}
              >
                {saveState === "saving" ? <Loader2 className="w-4 h-4 animate-spin" /> :
                 saveState === "saved" ? <CheckCheck className="w-4 h-4" /> :
                 <Database className="w-4 h-4" />}
                {saveState === "saving" ? "Saving…" :
                 saveState === "saved" ? "Saved to Reports" :
                 saveState === "error" ? "Save Failed" :
                 "Save to Reports"}
              </button>
              <button
                onClick={() => setShowBrief(!showBrief)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary/10 border border-primary/30 text-primary text-sm font-bold hover:bg-primary/20 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                {showBrief ? "Hide" : "Generate"} Brief
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Generated Brief */}
      {showBrief && (
        <div className="rounded-2xl border border-primary/30 bg-primary/3 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-foreground flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              Site Intelligence Brief — WCOC Elk Creek Generating Station
            </h2>
            <div className="flex items-center gap-2">
              <button
                onClick={copyBrief}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/30 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                {briefCopied ? "Copied!" : "Copy"}
              </button>
            </div>
          </div>
          <pre className="text-[10px] font-mono text-muted-foreground whitespace-pre-wrap leading-relaxed bg-background/40 rounded-xl border border-border p-4 max-h-96 overflow-y-auto">
            {briefText}
          </pre>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left: Document Upload */}
        <div className="space-y-4">
          {/* Upload zone */}
          <div
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition-all cursor-pointer ${
              isDragging
                ? "border-primary bg-primary/10"
                : "border-border bg-card hover:border-primary/40 hover:bg-primary/3"
            }`}
            onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={onDrop}
            onClick={() => fileRef.current?.click()}
          >
            <input ref={fileRef} type="file" className="hidden" multiple accept=".txt,.md,.csv,.log,.pdf,.docx" onChange={onFileInput} />
            <Upload className={`w-8 h-8 mx-auto mb-3 ${isDragging ? "text-primary" : "text-muted-foreground"}`} />
            <p className="text-sm font-bold text-foreground mb-1">Drop Documents Here</p>
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              NRC licence · floor plans · historical surveys · site characterisation reports
            </p>
            <p className="text-[9px] font-mono text-muted-foreground/60 mt-2">
              TXT · MD · CSV · PDF (text-based)
            </p>
          </div>

          {/* File list */}
          {files.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">
                {documentCount} document{documentCount !== 1 ? "s" : ""} · {extractedCount} fields extracted
              </p>
              {files.map(f => (
                <div key={f.name} className={`rounded-xl border p-3 space-y-1 ${
                  f.status === "done" ? "border-primary/20 bg-primary/3" :
                  f.status === "error" ? "border-red-500/20 bg-red-500/5" :
                  "border-border bg-card/30"
                }`}>
                  <div className="flex items-center gap-2">
                    {f.status === "parsing" && <Loader2 className="w-3.5 h-3.5 text-primary animate-spin shrink-0" />}
                    {f.status === "done" && <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />}
                    {f.status === "error" && <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />}
                    <span className="text-[10px] font-mono text-foreground truncate">{f.name}</span>
                  </div>
                  {f.status === "done" && (
                    <p className="text-[9px] text-primary pl-5">
                      {f.fieldsExtracted > 0
                        ? `${f.fieldsExtracted} field${f.fieldsExtracted > 1 ? "s" : ""} auto-populated`
                        : "No structured fields detected — answers unchanged"}
                    </p>
                  )}
                  {f.status === "error" && (
                    <p className="text-[9px] text-red-400 pl-5">{f.error}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Intelligence summary */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-2">
            <p className="text-[10px] font-bold text-foreground flex items-center gap-2">
              <Radiation className="w-3.5 h-3.5 text-orange-400" />
              Platform Intelligence Sources
            </p>
            {[
              ["Project Context", "Elk Creek Generating Station · 1,200 MWe PWR · ~520 acres", "text-primary"],
              ["Dominant Isotopes", "C-14 · H-3 · Co-60 (trace) · Cs-137 (trace)", "text-orange-400"],
              ["DCGL_W (C-14)", "18,000 dpm/100cm²", "text-orange-400"],
              ["DCGL_W (H-3)", "350,000 dpm/100cm²", "text-red-400"],
              ["Primary Regulator", "NRC Region IV · 10 CFR 50.82", "text-blue-400"],
              ["Statistical Tests", "WRS (Class 1) · Sign (Class 2/3)", "text-primary"],
            ].map(([k, v, c]) => (
              <div key={k} className="flex justify-between text-[9px] font-mono">
                <span className="text-muted-foreground">{k}</span>
                <span className={c}>{v}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Q&A Cards */}
        <div className="lg:col-span-2 space-y-4">
          {/* Category filter */}
          <div className="flex flex-wrap gap-1.5">
            {["All", ...CATEGORIES].map(cat => (
              <button
                key={cat}
                onClick={() => setFilterCat(cat)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-mono border transition-all ${
                  filterCat === cat
                    ? "bg-primary/10 border-primary/30 text-primary"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat === "All" ? `All (${qas.length})` : `${cat} (${qas.filter(q => q.category === cat).length})`}
              </button>
            ))}
          </div>

          {/* Q&A items */}
          <div className="space-y-3">
            {visibleQas.map(qa => {
              const isEditing = editingId === qa.id;
              const srcCfg = SOURCE_CONFIG[qa.source];
              const catColor = CAT_COLORS[qa.category] ?? "text-muted-foreground";
              return (
                <div key={qa.id} className={`rounded-xl border bg-card p-4 space-y-2.5 transition-all ${
                  qa.source === "document" ? "border-orange-500/20" :
                  qa.source === "manual" ? "border-blue-500/20" :
                  "border-border"
                }`}>
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 flex-1">
                      <span className={`text-[9px] font-mono uppercase tracking-wider ${catColor}`}>{qa.category}</span>
                      <p className="text-xs font-bold text-foreground leading-snug">{qa.question}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-[9px] font-mono px-2 py-0.5 rounded-full border ${srcCfg.color}`}>
                        {srcCfg.label}
                      </span>
                      {!isEditing && (
                        <>
                          <button
                            onClick={() => startEdit(qa)}
                            className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-primary/30 transition-colors"
                            title="Edit answer"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          {qa.source !== "default" && (
                            <button
                              onClick={() => resetAnswer(qa.id)}
                              className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-orange-400 hover:border-orange-400/30 transition-colors"
                              title="Reset to default"
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          )}
                        </>
                      )}
                      {isEditing && (
                        <>
                          <button
                            onClick={() => saveEdit(qa.id)}
                            className="p-1.5 rounded-lg border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                            title="Save"
                          >
                            <Save className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground transition-colors"
                            title="Cancel"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Answer */}
                  {isEditing ? (
                    <textarea
                      value={editDraft}
                      onChange={e => setEditDraft(e.target.value)}
                      rows={4}
                      className="w-full bg-background/60 border border-primary/20 rounded-lg px-3 py-2 text-xs text-foreground resize-none focus:outline-none focus:ring-1 focus:ring-primary/30"
                      autoFocus
                    />
                  ) : (
                    <p className="text-xs text-muted-foreground leading-relaxed">{qa.answer}</p>
                  )}

                  {/* Regulatory reference */}
                  <div className="flex items-center gap-1.5 pt-1 border-t border-border/40">
                    <FileSearch className="w-3 h-3 text-muted-foreground/50 shrink-0" />
                    <span className="text-[9px] font-mono text-muted-foreground/60">{qa.regulatory}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Workflow next step */}
      <div className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-4 flex items-center gap-4">
        <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center shrink-0">
          <ArrowRight className="w-4 h-4 text-orange-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-foreground">Next step: Schedule Snapshot</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">After documenting your site's regulatory context, capture a live schedule status to measure earned value and track project progress.</p>
        </div>
        <Link
          href="/schedule-snapshot"
          className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-bold hover:bg-orange-500/20 transition-colors whitespace-nowrap"
        >
          Schedule Snapshot →
        </Link>
      </div>

      {/* Footer CTA */}
      <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between gap-4">
        <p className="text-xs text-muted-foreground">
          Site Intelligence Brief captures your project's regulatory context for planning, DSAR preparation, and stakeholder communication.
          All regulatory compliance determinations must be confirmed with KDHE Bureau of Air and Radiation.
        </p>
        <button
          onClick={() => setShowBrief(true)}
          className="shrink-0 flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/10 border border-primary/30 text-primary text-xs font-bold hover:bg-primary/20 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Generate Brief
        </button>
      </div>
    </div>
  );
}
