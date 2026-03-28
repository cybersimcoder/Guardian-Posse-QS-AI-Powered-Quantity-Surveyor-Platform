# Guardian Posse QS — AI-Powered Quantity Surveyor Platform

## Overview

Full-stack web application for AI-powered construction quantity surveying AND MARSSIM radiation survey management. Uses multi-model vision AI with agent consensus to count, measure, and verify installed quantities on construction sites. Supports object-backed photo storage, panorama stitching, and EPA/NRC/DOE/DOD regulatory compliance surveys.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **Frontend**: React + Vite (artifacts/guardian-qs)
- **API framework**: Express 5 (artifacts/api-server)
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **UI Libraries**: Recharts, Framer Motion, React Dropzone, date-fns
- **Storage**: Replit Object Storage (GCS-backed) via `@google-cloud/storage`
- **Image processing**: Sharp (panorama stitching)
- **File upload**: Uppy v5 (presigned URL flow to GCS)

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── guardian-qs/        # React + Vite frontend (port 21380, previewPath: /)
│   └── api-server/         # Express API server (port 8080, previewPath: /api)
├── lib/
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   ├── db/                 # Drizzle ORM schema + DB connection
│   └── object-storage-web/ # Uppy-based upload client library
├── scripts/                # Utility scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Application Features

### Core Concept: Agent Consensus — Four Real Model Families
4 AI agents independently analyze construction photos and reach statistical consensus. Each uses a genuinely different model provider:
- **SecuritySentinel** — xAI Grok Vision (`grok-2-vision-1212`) / GPT-4o fallback — chain-of-custody, tamper detection
- **AiOracle** — OpenAI GPT-4o Vision — object identification, quantity extraction
- **DataWizard** — Google Gemini 2.5 Flash Vision (`AI_INTEGRATIONS_GEMINI_*`) — statistical inference, BOQ correlation
- **ComplianceChief** — Anthropic Claude Sonnet Vision (`AI_INTEGRATIONS_ANTHROPIC_*`) — MARSSIM/NRC compliance, precise counting

Vision pipeline: `analyzeImageWithTriad()` in `artifacts/api-server/src/lib/visionAnalysis.ts`
- Fetches images as base64 for Gemini (inlineData) and Claude (base64 source block)
- All four agents fire in parallel; offline agents excluded from consensus
- Consensus: Mean, Median, StdDev → UNANIMOUS/STRONG/MODERATE/DISPUTED → Sovereign 144 hash

### Guardian Posse Relay Protocol
`artifacts/api-server/src/lib/guardianPosseRelay.ts`
- Registers kojie.works with `gpcybersecurity.com` on startup (POST `/local-agent/api/relay/register`)
- 30-second heartbeat: POST `/local-agent/api/relay/checkin` picks up dispatched tasks
- Submits results back: POST `/local-agent/api/relay/result`
- When `CROSS_PLATFORM_SSO_SECRET` is unset, runs in local-only mode (relay stays active for local tasks)
- Relay status API: GET `/api/relay/status` — used by Settings page

### Natural Language Vision Question Interface
`artifacts/api-server/src/routes/vision-question.ts`
- POST `/api/qs/ask` — accepts plain-English question + photo URL(s)
- GPT-4o parses intent: target_item, category, location, time_range
- Runs 4-agent vision consensus on each photo
- Aggregates across multiple photos, returns consensus value + agreement + Sovereign 144 hash
- GET `/api/qs/suggested-questions` — returns 10 construction QS example questions
- Inbound relay callbacks: POST `/api/qs/agent-result`, POST `/api/qs/reanalyze`

### Photo Upload & Storage (Object Storage)
- Presigned URL flow: client → POST /api/storage/uploads/request-url → PUT to GCS → register in DB
- Supports Standard photos, Full 360° panoramas, and Panorama segments
- Auto-stitch: upload multiple overlapping segments → server stitches using Sharp
- Equirectangular stitching with 16.7% overlap compensation (60° segments with 10° overlap)
- Stitch jobs tracked in `stitch_jobs` DB table with async polling
- Photos stored in `qs_photos` with `objectPath` (GCS), `photoCategory`, `parentPanoId`, `segmentIndex`
- Served at `/api/storage/objects/{objectPath}`

### MARSSIM Radiation Survey Module
Complete implementation of the Multi-Agency Radiation Survey and Site Investigation Manual (MARSSIM):

**Survey Types**: Scoping, Characterization, Final Status Survey (FSS)

