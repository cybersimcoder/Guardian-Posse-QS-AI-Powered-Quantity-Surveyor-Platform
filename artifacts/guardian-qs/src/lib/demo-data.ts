import { Project } from "@workspace/api-client-react";

// ─────────────────────────────────────────────────────────────────────────────
// Demo-mode helpers
// ─────────────────────────────────────────────────────────────────────────────
// PaywallGate sets sessionStorage.gqs_demo_mode = "1" when ?demo=1 is honoured.
// Any feature page that talks to a backend protected by JWT (and that would
// therefore 401 a demo session) should call isDemoMode() first and short-circuit
// to a canned fixture so the prospect sees the FULL UI experience, not an error.
export function isDemoMode(): boolean {
  try { return typeof window !== "undefined" && sessionStorage.getItem("gqs_demo_mode") === "1"; }
  catch { return false; }
}

// ── Schedule snapshot demo fixture (shape matches /api/documents/parse-* response)
// 14 activities, mix of Complete/Active/NotStart, 3 milestones, a few critical
// items. Tuned so the health ring lands in the "At Risk" amber band — that's
// the most useful demo state because it lights up every panel in the UI.
export const DEMO_SCHEDULE_SNAPSHOT = {
  fileType: "xer" as const,
  filename: "Elk_Creek_NPP_D&D_Schedule.xer",
  project: { planStart: "2025-01-15", planEnd: "2027-09-30" },
  summary: {
    totalActivities: 14,
    criticalActivities: 4,
    milestones: 3,
    avgCompletion: 38,
    healthScore: 67,
  },
  allActivities: [
    { name: "Site Mobilization & Trailer Setup",         start: "2025-01-15", end: "2025-02-12", pct: "100", float: "0",   status: "TK_Complete", predecessors: 0, successors: 2, durationDays: 28 },
    { name: "Pre-Decommissioning Radiological Survey",   start: "2025-02-13", end: "2025-04-10", pct: "100", float: "0",   status: "TK_Complete", predecessors: 1, successors: 3, durationDays: 56 },
    { name: "MILESTONE — DOE License Termination Filed", start: "2025-04-15", end: "2025-04-15", pct: "100", float: "0",   status: "TK_Complete", predecessors: 1, successors: 2, durationDays: 0  },
    { name: "Reactor Vessel Internals Segmentation",     start: "2025-04-20", end: "2025-09-30", pct: "82",  float: "0",   status: "TK_Active",   predecessors: 2, successors: 4, durationDays: 163 },
    { name: "Spent Fuel Pool Decontamination",           start: "2025-05-10", end: "2025-11-15", pct: "55",  float: "120", status: "TK_Active",   predecessors: 2, successors: 3, durationDays: 189 },
    { name: "Primary Loop Pipe Removal (Phase 1)",       start: "2025-08-01", end: "2026-02-28", pct: "31",  float: "0",   status: "TK_Active",   predecessors: 2, successors: 4, durationDays: 211 },
    { name: "Auxiliary Building HVAC Disposition",       start: "2025-09-15", end: "2025-12-20", pct: "18",  float: "240", status: "TK_Active",   predecessors: 1, successors: 1, durationDays: 96 },
    { name: "MILESTONE — Fuel Off-Site (ISFSI Transfer)",start: "2026-03-15", end: "2026-03-15", pct: "0",   float: "0",   status: "TK_NotStart", predecessors: 3, successors: 4, durationDays: 0  },
    { name: "Containment Building Demolition Prep",      start: "2026-04-01", end: "2026-08-30", pct: "0",   float: "80",  status: "TK_NotStart", predecessors: 2, successors: 2, durationDays: 151 },
    { name: "Concrete Decontamination & Scabbling",      start: "2026-06-01", end: "2026-12-15", pct: "0",   float: "60",  status: "TK_NotStart", predecessors: 2, successors: 2, durationDays: 197 },
    { name: "Low-Level Waste Packaging & Shipment",      start: "2026-07-01", end: "2027-04-30", pct: "0",   float: "40",  status: "TK_NotStart", predecessors: 3, successors: 2, durationDays: 303 },
    { name: "Final Status Survey (MARSSIM Class 1)",     start: "2027-03-01", end: "2027-07-31", pct: "0",   float: "0",   status: "TK_NotStart", predecessors: 4, successors: 2, durationDays: 152 },
    { name: "Site Restoration & Greenfield Grading",     start: "2027-06-15", end: "2027-09-15", pct: "0",   float: "0",   status: "TK_NotStart", predecessors: 2, successors: 1, durationDays: 92  },
    { name: "MILESTONE — Unrestricted Release Granted",  start: "2027-09-30", end: "2027-09-30", pct: "0",   float: "0",   status: "TK_NotStart", predecessors: 2, successors: 0, durationDays: 0  },
  ],
  get criticalActivities() { return this.allActivities.filter((a: any) => parseFloat(a.float) <= 0); },
  get milestoneList() {
    return this.allActivities
      .filter((a: any) => a.name.startsWith("MILESTONE"))
      .map((m: any) => ({ name: m.name.replace(/^MILESTONE\s—\s/, ""), date: m.end, status: m.status }));
  },
};

export const DEMO_PROJECTS: Project[] = [
  {
    id: 1,
    name: "Project Liano (10001 Lima Road)",
    address: "10001 Lima Road, Austin, TX",
    clientName: "Nexus Construction",
    status: "active",
    photoCount: 1046,
    lastUpdateDate: new Date().toISOString(),
    overallCompletion: 42.5,
    createdAt: new Date(Date.now() - 30 * 86400000).toISOString()
  },
  {
    id: 2,
    name: "Vertex Tower B",
    address: "400 Skyline Blvd, Seattle, WA",
    clientName: "Pinnacle Dev",
    status: "active",
    photoCount: 412,
    lastUpdateDate: new Date(Date.now() - 2 * 86400000).toISOString(),
    overallCompletion: 18.2,
    createdAt: new Date(Date.now() - 60 * 86400000).toISOString()
  }
];

