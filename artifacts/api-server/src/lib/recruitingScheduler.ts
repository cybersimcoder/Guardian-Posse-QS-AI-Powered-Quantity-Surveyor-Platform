import { db, recruitingAggregatedJobsTable } from "@workspace/db";

// Boards we have empirically confirmed return data. Add to this list when you
// discover a new working board token via the /recruiting → Job Board UI.
// The scheduler re-pulls each one every REFRESH_HOURS to keep listings fresh.
const WATCHED_BOARDS: { source: string; boardToken: string }[] = [
  { source: "greenhouse", boardToken: "kairospower" },
  { source: "greenhouse", boardToken: "oklo" },
  { source: "greenhouse", boardToken: "energysolutions" },
  { source: "smartrecruiters", boardToken: "bwxt" },
  { source: "ashby", boardToken: "radiant" },
  { source: "ashby", boardToken: "antares" },
];

const REFRESH_HOURS = 12;

type Normalized = {
  externalId: string;
  title: string;
  department: string | null;
  location: string | null;
  workType: string | null;
  applyUrl: string;
  description: string | null;
  companyName: string;
  raw: any;
  postedAt: Date | null;
};

async function fetchBoard(source: string, boardToken: string): Promise<Normalized[]> {
  let url: string;
  if (source === "greenhouse") url = `https://boards-api.greenhouse.io/v1/boards/${boardToken}/jobs?content=true`;
  else if (source === "lever") url = `https://api.lever.co/v0/postings/${boardToken}?mode=json`;
  else if (source === "workable") url = `https://apply.workable.com/api/v1/widget/accounts/${boardToken}?detail=true`;
  else if (source === "smartrecruiters") url = `https://api.smartrecruiters.com/v1/companies/${boardToken}/postings?limit=100`;
  else if (source === "ashby") url = `https://api.ashbyhq.com/posting-api/job-board/${boardToken}?includeCompensation=true`;
  else throw new Error(`unknown source ${source}`);

  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j: any = await r.json();

  if (source === "greenhouse") {
    return (j.jobs || []).map((it: any) => ({
      externalId: String(it.id), title: it.title,
      department: it.departments?.[0]?.name || null,
      location: it.location?.name || null,
      workType: it.metadata?.find((m: any) => /work\s*type|remote/i.test(m.name))?.value || null,
      applyUrl: it.absolute_url,
      description: typeof it.content === "string" ? it.content.slice(0, 5000) : null,
      companyName: boardToken, raw: it,
      postedAt: it.updated_at ? new Date(it.updated_at) : null,
    }));
  }
  if (source === "smartrecruiters") {
    return (j.content || []).map((it: any) => ({
      externalId: String(it.id), title: it.name,
      department: it.department?.label || null,
      location: [it.location?.city, it.location?.region, it.location?.country].filter(Boolean).join(", ") || null,
      workType: it.typeOfEmployment?.label || null,
      applyUrl: it.ref || `https://jobs.smartrecruiters.com/${boardToken}/${it.id}`,
      description: null, companyName: boardToken, raw: it,
      postedAt: it.releasedDate ? new Date(it.releasedDate) : (it.createdOn ? new Date(it.createdOn) : null),
    }));
  }
  if (source === "ashby") {
    return (j.jobs || []).map((it: any) => ({
      externalId: String(it.id), title: it.title,
      department: it.department || it.team || null,
      location: it.location || it.locationName || null,
      workType: it.employmentType || null,
      applyUrl: it.applyUrl || it.jobUrl,
      description: typeof it.descriptionPlain === "string" ? it.descriptionPlain.slice(0, 5000) : null,
      companyName: boardToken, raw: it,
      postedAt: it.publishedAt ? new Date(it.publishedAt) : (it.updatedAt ? new Date(it.updatedAt) : null),
    }));
  }
  return [];
}

async function refreshOne(source: string, boardToken: string): Promise<{ ok: boolean; count: number; error?: string }> {
  try {
    const jobs = await fetchBoard(source, boardToken);
    let upserted = 0;
    for (const j of jobs) {
      try {
        await db.insert(recruitingAggregatedJobsTable).values({
          source, boardToken, externalId: j.externalId,
          title: j.title, department: j.department, location: j.location,
          workType: j.workType, applyUrl: j.applyUrl, description: j.description,
          companyName: j.companyName, raw: j.raw, postedAt: j.postedAt,
        }).onConflictDoUpdate({
          target: [recruitingAggregatedJobsTable.source, recruitingAggregatedJobsTable.boardToken, recruitingAggregatedJobsTable.externalId],
          set: {
            title: j.title, department: j.department, location: j.location,
            workType: j.workType, applyUrl: j.applyUrl, description: j.description,
            companyName: j.companyName, raw: j.raw, fetchedAt: new Date(), postedAt: j.postedAt,
          },
        });
        upserted++;
      } catch { /* per-job errors ignored — likely transient */ }
    }
    return { ok: true, count: upserted };
  } catch (e: any) {
    return { ok: false, count: 0, error: e?.message || "unknown" };
  }
}

async function refreshAll() {
  const start = Date.now();
  const results = await Promise.allSettled(WATCHED_BOARDS.map(b => refreshOne(b.source, b.boardToken)));
  let total = 0, failed = 0;
  results.forEach((r, i) => {
    const b = WATCHED_BOARDS[i];
    if (r.status === "fulfilled" && r.value.ok) {
      total += r.value.count;
      console.log(`[recruiting-scheduler] ✓ ${b.source}/${b.boardToken}: ${r.value.count} jobs`);
    } else {
      failed++;
      const reason = r.status === "fulfilled" ? r.value.error : (r.reason as any)?.message;
      console.warn(`[recruiting-scheduler] ✗ ${b.source}/${b.boardToken}: ${reason}`);
    }
  });
  console.log(`[recruiting-scheduler] refresh complete: ${total} jobs from ${WATCHED_BOARDS.length - failed}/${WATCHED_BOARDS.length} boards in ${Date.now() - start}ms`);
}

let started = false;
export function startRecruitingScheduler() {
  if (started) return;
  started = true;
  // Skip the initial refresh — DB was just seeded. Run on the cadence going forward.
  setInterval(() => {
    refreshAll().catch(err => console.error("[recruiting-scheduler] refresh failed:", err));
  }, REFRESH_HOURS * 60 * 60 * 1000);
  console.log(`[recruiting-scheduler] started — refreshing ${WATCHED_BOARDS.length} boards every ${REFRESH_HOURS}h`);
}
