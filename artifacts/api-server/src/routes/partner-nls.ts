// ─────────────────────────────────────────────────────────────────────────────
//  Next Logical Solutions (NLS) — featured partner (static).
//
//  NLS supplied two construction project-controls postings for the Guardian
//  Posse™ partner network. Unlike Brown Federal Services (which an operator
//  curates into the DB), NLS's two roles are fixed and few, so we serve them
//  statically — no DB row, no admin form. Applications go directly to NLS by
//  email; the full job descriptions live on the partner careers page in the
//  Guardian QS artifact (/partners/nls), which this card links out to.
//
//  Content paraphrases NLS's own job descriptions — no compensation figures
//  are invented. Mirrors the { partner, jobs, count } shape returned by
//  partner-bfs so the Jobs and Scouts cards can share the same view model.
//
//  Surface:
//    GET /api/recruiting/partner-nls/featured   (public)
// ─────────────────────────────────────────────────────────────────────────────

import { Router, type IRouter } from "express";

const APPLY_EMAIL = "racollins@nls.solutions";

function mailto(subject: string): string {
  return `mailto:${APPLY_EMAIL}?subject=${encodeURIComponent(subject)}`;
}

const PARTNER = {
  source: "partner-nls",
  boardToken: "nextlogicalstep",
  companyName: "Next Logical Solutions",
  website: "https://nls.solutions",
  // Full JDs live on the Guardian QS partner careers page. Root-relative so it
  // resolves to the same production origin (kojie.works/partners/nls).
  careersUrl: "/partners/nls",
  tagline: "Construction project controls — cost engineering on mission-critical builds.",
  description:
    "Next Logical Solutions (NLS) is a featured partner in the Guardian Posse™ network, hiring " +
    "construction project-controls talent for data-center and mission-critical builds. NLS is " +
    "an independent company — applications go directly to NLS.",
};

const NOW_ISO = new Date().toISOString();

const JOBS = [
  {
    id: 1,
    externalId: "cost-control-engineer",
    title: "Cost Control Engineer",
    department: "Construction Project Controls",
    location: "On-site · 2–5 years",
    workType: "Full-time",
    applyUrl: mailto("Cost Control Engineer – [Your Name]"),
    description:
      "Monitor, analyze, and report project costs across the full construction lifecycle — " +
      "keeping cost data accurate, timely, and actionable so leadership can keep projects on budget. " +
      "Procore, Primavera P6, advanced Excel, and earned value management (EVM).",
    companyName: PARTNER.companyName,
    source: PARTNER.source,
    boardToken: PARTNER.boardToken,
    postedAt: null as string | null,
    fetchedAt: NOW_ISO,
  },
  {
    id: 2,
    externalId: "cost-control-manager",
    title: "Cost Control Manager",
    department: "Construction Project Controls",
    location: "On-site · 7+ years · Leadership",
    workType: "Full-time",
    applyUrl: mailto("Cost Control Manager – [Your Name]"),
    description:
      "Lead the cost management function across a portfolio of active construction projects — " +
      "setting the standards, systems, and processes that deliver projects on budget, and developing " +
      "a high-performing team of cost engineers. Portfolios valued at $50M+; Procore / P6 ownership and EVM.",
    companyName: PARTNER.companyName,
    source: PARTNER.source,
    boardToken: PARTNER.boardToken,
    postedAt: null as string | null,
    fetchedAt: NOW_ISO,
  },
] as const;

const router: IRouter = Router();

// ── GET /featured — public ─────────────────────────────────────────────────
router.get("/recruiting/partner-nls/featured", (_req, res) => {
  res.json({ partner: PARTNER, jobs: JOBS, count: JOBS.length });
});

export default router;
