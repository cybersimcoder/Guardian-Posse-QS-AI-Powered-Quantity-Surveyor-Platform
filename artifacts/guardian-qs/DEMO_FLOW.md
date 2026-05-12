# Guardian QS — Nuclear Pro Demo Flow

**Audience:** Decommissioning PM, RSO, CHP, or QS lead from a tier-1 nuclear ops company.
**Length:** 12–18 minutes. **Goal:** show the full breadth of Guardian QS on a real-feeling project.

## How to enter demo mode

Open any URL on `https://guardian-qs.<your-domain>/` with `?demo=1` appended:

```
https://guardian-qs.<your-domain>/?demo=1
```

This flips a session flag (`gqs_demo_mode=1`). From that point onward every API
call is served from the **Elk Creek Generating Station** fixture — no auth, no
backend round-trips. The flag clears when the tab closes.

To leave demo mode, close the tab or `sessionStorage.removeItem('gqs_demo_mode')`.

---

## The script

### 1 · Portfolio (`/?demo=1`) — 60 sec
> "This is the Kojie command center. Three live D&D programs — Elk Creek (a
> 1,200 MWe PWR coming down), Smith-East research reactor, and Pinellas Plant
> legacy site at 92% closeout. The numbers — photos, % complete — are pulled
> straight from project data, not typed in."

Click **Elk Creek**.

### 2 · Project Overview (`/projects/1?demo=1`) — 90 sec
> "Elk Creek is 38% complete, $1.2B program, 4,082 measurements logged. The
> S-curve below shows planned vs. earned — we're tracking ~3 points behind plan
> on schedule (SPI 0.89). Down here you'll see KojieTools recommendations —
> the platform looked at the active workstreams and recommended the DCGL,
> WRS/Sign Test, and ALARA calculators that this PM actually needs this week."

### 3 · Risk Register (`/projects/1/risk?demo=1`) — 2 min
> "8 risks, 2 high-severity, 95 days of cumulative schedule exposure, $13.5M
> max cost exposure. The Risk Matrix is a standard P×I heat map — auto-classified.
> The two worsening risks bubble to the top in red: C-14 fixed contamination
> in Rm 3017 ($240K), and welder availability ($220K). Each risk has a
> mitigation plan, owner, review date, and Monte Carlo button to pull
> probabilistic exposure."

### 4 · MARSSIM (`/projects/1/marssim?demo=1`) — 3 min
The marquee module. Walk through:
> - **8 scans, 3 elevated** — point at hot scan #3 (Rm 3017 Grid F-c, 2918 cpm)
> - **5 smears, 2 elevated** — the C-14 hit (1124 dpm/100cm²) auto-tagged Hot Zone HZ-001
> - **NCR alert panel** shows 3 active NCRs with measured vs limit values
> - **NUREG-1575 / NUREG-1757 regulatory tags** — every survey is mapped to
>   the citation it was generated against
> - Click **DCGL Calculator** — bridges over to KojieTools pre-loaded with C-14
>   isotope and Elk Creek's DCGL value

### 5 · Site Intelligence Brief (`/site-intelligence?demo=1`) — 90 sec
> "15 structured Q&A items covering facility identity, radionuclides, DCGLs,
> survey methods, regulatory framework. The brief auto-fills from uploaded
> NRC licence docs, floor plans, and historical surveys. Every answer is
> editable, citation-tracked, and stamped with the source document."

### 6 · Program Dashboard (`/program?demo=1`) — 90 sec
> "Roll-up across all three programs. $570M portfolio BAC, $257M earned,
> portfolio CPI 0.96, SPI 0.92. 198 of 258 FSS units passing. 27 open risks
> across the portfolio. ANSI EIA-748 EVM compliant — this is what the C-suite
> sees on Monday morning."

### 7 · Reports (`/reports?demo=1`) — 60 sec
> "MARSSIM Status Report, Weekly Progress, Monthly Executive, Deficiency Log,
> raw data export — all stamped with Sovereign 144 verification (4-agent
> consensus, sha256 receipts, Math-layer audit chain). Click Generate on the
> MARSSIM Status Report to download a PDF tied back to today's actual
> measurements."

---

## Photo Upload — `/projects/1/photos?demo=1`  (2 min)

> "Photo library starts pre-populated with six characteristic Elk Creek shots —
> containment dome, primary loop, spent fuel pool, smear sample, RVI segmentation,
> ISFSI pad. Each one carries an AI consensus tag: category, measurement count,
> confidence score."

**Live demo step — drag any image (or hit Upload Batch and pick one):**

1. The platform requests a presigned upload URL.
2. The file uploads to object storage.
3. The metadata is registered, and a 4-agent consensus analysis runs against the
   image — category (radiological / piping / structural / electrical), measurement
   count, agent agreement level, key findings.
4. The new photo appears in the library, tagged "complete" with its AI summary.

Filename keywords drive analysis: "smear" or "scan" → radiological with NUREG
cross-reference, "pipe" or "weld" → piping with schedule + OD detection, etc.

## Document Intelligence — `/documents?demo=1`  (3 min)

> "Drop any PDF, DOCX, XLSX, or P6 XER. The 4-agent pipeline parses it, extracts
> key findings, classifies the document, and adds it to the persistent Knowledge
> Bank that auto-fills new projects."

**Live demo step — drag a PDF named anything containing "license", "DCGL",
"ALARA", "risk", or "survey":**

1. File is base64-encoded and POSTed to `/api/documents/parse-universal`.
2. The platform returns a `documentCategory`, summary, key findings (e.g. DCGL
   values, dose criteria, license terms), and a SHA-256 sovereign144 hash.
3. The document appears in the **Raw Upload Report** below the drop zone with
   parsed-by, file type, page count, and findings count.
4. Pre-seeded history: Master Schedule (XER), License Termination Plan, DCGL
   Derivation Report, ALARA Q1, Risk Register.

XER files (Primavera P6) take a different branch — they return the master
schedule snapshot with totalActivities / criticalActivities / healthScore.

---

## Closing

> "Everything you just saw — the projects, the smear results, the EVM
> snapshots, the photo analysis, the document parsing — that's all live data,
> generated by the same APIs your team would feed in production. The demo is
> just a toggle. Plug your own documents into Site Intelligence and the platform
> fills itself out."

## What's NOT in the demo (yet)

- Live regulatory chat (RegAssist returns one canned answer)
- BIM / 3D model viewer
- Multi-tenant account switching
