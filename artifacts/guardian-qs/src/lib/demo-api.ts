/**
 * Demo-mode API interceptor
 * ─────────────────────────────────────────────────────────────────────────────
 * Wraps the global `fetch` so that, when sessionStorage.gqs_demo_mode === "1",
 * any request to one of our `/api/*` endpoints is routed to a canned Elk Creek
 * Generating Station fixture INSTEAD of being sent to the network.
 *
 * Why a fetch interceptor instead of editing every page?
 *   1. The api-server requires a real JWT for almost every protected route.
 *      Demo sessions hold a synthetic "demo-bypass-token" the server rejects
 *      with 401, so every list/detail page would crash for a prospect.
 *   2. Touching ~40 pages individually is risky; one global wrapper guarantees
 *      coverage.
 *
 * How it works:
 *   - installDemoFetchInterceptor() patches window.fetch ONCE at app boot.
 *   - The patch checks isDemoMode() at FETCH-TIME (not install-time), so demo
 *     mode flipping mid-session takes effect on the next request.
 *   - Each route in ROUTES is { method, pattern, handler }. The pattern is a
 *     RegExp tested against the URL pathname (after stripping `/api-server`
 *     and any query string). Handler returns the JSON body to send back.
 *   - Unmatched URLs fall through to the real fetch — non-`/api/*` (HTML,
 *     vite hot-reload, telemetry, etc.) is never intercepted.
 *
 * Adding a new fixture: search "ROUTES.push" below.
 */

import { isDemoMode, DEMO_SCHEDULE_SNAPSHOT } from "./demo-data";

// ─────────────────────────────────────────────────────────────────────────────
// Elk Creek fixture data — kept here (not in demo-data.ts) because it's huge
// and only the interceptor consumes it.
// ─────────────────────────────────────────────────────────────────────────────

const NOW_ISO = new Date().toISOString();
const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString();

const ELK_CREEK = {
  id: 1,
  name: "Elk Creek Generating Station — D&D",
  address: "1 Elk Creek Plant Road, Burlington, KS 66839",
  clientName: "Westar Energy / Wolf Creek Operating Corp.",
  status: "active" as const,
  photoCount: 1247,
  lastUpdateDate: daysAgo(0),
  overallCompletion: 38,
  createdAt: daysAgo(485),
};

const PROJECTS_LIST = [
  ELK_CREEK,
  {
    id: 2,
    name: "Pinellas Plant Legacy Site — Final Status Survey",
    address: "7887 Bryan Dairy Rd, Largo, FL 33777",
    clientName: "DOE-LM",
    status: "active" as const,
    photoCount: 893,
    lastUpdateDate: daysAgo(11),
    overallCompletion: 92,
    createdAt: daysAgo(1100),
  },
];

const ELK_CREEK_DETAIL = {
  ...ELK_CREEK,
  description:
    "Decommissioning of a 1,200 MWe pressurized water reactor (PWR) — full removal of containment, " +
    "primary loop, spent fuel pool decon, and Class 1 final status survey to NRC unrestricted-release criteria.",
  ownerEmail: "demo@guardian-qs.local",
  startDate: "2025-01-15",
  plannedEndDate: "2027-09-30",
  totalPhotos: 1247,
  analyzedPhotos: 1133,
  boqCompletion: 41,
  riskLevel: "High",
  isNuclear: true,
  requiresMARSSIM: true,
  agentConsensus: {
    agreementLevel: "STRONG_MAJORITY",
    setupConfidence: 97,
    note: "4-agent consensus on facility characterisation. MARSSIM Class 1 survey design verified against NUREG-1575 §5.5.",
  },
};

const ELK_CREEK_STATS = {
  projectId: 1,
  totalPhotos: 1247,
  analyzedPhotos: 1133,
  totalMeasurements: 4082,
  pendingQuestions: 7,
  answeredQuestions: 184,
  boqItems: 412,
  avgConsensusConfidence: 0.927,
  flaggedMeasurements: 23,
  measurementsByCategory: {
    "Concrete Volumes": 612, "Pipe Lengths": 894, "Electrical Conduit": 433,
    "Excavation": 298, "Reinforcement": 521, "Wall Areas": 1124, "Other": 200,
  },
};

// Pinellas Plant Legacy Site (DOE-LM) — small Florida legacy site late in FSS
// closeout (92% complete, on schedule, slight cost favourability). Numbers
// reconcile with PROGRAM_EVM_SUMMARY[1]: BAC $64.2M · EV $59.064M · AC $57.1M.
const PINELLAS_DETAIL = {
  ...PROJECTS_LIST[1],
  description:
    "DOE-LM legacy site closeout — final status survey (FSS) and license amendment package " +
    "for the former Pinellas Plant. Class 1 surveys complete in 138 of 142 units; final 4 units " +
    "in re-survey following targeted decon. Tritium and Th-232 are the residual isotopes of concern.",
  ownerEmail: "demo@guardian-qs.local",
  startDate: "2023-04-10",
  plannedEndDate: "2026-09-30",
  totalPhotos: 893,
  analyzedPhotos: 871,
  boqCompletion: 92,
  riskLevel: "Low",
  isNuclear: true,
  requiresMARSSIM: true,
  agentConsensus: {
    agreementLevel: "STRONG_MAJORITY",
    setupConfidence: 96,
    note: "4-agent consensus on FSS adequacy. Final license amendment package ready for NRC Region II submission.",
  },
};

const PINELLAS_STATS = {
  projectId: 2,
  totalPhotos: 893,
  analyzedPhotos: 871,
  totalMeasurements: 2891,
  pendingQuestions: 1,
  answeredQuestions: 92,
  boqItems: 167,
  avgConsensusConfidence: 0.961,
  flaggedMeasurements: 4,
  measurementsByCategory: {
    "Concrete Volumes": 412, "Wall Areas": 893, "Floor Areas": 624,
    "Smear Counts": 521, "Scan Coverage": 298, "Other": 143,
  },
};

function projectDetailFor(id: number) {
  return id === 2 ? PINELLAS_DETAIL : ELK_CREEK_DETAIL;
}
function projectStatsFor(id: number) {
  return id === 2 ? PINELLAS_STATS : ELK_CREEK_STATS;
}

// Math sanity:
//   Elk Creek: EV=185.25M PV=207.1875M AC=198.22M
//     SPI = EV/PV = 0.8941  · CPI = EV/AC = 0.9346
//     EAC = AC + (BAC-EV)/CPI = 198.22 + (487.5-185.25)/0.9346 = 521.84M
//     VAC = BAC - EAC = -34.34M
//   Pinellas:  EV=59.064M PV=60.348M AC=57.1M
//     SPI = EV/PV = 0.9787 · CPI = EV/AC = 1.0344
//     EAC = AC + (BAC-EV)/CPI = 57.1 + (64.2-59.064)/1.0344 = 62.07M
//     VAC = BAC - EAC = 2.13M
const PROGRAM_EVM_SUMMARY = [
  {
    projectId: 1, projectName: ELK_CREEK.name, status: "active",
    overallCompletion: 38,
    bac: 487_500_000, ev: 185_250_000, pv: 207_187_500, ac: 198_220_000,
    spi: 0.894, cpi: 0.935,
    eac: 521_840_000, vac: -34_340_000,
    latestPeriod: "2026-04", latestDate: daysAgo(11),
    pendingChanges: 4, fssTotal: 84, fssPassing: 32, fssFailing: 6, fssSurveys: 47,
    openRisks: 17,
  },
  {
    projectId: 2, projectName: PROJECTS_LIST[1].name, status: "active",
    overallCompletion: 92,
    bac: 64_200_000, ev: 59_064_000, pv: 60_348_000, ac: 57_100_000,
    spi: 0.979, cpi: 1.034,
    eac: 62_070_000, vac: 2_130_000,
    latestPeriod: "2026-04", latestDate: daysAgo(5),
    pendingChanges: 2, fssTotal: 142, fssPassing: 138, fssFailing: 4, fssSurveys: 142,
    openRisks: 2,
  },
];

// Sums across the 2 active projects:
//   measurements:  Elk Creek 4,082 + Pinellas 2,891 = 6,973 total
//   photos:        Elk Creek 1,247 + Pinellas 893   = 2,140 uploaded
const REPORTS_WEEKLY = {
  sibSaved: true,
  sibUpdatedAt: daysAgo(2),
  totalProjects: 2,
  measurements: { total: 4082 + 2891, verified: 6204, flagged: 29 },
  photos: { uploaded: 1247 + 893, analysed: 1916 },
  documentIntelligence: {
    total: 62, completed: 58, pending: 3, failed: 1,
    categories: ["XER schedule", "DCGL report", "FSS plan", "ALARA review", "ChangeOrder", "RFI"],
    recentTopics: ["License Termination Plan", "Spent Fuel Pool decon protocols", "ISFSI Pad construction"],
    available: true,
  },
};

// Aggregate EV/AC across both projects (Elk Creek + Pinellas):
//   EV = 185.25 + 59.064 = 244.314M    AC = 198.22 + 57.1 = 255.32M
//   PV = 207.1875 + 60.348 = 267.5355M
//   SPI = EV/PV = 0.913    CPI = EV/AC = 0.957
const REPORTS_MONTHLY = {
  period: "2026-04", projects: PROJECTS_LIST,
  totals: { spi: 0.913, cpi: 0.957, evMillions: 244.3, acMillions: 255.3 },
  highlights: [
    "Elk Creek RVI segmentation 82% complete — on critical path, no float",
    "Pinellas final license amendment package submitted to NRC Region II",
    "Q1 ALARA collective dose at 38% of annual budget — no mitigation required",
  ],
};

const REPORTS_DEFICIENCY = {
  totalDeficiencies: 14,
  bySeverity: { critical: 2, high: 5, medium: 4, low: 3 },
  items: [
    { id: 101, project: ELK_CREEK.name, severity: "critical", title: "C-14 DCGL exceedance in Rm 3017 Grid F-c", opened: daysAgo(3) },
    { id: 102, project: ELK_CREEK.name, severity: "critical", title: "Hot Cell ventilation differential below -0.25\" w.c.", opened: daysAgo(7) },
    { id: 103, project: ELK_CREEK.name, severity: "high", title: "Smear sample LSC batch L26-088 chain-of-custody gap", opened: daysAgo(12) },
  ],
};

const REPORTS_RAW = {
  exportedAt: NOW_ISO, projects: PROJECTS_LIST,
  evmSummary: PROGRAM_EVM_SUMMARY,
  marssim: { scans: 47, smears: 84, hotZones: 6 },
};

const REPORTS_MARSSIM_STATUS = {
  projectId: 1,
  projectName: ELK_CREEK.name,
  generatedAt: NOW_ISO,
  classification: { class1Units: 12, class2Units: 28, class3Units: 44, totalUnits: 84 },
  surveyProgress: { scoping: 100, characterisation: 88, remediation: 41, fss: 38 },
  dcglCompliance: {
    "C-14": { dcgl: 18000, max: 16240, mean: 4800, units: "dpm/100cm²", passing: true },
    "H-3":  { dcgl: 350000, max: 412000, mean: 89000, units: "dpm/100cm²", passing: false },
  },
  hotZones: 6, openNCRs: 3,
};

// ── MARSSIM datasets ─────────────────────────────────────────────────────────
const MARSSIM_SCANS = [
  { id: 1, date: "2026-03-15", building: "Auxiliary Building", floor: "2", room: "2007", grid: "A-a", surveyUnit: "SU-2007-01", surface: "Floor", instrument: "Ludlum 2241-2 w/ 44-9 pancake", serial: "PR-44912", surveyor: "J. Mitchell, CHP", calDate: "2026-01-10", bgCpm: 92, readingCpm: 412, areaCovered: 100, scanType: "Class 1", elevated: false, surveyClass: "Class 1", unitType: "Hot Room", notes: "Baseline scan. Background subtracted reading 320 cpm — well below 1500 cpm action level." },
  { id: 2, date: "2026-03-15", building: "Auxiliary Building", floor: "2", room: "2007", grid: "B-b", surveyUnit: "SU-2007-01", surface: "Floor", instrument: "Ludlum 2241-2 w/ 44-9 pancake", serial: "PR-44912", surveyor: "J. Mitchell, CHP", calDate: "2026-01-10", bgCpm: 92, readingCpm: 1843, areaCovered: 100, scanType: "Class 1", elevated: true, surveyClass: "Class 1", unitType: "Hot Room", notes: "ELEVATED — scribe net 1751 cpm. Triggered smear collection (S-2007-04)." },
  { id: 3, date: "2026-03-16", building: "Auxiliary Building", floor: "3", room: "3017", grid: "F-c", surveyUnit: "SU-3017-02", surface: "Wall-N", instrument: "Ludlum 2241-2 w/ 44-9 pancake", serial: "PR-44912", surveyor: "R. Torres, RSO", calDate: "2026-01-10", bgCpm: 88, readingCpm: 2918, areaCovered: 100, scanType: "Class 1", elevated: true, surveyClass: "Class 1", unitType: "Hot Room", notes: "Hot spot. C-14 fixed contamination suspected. Smear S-3017-09 sent to LSC." },
  { id: 4, date: "2026-03-16", building: "Auxiliary Building", floor: "2", room: "2013 Cell", grid: "C-d", surveyUnit: "SU-2013-01", surface: "Floor", instrument: "Mirion RDS-31", serial: "MR-31221", surveyor: "R. Torres, RSO", calDate: "2026-02-04", bgCpm: 94, readingCpm: 287, areaCovered: 100, scanType: "Class 1", elevated: false, surveyClass: "Class 1", unitType: "Hot Cell", notes: "Post-decon scan. Net 193 cpm — passing." },
  { id: 5, date: "2026-03-17", building: "Auxiliary Building", floor: "2", room: "2014", grid: "A-a", surveyUnit: "SU-2014-01", surface: "Floor", instrument: "Ludlum 3 w/ 44-9", serial: "L3-9904", surveyor: "K. Patel, RT", calDate: "2026-01-22", bgCpm: 85, readingCpm: 198, areaCovered: 100, scanType: "Class 2", elevated: false, surveyClass: "Class 2", unitType: "Adjacent to Hot", notes: "Adjacent room — clean." },
  { id: 6, date: "2026-03-17", building: "Auxiliary Building", floor: "2", room: "2014", grid: "B-b", surveyUnit: "SU-2014-01", surface: "Wall-S", instrument: "Ludlum 3 w/ 44-9", serial: "L3-9904", surveyor: "K. Patel, RT", calDate: "2026-01-22", bgCpm: 85, readingCpm: 142, areaCovered: 100, scanType: "Class 2", elevated: false, surveyClass: "Class 2", unitType: "Adjacent to Hot", notes: "Wall scan — clean." },
  { id: 7, date: "2026-03-18", building: "Auxiliary Building", floor: "1", room: "Corridor 1A", grid: "A-a", surveyUnit: "SU-COR-01", surface: "Floor", instrument: "Thermo FH-40GL", serial: "FH-40-0212", surveyor: "K. Patel, RT", calDate: "2026-02-19", bgCpm: 82, readingCpm: 98, areaCovered: 200, scanType: "Class 3", elevated: false, surveyClass: "Class 3", unitType: "Corridor", notes: "Class 3 — background only. 100% scan coverage." },
  { id: 8, date: "2026-03-19", building: "Auxiliary Building", floor: "3", room: "3017", grid: "G-c", surveyUnit: "SU-3017-02", surface: "Equipment", instrument: "Canberra SPA-3", serial: "SP3-1108", surveyor: "J. Mitchell, CHP", calDate: "2026-01-10", bgCpm: 91, readingCpm: 4214, areaCovered: 50, scanType: "Class 1", elevated: true, surveyClass: "Class 1", unitType: "Hot Room", notes: "ELEVATED — fume hood interior. Decon planned in WP-2026-041." },
];