**Regulatory Frameworks**:
- EPA MARSSIM / NIRMA (NUREG/CR-5849; EPA 402-R-20-001)
- NRC 10 CFR Part 20 Subpart E (license termination, 25 mrem/yr limit)
- DOE-STD-1098-2008 / DOE Order 458.1 (100 mrem/yr, RESRAD code)
- DoD ARAR/CERCLA (10⁻⁴ to 10⁻⁶ excess cancer risk)

**Site Classification**:
- Class 1: Highest contamination potential — 7+ samples (structure), 10+ (land), 100% scan
- Class 2: Low potential — 5+ samples (structure), 7+ (land), 25% scan
- Class 3: Negligible potential — 4 samples, judgmental scan

**Statistical Testing**:
- Wilcoxon Rank Sum (WRS) test for survey unit pass/fail
- Elevated Measurement Comparison (EMC) for hot spot detection
- DCGL_W (whole unit) and DCGL_EMC (individual measurement) limits
- Binomial sign test when no reference area available

**AI Assistance**:
- Context-aware AI guidance on all MARSSIM modals (new survey, unit classification, measurements, statistical testing)
- Quick question presets per context
- Suggested values auto-fill (e.g., α=0.05, β=0.10 defaults)
- Regulatory reference citation on every response
- Connected to POST /api/marssim/ai-assist (built-in knowledge base, no external API needed)

**Site-Specific Isotopes (Smith-East Lab — Kansas)**:
- C-14 (Carbon-14): β⁻ 156 keV, T½=5,730 yr · DCGL_W = 5,000 dpm/100cm² · Instrument: Ludlum 44-9 pancake GM + LSC
- H-3 (Tritium): β⁻ 18.6 keV, T½=12.32 yr · DCGL_W = facility-specific 10,000–20,000 dpm/100cm² · LSC ONLY (cannot be scanned)
- Co-contamination in 2013 Cell, Rm 3017, Rm 2007 (Smith-East Lab); Class 1 for all three rooms
- H-3 is volatile (HTO) — smear wipes stored refrigerated; bioassay (urinalysis) for exposed workers
- DCGL_EMC = 3× DCGL_W for both isotopes

**Report Download Modal**:
- Historical Survey Reports: download any report from the overview tab (opens modal with preview + Sovereign 144 hash)
- Survey Plan Export PDF: "Export PDF" button in the survey plan tab triggers the same modal
- Modal shows: report metadata, section-by-section contents preview, SHA-256 Sovereign 144 integrity seal
- Simulated PDF generation with 2.2s loading animation → "PDF Ready — Simulated"

**Regulations Reference Panel**:
- 4 regulatory frameworks with full details
- 3 release scenarios with surface/soil limits and institutional controls
- Full DCGL table (Cs-137, Co-60, Ra-226, Th-230, U-238, Pu-239, Sr-90, H-3, C-14)
- Instrument type guide (GM, NaI, alpha probe, HPGe, RIID, pancake frisker)

### Pages
1. **Projects Dashboard** (`/`) — All construction projects
2. **Project Detail** (`/projects/:id`) — Overview with stats
3. **Photo Library** (`/projects/:id/photos`) — Real GCS upload, panorama stitching, AI guide
4. **Ask a Question** (`/projects/:id/ask`) — Natural language AI agent analysis
5. **Measurement Dashboard** (`/projects/:id/measurements`) — BOQ tracking
6. **Progress Claims** (`/projects/:id/claims`) — Payment claims
7. **MARSSIM Surveys** (`/projects/:id/marssim`) — Full radiation survey management
8. **Project Timeline** (`/projects/:id/timeline`) — Gantt/swimlane timeline pulling from progress claims, MARSSIM surveys, survey units, NCR events, and photo sessions (all from existing DB data, no new tables required)
9. **Project Calendar** (`/calendar`) — Monthly grid calendar; auto-populates from all existing DB dates (claims, NCR events, photo sessions, surveys); "Extract from Docs" button reads the Document Intelligence knowledge bank and saves structured date events to DB; manual event creation with type/project tagging; click-to-detail panel; stored events deletable
10. **Reports** (`/reports`) — System reports
11. **Settings** (`/settings`) — Configuration

