---
name: Talent Scout public careers board constraints
description: How non-nuclear / partner jobs are surfaced on the public careers board (the product change has SHIPPED).
---

> UPDATE: the deliberate product change described below has been implemented.
> The board now supports partner-hosted, non-nuclear (logistics) roles via the
> `recruiting_jobs.company_name` column + an Arkansas/logistics region + per-job
> `company`/`vertical` emission. See `recruiting-location-whitelist.md` for the
> current matcher/honesty rules. The historical reasoning is kept below.

The public careers board (`/recruiting/careers/public` in api-server
`routes/recruiting-public.ts`, consumed by kojie-talent-scout `Jobs.tsx`) is
NOT a general job board. Two hard constraints make it nuclear-mission-specific:

1. **Curated location whitelist** — `RECRUITING_LOCATIONS` lists only DOE
   nuclear sites (Hanford, Oak Ridge, Idaho Falls, Aiken/SRS, Virginia).
   `jobMatchesWhitelist()` hides any job whose `location` doesn't contain a
   whitelisted token. A driver/logistics job in Arkansas is silently dropped.
2. **Hardcoded first-party company label** — internal `recruiting_jobs` are
   rendered with `company: "Kojie.works"` (string literal), so even an
   approved partner posting would mislabel the partner as Kojie.works.

**Why this matters:** to surface a non-nuclear partner's jobs (e.g. VirtuoCFO
driver roles) you must make a deliberate product change — add new location
IDs + per-job company-label handling — not just seed approved rows. Doing it
without those changes is misleading (wrong location filter + wrong company),
so it violates STRICT-HONESTY.

**How to apply:** "populate the job board with <non-nuclear> jobs" is a
product change, not a seed. Driver/logistics demand is better served by the
admin-only **scouts** (sourcing definitions, free-form `vertical`, e.g.
"logistics" → "Logistics" via `verticalLabel()`), seeded the same per-row
idempotent way as the nuclear starter sets in `seedRecruiterData.ts`. Live
external postings would come via the Adzuna/Jooble/Google-Jobs aggregators
(env-keyed: `ADZUNA_*`, `JOOBLE_API_KEY`, `SERPAPI_API_KEY`) — still subject
to the location whitelist.