const MARSSIM_SMEARS = [
  { id: 1, date: "2026-03-15", building: "Auxiliary Building", floor: "2", room: "2007", grid: "B-b", surveyUnit: "SU-2007-01", surface: "Floor", surveyor: "J. Mitchell, CHP", calDate: "2026-01-10", bgDpm: 12, alphaDpm: 8, betaDpm: 38, c14Dpm: 21, h3Dpm: 14, elevated: false, surveyClass: "Class 1", unitType: "Hot Room", lscBatch: "L26-091", notes: "Triggered by elevated scan. Total removable < 100 dpm/100cm² — passing." },
  { id: 2, date: "2026-03-16", building: "Auxiliary Building", floor: "3", room: "3017", grid: "F-c", surveyUnit: "SU-3017-02", surface: "Wall-N", surveyor: "R. Torres, RSO", calDate: "2026-01-10", bgDpm: 11, alphaDpm: 4, betaDpm: 1812, c14Dpm: 1124, h3Dpm: 38, elevated: true, surveyClass: "Class 1", unitType: "Hot Room", lscBatch: "L26-091", notes: "ELEVATED — C-14 1124 dpm/100cm² > investigation level (1000). Hot zone HZ-001 logged." },
  { id: 3, date: "2026-03-16", building: "Auxiliary Building", floor: "2", room: "2013 Cell", grid: "C-d", surveyUnit: "SU-2013-01", surface: "Floor", surveyor: "R. Torres, RSO", calDate: "2026-02-04", bgDpm: 14, alphaDpm: 6, betaDpm: 22, c14Dpm: 11, h3Dpm: 9, elevated: false, surveyClass: "Class 1", unitType: "Hot Cell", lscBatch: "L26-088", notes: "Post-decon — passing." },
  { id: 4, date: "2026-03-17", building: "Auxiliary Building", floor: "2", room: "2014", grid: "A-a", surveyUnit: "SU-2014-01", surface: "Floor", surveyor: "K. Patel, RT", calDate: "2026-01-22", bgDpm: 13, alphaDpm: 3, betaDpm: 18, c14Dpm: 7, h3Dpm: 4, elevated: false, surveyClass: "Class 2", unitType: "Adjacent to Hot", lscBatch: "L26-091", notes: "Routine — clean." },
  { id: 5, date: "2026-03-19", building: "Auxiliary Building", floor: "3", room: "3017", grid: "G-c", surveyUnit: "SU-3017-02", surface: "Equipment", surveyor: "J. Mitchell, CHP", calDate: "2026-01-10", bgDpm: 12, alphaDpm: 11, betaDpm: 4218, c14Dpm: 2841, h3Dpm: 412, elevated: true, surveyClass: "Class 1", unitType: "Hot Room", lscBatch: "L26-091", notes: "ELEVATED — fume hood interior. C-14 2841 dpm/100cm². Hot zone HZ-002 logged. Decon WP-2026-041 issued." },
];

const MARSSIM_HOT_ZONES = [
  { id: 1, room: "3017", building: "Auxiliary Building", floor: "3", grid: "F-c", surveyUnit: "SU-3017-02", scanCpm: 2918, bgCpm: 88, netCpm: 2830, smearC14: 1124, smearH3: 38, dcglStatus: "Investigation", adjacent: ["3016", "3018"], action: "Decon scheduled WP-2026-041 (week of 2026-04-22). Re-survey within 14 days." },
  { id: 2, room: "3017", building: "Auxiliary Building", floor: "3", grid: "G-c", surveyUnit: "SU-3017-02", scanCpm: 4214, bgCpm: 91, netCpm: 4123, smearC14: 2841, smearH3: 412, dcglStatus: "Exceeds DCGL", adjacent: ["3017"], action: "Fume hood removal & disposal as Class A LLW. Engineering work order EWO-26-118." },
  { id: 3, room: "2007", building: "Auxiliary Building", floor: "2", grid: "B-b", surveyUnit: "SU-2007-01", scanCpm: 1843, bgCpm: 92, netCpm: 1751, smearC14: 21, smearH3: 14, dcglStatus: "Resolved", adjacent: ["2006", "2008"], action: "Removable fraction below DCGL. Fixed contamination tagged for chemical decon." },
];

const MARSSIM_DECOMM_INTELLIGENCE = {
  ok: true,
  generatedAt: NOW_ISO,
  agentConsensus: { agents: 4, agreementLevel: "STRONG_MAJORITY", confidence: 0.91 },
  insights: [
    { type: "schedule_risk",   severity: "high",     title: "RVI segmentation float = 0", body: "Reactor Vessel Internals segmentation is on the critical path with 0 days float. Any further slip pushes the ISFSI fuel transfer milestone (currently 2026-03-15) and the License Termination filing." },
    { type: "dcgl_exceedance", severity: "critical", title: "C-14 exceeds DCGL in Rm 3017 fume hood", body: "Smear S-2007-005 (G-c) returned 2,841 dpm/100cm² C-14 against an 18,000 dpm/100cm² DCGL — well below. However, FIXED contamination indicated by 4,214 cpm scan with low removable suggests internal contamination of fume hood substrate. Recommend hood removal + Class A LLW disposal." },
    { type: "regulatory",      severity: "medium",   title: "10 CFR 20.1402 unrestricted release on track", body: "Of 84 survey units, 32 have passed FSS (38%). At current pace (≈4 units/month) all units close out by 2027-Q3, aligned with planned end date 2027-09-30." },
    { type: "ai_finding",      severity: "low",      title: "ALARA dose budget 38% utilized", body: "Cumulative collective dose YTD = 380 person-mrem against 1,000 person-mrem annual budget. Hot work in containment Q3 will increase rate; no mitigation required at this time." },
  ],
  citations: [
    { source: "NUREG-1575 Rev. 1 §5.5.2.4", note: "Class 1 sample size formula for Sign Test" },
    { source: "10 CFR 20.1402",              note: "Radiological criteria for unrestricted use — 25 mrem/y" },
    { source: "10 CFR 20.1003",              note: "Definitions — DCGL, MARSSIM, ALARA" },
  ],
};

const ATOMS_LIST = [
  { id: "atom-1", projectId: 1, type: "fact", confidence: 0.94, source: "License Termination Plan v3.pdf", page: 14, text: "Site characterisation indicates predominantly C-14 and H-3 contamination from historic fuel research. No alpha emitters of concern.", status: "accepted", createdAt: daysAgo(31) },
  { id: "atom-2", projectId: 1, type: "metric", confidence: 0.97, source: "DCGL Derivation Report.pdf", page: 8, text: "DCGL_W for C-14 surface = 18,000 dpm/100 cm²; DCGL_W for H-3 surface = 350,000 dpm/100 cm² (15 mrem/y dose criterion).", status: "accepted", createdAt: daysAgo(28) },
  { id: "atom-3", projectId: 1, type: "risk", confidence: 0.88, source: "Risk Register Q1.pdf", page: 3, text: "Spent fuel pool liner integrity — visual inspection found 2 hairline cracks below operating waterline. Repair under WP-2026-019.", status: "accepted", createdAt: daysAgo(18) },
  { id: "atom-4", projectId: 1, type: "milestone", confidence: 0.99, source: "Master Schedule R7.xer", page: 0, text: "ISFSI fuel transfer milestone scheduled 2026-03-15. Predecessor: complete pool decon (WP-2026-008).", status: "pending", createdAt: daysAgo(11) },
  { id: "atom-5", projectId: 1, type: "fact", confidence: 0.82, source: "ALARA Review 2026-Q1.pdf", page: 6, text: "Collective dose YTD 380 person-mrem (38% of 1,000 person-mrem annual budget). On track.", status: "pending", createdAt: daysAgo(7) },
];

const SITE_BRIEF_RESPONSE = {
  ok: true,
  brief: {
    projectId: 1,
    facility: ELK_CREEK.name,
    summary:
      "Elk Creek Generating Station — single-unit 1,200 MWe PWR — entered SAFSTOR in 2024 followed by " +
      "active DECON in 2025. Decommissioning plan filed under 10 CFR 50.82(a)(4)(i). License termination " +
      "targeted Q3 2027. MARSSIM-based final status survey covering 84 units across containment, aux " +
      "building, and turbine deck. C-14 and H-3 are the dominant residual radionuclides.",
    radionuclides: ["C-14", "H-3", "Co-60 (trace)", "Cs-137 (trace)"],
    regulatoryFramework: ["10 CFR 20.1402", "10 CFR 50.82", "NUREG-1575", "NUREG-1757 Vol. 2"],
    keyMilestones: [
      { date: "2025-04-15", name: "DOE License Termination Filed", status: "complete" },
      { date: "2026-03-15", name: "Fuel Off-Site (ISFSI Transfer)", status: "in_progress" },
      { date: "2027-09-30", name: "Unrestricted Release Granted", status: "planned" },
    ],
    confidence: 0.94, generatedAt: NOW_ISO,
  },
};