### Database Tables
- `qs_projects` — Construction projects
- `qs_photo_sets` — Photo sets (Multivista format)
- `qs_photos` — Photos with objectPath (GCS), photoCategory, panorama fields
- `qs_measurements` — AI measurements with consensus
- `qs_questions` — NL questions with agent breakdown
- `qs_boq_items` — Bill of Quantities
- `qs_progress_claims` — Progress payment claims
- `qs_analysis_jobs` — Vision analysis job tracking
- `marssim_surveys` — MARSSIM survey metadata with DCGL limits
- `marssim_survey_units` — Survey units with class, area, sample counts
- `marssim_radiation_measurements` — Individual radiation readings
- `stitch_jobs` — Panorama stitching async jobs

### In-Browser ML Analytics (guardian-qs)

Five complementary models run entirely in the browser via TF.js — no server round-trip:

| Model | File | Min readings | Description |
|---|---|---|---|
| Rate of Change | `analyticsEngine.ts` | 3 | Rolling window % delta — detects sudden contamination events |
| Ulcer Index | `analyticsEngine.ts` | 5 | Downside deviation from DCGL_W — measures sustained stress |
| DCA-BiLSTM | `dcaBiLSTM.ts` | 10 | Dual CNN (k=3+k=7) + BiLSTM + Attention autoencoder |
| Bagging ×5 | `dcaBiLSTM.ts` | 12 | 5 bootstrap DCA-BiLSTM ensembles; outputs mean ± CI |
| CLAM | `clamModel.ts` | 5 | Lighter single CNN + LSTM + Attention for sparse-data units |
| Random Forest | `analyticsEngine.ts` | 1 | 50-tree CART; knowledge-seeded 1,200 synthetic profiles (MARSSIM/NRC); predicts FSS pass/fail |

Widget entry-point: `src/components/TemporalAnalysisWidget.tsx` — 3 tabs:
- **Formula Signals** — RoC + Ulcer Index (instant, no training)
- **Neural Models** — run DCA-BiLSTM / Bagging / CLAM per unit
- **FSS Risk** — Random Forest FSS failure probability for all units

Mounted full-width on `Measurement Dashboard` page via lazy import.

### ALARA Worker Dose Tracking

Full dose tracking module per NRC 10 CFR 20.1201:

- **DB table**: `alara_dose_records` — worker dose events (doseRate, timeInArea, ppeFactor, effectiveDose)
- **API routes**: `POST /api/projects/:id/dose-records`, `GET /api/projects/:id/dose-records`, `GET /api/projects/:id/dose-summary`, `DELETE /api/dose-records/:id`
- **Frontend page**: `/projects/:id/alara` — per-worker dose status, annual limit progress bars, collective dose, bar chart of dose events by activity type
- **Annual limit**: 5,000 mrem/year · Warning threshold: 500 mrem cumulative
- **ALARA statuses**: ok | warning | critical (mapped to teal / yellow / orange)

### NCR Auto-Trigger on DCGL Breach

Non-Conformance Report events auto-created server-side whenever a radiation measurement exceeds DCGL_W or DCGL_EMC:

- **DB table**: `marssim_ncr_events` — breach type, measured value, limit, exceedance factor, status lifecycle
- **API routes**: `GET /api/projects/:id/ncr-events`, `PATCH /api/ncr-events/:id` (acknowledge / resolve / waive)
- **Frontend component**: `NCRAlertPanel.tsx` — live polling (30 s), one-click acknowledge/resolve workflow; embedded in MARSSIM Overview tab
- **NCR lifecycle**: open → acknowledged → resolved | waived
- **Server behaviour**: NCR creation failure is non-fatal (does not fail the measurement save)

### Sample Count Live Validation

`SampleCountValidator.tsx` — live validation component embedded in MARSSIM Overview tab:
- Fetches live survey units from API, checks each against NUREG-1575 minimum sample counts
- Class 1: min 7 (WRS test), Class 2: min 5 (Sign test), Class 3: min 4 (Sign test)
- Per-unit progress bars; shows exact shortfall count and relevant regulation reference

### Knowledge Graph (`/knowledge-graph`)

D3 force-directed interactive network showing every nuclear project data domain and how they connect.

