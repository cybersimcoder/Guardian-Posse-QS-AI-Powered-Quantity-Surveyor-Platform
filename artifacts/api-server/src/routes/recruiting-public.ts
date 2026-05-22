import { Router } from "express";
import {
  db,
  recruitingJobsTable,
  recruitingAggregatedJobsTable,
} from "@workspace/db";
import { and, desc, eq, or } from "drizzle-orm";

// Public, no-auth careers endpoints. Jobs are filtered to the locations Kojie
// chooses to recruit for. This list is intentionally curated — anything outside
// it is hidden from the public page.
const router = Router();

// Whitelisted recruiting locations. Each entry has display info + match tokens
// (lowercase substrings checked against a job's `location` string).
export const RECRUITING_LOCATIONS = [
  {
    id: "hanford",
    city: "Hanford",
    state: "WA",
    site: "Hanford Site",
    blurb: "DOE's largest cleanup project — plutonium production legacy, tank-waste vitrification, and decommissioning across 580 sq mi.",
    tokens: ["hanford", "richland, wa", "richland wa"],
  },
  {
    id: "oak-ridge",
    city: "Oak Ridge",
    state: "TN",
    site: "Oak Ridge Reservation",
    blurb: "Y-12, ORNL, and EM cleanup. Isotope production, uranium processing, and high-flux research reactors.",
    tokens: ["oak ridge", "oak-ridge"],
  },
  {
    id: "idaho-falls",
    city: "Idaho Falls",
    state: "ID",
    site: "Idaho National Laboratory",
    blurb: "Advanced reactor R&D, spent-fuel handling, and the National Reactor Innovation Center. SMR demonstration hub.",
    tokens: ["idaho falls", "idaho national", "inl,", "scoville"],
  },
  {
    id: "aiken",
    city: "Aiken",
    state: "SC",
    site: "Savannah River Site",
    blurb: "Tritium operations, MOX legacy, liquid-waste tank closures, and SRNL applied research.",
    tokens: ["aiken", "savannah river", "srs,", "barnwell"],
  },
  {
    id: "virginia",
    city: "Virginia",
    state: "VA",
    site: "Virginia (statewide)",
    blurb: "North Anna, Surry, NRC HQ in Rockville/DC corridor, naval nuclear at Newport News, and DOE/EPA contracting along the I-95 corridor.",
    tokens: [
      "virginia", ", va", " va ", " va,",
      "richmond", "norfolk", "newport news", "north anna", "surry",
      "lynchburg", "arlington", "alexandria", "fairfax", "reston",
      "mclean", "tysons", "herndon", "chantilly", "leesburg",
      "hampton", "charlottesville", "roanoke", "blacksburg",
    ],
  },
];

function jobMatchesWhitelist(location: string | null | undefined): string | null {
  if (!location) return null;
  const loc = location.toLowerCase();
  for (const entry of RECRUITING_LOCATIONS) {
    if (entry.tokens.some((t) => loc.includes(t))) return entry.id;
  }
  return null;
}

// Integration status — boolean flags only, no secret material. Public so the
// recruiting UI can render configuration pills without an auth round-trip.
router.get("/recruiting/integrations/status", (_req, res) => {
  res.json({
    apollo: { configured: !!process.env.APOLLO_API_KEY },
    hunter: { configured: !!process.env.HUNTER_API_KEY },
    resend: { configured: !!process.env.RESEND_API_KEY },
    boards: { greenhouse: true, lever: true, workable: true, smartrecruiters: true, ashby: true },
    usajobs: { configured: !!process.env.USAJOBS_API_KEY && !!process.env.USAJOBS_USER_AGENT_EMAIL },
    google_jobs: { configured: !!process.env.SERPAPI_API_KEY },
    jooble: { configured: !!process.env.JOOBLE_API_KEY },
    adzuna: { configured: !!process.env.ADZUNA_APP_ID && !!process.env.ADZUNA_API_KEY },
  });
});

// Public locations metadata
router.get("/recruiting/careers/locations", (_req, res) => {
  res.json({
    locations: RECRUITING_LOCATIONS.map((l) => ({
      id: l.id, city: l.city, state: l.state, site: l.site, blurb: l.blurb,
    })),
  });
});

// Public job listings, filtered to whitelisted locations.
router.get("/recruiting/careers/public", async (req, res) => {
  try {
    const requestedLocation = typeof req.query.location === "string"
      ? req.query.location.toLowerCase()
      : null;
    const validLocation = requestedLocation && RECRUITING_LOCATIONS.some((l) => l.id === requestedLocation)
      ? requestedLocation
      : null;
    const [aggregated, ours] = await Promise.all([
      db.select().from(recruitingAggregatedJobsTable)
        .orderBy(desc(recruitingAggregatedJobsTable.fetchedAt))
        .limit(1000),
      // Public careers feed: only postings that are BOTH open/published AND
      // admin-approved. Without the moderationStatus filter, any anonymous
      // kojie-tools submitter could surface unreviewed content on the public
      // Guardian careers page just by setting status='open' on creation.
      db.select().from(recruitingJobsTable)
        .where(and(
          eq(recruitingJobsTable.moderationStatus, "approved"),
          or(
            eq(recruitingJobsTable.status, "open"),
            eq(recruitingJobsTable.status, "published"),
          ),
        ))
        .orderBy(desc(recruitingJobsTable.updatedAt))
        .limit(500),
    ]);

    const aggregatedFiltered = aggregated
      .map((j) => ({ job: j, locationId: jobMatchesWhitelist(j.location) }))
      .filter((x) => x.locationId !== null)
      .map((x) => ({
        kind: "aggregated" as const,
        id: `agg-${x.job.id}`,
        title: x.job.title,
        company: x.job.companyName,
        location: x.job.location,
        locationId: x.locationId!,
        department: x.job.department,
        workType: x.job.workType,
        applyUrl: x.job.applyUrl,
        source: x.job.source,
        postedAt: x.job.postedAt,
      }));

    const oursFiltered = ours
      .map((j) => ({ job: j, locationId: jobMatchesWhitelist(j.location) }))
      .filter((x) => x.locationId !== null)
      .map((x) => ({
        kind: "kojie" as const,
        id: `our-${x.job.id}`,
        title: x.job.title,
        company: "Kojie.works",
        location: x.job.location,
        locationId: x.locationId!,
        department: x.job.department,
        workType: x.job.workType,
        applyUrl: x.job.applyUrl,
        source: "kojie",
        postedAt: x.job.updatedAt,
      }));

    const allUnfiltered = [...oursFiltered, ...aggregatedFiltered];

    // Counts grouped by location reflect the FULL whitelist totals so the
    // region cards show accurate "N open" pills regardless of active filter.
    const counts: Record<string, number> = {};
    for (const j of allUnfiltered) counts[j.locationId] = (counts[j.locationId] ?? 0) + 1;

    const all = validLocation
      ? allUnfiltered.filter((j) => j.locationId === validLocation)
      : allUnfiltered;

    return res.json({
      jobs: all,
      counts,
      totalJobs: all.length,
      sourcesScanned: aggregated.length,
    });
  } catch (err: any) {
    console.error("[recruiting/careers] public list failed:", err);
    return res.status(500).json({ error: "list_failed" });
  }
});

export default router;