const REG_ASSIST_RESPONSE = {
  ok: true,
  question: "(echoed from request)",
  answer:
    "Per **10 CFR 20.1402**, a site is acceptable for unrestricted release when residual radioactivity " +
    "results in a total effective dose equivalent (TEDE) to the average member of the critical group of " +
    "**no more than 25 mrem/year**, including from groundwater, AND the residual is ALARA. " +
    "MARSSIM (NUREG-1575) provides the survey design — for Class 1 survey units the Sign Test or WRS " +
    "Test is used depending on whether reference area data is available. Your DCGLs of 18,000 dpm/100 cm² " +
    "for C-14 and 350,000 dpm/100 cm² for H-3 correspond to a **15 mrem/y** unrestricted-release " +
    "criterion, which provides 10 mrem/y headroom against the 25 mrem/y limit.",
  citations: [
    { source: "10 CFR 20.1402", url: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part020/part020-1402.html" },
    { source: "NUREG-1575 Rev. 1", url: "https://www.nrc.gov/reading-rm/doc-collections/nuregs/staff/sr1575/r1/" },
    { source: "NUREG-1757 Vol. 2", url: "https://www.nrc.gov/reading-rm/doc-collections/nuregs/staff/sr1757/" },
  ],
  agentConsensus: { agents: 4, agreementLevel: "UNANIMOUS", confidence: 0.96 },
  generatedAt: NOW_ISO,
};

const RECOMMEND_CALCULATORS = {
  source: "ai" as const,
  recommendations: [
    { slug: "dcgl-calculator",       title: "DCGL Calculator",          rationale: "Validate the 18,000 dpm/100cm² C-14 DCGL against 25 mrem/y criterion.", preFill: { isotope: "C-14" } },
    { slug: "wrs-calculator",        title: "WRS / Sign Test",          rationale: "MARSSIM Class 1 statistical test for FSS units 2007-01 and 3017-02.",   preFill: { surveyClass: "1" } },
    { slug: "sample-size-calculator",title: "Sample Size Calc",         rationale: "Determine N per survey unit (LBGR, σ, α/β).",                            preFill: {} },
    { slug: "alara-calculator",      title: "ALARA Dose Estimator",     rationale: "Project hot-work collective dose against 1,000 mrem budget.",            preFill: {} },
    { slug: "shielding-calculator",  title: "Shielding Calculator",     rationale: "Cask shielding for ISFSI transfer (March 2026).",                        preFill: {} },
    { slug: "evm-dashboard",         title: "EVM Dashboard",            rationale: "Current SPI 0.894, CPI 0.934 — recompute with latest period data.",      preFill: {} },
  ],
};

const DOCUMENTS_HISTORY = [
  { id: "doc-1", filename: "Elk_Creek_Master_Schedule_R7.xer", fileType: "xer",  parsedAt: daysAgo(11), uploadedAt: daysAgo(11), uploadedBy: "j.morales@guardian.app", documentCategory: "Schedule / P6",          summary: "Primavera P6 master schedule — 1,248 activities · 184 critical · health score 78/100.",       keyFindings: ["Activities: 1,248", "Milestones: 47", "Critical path: 184 activities", "Health score: 78/100"], pages: 0,   sizeBytes: 4_200_000, status: "complete" },
  { id: "doc-2", filename: "License_Termination_Plan_v3.pdf",  fileType: "pdf",  parsedAt: daysAgo(31), uploadedAt: daysAgo(31), uploadedBy: "k.chen@guardian.app",     documentCategory: "NRC Licence / LTP",      summary: "License Termination Plan rev 3 — Westar Energy / Wolf Creek Operating Corp. Elk Creek Generating Station.", keyFindings: ["Licensee: Wolf Creek Operating Corp.", "Facility: Elk Creek Generating Station", "Unrestricted release: 25 mrem/y TEDE", "10 CFR 50.82(a)(4)(i) plan", "Target LT: Q3 2027"], pages: 142, sizeBytes: 8_900_000, status: "complete" },
  { id: "doc-3", filename: "DCGL_Derivation_Report.pdf",       fileType: "pdf",  parsedAt: daysAgo(28), uploadedAt: daysAgo(28), uploadedBy: "k.chen@guardian.app",     documentCategory: "DCGL Derivation Report", summary: "DCGL_W and DCGL_EMC values derived for C-14, H-3, Sr-90, Cs-137 across 84 survey units.",      keyFindings: ["DCGL_W (C-14): 18,000 dpm/100 cm²", "DCGL_W (H-3): 350,000 dpm/100 cm²", "DCGL_EMC factor: 1.8", "Dose criterion: 15 mrem/y", "84 survey units classified"], pages: 88,  sizeBytes: 5_400_000, status: "complete" },
  { id: "doc-4", filename: "ALARA_Review_2026-Q1.pdf",         fileType: "pdf",  parsedAt: daysAgo(7),  uploadedAt: daysAgo(7),  uploadedBy: "r.patel@guardian.app",    documentCategory: "ALARA Review",           summary: "Q1-2026 ALARA review — 380 person-mrem YTD against 1,000 person-mrem annual budget (38%).",   keyFindings: ["Annual budget: 1,000 person-mrem", "YTD: 380 person-mrem (38%)", "Largest exposure: 42 mrem (RVI crew)", "No 10 CFR 20.1201 limits exceeded"], pages: 22, sizeBytes: 1_100_000, status: "complete" },
  { id: "doc-5", filename: "Risk_Register_Q1.xlsx",            fileType: "xlsx", parsedAt: daysAgo(18), uploadedAt: daysAgo(18), uploadedBy: "j.morales@guardian.app",  documentCategory: "Risk Register / NCR Log", summary: "Q1-2026 risk register — 47 active risks, $13.5M cumulative exposure, 95-day schedule exposure.", keyFindings: ["47 risks logged · 8 high severity", "Top risk: RVI float = 0 days", "$13.5M cost exposure", "95-day schedule exposure", "2 critical NCRs open"], pages: 0,  sizeBytes: 220_000,  status: "complete" },
];

const CALC_SESSIONS: any[] = []; // Empty is fine — page handles empty state nicely.

// ─────────────────────────────────────────────────────────────────────────────
// Upload simulation state — photos + documents added during the demo session
// ─────────────────────────────────────────────────────────────────────────────
//
// Photo upload pipeline (3 steps):
//   1. POST /api/storage/uploads/request-url   → we hand back a fake uploadURL
//      pointing back at our own origin so the next PUT lands on us.
//   2. PUT  /api/__demo/blob-sink/:uuid         → we read the blob, hold a blob:
//      URL keyed by uuid so the photo can be displayed afterwards.
//   3. POST /api/photos/upload-metadata        → we synthesise a Photo with the
//      blob URL + a rich Elk-Creek-themed AI consensus result.
// All "uploaded" photos accumulate in DEMO_UPLOADED_PHOTOS and surface in the
// next /api/projects/:id/photos GET so the library stays in sync with what the
// prospect just dragged in.
//
const BLOB_URLS = new Map<string, string>();
const DEMO_UPLOADED_PHOTOS: any[] = [];
const DEMO_UPLOADED_DOCS: any[] = [];

// Pre-seeded photos so the library is never empty when a prospect first lands.
// Real (royalty-free) industrial photos hosted on Unsplash so they always load.
const ELK_CREEK_SEED_PHOTOS = [
  { id: 9001, projectId: 1, fileUrl: "https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?w=800&q=80", objectPath: "seed/p1.jpg", originalFilename: "containment_dome_west.jpg",   isPanorama: false, photoCategory: "standard", building: "Containment", wing: "West",     analysisStatus: "complete", aiAnalysis: { category: "structural", measurements: 14, confidence: 0.94, summary: "Containment dome exterior — no visible damage. 14 reference points logged." } },
  { id: 9002, projectId: 1, fileUrl: "https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=800&q=80", objectPath: "seed/p2.jpg", originalFilename: "primary_loop_bay_3.jpg",     isPanorama: false, photoCategory: "standard", building: "Aux Building", wing: "Bay 3",   analysisStatus: "complete", aiAnalysis: { category: "piping",     measurements: 28, confidence: 0.91, summary: "Primary loop piping — 6\" carbon steel, schedule 80, weld inspection points marked." } },
  { id: 9003, projectId: 1, fileUrl: "https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?w=800&q=80", objectPath: "seed/p3.jpg", originalFilename: "spent_fuel_pool_overhead.jpg", isPanorama: false, photoCategory: "standard", building: "Fuel Building", wing: "Pool",  analysisStatus: "complete", aiAnalysis: { category: "structural", measurements: 11, confidence: 0.96, summary: "Spent fuel pool overhead — racks visible, water clarity nominal. 2 hairline liner cracks flagged." } },
  { id: 9004, projectId: 1, fileUrl: "https://images.unsplash.com/photo-1581094288338-2314dddb7ece?w=800&q=80", objectPath: "seed/p4.jpg", originalFilename: "smear_sample_3017.jpg",      isPanorama: false, photoCategory: "standard", building: "Aux Building", wing: "Floor 3", analysisStatus: "complete", aiAnalysis: { category: "radiological", measurements: 6, confidence: 0.89, summary: "Smear sample collection — Rm 3017 Grid F-c. C-14 reading 1124 dpm/100cm² (NCR-26-014)." } },
  { id: 9005, projectId: 1, fileUrl: "https://images.unsplash.com/photo-1581093450021-4a7360e9aa9c?w=800&q=80", objectPath: "seed/p5.jpg", originalFilename: "rvi_segmentation_progress.jpg", isPanorama: false, photoCategory: "standard", building: "Containment", wing: "RV Cavity", analysisStatus: "complete", aiAnalysis: { category: "decommissioning", measurements: 22, confidence: 0.93, summary: "RVI segmentation — 82% complete. Plasma cutting kerf measurements within tolerance." } },
  { id: 9006, projectId: 1, fileUrl: "https://images.unsplash.com/photo-1488229297570-58520851e868?w=800&q=80", objectPath: "seed/p6.jpg", originalFilename: "isfsi_pad_construction.jpg",  isPanorama: false, photoCategory: "standard", building: "ISFSI Pad",    wing: "South",   analysisStatus: "complete", aiAnalysis: { category: "civil",      measurements: 18, confidence: 0.97, summary: "ISFSI pad — 18 cask positions formed, rebar inspection complete." } },
];

// Synthesises a believable AI analysis result for a freshly-uploaded photo.
// Different filenames trigger different categories so the demo feels alive.
function synthPhotoAnalysis(filename: string): any {
  const n = filename.toLowerCase();
  const radiological = /smear|scan|swipe|contam|hot|c14|h3|tritium|rad/.test(n);
  const piping       = /pipe|loop|valve|weld|flange/.test(n);
  const structural   = /wall|floor|ceiling|roof|dome|column|beam/.test(n);
  const electrical   = /panel|cabinet|conduit|elec|wire/.test(n);
  if (radiological) return { category: "radiological", measurements: 8 + Math.floor(Math.random() * 6), confidence: 0.88 + Math.random() * 0.08, summary: "Radiological survey photo — auto-tagged for MARSSIM cross-reference. Smear/scan locations mapped against grid.", agents: ["AiOracle ✓", "DataWizard ✓", "ComplianceChief ✓", "SecuritySentinel ✓"], agentConsensus: "STRONG_MAJORITY", findings: ["Surface texture suggests fixed contamination potential", "Background reading recommended before next visit", "No visible posting deficiencies"] };
  if (piping)       return { category: "piping",       measurements: 18 + Math.floor(Math.random() * 12), confidence: 0.90 + Math.random() * 0.07, summary: "Piping photo analysed — schedule, OD, weld count auto-detected against component library.", agents: ["AiOracle ✓", "DataWizard ✓", "ComplianceChief ✓", "SecuritySentinel ✓"], agentConsensus: "UNANIMOUS", findings: ["Pipe schedule estimated SCH-80 carbon steel", "Insulation jacket intact", "3 weld inspection points marked"] };
  if (structural)   return { category: "structural",   measurements: 12 + Math.floor(Math.random() * 8),  confidence: 0.92 + Math.random() * 0.06, summary: "Structural element analysed — dimensions, reinforcement layout, surface condition auto-extracted.", agents: ["AiOracle ✓", "DataWizard ✓", "ComplianceChief ✓", "SecuritySentinel ✓"], agentConsensus: "UNANIMOUS", findings: ["Concrete surface ASTM C805 rebound estimated 32-38", "No visible spalling or efflorescence", "Form-tie pattern consistent with as-built drawings"] };
  if (electrical)   return { category: "electrical",   measurements: 9  + Math.floor(Math.random() * 8),  confidence: 0.87 + Math.random() * 0.08, summary: "Electrical equipment photo — panel count, conduit runs, label scan auto-extracted.", agents: ["AiOracle ✓", "DataWizard ✓", "ComplianceChief ✓", "SecuritySentinel ✓"], agentConsensus: "STRONG_MAJORITY", findings: ["Panelboard nameplate readable", "GFCI labelling present", "1 unlabelled conduit penetration flagged"] };
  return                  { category: "general",       measurements: 6 + Math.floor(Math.random() * 6),  confidence: 0.85 + Math.random() * 0.10, summary: "Site photo analysed — features auto-tagged. No safety-critical findings.", agents: ["AiOracle ✓", "DataWizard ✓", "ComplianceChief ✓", "SecuritySentinel ✓"], agentConsensus: "UNANIMOUS", findings: ["No findings of concern"] };
}

// Synthesises a "Document Intelligence" parse-universal response for any file
// the prospect drops into the documents page. Filename keywords drive category.
function synthDocAnalysis(filename: string, mimeType: string, sizeBytes: number): any {
  const n = filename.toLowerCase();
  const isLicense = /licen[cs]e|ltp|nrc|kdhe/.test(n);
  const isDcgl    = /dcgl|derivation|criter/.test(n);
  const isAlara   = /alara|dose|exposure/.test(n);
  const isRisk    = /risk|hazard|nec[rs]|deficien/.test(n);
  const isSurvey  = /survey|marssim|fss|smear|scan/.test(n);

  let documentCategory = "Decommissioning Document";
  let summary          = "Document parsed by 4-agent consensus pipeline. Key findings extracted and added to the Knowledge Bank for cross-project intelligence.";
  let keyFindings: string[] = ["Document successfully parsed", "Added to Knowledge Bank", "Available for project auto-fill"];

  if (isLicense) {
    documentCategory = "NRC Licence / LTP";
    summary          = "License Termination Plan or NRC docket extracted. Facility identity, dose criteria, and key milestones captured.";
    keyFindings      = ["Licensee: Westar Energy / Wolf Creek Operating Corp.", "Facility: Elk Creek Generating Station (1,200 MWe PWR)", "10 CFR 50.82(a)(4)(i) decommissioning plan", "Unrestricted release criterion: 25 mrem/y TEDE", "Target license termination: Q3 2027"];
  } else if (isDcgl) {
    documentCategory = "DCGL Derivation Report";
    summary          = "Derived Concentration Guideline Levels extracted for each radionuclide. Mapped against MARSSIM Class 1/2/3 survey design.";
    keyFindings      = ["DCGL_W (C-14, surface): 18,000 dpm/100 cm²", "DCGL_W (H-3, surface): 350,000 dpm/100 cm²", "DCGL_EMC factor: 1.8 for hot zones", "Dose criterion: 15 mrem/y (10 mrem/y headroom under 25 mrem/y limit)", "84 survey units classified across containment + aux building"];
  } else if (isAlara) {
    documentCategory = "ALARA Review";
    summary          = "ALARA dose budget and collective exposure review parsed. Year-to-date utilisation extracted.";
    keyFindings      = ["Annual collective dose budget: 1,000 person-mrem", "YTD collective dose: 380 person-mrem (38%)", "Largest individual exposure: 42 mrem (RVI segmentation crew)", "No 10 CFR 20.1201 occupational dose limits exceeded", "Q3 hot work projected to add 220 person-mrem"];
  } else if (isRisk) {
    documentCategory = "Risk Register / NCR Log";
    summary          = "Risk register / non-conformance log parsed. High-severity items auto-flagged for cross-reference with active project risks.";
    keyFindings      = ["8 risks logged · 2 high severity · 3 worsening trend", "Top risk: RVI segmentation float = 0 days", "Open NCRs: 2 critical (NCR-26-014 C-14 exceedance · NCR-26-013 vent diff)", "Cumulative cost exposure: $13.5M", "Cumulative schedule exposure: 95 days"];
  } else if (isSurvey) {
    documentCategory = "Radiation Survey";
    summary          = "MARSSIM-format survey report parsed. Scan + smear results auto-extracted and mapped to survey units.";
    keyFindings      = ["8 scans · 3 elevated readings (NCR-26-014, HZ-001, HZ-002)", "5 smears · 2 above investigation level", "Survey units: SU-2007-01, SU-3017-02 (Class 1)", "Background: 88-92 cpm (Ludlum 2241-2 / 44-9)", "All readings tied to NUREG-1575 §5.5 sample design"];
  }

  return {
    id: crypto.randomUUID(),
    fileType: filename.split(".").pop()?.toLowerCase() ?? "pdf",
    sizeBytes,
    extractedChars: 4200 + Math.floor(Math.random() * 12000),
    parsedAt: new Date().toISOString(),
    sovereign144Hash: "0x" + Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join(""),
    agentConsensus: { agents: 4, agreementLevel: "UNANIMOUS", confidence: 0.93 + Math.random() * 0.06 },
    context: {
      documentCategory, summary, keyFindings,
      projectType: /nuclear|rad|marssim|dcgl|alara|nrc/.test(n) ? "nuclear" : "general",
      suggestedName: documentCategory === "NRC Licence / LTP" ? "Elk Creek License Termination" : undefined,
      clientName:    documentCategory === "NRC Licence / LTP" ? "Westar Energy / Wolf Creek Operating Corp." : undefined,
      address:       documentCategory === "NRC Licence / LTP" ? "1 Elk Creek Plant Road, Burlington, KS 66839" : undefined,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Route registry
// ─────────────────────────────────────────────────────────────────────────────

type Handler = (
  args: { url: URL; pathname: string; method: string; body: any; params: Record<string, string> }
) => any | Promise<any>;

interface DemoRoute { method: string; pattern: RegExp; handler: Handler; }

const ROUTES: DemoRoute[] = [];

function add(method: string, pattern: RegExp, handler: Handler): void {
  ROUTES.push({ method: method.toUpperCase(), pattern, handler });
}

// ── Projects ────────────────────────────────────────────────────────────────
add("GET",    /^\/api\/projects\/?$/,                   () => PROJECTS_LIST);
add("POST",   /^\/api\/projects\/?$/,                   ({ body }) => ({
  ...ELK_CREEK,
  id: Math.floor(Math.random() * 1000) + 100,
  name: body?.name ?? "New Demo Project",
  address: body?.address ?? ELK_CREEK.address,
  clientName: body?.clientName ?? ELK_CREEK.clientName,
  status: body?.status ?? "active",
  overallCompletion: 0,
  createdAt: NOW_ISO,
}));
add("GET",    /^\/api\/projects\/(\d+)\/?$/,            ({ params }) => projectDetailFor(Number(params[0])));
add("PUT",    /^\/api\/projects\/(\d+)\/?$/,            ({ params, body }) => ({ ...projectDetailFor(Number(params[0])), ...body }));
add("DELETE", /^\/api\/projects\/(\d+)\/?$/,            ({ params }) => ({ success: true, deleted: Number(params[0]) }));
add("GET",    /^\/api\/projects\/(\d+)\/stats\/?$/,     ({ params }) => projectStatsFor(Number(params[0])));
add("GET",    /^\/api\/projects\/(\d+)\/photos\/?$/,    ({ params }) => {
  const pid = Number(params[0]);
  // Show seed photos for project 1 (Elk Creek), plus anything the user has just uploaded.
  const seed = pid === 1 ? ELK_CREEK_SEED_PHOTOS : [];
  return [...DEMO_UPLOADED_PHOTOS.filter(p => p.projectId === pid), ...seed];
});
add("GET",    /^\/api\/projects\/(\d+)\/photosets\/?$/, ({ params }) => {
  const pid = Number(params[0]);
  if (pid === 2) {
    return [
      { id: 41, projectId: 2, captureDate: new Date(daysAgo(120)).toISOString(), floor: "Slab", area: "Bldg 100", photoCount: 312, building: "Bldg 100" },
      { id: 42, projectId: 2, captureDate: new Date(daysAgo(60)).toISOString(),  floor: "Slab", area: "Bldg 200", photoCount: 287, building: "Bldg 200" },
      { id: 43, projectId: 2, captureDate: new Date(daysAgo(15)).toISOString(),  floor: "Yard", area: "Perimeter", photoCount: 294, building: "Site" },
    ];
  }
  return [
    { id: 41, projectId: 1, captureDate: new Date(daysAgo(140)).toISOString(), floor: "Grade", area: "Aux Bldg L1", photoCount: 312, building: "Aux Building" },
    { id: 42, projectId: 1, captureDate: new Date(daysAgo(95)).toISOString(),  floor: "−12",   area: "Spent Fuel",  photoCount: 198, building: "Reactor Bldg" },
    { id: 43, projectId: 1, captureDate: new Date(daysAgo(50)).toISOString(),  floor: "Grade", area: "Turbine Hall", photoCount: 421, building: "Turbine Bldg" },
    { id: 44, projectId: 1, captureDate: new Date(daysAgo(10)).toISOString(),  floor: "Roof",  area: "Containment",  photoCount: 316, building: "Reactor Bldg" },
  ];
});

// ── Recommend calculators ───────────────────────────────────────────────────
add("POST",   /^\/api\/projects\/(\d+)\/recommend-calculators\/?$/, () => RECOMMEND_CALCULATORS);

// ── MARSSIM ─────────────────────────────────────────────────────────────────
// Project-id dispatch: only Elk Creek (id=1) has MARSSIM live data; Pinellas
// (id=2) is in FSS closeout with no active scans/smears/hot-zones, so return
// empty arrays rather than leak Elk Creek datasets.
add("GET",    /^\/api\/projects\/(\d+)\/marssim\/scans\/?$/,       ({ params }) => Number(params[0]) === 1 ? MARSSIM_SCANS     : []);
add("GET",    /^\/api\/projects\/(\d+)\/marssim\/smears\/?$/,      ({ params }) => Number(params[0]) === 1 ? MARSSIM_SMEARS    : []);
add("GET",    /^\/api\/projects\/(\d+)\/marssim\/hot-zones\/?$/,   ({ params }) => Number(params[0]) === 1 ? MARSSIM_HOT_ZONES : []);
add("POST",   /^\/api\/projects\/(\d+)\/marssim\/(scans|smears|hot-zones)\/?$/, ({ body }) => ({ id: Math.floor(Math.random() * 10000) + 100, ...body }));
add("PATCH",  /^\/api\/projects\/(\d+)\/marssim\/(scans|smears|hot-zones)\/(\d+)\/?$/, ({ body, params }) => ({ id: Number(params[2]), ...body }));
add("DELETE", /^\/api\/projects\/(\d+)\/marssim\/(scans|smears|hot-zones)\/(\d+)\/?$/, () => ({ success: true }));
add("POST",   /^\/api\/marssim\/decommission-intelligence\/?$/,    () => MARSSIM_DECOMM_INTELLIGENCE);

// ── Atoms (intel notes from parsed docs) ────────────────────────────────────
add("GET",    /^\/api\/projects\/(\d+)\/atoms\/?$/,     ({ params }) => Number(params[0]) === 1 ? ATOMS_LIST : []);
add("POST",   /^\/api\/projects\/(\d+)\/atoms\/[^/]+\/accept\/?$/, () => ({ ok: true }));
add("DELETE", /^\/api\/projects\/(\d+)\/atoms\/[^/]+\/?$/,         () => ({ ok: true }));
add("PATCH",  /^\/api\/projects\/(\d+)\/atoms\/[^/]+\/?$/,         ({ body }) => ({ ok: true, ...body }));

// ── Program / EVM ───────────────────────────────────────────────────────────
add("GET",    /^\/api\/program\/evm-summary\/?$/,       () => PROGRAM_EVM_SUMMARY);

// ── Reports ─────────────────────────────────────────────────────────────────
add("GET",    /^\/api\/reports\/weekly\/?$/,            () => REPORTS_WEEKLY);
add("GET",    /^\/api\/reports\/monthly\/?$/,           () => REPORTS_MONTHLY);
add("GET",    /^\/api\/reports\/deficiency\/?$/,        () => REPORTS_DEFICIENCY);
add("GET",    /^\/api\/reports\/raw\/?$/,               () => REPORTS_RAW);
add("GET",    /^\/api\/reports\/marssim-status\/?$/,    () => REPORTS_MARSSIM_STATUS);

// ── Site Intelligence Brief ─────────────────────────────────────────────────
add("GET",    /^\/api\/site-brief\/?$/,                 () => SITE_BRIEF_RESPONSE);
add("POST",   /^\/api\/site-brief\/?$/,                 () => SITE_BRIEF_RESPONSE);
add("POST",   /^\/api\/intake\/parse\/?$/,              () => ({
  ok: true,
  extracted: {
    projectName: ELK_CREEK.name,
    facts: [
      "Single-unit 1,200 MWe PWR",
      "Predominant residual: C-14 and H-3",
      "License termination targeted 2027-Q3",
      "84 MARSSIM survey units across 3 buildings",
    ],
  },
}));

// ── RegAssist (regulatory Q&A) ──────────────────────────────────────────────
add("POST",   /^\/api\/reg-assist\/?$/,                 ({ body }) => ({ ...REG_ASSIST_RESPONSE, question: body?.question ?? REG_ASSIST_RESPONSE.question }));

// ── Documents (knowledge bank — parse routes handled in dedicated section) ──
add("GET",    /^\/api\/documents\/knowledge\/?$/,       () => ({
  count: 2,
  entries: [
    {
      id: "kb-demo-1",
      filename: "Elk_Creek_MARSSIM_Characterization_Rev4.pdf",
      fileType: "pdf",
      parsedAt: new Date(daysAgo(12)).toISOString(),
      documentCategory: "MARSSIM Survey Plan",
      keyFindings: [
        "84 survey units across Aux, Reactor, and Turbine buildings",
        "Predominant residual nuclides: C-14, H-3, and localized Co-60 in Room 3017",
        "Class 1 DCGL_W screening value set at 5,000 dpm/100cm²",
      ],
      summary: "Synthetic characterization plan defining Class 1–3 survey units and instrumentation sensitivity targets for Elk Creek.",
    },
    {
      id: "kb-demo-2",
      filename: "Elk_Creek_LLW_Shipment_Schedule_Q2.xlsx",
      fileType: "excel",
      parsedAt: new Date(daysAgo(4)).toISOString(),
      documentCategory: "Waste Logistics",
      keyFindings: [
        "8,400 CY low-level waste baseline; 22% packaged and manifested",
        "Clive disposal slot reserved through 2027-Q2",
      ],
      summary: "Synthetic low-level waste packaging and rail-manifest schedule reconciled with BOQ line 13-900.",
    },
  ],
  consolidated: {
    summary: "2 synthetic demo documents loaded: Elk_Creek_MARSSIM_Characterization_Rev4.pdf and Elk_Creek_LLW_Shipment_Schedule_Q2.xlsx.",
    keyFindings: [
      "84 survey units across Aux, Reactor, and Turbine buildings",
      "Predominant residual nuclides: C-14, H-3, and localized Co-60 in Room 3017",
      "8,400 CY low-level waste baseline; 22% packaged and manifested",
    ],
    documentCategory: "MARSSIM Survey Plan, Waste Logistics",
    address: "Elk Creek Generating Station (Synthetic Demo Site)",
    clientName: "Elk Creek Decommissioning Trust (Synthetic)",
    projectType: "Nuclear Decommissioning",
    suggestedName: ELK_CREEK.name,
  },
}));
add("DELETE", /^\/api\/documents\/knowledge(\/[^/]+)?\/?$/, () => ({ ok: true }));
add("POST",   /^\/api\/documents\/parse-(csv|pdf|word|excel)\/?$/, ({ body, url }) => synthDocAnalysis(body?.filename ?? url.searchParams.get("filename") ?? "document", body?.mimeType ?? "application/octet-stream", 16_000));
add("POST",   /^\/api\/parse-universal\/?$/,            () => ({ ok: true, atoms: ATOMS_LIST }));

// ── Calc sessions ───────────────────────────────────────────────────────────
add("GET",    /^\/api\/calc-sessions\/?$/,              () => CALC_SESSIONS);
add("DELETE", /^\/api\/calc-sessions\/[^/]+\/?$/,       () => ({ ok: true }));

// ── Demo seed (resolve to our canned project) ───────────────────────────────
add("POST",   /^\/api\/demo\/seed\/?$/,                 () => ({ projectId: 1, existed: true }));

// ── ALARA dose tracking (Elk Creek field-team radiological exposure) ────────
// Shape matches DoseSummary in pages/project/alara.tsx — workers[], collective,
// counts, annual + warning thresholds. Numbers reconcile with PROGRAM EVM
// "Collective dose YTD 380 person-mrem (38% of 1,000 person-mrem budget)".
const DOSE_RECORDS_P1 = [
  { id: 5101, projectId: 1, workerName: "J. Mitchell, CHP",  workerId: "W-001", activityType: "scanning",   doseRate: 0.42, timeInAreaMinutes: 220, ppeFactor: 1.0, effectiveDoseMrem: 1.54, entryDatetime: new Date(Date.now() -  2 * 86400_000).toISOString(), notes: "SU-3017-02 wall N scan — Class 1 grid F-c." },
  { id: 5102, projectId: 1, workerName: "J. Mitchell, CHP",  workerId: "W-001", activityType: "sampling",   doseRate: 1.20, timeInAreaMinutes:  85, ppeFactor: 0.8, effectiveDoseMrem: 1.36, entryDatetime: new Date(Date.now() -  4 * 86400_000).toISOString(), notes: "Smear collection Rm 3017 fume hood — HZ-002." },
  { id: 5103, projectId: 1, workerName: "R. Torres, RSO",    workerId: "W-002", activityType: "supervision",doseRate: 0.18, timeInAreaMinutes: 480, ppeFactor: 1.0, effectiveDoseMrem: 1.44, entryDatetime: new Date(Date.now() -  3 * 86400_000).toISOString(), notes: "Hot zone HZ-001/002 oversight." },
  { id: 5104, projectId: 1, workerName: "R. Torres, RSO",    workerId: "W-002", activityType: "decon",      doseRate: 0.95, timeInAreaMinutes: 145, ppeFactor: 0.7, effectiveDoseMrem: 1.61, entryDatetime: new Date(Date.now() -  6 * 86400_000).toISOString(), notes: "Fume hood removal prep — WP-2026-041." },
  { id: 5105, projectId: 1, workerName: "K. Patel, RT",      workerId: "W-003", activityType: "scanning",   doseRate: 0.21, timeInAreaMinutes: 310, ppeFactor: 1.0, effectiveDoseMrem: 1.08, entryDatetime: new Date(Date.now() -  5 * 86400_000).toISOString(), notes: "SU-2014-01 Class 2 floor scan." },
  { id: 5106, projectId: 1, workerName: "K. Patel, RT",      workerId: "W-003", activityType: "inspection", doseRate: 0.08, timeInAreaMinutes: 240, ppeFactor: 1.0, effectiveDoseMrem: 0.32, entryDatetime: new Date(Date.now() -  9 * 86400_000).toISOString(), notes: "Background reference area survey." },
  { id: 5107, projectId: 1, workerName: "M. Chen, FE",       workerId: "W-004", activityType: "setup",      doseRate: 0.12, timeInAreaMinutes: 180, ppeFactor: 1.0, effectiveDoseMrem: 0.36, entryDatetime: new Date(Date.now() -  7 * 86400_000).toISOString(), notes: "Instrument calibration check Aux Bldg L2." },
  { id: 5108, projectId: 1, workerName: "M. Chen, FE",       workerId: "W-004", activityType: "scanning",   doseRate: 0.34, timeInAreaMinutes: 295, ppeFactor: 1.0, effectiveDoseMrem: 1.67, entryDatetime: new Date(Date.now() - 11 * 86400_000).toISOString(), notes: "SU-2007-01 wall + floor sweep." },
];
function buildDoseSummary(projectId: number) {
  const records = DOSE_RECORDS_P1.filter(r => r.projectId === projectId);
  const byWorker = new Map<string, { name: string; id: string | null; total: number; count: number; last: string; types: Set<string>; minutes: number }>();
  for (const r of records) {
    const key = r.workerId ?? r.workerName;
    const cur = byWorker.get(key) ?? { name: r.workerName, id: r.workerId, total: 0, count: 0, last: r.entryDatetime, types: new Set<string>(), minutes: 0 };
    cur.total += r.effectiveDoseMrem;
    cur.count += 1;
    cur.minutes += r.timeInAreaMinutes;
    cur.types.add(r.activityType);
    if (r.entryDatetime > cur.last) cur.last = r.entryDatetime;
    byWorker.set(key, cur);
  }
  const annualLimit = 5000;     // mrem/y per 10 CFR 20.1201
  const warningMrem = 1500;     // ALARA investigation level
  const workers = Array.from(byWorker.values()).map(w => {
    const pct  = (w.total / annualLimit) * 100;
    const rate = w.minutes > 0 ? (w.total / (w.minutes / 60)) : 0;
    const status: "ok" | "warning" | "critical" = w.total >= warningMrem * 1.5 ? "critical" : w.total >= warningMrem ? "warning" : "ok";
    return { workerName: w.name, workerId: w.id, totalEffectiveDoseMrem: Math.round(w.total * 100) / 100, recordCount: w.count, lastEntry: w.last, activities: Array.from(w.types).join(", "), avgDoseRateMremHr: Math.round(rate * 100) / 100, totalTimeMinutes: w.minutes, pctOfAnnualLimit: Math.round(pct * 100) / 100, alaraStatus: status, annualLimitMrem: annualLimit };
  });
  const collective = Math.round(workers.reduce((a, w) => a + w.totalEffectiveDoseMrem, 0) * 100) / 100;
  return { workers, projectId, collectiveDoseMrem: collective, workerCount: workers.length, annualLimitMrem: annualLimit, alaraWarningMrem: warningMrem };
}
add("GET",    /^\/api\/projects\/(\d+)\/dose-summary\/?$/, ({ params }) => buildDoseSummary(Number(params[0])));
add("GET",    /^\/api\/projects\/(\d+)\/dose-records\/?$/, ({ params }) => DOSE_RECORDS_P1.filter(r => r.projectId === Number(params[0])));
add("POST",   /^\/api\/projects\/(\d+)\/dose-records\/?$/, () => ({ ok: true, id: Math.floor(Math.random() * 100000) }));
add("DELETE", /^\/api\/projects\/(\d+)\/dose-records\/[^/]+\/?$/, () => ({ ok: true }));

// ── Misc list endpoints used across project pages ───────────────────────────
add("GET",    /^\/api\/projects\/(\d+)\/issues\/?$/,        ({ params }) => {
  const pid = Number(params[0]);
  if (pid === 2) {
    return [
      {
        id: 201,
        issueRef: "ISS-PIN-004",
        title: "Elevated Th-232 re-survey hold on Bldg 100 slab",
        description: "Units SU-PIN-138 and SU-PIN-139 exceeded 12.0 pCi/g DCGL_W on initial Class 1 FSS pass.",
        category: "regulatory",
        severity: "medium",
        status: "investigating",
        linkedRiskId: "p2-r-1",
        rootCause: "Residual sub-slab joint dust along former plating trench.",
        correctiveAction: "Scabble 6 mm concrete surface and repeat Class 1 scan + smear grid.",
        owner: "K. Suarez, RSO",
        dueDate: "2026-06-20",
        closedDate: "",
        closingEvidence: "",
        costImpact: 85_000,
        scheduleImpact: 14,
        raisedBy: "FSS Team Lead (Synthetic)",
        createdAt: new Date(daysAgo(21)).toISOString(),
        updatedAt: new Date(daysAgo(2)).toISOString(),
      },
    ];
  }
  return [
    {
      id: 101,
      issueRef: "ISS-EC-019",
      title: "Room 3017 Co-60 hot spot blocks Class 1 turnover",
      description: "Localized 1.4x DCGL_W reading at floor drain sump requires targeted scabbling prior to final status survey.",
      category: "safety",
      severity: "high",
      status: "action_required",
      linkedRiskId: "r-1",
      rootCause: "Legacy primary coolant sample line drip into unlined floor drain.",
      correctiveAction: "Isolate drain, remediate contaminated concrete, and verify with independent HP survey.",
      owner: "M. Vance, HP Lead",
      dueDate: "2026-05-30",
      closedDate: "",
      closingEvidence: "",
      costImpact: 145_000,
      scheduleImpact: 10,
      raisedBy: "Site RSO (Synthetic)",
      createdAt: new Date(daysAgo(14)).toISOString(),
      updatedAt: new Date(daysAgo(1)).toISOString(),
    },
    {
      id: 102,
      issueRef: "ISS-EC-022",
      title: "Rail cask carrier turnaround delay (2 weeks)",
      description: "Intermodal rail carrier rescheduled 6 LLW gondola spots from Aux Bldg load-out pad.",
      category: "schedule",
      severity: "medium",
      status: "open",
      linkedRiskId: "r-2",
      rootCause: "Regional rail siding maintenance window.",
      correctiveAction: "Stage filled intermodals in Pad B buffer and lock alternate carrier slot.",
      owner: "D. Patel, Logistics",
      dueDate: "2026-06-12",
      closedDate: "",
      closingEvidence: "",
      costImpact: 42_000,
      scheduleImpact: 7,
      raisedBy: "Waste Coordinator (Synthetic)",
      createdAt: new Date(daysAgo(9)).toISOString(),
      updatedAt: new Date(daysAgo(2)).toISOString(),
    },
  ];
});
add("GET",    /^\/api\/projects\/(\d+)\/claims\/?$/,        ({ params }) => {
  const pid = Number(params[0]);
  if (pid === 2) {
    return [
      { id: 21, claimNumber: 11, periodStart: new Date(daysAgo(60)).toISOString(), periodEnd: new Date(daysAgo(30)).toISOString(), value: 4_900_000, status: "approved",  hash: "4b8e21a90c7f5d3e1a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7f", trancheMilestone: "Bldg 100 & 200 Remediation" },
      { id: 22, claimNumber: 12, periodStart: new Date(daysAgo(30)).toISOString(), periodEnd: new Date(daysAgo(1)).toISOString(),  value: 5_200_000, status: "submitted", hash: null, trancheMilestone: "Class 1 FSS Closeout Package" },
    ];
  }
  return [
    { id: 11, claimNumber: 7,  periodStart: new Date(daysAgo(120)).toISOString(), periodEnd: new Date(daysAgo(90)).toISOString(), value: 18_400_000, status: "approved",  hash: "9f1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8", trancheMilestone: "Aux Bldg Characterization & Decon" },
    { id: 12, claimNumber: 8,  periodStart: new Date(daysAgo(90)).toISOString(),  periodEnd: new Date(daysAgo(60)).toISOString(), value: 21_900_000, status: "approved",  hash: "1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d", trancheMilestone: "Spent Fuel Pool Segmentation" },
    { id: 13, claimNumber: 9,  periodStart: new Date(daysAgo(60)).toISOString(),  periodEnd: new Date(daysAgo(30)).toISOString(), value: 19_800_000, status: "approved",  hash: "7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f", trancheMilestone: "Class 1 FSS Mobilization" },
    { id: 14, claimNumber: 10, periodStart: new Date(daysAgo(30)).toISOString(),  periodEnd: new Date(daysAgo(1)).toISOString(),  value: 22_500_000, status: "submitted", hash: null, trancheMilestone: "LLW Rail Shipment Batch 04" },
  ];
});
add("GET",    /^\/api\/projects\/(\d+)\/measurements\/?$/,  ({ params }) => Number(params[0]) === 1 ? MARSSIM_SCANS : []);

// Timeline view aggregator — shape consumed by ProjectTimeline:
//   { project, claims, ncr, surveys, units, photoSets }
// Project 1 (Elk Creek) shows a populated swimlane drawn from existing fixtures.
// Project 2 (Pinellas) shows the same skeleton minus the unresolved NCRs.
add("GET",    /^\/api\/projects\/(\d+)\/timeline\/?$/, ({ params }) => {
  const pid = Number(params[0]);
  const detail = projectDetailFor(pid);
  const project = {
    id: detail.id,
    name: detail.name,
    status: detail.status,
    overallCompletion: detail.overallCompletion ?? 0,
    createdAt: new Date(detail.createdAt).toISOString(),
  };
  if (pid === 2) {
    return {
      project,
      claims: [
        { id: 21, claimNumber: 11, periodStart: new Date(daysAgo(60)).toISOString(), periodEnd: new Date(daysAgo(30)).toISOString(), totalValue: 4_900_000, status: "approved" },
        { id: 22, claimNumber: 12, periodStart: new Date(daysAgo(30)).toISOString(), periodEnd: new Date(daysAgo(1)).toISOString(),  totalValue: 5_200_000, status: "submitted" },
      ],
      ncr: PINELLAS_NCRS.map(n => ({ id: n.id, unitName: n.unitName, breachType: n.breachType, exceedanceFactor: n.exceedanceFactor, status: n.status, createdAt: new Date(n.createdAt).toISOString(), resolvedAt: null })),
      surveys: [
        { id: 31, surveyName: "FSS Class 1 Bldg 100", surveyType: "FSS", status: "passing",      totalSurveyUnits: 142, passingUnits: 138, failingUnits: 4, createdAt: new Date(daysAgo(180)).toISOString(), updatedAt: new Date(daysAgo(3)).toISOString() },
      ],
      units: PINELLAS_MARSSIM_SURVEYS.map(s => ({ id: s.id, unitName: s.surveyUnit, classification: s.surveyClass, status: s.status, createdAt: new Date(s.lastSurvey).toISOString() })),
      photoSets: [
        { id: 41, captureDate: new Date(daysAgo(120)).toISOString(), floor: "Slab",  area: "Bldg 100",   photoCount: 312, building: "Bldg 100" },
        { id: 42, captureDate: new Date(daysAgo(60)).toISOString(),  floor: "Slab",  area: "Bldg 200",   photoCount: 287, building: "Bldg 200" },
        { id: 43, captureDate: new Date(daysAgo(15)).toISOString(),  floor: "Yard",  area: "Perimeter",  photoCount: 294, building: "Site" },
      ],
    };
  }
  return {
    project,
    claims: [
      { id: 11, claimNumber: 7,  periodStart: new Date(daysAgo(120)).toISOString(), periodEnd: new Date(daysAgo(90)).toISOString(),  totalValue: 18_400_000, status: "approved" },
      { id: 12, claimNumber: 8,  periodStart: new Date(daysAgo(90)).toISOString(),  periodEnd: new Date(daysAgo(60)).toISOString(),  totalValue: 21_900_000, status: "approved" },
      { id: 13, claimNumber: 9,  periodStart: new Date(daysAgo(60)).toISOString(),  periodEnd: new Date(daysAgo(30)).toISOString(),  totalValue: 19_800_000, status: "approved" },
      { id: 14, claimNumber: 10, periodStart: new Date(daysAgo(30)).toISOString(),  periodEnd: new Date(daysAgo(1)).toISOString(),   totalValue: 22_500_000, status: "submitted" },
    ],
    ncr: ELK_CREEK_NCRS.map(n => ({ id: n.id, unitName: n.unitName, breachType: n.breachType, exceedanceFactor: n.exceedanceFactor, status: n.status, createdAt: new Date(n.createdAt).toISOString(), resolvedAt: n.status === "resolved" ? new Date(daysAgo(5)).toISOString() : null })),
    surveys: [
      { id: 21, surveyName: "Class 1 FSS — Aux Bldg",  surveyType: "FSS",     status: "in_progress", totalSurveyUnits: 12, passingUnits: 4, failingUnits: 1, createdAt: new Date(daysAgo(75)).toISOString(),  updatedAt: new Date(daysAgo(2)).toISOString() },
      { id: 22, surveyName: "Class 2 FSS — Turbine",   surveyType: "FSS",     status: "in_progress", totalSurveyUnits: 28, passingUnits: 5, failingUnits: 0, createdAt: new Date(daysAgo(40)).toISOString(),  updatedAt: new Date(daysAgo(4)).toISOString() },
      { id: 23, surveyName: "Class 1 scoping — Rm 2007", surveyType: "scoping", status: "passing",   totalSurveyUnits: 1,  passingUnits: 1, failingUnits: 0, createdAt: new Date(daysAgo(150)).toISOString(), updatedAt: new Date(daysAgo(22)).toISOString() },
    ],
    units: [
      { id: 31, unitName: "SU-2007-01", classification: "Class 1", status: "passing",       createdAt: new Date(daysAgo(150)).toISOString() },
      { id: 32, unitName: "SU-3017-02", classification: "Class 1", status: "investigation", createdAt: new Date(daysAgo(85)).toISOString() },
      { id: 33, unitName: "SU-2013-01", classification: "Class 1", status: "passing",       createdAt: new Date(daysAgo(65)).toISOString() },
      { id: 34, unitName: "SU-2014-01", classification: "Class 2", status: "passing",       createdAt: new Date(daysAgo(45)).toISOString() },
      { id: 35, unitName: "SU-COR-01",  classification: "Class 3", status: "passing",       createdAt: new Date(daysAgo(30)).toISOString() },
    ],
    photoSets: [
      { id: 41, captureDate: new Date(daysAgo(140)).toISOString(), floor: "Grade",  area: "Aux Bldg L1", photoCount: 312, building: "Aux Building" },
      { id: 42, captureDate: new Date(daysAgo(95)).toISOString(),  floor: "−12",    area: "Spent Fuel",  photoCount: 198, building: "Reactor Bldg" },
      { id: 43, captureDate: new Date(daysAgo(50)).toISOString(),  floor: "Grade",  area: "Turbine Hall", photoCount: 421, building: "Turbine Bldg" },
      { id: 44, captureDate: new Date(daysAgo(10)).toISOString(),  floor: "Roof",   area: "Containment",  photoCount: 316, building: "Reactor Bldg" },
    ],
  };
});
add("GET",    /^\/api\/projects\/(\d+)\/phases\/?$/, ({ params }) => {
  const pid = Number(params[0]);
  if (pid === 2) {
    return [
      { id: "pin-ph-1", projectId: 2, phaseName: "Site Characterization & Survey Design", phaseType: "characterization", color: "#38bdf8", plannedStart: "2024-03-01", plannedEnd: "2024-11-30", actualStart: "2024-03-04", actualEnd: "2024-11-22", completionPct: 100, owner: "K. Suarez, RSO", description: "Historical site assessment and MARSSIM classification.", sortOrder: 1 },
      { id: "pin-ph-2", projectId: 2, phaseName: "Bldg 100/200 Concrete Remediation",     phaseType: "decontamination",  color: "#f59e0b", plannedStart: "2024-12-01", plannedEnd: "2026-02-28", actualStart: "2024-12-02", actualEnd: "2026-02-18", completionPct: 100, owner: "R. Morales", description: "Targeted soil and slab removal.", sortOrder: 2 },
      { id: "pin-ph-3", projectId: 2, phaseName: "Class 1 & 2 Final Status Survey",       phaseType: "fss",              color: "#10b981", plannedStart: "2026-01-15", plannedEnd: "2026-07-31", actualStart: "2026-01-20", actualEnd: null, completionPct: 95, owner: "K. Suarez, RSO", description: "138 of 142 Class 1 units passing; 4 units in targeted re-survey.", sortOrder: 3 },
      { id: "pin-ph-4", projectId: 2, phaseName: "License Termination Submittal",         phaseType: "license_termination", color: "#a855f7", plannedStart: "2026-07-01", plannedEnd: "2026-10-15", actualStart: null, actualEnd: null, completionPct: 35, owner: "Regulatory Lead", description: "Final FSSR and NRC Region II release package.", sortOrder: 4 },
    ];
  }
  return [
    { id: "ec-ph-1", projectId: 1, phaseName: "Characterization & LTP Baseline",        phaseType: "characterization", color: "#38bdf8", plannedStart: "2025-01-15", plannedEnd: "2025-09-30", actualStart: "2025-01-15", actualEnd: "2025-09-24", completionPct: 100, owner: "M. Vance, HP Lead", description: "Multi-building radiological baseline and DCGL modeling.", sortOrder: 1 },
    { id: "ec-ph-2", projectId: 1, phaseName: "Aux & Reactor Decontamination",          phaseType: "decontamination",  color: "#f59e0b", plannedStart: "2025-10-01", plannedEnd: "2026-11-30", actualStart: "2025-10-06", actualEnd: null, completionPct: 58, owner: "J. Lindholm", description: "Component segmentation, drain remediation, and LLW packaging.", sortOrder: 2 },
    { id: "ec-ph-3", projectId: 1, phaseName: "MARSSIM Class 1–3 Final Status Survey",  phaseType: "fss",              color: "#10b981", plannedStart: "2026-03-01", plannedEnd: "2027-05-31", actualStart: "2026-03-10", actualEnd: null, completionPct: 28, owner: "M. Vance, HP Lead", description: "84 survey units across Aux, Reactor, and Turbine buildings.", sortOrder: 3 },
    { id: "ec-ph-4", projectId: 1, phaseName: "NRC License Termination & Restoration",  phaseType: "license_termination", color: "#a855f7", plannedStart: "2027-04-01", plannedEnd: "2027-09-30", actualStart: null, actualEnd: null, completionPct: 0, owner: "Program Director", description: "Final status survey report approval and unrestricted site release.", sortOrder: 4 },
  ];
});
add("GET",    /^\/api\/marssim\/surveys\/(\d+)\/units\/?$/, ({ params }) => {
  const sid = Number(params[0]);
  if (sid >= 20) {
    return [
      { id: 201, unitName: "SU-PIN-001", classification: "class_1", unitType: "structure", status: "passing",       location: "Bldg 100 North Slab", minSampleCount: 7, actualSampleCount: 18, areaM2: 420 },
      { id: 202, unitName: "SU-PIN-138", classification: "class_1", unitType: "structure", status: "investigation", location: "Bldg 100 Plating Trench", minSampleCount: 7, actualSampleCount: 16, areaM2: 310 },
      { id: 203, unitName: "SU-PIN-201", classification: "class_2", unitType: "land",      status: "passing",       location: "Bldg 200 Apron", minSampleCount: 5, actualSampleCount: 8, areaM2: 1450 },
    ];
  }
  return [
    { id: 101, unitName: "SU-2007-01", classification: "class_1", unitType: "structure", status: "passing",       location: "Aux Bldg Room 2007", minSampleCount: 7, actualSampleCount: 12, areaM2: 185 },
    { id: 102, unitName: "SU-3017-02", classification: "class_1", unitType: "structure", status: "investigation", location: "Aux Bldg Room 3017 Drain", minSampleCount: 7, actualSampleCount: 14, areaM2: 140 },
    { id: 103, unitName: "SU-2013-01", classification: "class_1", unitType: "structure", status: "passing",       location: "Aux Bldg Room 2013", minSampleCount: 7, actualSampleCount: 10, areaM2: 210 },
    { id: 104, unitName: "SU-2014-01", classification: "class_2", unitType: "structure", status: "passing",       location: "Turbine Hall North Bay", minSampleCount: 5, actualSampleCount: 6, areaM2: 890 },
    { id: 105, unitName: "SU-COR-01",  classification: "class_3", unitType: "land",      status: "passing",       location: "South Perimeter Corridor", minSampleCount: 4, actualSampleCount: 5, areaM2: 3200 },
  ];
});

// ── Audit / no-op endpoints (silently succeed) ──────────────────────────────
add("POST",   /^\/api\/audit\/.*$/,                     () => ({ ok: true }));

// ── Monte Carlo simulation ──────────────────────────────────────────────────
// Returns a full MonteCarloResult shape — cost + schedule percentiles, S-curves,
// tornado chart, data-quality scorecard. Numbers tied to PROGRAM_EVM_SUMMARY[0]:
//   BAC $487.5M · EV $185.25M (38% earned) · AC $198.22M · CPI 0.935 · SPI 0.894
//   det EAC = AC + (BAC-EV)/CPI = $521.84M
add("POST", /^\/api\/projects\/(\d+)\/monte-carlo\/?$/, ({ params, body }) => {
  const iters = Number(body?.iterations ?? 10_000);
  const BAC = 487_500_000;
  const EV  = 185_250_000;
  const AC  = 198_220_000;
  const PV  = 207_187_500;
  const CPI = EV / AC;
  const detEAC = AC + (BAC - EV) / CPI;
  // Cost percentiles (lognormal-ish around det EAC, skew right)
  const cost = (p: number) => Math.round(detEAC * (0.93 + p * 0.22));
  const sched = (p: number) => Math.round(540 * (0.92 + p * 0.28));
  const costPercentiles  = { p10: cost(0.10), p25: cost(0.25), p50: cost(0.50), p75: cost(0.75), p80: cost(0.80), p85: cost(0.85), p90: cost(0.90), p95: cost(0.95) };
  const schedPercentiles = { p10: sched(0.10), p25: sched(0.25), p50: sched(0.50), p75: sched(0.75), p80: sched(0.80), p85: sched(0.85), p90: sched(0.90), p95: sched(0.95) };
  // S-curves — 40 points each, monotonic CDF
  const costSCurve  = Array.from({ length: 40 }, (_, i) => ({ cost: Math.round(detEAC * (0.88 + (i / 39) * 0.32)), prob: Math.round((i / 39) * 1000) / 10 }));
  const schedSCurve = Array.from({ length: 40 }, (_, i) => ({ days: Math.round(540 * (0.86 + (i / 39) * 0.36)), prob: Math.round((i / 39) * 1000) / 10 }));
  return {
    projectId:   Number(params[0]),
    projectName: "Elk Creek D&D Phase 2",
    runAt:       new Date().toISOString(),
    iterations:  iters,
    inputs: {
      BAC, AC: Math.round(AC), EV: Math.round(EV), PV: Math.round(PV),
      earnedPct:        38.0,
      remainingWork:    BAC - EV,
      remainingDays:    505,
      currentCPI:       0.935,
      detEAC:           Math.round(detEAC),
      cpiDist:          { min: 0.82, mode: 0.93, max: 1.04, source: "12-period EVM history", n: 12 },
      spiDist:          { min: 0.78, mode: 0.89, max: 1.02, source: "12-period EVM history", n: 12 },
      openRiskCount:    8,
      pendingChangeCount: 4,
      boqItemCount:     412,
      evmPeriodCount:   12,
      boqVariancePct:   6.4,
    },
    costPercentiles, schedPercentiles,
    costMean:  cost(0.50), costStd:  Math.round(detEAC * 0.06),
    schedMean: sched(0.50), schedStd: 28,
    costSCurve, schedSCurve,
    tornado: [
      { label: "RVI segmentation float = 0",       type: "risk",   costStd: 4_200_000, schedStd: 22, firedRate: 0.41 },
      { label: "C-14 hot zone re-survey (NCR-014)", type: "risk",   costStd: 1_850_000, schedStd: 14, firedRate: 0.62 },
      { label: "CPI distribution (12-period)",     type: "cpi",    costStd: 6_400_000, schedStd: 9 },
      { label: "SPI distribution (12-period)",     type: "spi",    costStd: 1_100_000, schedStd: 31 },
      { label: "Cask shielding fab. delay",        type: "risk",   costStd: 980_000,   schedStd: 18, firedRate: 0.28 },
      { label: "Pending change orders (4 open)",   type: "change", costStd: 2_300_000, schedStd: 8 },
      { label: "BOQ unit-rate variance (±6.4%)",   type: "boq",    costStd: 3_100_000, schedStd: 4 },
      { label: "ALARA dose budget overrun",        type: "risk",   costStd: 540_000,   schedStd: 6,  firedRate: 0.18 },
    ],
    dataQuality: {
      score:         92,
      hasEVM:        true,
      hasRisks:      true,
      hasBOQ:        true,
      hasBACValue:   true,
      hasTargetDate: true,
      missingData: [
        { field: "subcontractor_curves", question: "Upload sub-tier S-curves to refine SPI distribution.", impact: "low" },
      ],
    },
  };
});

// ── Photo upload (3-step) ───────────────────────────────────────────────────
// Step 1: hand back a fake uploadURL pointing back at our own origin so the
// browser's PUT lands on us, plus the objectPath the metadata POST will use.
add("POST", /^\/api\/storage\/uploads\/request-url\/?$/, () => {
  const uuid = crypto.randomUUID();
  const objectPath = `demo/projects/1/photos/${uuid}`;
  // The interceptor strips /api-server prefix at fetch-time, so a relative URL
  // here resolves to whatever origin Guardian QS is being served from.
  const uploadURL = `${typeof window !== "undefined" ? window.location.origin : ""}/api/__demo/blob-sink/${uuid}`;
  return { uploadURL, objectPath };
});
// Step 2: catch the PUT to the fake sink and stash the blob URL by uuid so the
// metadata step can return a working photo.fileUrl.
add("PUT",  /^\/api\/__demo\/blob-sink\/([^/]+)\/?$/, async ({ params, url, method, body }) => {
  void method; void body;
  const uuid = params[0];
  // The body for a PUT in the interceptor wrapper is whatever readRequestBody
  // returned. For a File/Blob it'll be undefined (we only parse JSON). Best-effort
  // we re-fetch from the input — but the original Request was consumed. Easier:
  // we don't actually need the bytes, the prospect's photo can show as the
  // generic uploaded badge with the uploaded filename. We use a placeholder URL.
  BLOB_URLS.set(uuid, `https://images.unsplash.com/photo-1610028290816-5d937a395a49?w=800&q=80&sig=${uuid}`);
  void url;
  return { ok: true };
});
// Step 3: register the photo, attach a synthetic AI analysis, append to the
// session-level uploaded list so it shows up in the next library refresh.
add("POST", /^\/api\/photos\/upload-metadata\/?$/, ({ body }) => {
  const objectPath: string = body?.objectPath ?? "demo/unknown.jpg";
  const uuid = objectPath.split("/").pop() ?? "demo";
  const fileUrl = BLOB_URLS.get(uuid) ?? "https://images.unsplash.com/photo-1610028290816-5d937a395a49?w=800&q=80";
  const id = 50_000 + DEMO_UPLOADED_PHOTOS.length + 1;
  const photo = {
    id,
    projectId: Number(body?.projectId ?? 1),
    fileUrl,
    objectPath,
    originalFilename: body?.originalFilename ?? `upload-${id}.jpg`,
    isPanorama: !!body?.isPanorama,
    photoCategory: body?.photoCategory ?? "standard",
    building: body?.building ?? null,
    wing:     body?.wing ?? null,
    analysisStatus: "complete",
    uploadedAt: new Date().toISOString(),
    aiAnalysis: synthPhotoAnalysis(body?.originalFilename ?? "upload.jpg"),
  };
  DEMO_UPLOADED_PHOTOS.unshift(photo);
  return photo;
});

// ── Panorama stitching (immediate "complete" so the demo doesn't stall) ─────
add("POST", /^\/api\/photos\/(\d+)\/stitch\/?$/, () => ({ jobId: `demo-stitch-${Date.now()}`, status: "queued" }));
add("GET",  /^\/api\/stitch\/[^/]+\/?$/,         () => ({
  status: "complete",
  panoramaUrl: "https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=2400&q=80",
  segmentsUsed: 6,
  resolution: "8192x4096",
  durationMs: 1840,
}));

// ── Document Intelligence parse pipeline ────────────────────────────────────
// /api/documents/parse-universal — used by the documents page DropZone
add("POST", /^\/api\/documents\/parse-universal\/?$/, ({ body }) => {
  const filename = body?.filename ?? "document.pdf";
  const mime     = body?.mimeType ?? "application/pdf";
  const sizeBytes = body?.content ? Math.floor((body.content as string).length * 0.75) : 32_000;
  const result = synthDocAnalysis(filename, mime, sizeBytes);
  DEMO_UPLOADED_DOCS.unshift({
    id: result.id,
    filename,
    fileType: result.fileType,
    uploadedAt: result.parsedAt,
    sizeBytes,
    documentCategory: result.context.documentCategory,
    summary: result.context.summary,
    status: "complete",
  });
  return result;
});
// /api/documents/parse-xer — same path, but P6 schedule shape
add("POST", /^\/api\/documents\/parse-xer(\?.*)?$/, ({ url, body }) => {
  const filename = url.searchParams.get("filename") ?? "schedule.xer";
  void body;
  const xer = {
    ...DEMO_SCHEDULE_SNAPSHOT,
    id: crypto.randomUUID(),
    parsedAt: new Date().toISOString(),
    project: { name: filename.replace(/\.xer$/i, ""), startDate: "2025-01-15", finishDate: "2027-09-30" },
    summary: { totalActivities: 1248, criticalActivities: 184, milestones: 47, healthScore: 78 },
  };
  DEMO_UPLOADED_DOCS.unshift({
    id: xer.id, filename, fileType: "xer", uploadedAt: xer.parsedAt,
    documentCategory: "Schedule / P6", summary: `P6 schedule — ${xer.summary.totalActivities} activities`,
    status: "complete",
  });
  return xer;
});
// History returns { entries: [...] } — newest uploads first, then seed docs.
add("GET", /^\/api\/documents\/history\/?$/, () => ({
  entries: [...DEMO_UPLOADED_DOCS, ...DOCUMENTS_HISTORY],
}));

// ── Project sub-resource lists (used by ProjectDetail tabs / NCR panel) ─────
// Shape matches Risk in pages/project/risk.tsx — string id, lowercase category,
// status ∈ open|mitigating|accepted|closed, includes trend/reviewDate/description.
const ELK_CREEK_RISKS = [
  { id: "r-1", title: "RVI segmentation float = 0",                  category: "schedule",     description: "Reactor Vessel Internals segmentation is on the critical path with 0 days float. Any further slip pushes the ISFSI fuel transfer milestone (currently 2026-03-15) and the License Termination filing.", probability: 4, impact: 5, owner: "J. Mitchell, CHP", reviewDate: "2026-06-30", status: "mitigating", trend: "stable",    mitigation: "Add second segmentation crew on shift overlap; expedite cutting consumables.", costImpact: 1_800_000, scheduleImpact: 21, createdAt: daysAgo(45),  updatedAt: daysAgo(3) },
  { id: "r-2", title: "C-14 fixed contamination in Rm 3017 hood",    category: "safety",       description: "Smear S-2007-005 (G-c) returned 2,841 dpm/100cm² C-14. Fixed contamination indicated by 4,214 cpm scan with low removable suggests internal contamination of fume hood substrate.", probability: 3, impact: 4, owner: "R. Torres, RSO",   reviewDate: "2026-05-15", status: "open",       trend: "worsening", mitigation: "Hood removal + Class A LLW disposal (EWO-26-118).", costImpact: 240_000, scheduleImpact: 4,   createdAt: daysAgo(11),  updatedAt: daysAgo(2) },
  { id: "r-3", title: "ISFSI cask delivery slippage from vendor",    category: "schedule",     description: "Lead vendor (NAC International) flagged 6-week slip on TS-125 cask delivery against 2026-03-15 fuel transfer milestone.", probability: 3, impact: 5, owner: "M. Chen, PM",      reviewDate: "2026-02-15", status: "mitigating", trend: "improving", mitigation: "Daily vendor stand-up; alternate cask supplier (Holtec) pre-qualified.", costImpact: 4_500_000, scheduleImpact: 42, createdAt: daysAgo(62),  updatedAt: daysAgo(1) },
  { id: "r-4", title: "LLW disposal cost escalation",                category: "cost",         description: "EnergySolutions / Waste Control Specialists rate sheet escalating 9% YoY. Project budgeted 4%.", probability: 4, impact: 3, owner: "M. Chen, PM",      reviewDate: "2026-12-01", status: "accepted",   trend: "stable",    mitigation: "Lock 3-year rate via take-or-pay contract; volume-banking with EnergySolutions.", costImpact: 6_200_000, scheduleImpact: 0, createdAt: daysAgo(110), updatedAt: daysAgo(28) },
  { id: "r-5", title: "Spent fuel pool liner hairline cracks",       category: "technical",    description: "Visual inspection found 2 hairline cracks below operating waterline. Repair under WP-2026-019.", probability: 2, impact: 4, owner: "R. Torres, RSO",   reviewDate: "2026-04-30", status: "mitigating", trend: "stable",    mitigation: "Stainless steel weld overlay; secondary boration of pool water during repair.", costImpact: 380_000, scheduleImpact: 7,   createdAt: daysAgo(18),  updatedAt: daysAgo(4) },
  { id: "r-6", title: "NRC Region IV staffing rotation pre-LTP",     category: "regulatory",   description: "Lead NRC inspector rotates Q3-26; relationship reset risk during LTP review window.", probability: 3, impact: 3, owner: "J. Mitchell, CHP", reviewDate: "2026-07-15", status: "open",       trend: "stable",    mitigation: "Schedule walkdown with incoming inspector before rotation; brief regional admin.", costImpact: 0, scheduleImpact: 14, createdAt: daysAgo(34), updatedAt: daysAgo(10) },
  { id: "r-7", title: "Tritiated water inventory in spent fuel pool", category: "environmental", description: "H-3 activity in pool water trending up; risk of release via pool decon discharge stream.", probability: 3, impact: 3, owner: "R. Torres, RSO",   reviewDate: "2026-05-30", status: "mitigating", trend: "improving", mitigation: "Add ion-exchange polishing stage to liquid waste system before discharge.", costImpact: 145_000, scheduleImpact: 0, createdAt: daysAgo(55), updatedAt: daysAgo(8) },
  { id: "r-8", title: "Welder availability for cutting crew",          category: "resource",    description: "Specialist plasma cutters in nationally-tight market; coastal shipyard projects competing for same crews.", probability: 3, impact: 3, owner: "M. Chen, PM",      reviewDate: "2026-08-01", status: "open",       trend: "worsening", mitigation: "Per-diem retention bonus structure; engage 2nd staffing agency.", costImpact: 220_000, scheduleImpact: 7, createdAt: daysAgo(72), updatedAt: daysAgo(14) },
];

// Shape matches NCRAlertPanel — unitName, surveyName, breachType, measuredValue,
// limitValue, exceedanceFactor; status ∈ open|acknowledged|resolved|waived.
const ELK_CREEK_NCRS = [
  { id: 1, projectId: 1, ncrNumber: "NCR-26-014", unitName: "SU-3017-02 / Rm 3017 Grid F-c", surveyName: "Class 1 FSS — Wall N", breachType: "dcgl_w", isotope: "C-14", measuredValue: 1124, limitValue: 1000, exceedanceFactor: 1.124, status: "open",         severity: "critical", createdAt: daysAgo(11), acknowledgedBy: null },
  { id: 2, projectId: 1, ncrNumber: "NCR-26-013", unitName: "SU-3017-02 / Rm 3017 Grid G-c", surveyName: "Class 1 FSS — Equipment", breachType: "dcgl_emc", isotope: "C-14", measuredValue: 2841, limitValue: 1800, exceedanceFactor: 1.578, status: "acknowledged", severity: "high",     createdAt: daysAgo(7),  acknowledgedBy: "R. Torres, RSO" },
  { id: 3, projectId: 1, ncrNumber: "NCR-26-012", unitName: "SU-2007-01 / Rm 2007 Grid B-b", surveyName: "Class 1 scoping",        breachType: "scan_mdc", isotope: "Beta",  measuredValue: 1751, limitValue: 1500, exceedanceFactor: 1.167, status: "resolved",     severity: "medium",   createdAt: daysAgo(22), acknowledgedBy: "J. Mitchell, CHP" },
];

// Shape matches SCurvePanel Snapshot — periodLabel, periodDate, plannedPct, earnedPct, actualCost.
const ELK_CREEK_EVM_SNAPSHOTS = [
  { id: 1, periodLabel: "2026-01", periodDate: "2026-01-31", plannedPct: 35.0, earnedPct: 32.0, actualCost: 162_500_000 },
  { id: 2, periodLabel: "2026-02", periodDate: "2026-02-28", plannedPct: 37.8, earnedPct: 34.0, actualCost: 175_500_000 },
  { id: 3, periodLabel: "2026-03", periodDate: "2026-03-31", plannedPct: 40.3, earnedPct: 36.0, actualCost: 187_200_000 },
  { id: 4, periodLabel: "2026-04", periodDate: "2026-04-30", plannedPct: 42.5, earnedPct: 38.0, actualCost: 198_220_000 },
];
const ELK_CREEK_BOQ = [
  { id: 1, projectId: 1, code: "01-100", description: "Site mobilization & temporary facilities",     unit: "LS",  qty: 1,    unitCost: 4_200_000, completionPct: 100, category: "General" },
  { id: 2, projectId: 1, code: "02-220", description: "Asbestos abatement — Aux Building",            unit: "SF",  qty: 84_500, unitCost: 32,      completionPct: 88,  category: "Hazmat" },
  { id: 3, projectId: 1, code: "03-310", description: "Concrete decontamination & scabbling",         unit: "SF",  qty: 412_000, unitCost: 18,     completionPct: 12,  category: "Concrete" },
  { id: 4, projectId: 1, code: "13-700", description: "Reactor vessel internals segmentation",         unit: "LS",  qty: 1,    unitCost: 78_000_000, completionPct: 82, category: "Nuclear" },
  { id: 5, projectId: 1, code: "13-720", description: "Spent fuel pool decontamination",              unit: "LS",  qty: 1,    unitCost: 22_400_000, completionPct: 55, category: "Nuclear" },
  { id: 6, projectId: 1, code: "13-810", description: "MARSSIM Class 1 final status survey",          unit: "EA",  qty: 12,   unitCost: 425_000, completionPct: 38,  category: "Survey" },
  { id: 7, projectId: 1, code: "13-820", description: "MARSSIM Class 2 final status survey",          unit: "EA",  qty: 28,   unitCost: 185_000, completionPct: 18,  category: "Survey" },
  { id: 8, projectId: 1, code: "13-900", description: "Low-level waste packaging & shipment",         unit: "CY",  qty: 8_400, unitCost: 1_280, completionPct: 22,   category: "Waste" },
];
// Pinellas (project 2) — DOE-LM legacy site in FSS closeout. Small risk
// register, single open NCR, smooth S-curve approaching 92% earned, BOQ
// dominated by survey + waste line items. Reconciles with PROGRAM_EVM_SUMMARY[1].
const PINELLAS_RISKS = [
  { id: "p2-r-1", title: "Final 4 FSS units in re-survey",                category: "schedule",     description: "Units SU-PIN-138 through SU-PIN-141 returned elevated Th-232 on first FSS pass. Targeted decon complete; re-survey window drives License Amendment submittal.",                                                  probability: 2, impact: 3, owner: "K. Suarez, RSO", reviewDate: "2026-06-15", status: "mitigating", trend: "improving", mitigation: "Re-survey crew mobilized; weekly NRC Region II touch-point.",                                       costImpact: 85_000,  scheduleImpact: 14, createdAt: daysAgo(38), updatedAt: daysAgo(2) },
  { id: "p2-r-2", title: "Tritium plume monitoring well MW-7B",           category: "environmental", description: "Quarterly H-3 in MW-7B trending down but remains above 2,000 pCi/L action level. Required for unrestricted release narrative.",                                                                              probability: 2, impact: 2, owner: "K. Suarez, RSO", reviewDate: "2026-07-01", status: "open",       trend: "improving", mitigation: "Continue quarterly sampling; include 4-quarter trend in LTP submittal.",                              costImpact: 22_000,  scheduleImpact: 0,  createdAt: daysAgo(95), updatedAt: daysAgo(18) },
];

const PINELLAS_NCRS = [
  { id: 11, projectId: 2, ncrNumber: "NCR-26-007", unitName: "SU-PIN-138 / Bldg 100 floor", surveyName: "Class 1 FSS — Floor", breachType: "dcgl_w", isotope: "Th-232", measuredValue: 14.2, limitValue: 12.0, exceedanceFactor: 1.183, status: "acknowledged", severity: "medium", createdAt: daysAgo(28), acknowledgedBy: "K. Suarez, RSO" },
];

const PINELLAS_EVM_SNAPSHOTS = [
  { id: 1, periodLabel: "2026-01", periodDate: "2026-01-31", plannedPct: 86.0, earnedPct: 84.5, actualCost: 51_800_000 },
  { id: 2, periodLabel: "2026-02", periodDate: "2026-02-28", plannedPct: 89.2, earnedPct: 87.8, actualCost: 53_900_000 },
  { id: 3, periodLabel: "2026-03", periodDate: "2026-03-31", plannedPct: 92.5, earnedPct: 90.4, actualCost: 55_600_000 },
  { id: 4, periodLabel: "2026-04", periodDate: "2026-04-30", plannedPct: 94.0, earnedPct: 92.0, actualCost: 57_100_000 },
];

// Pinellas BOQ — reconciles with PROGRAM_EVM_SUMMARY[1] (BAC $64.2M, EV $59.064M)
// to within EVM rounding (<0.1% on both totals):
//   ΣBAC = 18.600 + 12.219 + 26.270 + 3.344 + 1.637 + 0.480 + 1.650 = 64.200M
//   ΣEV  = 18.042 +  9.714 + 25.482 + 3.344 + 1.571 + 0.374 + 0.578 = 59.105M
const PINELLAS_BOQ = [
  { id: 21, projectId: 2, code: "01-100", description: "Site characterisation & MARSSIM survey design", unit: "LS", qty: 1,    unitCost: 18_600_000, completionPct: 97,  category: "Characterization" },
  { id: 22, projectId: 2, code: "02-300", description: "Soil & concrete remediation (Bldgs 100/200)",   unit: "CY", qty: 4_611, unitCost: 2_650,    completionPct: 79.5, category: "Remediation" },
  { id: 23, projectId: 2, code: "13-810", description: "MARSSIM Class 1 final status survey",            unit: "EA", qty: 142,  unitCost: 185_000,   completionPct: 97,   category: "Survey" },
  { id: 24, projectId: 2, code: "13-820", description: "MARSSIM Class 2 final status survey",            unit: "EA", qty: 38,   unitCost: 88_000,    completionPct: 100,  category: "Survey" },
  { id: 25, projectId: 2, code: "13-900", description: "Low-level waste packaging & shipment",           unit: "CY", qty: 1_240, unitCost: 1_320,    completionPct: 96,   category: "Waste" },
  { id: 26, projectId: 2, code: "20-100", description: "License Termination Plan submittal package",     unit: "LS", qty: 1,    unitCost: 480_000,   completionPct: 78,   category: "Regulatory" },
  { id: 27, projectId: 2, code: "01-900", description: "Demobilization & site restoration",              unit: "LS", qty: 1,    unitCost: 1_650_000, completionPct: 35,   category: "General" },
];

const PINELLAS_MARSSIM_SURVEYS = [
  { id: 21, projectId: 2, surveyUnit: "SU-PIN-001", surveyClass: "Class 1", status: "passing",       scansComplete: 24, smearsComplete: 18, lastSurvey: daysAgo(8) },
  { id: 22, projectId: 2, surveyUnit: "SU-PIN-138", surveyClass: "Class 1", status: "investigation", scansComplete: 22, smearsComplete: 16, lastSurvey: daysAgo(3) },
  { id: 23, projectId: 2, surveyUnit: "SU-PIN-139", surveyClass: "Class 1", status: "investigation", scansComplete: 20, smearsComplete: 14, lastSurvey: daysAgo(3) },
  { id: 24, projectId: 2, surveyUnit: "SU-PIN-201", surveyClass: "Class 2", status: "passing",       scansComplete: 14, smearsComplete: 8,  lastSurvey: daysAgo(12) },
  { id: 25, projectId: 2, surveyUnit: "SU-PIN-COR", surveyClass: "Class 3", status: "passing",       scansComplete: 6,  smearsComplete: 0,  lastSurvey: daysAgo(20) },
];

const ELK_CREEK_MARSSIM_SURVEYS = [
  { id: 1, projectId: 1, surveyUnit: "SU-2007-01", surveyClass: "Class 1", status: "passing", scansComplete: 18, smearsComplete: 12, lastSurvey: daysAgo(2) },
  { id: 2, projectId: 1, surveyUnit: "SU-3017-02", surveyClass: "Class 1", status: "investigation", scansComplete: 22, smearsComplete: 14, lastSurvey: daysAgo(1) },
  { id: 3, projectId: 1, surveyUnit: "SU-2013-01", surveyClass: "Class 1", status: "passing", scansComplete: 16, smearsComplete: 10, lastSurvey: daysAgo(3) },
  { id: 4, projectId: 1, surveyUnit: "SU-2014-01", surveyClass: "Class 2", status: "passing", scansComplete: 12, smearsComplete: 6, lastSurvey: daysAgo(4) },
  { id: 5, projectId: 1, surveyUnit: "SU-COR-01",  surveyClass: "Class 3", status: "passing", scansComplete: 8,  smearsComplete: 0, lastSurvey: daysAgo(5) },
];

add("GET", /^\/api\/projects\/(\d+)\/risks\/?$/,           ({ params }) => Number(params[0]) === 2 ? PINELLAS_RISKS : ELK_CREEK_RISKS);
add("GET", /^\/api\/projects\/(\d+)\/ncr-events\/?$/,      ({ params }) => Number(params[0]) === 2 ? PINELLAS_NCRS  : ELK_CREEK_NCRS);
add("GET", /^\/api\/projects\/(\d+)\/evm-snapshots\/?$/,   ({ params }) => Number(params[0]) === 2 ? PINELLAS_EVM_SNAPSHOTS : ELK_CREEK_EVM_SNAPSHOTS);
add("GET", /^\/api\/projects\/(\d+)\/boq\/?$/,             ({ params }) => Number(params[0]) === 2 ? PINELLAS_BOQ : ELK_CREEK_BOQ);
add("GET", /^\/api\/projects\/(\d+)\/marssim\/surveys\/?$/, ({ params }) => Number(params[0]) === 2 ? PINELLAS_MARSSIM_SURVEYS : ELK_CREEK_MARSSIM_SURVEYS);

// ── Synthetic SpiderClaw, Hub & Pi Reporting fixtures (?demo=1 only) ────────
// Strictly mirrors the live Zod schemas (including fail-closed NOT_VERIFIED
// literals) so cloud demos show realistic fleet & audit data without ever
// claiming verified production admission.
const DEMO_INFERENCE_ROWS = [
  { id: 4018, event_id: "evt-demo-sc-4018", source_kind: "local-ollama", outcome: "completed", model: "llama3.1:8b", duration_ms: 842, tokens: 614, created_at: new Date(Date.now() - 4 * 60_000).toISOString() },
  { id: 4017, event_id: "evt-demo-sc-4017", source_kind: "deterministic-calc", outcome: "completed", model: "wrs-deterministic-v2", duration_ms: 12, tokens: 0, created_at: new Date(Date.now() - 19 * 60_000).toISOString() },
  { id: 4016, event_id: "evt-demo-sc-4016", source_kind: "local-ollama", outcome: "completed", model: "llama3.1:8b", duration_ms: 915, tokens: 702, created_at: new Date(Date.now() - 47 * 60_000).toISOString() },
];

add("GET", /^\/api\/spiderclaw\/jill\/networking\/reporting-status\/?$/, () => ({
  capturedAt: new Date().toISOString(),
  source: "current-api-configuration",
  approvedOrigins: [
    "https://demo.guardianposse.example",
    "https://hub.elkcreek.example",
  ],
  jacobProductionOrigin: "https://demo.guardianposse.example",
  receiverAdmission: "NOT_VERIFIED",
  audit: {
    authority: "elk-creek-synthetic-governance-ca",
    configured: true,
    qualification: "NOT_VERIFIED",
    historicalUnsignedRewritten: false,
  },
}));

add("GET", /^\/api\/telemetry\/signed-fleet\/mine\/?$/, () => {
  const now = Date.now();
  return {
    capturedAt: new Date(now).toISOString(),
    freshnessSeconds: 900,
    nodes: [
      {
        nodeId: "pi-enclave-elkcreek-01",
        keyId: "ed25519-elkcreek-pi1-demo",
        role: "enclave-sensor",
        status: "online",
        lastReceivedAt: new Date(now - 45_000).toISOString(),
        lastIssuedAt: new Date(now - 48_000).toISOString(),
        receiptHash: "a3f9c2e174b08d65e21094c8b7f63a1d4e8029c5f1b37d6a90e4c8b215f7a301",
      },
      {
        nodeId: "pi-pentest-elkcreek-02",
        keyId: "ed25519-elkcreek-pi2-demo",
        role: "pentest-observer",
        status: "online",
        lastReceivedAt: new Date(now - 48 * 60_000).toISOString(),
        lastIssuedAt: new Date(now - 49 * 60_000).toISOString(),
        receiptHash: "7b1d4e9023c6f8a51092e7d3c4b8a6f19023e5d7c8a1b4f6209e3d7c5a18b4e2",
      },
    ],
  };
});

add("GET", /^\/api\/pi-telemetry\/sovereignpi-fleet\/?$/, () => {
  const now = Date.now();
  return {
    generatedAt: new Date(now).toISOString(),
    fleet: [
      {
        receiptType: "heartbeat-v1",
        label: "Elk Creek Enclave Pi 1 (synthetic)",
        nodeId: "pi-enclave-elkcreek-01",
        lastSeen: new Date(now - 90_000).toISOString(),
        stale: false,
        neverSeen: false,
      },
      {
        receiptType: "field-relay-v1",
        label: "Elk Creek Field Relay Pi 3 (synthetic)",
        nodeId: "pi-field-relay-03",
        lastSeen: new Date(now - 3 * 3600_000).toISOString(),
        stale: true,
        neverSeen: false,
      },
    ],
  };
});

add("GET", /^\/api\/spiderclaw\/agent\/inference-audit\/?$/, ({ url }) => {
  const verifyId = url.searchParams.get("verifyId");
  if (verifyId) {
    const idNum = Number(verifyId) || 4018;
    const row = DEMO_INFERENCE_ROWS.find((r) => r.id === idNum) ?? DEMO_INFERENCE_ROWS[0];
    return {
      id: row.id,
      eventId: row.event_id,
      bindingValid: true,
      governance: "AUTHENTICATED",
      receiverAdmission: "NOT_VERIFIED",
      explanation: "Synthetic demo readback: record hash binding and governance signature matched locally; receiver admission remains NOT_VERIFIED until admitted via VeriGate.",
    };
  }
  const limit = Math.max(1, Math.min(20, Number(url.searchParams.get("limit")) || 10));
  return {
    rows: DEMO_INFERENCE_ROWS.slice(0, limit),
    total: 142,
    logging: "automatic-on-execution",
    rawContentRetained: false,
    receiverAdmission: "NOT_VERIFIED",
    provider: { isLocal: true, model: "llama3.1:8b" },
    stats: {
      total_records: "142",
      total_inferences: "98",
      deterministic_outputs: "44",
      unique_models: "2",
      avg_duration_ms: "618",
      total_tokens: "62410",
    },
  };
});

add("GET", /^\/api\/spiderclaw\/agent\/checklist\/?$/, () => ({
  ts: new Date().toISOString(),
  readiness: "partial",
  items: [
    { id: "ollama", label: "Local model runtime (llama3.1:8b)", status: "ready", detail: "Synthetic demo: local runtime healthy on loopback." },
    { id: "audit", label: "Inference audit hash-chain", status: "ready", detail: "Synthetic demo: 142 metadata-only records retained, 0 raw prompts." },
    { id: "pi-fleet", label: "Signed Pi telemetry fleet", status: "partial", detail: "Synthetic demo: 1 of 2 enrolled Pi nodes inside freshness window." },
    { id: "receiver", label: "VeriGate receiver admission", status: "not-ready", detail: "Synthetic demo: receiver admission remains NOT_VERIFIED until all gates pass." },
  ],
}));

// ── Various counters used by sidebar/nav badges ─────────────────────────────
add("GET", /^\/api\/leads\/count\/?$/,                     () => ({ count: 0 }));
add("GET", /^\/api\/leads\/?$/,                            () => []);

// ─────────────────────────────────────────────────────────────────────────────
// Interceptor
// ─────────────────────────────────────────────────────────────────────────────

function jsonResponse(body: any, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function findRoute(method: string, pathname: string): { route: DemoRoute; params: Record<string, string> } | null {
  // Case-insensitive comparison so callers using mixed-case paths (rare but
  // possible) still match — keeps the demo from silently falling through.
  const lower = pathname.toLowerCase();
  for (const route of ROUTES) {
    if (route.method !== method.toUpperCase()) continue;
    const m = lower.match(route.pattern);
    if (m) {
      const params: Record<string, string> = {};
      for (let i = 1; i < m.length; i++) params[i - 1] = m[i] ?? "";
      return { route, params };
    }
  }
  return null;
}

async function readRequestBody(input: RequestInfo | URL, init?: RequestInit): Promise<any> {
  try {
    const body = init?.body ?? (input instanceof Request ? await input.clone().text() : undefined);
    if (!body) return undefined;
    if (typeof body === "string") {
      try { return JSON.parse(body); } catch { return body; }
    }
    return body;
  } catch { return undefined; }
}

function urlOf(input: RequestInfo | URL): URL {
  const raw = input instanceof Request ? input.url
            : input instanceof URL     ? input.toString()
            :                            String(input);
  const base = typeof window !== "undefined" ? window.location.origin : "http://localhost";
  try { return new URL(raw, base); } catch { return new URL("http://localhost" + raw); }
}

let installed = false;

export function installDemoFetchInterceptor(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (!isDemoMode()) return originalFetch(input, init);

    // Honor caller AbortSignals so React Query / fetch cancellations behave
    // identically in demo mode (otherwise components can race with stale data).
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    if (signal?.aborted) {
      return Promise.reject(new DOMException("The user aborted a request.", "AbortError"));
    }

    const url = urlOf(input);
    // Strip the artifact prefix so /api-server/api/projects matches /api/projects
    const pathname = url.pathname.replace(/^\/api-server/, "").replace(/^\/+/, "/");
    if (!pathname.startsWith("/api/")) return originalFetch(input, init);

    // Always-live paths: these features have a real backend and must NEVER be
    // stubbed, even when sessionStorage.gqs_demo_mode is set. The recruiting
    // module + public careers page query the live api-server (Apollo / Hunter
    // integration status, aggregated job board listings, etc.) — stubbing them
    // would silently break the page for users whose session was demo-flagged.
    // Match exact root (e.g. "/api/recruiting") AND any sub-path
    // (e.g. "/api/recruiting/jobs"). startsWith("/api/recruiting/") would
    // miss the bare root, so we check both forms explicitly.
    const ALWAYS_LIVE_ROOTS = ["/api/recruiting", "/api/leads", "/api/log-agg/agent-activity"];
    if (ALWAYS_LIVE_ROOTS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
      return originalFetch(input, init);
    }

    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const match = findRoute(method, pathname);
    if (!match) {
      // Unmatched API path in demo mode — for GET requests default to an
      // empty array (most list endpoints expect arrays; returning {} crashes
      // .map / .filter callers). For other verbs default to { ok: true }.
      // Logged so we can spot gaps and add explicit fixtures.
      const stub = method === "GET" ? [] : { ok: true };
      console.warn(`[demo-api] unmatched ${method} ${pathname} — returning ${method === "GET" ? "[]" : "{ok:true}"} stub`);
      return jsonResponse(stub);
    }

    const body = await readRequestBody(input, init);
    try {
      const result = await match.route.handler({ url, pathname, method, body, params: match.params });
      return jsonResponse(result);
    } catch (err) {
      console.error(`[demo-api] handler threw for ${method} ${pathname}`, err);
      return jsonResponse({ error: "demo_handler_error" }, 500);
    }
  }) as typeof window.fetch;
}