- **12 domain nodes**: Project Hub, XER Schedule, Survey Units, Measurements, NCR Events, ALARA Workers, BOQ/Claims, Vendors/Supply, Documents, Buildings, Isotopes/DCGL, Regulatory
- **21 typed edges**: solid (direct dependency) and dashed (indirect/derived) with relationship labels
- **Physics simulation**: D3 forceSimulation with forceManyBody, forceLink, forceCenter, forceCollide; draggable nodes, zoom/pan
- **Live API data badges**: real measurement counts, NCR status, collective dose, worker count per node
- **Click-to-inspect detail panel**: slides in from the right with recharts visualizations — RadarChart (hub), AreaChart (measurements), PieChart (NCR/BOQ), BarChart (ALARA, Isotopes, XER, Survey Units)
- **Connection map**: each detail panel shows all neighbouring domains with relationship direction labels
- **Navigation CTA**: each detail panel has a direct link to the corresponding platform page

### Branding (Guardian Posse)
- Primary: Teal (#00ffc8), Cyan (#00e4ff), Gold (#d4a843)
- MARSSIM accent: Safety Orange (#FF6B00)
- Background: Dark (#0a0f1c)
- Fonts: Space Mono (measurements), Inter (body)

## API Routes

All routes under `/api/`:

**Projects**: GET/POST /projects, GET /projects/:id, GET /projects/:id/stats

**Photo Sets**: GET/POST /projects/:projectId/photosets

**Photos**: GET /projects/:projectId/photos, POST /photos/upload-metadata, POST /photos/:id/stitch, GET /stitch/:jobId

**Questions**: GET/POST /projects/:projectId/questions, GET /questions/:id

**Analysis**: POST /photos/:id/analyze, GET /analysis/:jobId

**BOQ**: GET/POST /projects/:projectId/boq

**Claims**: GET/POST /projects/:projectId/claims

**Storage** (Object Storage):
- POST /storage/uploads/request-url — Get presigned GCS upload URL
- GET /storage/objects/{objectPath} — Serve uploaded files
- GET /storage/public-objects/{filePath} — Serve public assets

**MARSSIM**:
- GET/POST /projects/:projectId/marssim/surveys
- GET /marssim/surveys/:id
- GET/POST /marssim/surveys/:id/units
- GET/POST /marssim/units/:unitId/measurements
- POST /marssim/units/:unitId/statistical-test — Run WRS test AND Sign Test
- GET /marssim/regulations — Full regulatory reference data
- POST /marssim/ai-assist — AI guidance with regulatory citations

## Regulatory Compliance Features (KUMC Smith-East Lab Decommissioning)

**Isotopes**: C-14 (DCGL_W = 5,000 dpm/100cm²) and H-3 (DCGL_W = 15,000 dpm/100cm²) ONLY
**Building**: 32,600 sqft · 4 levels · 1 building · KUMC · 3901 Rainbow Blvd, Kansas City, KS
**Client**: KUMC · Consultant: Robert Collins / Collins Federal Services
**Kansas Agreement State**: KDHE administers under K.S.A. 48-1601 / K.A.R. 28-35

**Public tools (kojie-tools)**:
- DCGL Calculator: pass/fail vs. DCGL_W + residual dose projection (mrem/yr via NUREG-1757 residential DCF)
- WRS Test Calculator: Class 1 survey unit clearance per MARSSIM NUREG-1575 Ch. 9
- Sign Test Calculator: Class 2 & 3 survey unit clearance per MARSSIM NUREG-1575 Ch. 9 (EMC alerts auto-detected)
- Waste Classification Calculator (/waste-classification): 10 CFR 61.55 summing-fractions rule, 13-nuclide DB, KUMC C-14/H-3 presets, μCi/g unit conversion with material density, bar chart of fraction-of-limits, disposal cost estimator by class ($40–$50,000/ft³)
- Decay-in-Storage Calculator (/decay-storage): A(t) = A₀·2^(-t/t½), 7 nuclides, time-to-class outputs, decay curve chart, milestone table, disposal cost savings estimator
- Smear-to-Concentration Converter (/smear-converter): dpm/100cm² → Ci/m³/μCi/g/Bq/m³, smear efficiency + depth + density correction, single-nuclide waste class assessment, copy button + link to waste classifier
- Waste Volume Estimator (/volume-estimator): room-by-room builder with surface checkboxes, decon depth + material type per surface, ancillary streams (DAW, labware, HEPA), container count (55-gal drum/super sack/B-25 box), disposal cost by class
- Shielding Calculator (/shielding-calculator): HVL method, 10 gamma emitters (Co-60, Cs-137, Mn-54, Fe-59, Zn-65, Na-22, I-131, Ra-226, Ba-133, Eu-152), 4 materials (Pb/concrete/Fe/water), "find thickness" + "find dose" modes, dose-vs-distance table, HVL reference table, validated Γ data from NCRP-49
- ALARA Estimator (/alara-calculator): multi-location dose accumulation, 3 person types (10 CFR 20.1201/1301/1208), ALARA investigation (500 mrem/yr) and action (2000 mrem/yr) levels, quarterly projections, days-to-limit countdown, pie/bar charts, KUMC D&D worker scenario preset
- Scan Grid Planner (/scan-planner): MARSSIM Class 1/2/3 coverage fractions, instrument library (GM pancake, large-area GP probe, FIDLER, NaI), SVG floor plan with scan lines + grid coordinates, survey time estimation, KUMC room presets
- Hot Spot Evaluator (/hotspot-evaluator): DCGL_W + DCGL_EMC entry, bulk paste measurements, area-weighted averaging (MARSSIM §8.5), 4-state verdict (CLEAR/HOTSPOT_OK/REMEDIATE_HOTSPOT/FAIL_EMC/FAIL_AVG), bar chart with reference lines, remediation DF table, KUMC H-3/C-14 presets
- Nav: "Free Tools" dropdown (12 calculators), Blog, MARSSIM Software as top-level items
- 25 SEO blog posts; MARSSIM landing page

**Guardian Posse QS platform**:
- MARSSIM module: auto-classify Class 1/2/3, scan entry, smear/LSC entry, hot zone tracking, DCGL_EMC exceedances
- Regulation Map tab: 24-item regulatory compliance matrix (10 CFR 20, 10 CFR 30, NUREG-1757, MARSSIM, Kansas KDHE)
  with live compliance status: per-class sample counts vs. minimums, EMC alert count, statistical test selector
- Legal & Compliance page: Privacy, Terms, Acceptable Use, DPA, Regulatory Compliance tabs
  Regulatory Compliance tab: 24-item matrix with covered/partial/gap traffic-light status + filtering
- WorldSocial Community Hub: live feed via WORLDSOCIAL_API_KEY
- PaywallGate: T&C acceptance required before account creation
- Admin bypass: racollins@gmail.com, kojie@kojie.works, cpweaeo@gmail.com

## Security & Auth Pattern

**Ownership model**: Every project row has an `ownerEmail` column. Regular users only see their own projects; admins (the 3 listed above) see all.

**API auth**: Protected routes require `X-User-Email` header. Returns 401 `{ error: "auth_required" }` when missing.

**Frontend rule**: ALL `fetch()` calls to ownership-protected endpoints MUST include `{ headers: apiHeaders() }` from `@/lib/api`. The `apiHeaders()` function reads `localStorage.getItem("kojie_user_email")` and injects it as `X-User-Email`.

**Protected routes** (require `X-User-Email`):
- `GET /api/projects` — list (filtered by owner)
- `POST /api/projects` — create (stamped with ownerEmail)
- `GET /api/projects/:id` — single project (ownership check)
- `PUT /api/projects/:id` — update (ownership check)
- `DELETE /api/projects/:id` — delete (ownership check)
- `GET /api/projects/:id/timeline` — timeline (ownership check)

**Audit logging**: Every API request is logged to `qs_audit_logs` table via `security.ts` middleware. Admin endpoints: `GET /api/admin/audit` and `GET /api/admin/audit/security`.

**Pages fixed for auth headers**: `dashboard.tsx`, `timeline.tsx`, `calendar.tsx`, `project/index.tsx`, `project/claims.tsx` — all import `apiHeaders` from `@/lib/api`.

## TypeScript & Composite Projects

- Typecheck from root: `pnpm run typecheck`
- Codegen: `pnpm --filter @workspace/api-spec run codegen`
- DB push: `pnpm --filter @workspace/db run push`

## Environment Variables

- `DATABASE_URL` — PostgreSQL connection string
- `DEFAULT_OBJECT_STORAGE_BUCKET_ID` — GCS bucket ID (set by setupObjectStorage())
- `PUBLIC_OBJECT_SEARCH_PATHS` — Public asset search paths
- `PRIVATE_OBJECT_DIR` — Private object directory prefix

## Demo Data

Seeded project "Project Liano (10001 Lima Road)" with:
- 11 photo sets (Building 1 & 2, Multivista format)
- 12 BOQ items across electrical/mechanical/structural/finishes trades
- 6 measurements with 4-agent consensus data
- 4 sample questions
- 2 demo MARSSIM surveys (FSS + characterization) with 6 and 12 survey units
