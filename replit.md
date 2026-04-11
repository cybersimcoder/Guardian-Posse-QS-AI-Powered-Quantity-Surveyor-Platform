# Guardian Posse / Kojie.works / AutoSpec — Multi-Product Platform

## Recent Additions (April 2026 — AI Security Hardening — Option D Complete)

**Option D: Security Hardening + Audit Trail — COMPLETED:**
- `artifacts/api-server/src/lib/promptSanitizer.ts` — Prompt injection defense library
  - 20+ injection pattern detectors (role override, system prompt injection, jailbreaks, delimiters, data exfil, SSRF, path traversal, code execution, encoding tricks, confusable Unicode)
  - Exports: `sanitizeForPrompt(raw, maxLen?)`, `detectInjection(text)`, `sanitizeAiInput(value, fieldName, maxLen?)`, `sanitizeObject(obj, aiFields, maxLen?)`, `PromptInjectionError`
- `document-assist.ts` hardened:
  - All 4 user-controlled inputs (`documentType`, `sectionId`, `fieldLabel`, `currentContent`) run through `sanitizeAiInput()` before touching any AI prompt
  - `PromptInjectionError` caught → returns HTTP 400 + fires `security_prompt_injection` audit log to DB (non-blocking)
  - Successful AI drafts fire `ai_document_draft` audit log entry (documentType, sectionId, fieldLabel, confidence, dataUsedCount, projectId)
  - All prompt string interpolations use sanitized variables exclusively (`safeDocType`, `safeSectionId`, `safeFieldLabel`, `safeCurrentContent`)
- `compliance-review.ts` hardened:
  - `documentType` + `documentContent` (up to 12 KB) sanitized before any AI call
  - `PromptInjectionError` caught → HTTP 400, blocked attempt logged to console with route/field/attackType
  - All prompt string interpolations use sanitized variables (`safeDocType`, `safeContent`)
- AI rate limiter (in `app.ts`) already extended to cover both `/api/document-assist` and `/api/compliance-review`

**Option A: AI Document Co-Pilot — COMPLETED:**
- `/api/document-assist` endpoint — per-section NRC regulatory guidance for PSDAR, LTP, HSA, Survey Plan, RP Annual Report, DWP
- `AIAssistButton.tsx` — "AI Draft" button wired into ~25+ narrative textareas across psdar-builder, ltp-builder, hsa, survey-plan, rp-annual-report
- `response_format: { type: "json_object" }`, confidence level, dataUsed / missingData, Accept/Discard/Regenerate flow

**Option B: Cross-Document Data Flows — COMPLETED:**
- `useProjectHub.ts` hook + `HubAutoFill.tsx` banner component wired into all 7 document builders
- `siteBriefTable` extended with 17 new fields (DCE, trust fund, survey program details, etc.)

## Recent Additions (April 2026 — NRC D&D Workflow Automation Session — Phase 2)

**Guardian Posse QS — 6 New NRC D&D Document Builders (Phase 2):**
- `ltp-builder.tsx` → `/ltp-builder` (global) — License Termination Plan builder (10 CFR 50.82(a)(9), 10 required sections). 10-section accordion form covering facility description, HSA, survey program, DCGLs, remediation, FSS plan, compliance demonstration, schedule, qualifications, public participation. Completeness progress bar. Print mode.
- `funding-plan.tsx` → `/funding-plan` (global) — Decommissioning Funding Plan Status Report (10 CFR 50.75(f)(1)). 7-section form: facility info, trust fund status, DCE, minimum NRC financial assurance amount (10 CFR 50.75(c)(1)), projection, shortfall dashboard (red/green), certification signature. Live surplus/shortfall calculation.
- `lt-checklist.tsx` → `/lt-checklist` (global) — License Termination Readiness Checklist. 40 NRC SRP criteria mapped to 10 CFR 20.1401–20.1403, NUREG-1757 Vol. 2 Rev. 1, 8 categories. Yes/In Progress/No/N/A status per item. Overall readiness percentage. Document reference + notes fields per criterion.
- `project/survey-plan.tsx` → `/projects/:id/survey-plan` — MARSSIM Survey Plan & DQO Summary. 7-step EPA QA/G-4 DQO process, survey unit register with auto-calculated grid spacing, scan coverage, statistical parameters. All 9 MARSSIM sections. Print-ready.
- `project/dwp.tsx` → `/projects/:id/dwp` — Decommissioning Work Plan. 11 sections covering scope, radiological conditions, prerequisites, hold points (QA sign-off), ALARA review, waste streams, radiation controls, completion criteria. Checkbox prerequisites. Print-ready with warning block.
- `project/survey-units.tsx` → `/projects/:id/survey-units` — Survey Unit Classification Report (MARSSIM §5.4). Class 1/2/3 visual register with color-coded cards, HSA-derived classification basis, DCGL_EW, auto-populated MARSSIM measurement requirements, status tracking (open/in-progress/pass/fail/remediated). Summary statistics.

**Guardian Posse QS — Earlier NRC Project Pages:**
- `fssr.tsx` → `/projects/:id/fssr` — Final Status Survey Report (NUREG-1757 Vol. 2). Assembles all MARSSIM survey data, units, measurements, NCRs, field scans, smears into a print-ready FSSR. Includes Section 1-7 structure, cover page, signature blocks, statistical test summary, and field data appendices. Printable via `window.print()`.
- `rwp.tsx` → `/projects/:id/rwp` — Radiation Work Permit management (10 CFR 20.1101 ALARA). Full CRUD with issue/close workflow. Per-permit print function generates a standalone permit document. DB-backed via `marssim_rwp_permits` table. API route: `artifacts/api-server/src/routes/rwp.ts`.
- `psdar-builder.tsx` → `/psdar-builder` (global) — Post-Shutdown Decommissioning Activities Report builder (10 CFR 50.82(a)(4)). 6-section form covering facility info, D&D activities, schedule, cost estimate, environmental impact, and certification. Print-mode generates a formal PSDAR document.

**Kojie-Tools — New NRC Calculators:**
- `GroundwaterDoseModel.tsx` → `/groundwater-dose-model` — Groundwater ingestion pathway dose calculator. RESRAD methodology: soil pore water (Kd sorption), retardation factor, travel time, DAF, well concentration, annual dose. 12-isotope library (H-3 through Am-241). DCGL back-calculation. References: NUREG-1757 Vol. 2 App. F, ICRP-72, EPA FGR-13.
- `DecomCostEstimate.tsx` → `/decom-cost-estimate` — Structured WBS cost estimator (10 CFR 50.75, NUREG/CR-6174). 8 WBS categories with NRC references, line-item entry, benchmark quick-start (NUREG/CR-6174 % splits for PWR/BWR/Research), escalation to future year, trust fund comparison, pie chart distribution.

**DB Changes:**
- `marssim_rwp_permits` table created in Postgres (also defined in `lib/db/src/schema/marssim.ts`)
- Index `marssim_rwp_permits_project_id_idx` added in `createIndexes.ts`
- API routes in `artifacts/api-server/src/routes/rwp.ts` mounted as protected in `routes/index.ts`

**Wiring:**
- Guardian QS `App.tsx`: new imports/routes for FSSRPage, RwpPage, PSDARBuilder
- Guardian QS `Sidebar.tsx`: "Radiation Work Permits" and "Final Status Survey Rpt" added to project nav; "PSDAR Builder" added to global nav
- Kojie-Tools `App.tsx`: routes for GroundwaterDoseModel, DecomCostEstimate
- Kojie-Tools `Nav.tsx`: both tools added to Nuclear D&D category
- Guardian QS Sidebar also shows new Kojie-tools links (Groundwater Dose Model, Decom Cost Estimate) in the Nuclear D&D calc category

## Overview

This is a multi-product platform comprising Guardian Posse QS (an AI-powered quantity surveying and MARSSIM radiation survey management system), AutoSpec (a brand-agnostic automation engineering calculator suite), and Kojie.works (a collection of free engineering tools).

Guardian Posse QS leverages multi-model vision AI with agent consensus to accurately count, measure, and verify installed quantities on construction sites. It also provides comprehensive tools for environmental and radiation survey management, ensuring compliance with EPA, NRC, DOE, and DOD regulations. Key capabilities include object-backed photo storage, panorama stitching, and advanced AI-driven analysis. The business vision is to revolutionize construction quantity surveying and radiation survey management through advanced AI and robust data handling.

AutoSpec offers a suite of engineering calculators (VFD/Drive Sizer, Motor & Load Calculator, Moment of Inertia/Servo Sizing, Braking Resistor Sizer) with integrated brand-agnostic gear recommendations, targeting industrial automation distributors and engineers.

Kojie.works provides **189+ free tools across 18 engineering domains** (count dynamically computed via `CATEGORY_META` in Home.tsx). Includes live API integrations (IAEA NuDat, USGS Seismic, NIST WebBook, USDA SSURGO, EIA Electricity Rates, NOAA Atlas 14). Global RouteTracker component auto-tracks all calculator pages. API /calc-events hardened with IP rate limiting and input validation.

**Priority 2 tools added (5 new, all wired to App/Home/Nav)**:
- `ColumnBuckling` — AISC 360-22 Euler/Engesser column buckling, Fcr, φcPn, KL/r — 20 W-shapes + custom
- `PanelScheduleBuilder` — Full branch-circuit panel schedule, per-phase kVA, demand, NEC 220 phase balance
- `HvacCoolingLoad` — ASHRAE simplified cooling load, CLF sensible/latent heat, equipment selection
- `PipeExpansionLoop` — Thermal expansion loop sizing (L-bend/U-loop), ASME B31.1, all pipe materials
- `WallFramingCalculator` — IRC 2021 stud spacing, header sizing, bearing capacity, plywood sheathing

**Priority 3 upgrades (existing tools significantly upgraded)**:
- `ArcFlashCalculator` — upgraded from IEEE 1584-2002 to IEEE 1584-2018: 5 electrode configs (VCB/VCBB/HCB/VOA/HOA), gap parameter, empirical Ia, Cf correction, Lee method comparison panel
- `PumpCalculator` — upgraded to 3-tab UI: BHP/Motor Sizing, System+Pump Curve (Recharts), Affinity Laws; Hazen-Williams system curve; pump curve intersection
- `SCurveGenerator` — upgraded: separate EV input (fixed EV=PV bug), Recharts PV/EV/AC LineChart, full 6-metric EVM output (SPI, CPI, EAC, ETC, SV, CV, TCPI)

**Priority 4 tools added (4 new, all wired to App/Home/Nav)**:
- `GroundingSystemDesign` — IEEE 80-2013: Sverak grid resistance, GPR, step/touch voltage limits (50 kg), Cs derating, conductor sizing from IEEE 80 Table 1, single rod resistance
- `MotorStartingAnalysis` — LRA from NEMA code letter (NEC 430.7(B)), voltage dip calculation, 7 starting methods (DOL/star-delta/AT65%/AT80%/soft-starter/VFD/wound-rotor), acceleration time (NEMA MG1)
- `FoundationSettlement` — Terzaghi primary consolidation (Cc, e₀, Cv) + elastic immediate settlement, 2:1 stress distribution, NC/OC clay, t50/t90 time rate, 9 soil presets
- `SteamPipeSizing` — ASME B31.1/B31.3: proper ASME steam table interpolation (26-point table), velocity limits by service type (6 types), Darcy-Weisbach ΔP for all NPS/schedules, Churchill friction factor

**Command Log — Notepad ↔ Calendar ↔ Agent Communication Hub (added April 2026)**:
- `command_log` table: id, projectId (optional), authorEmail, direction (outbound|inbound), entryType (note|task|agent-task|system-alert|webhook), content, status (draft|active|scheduled|completed|acknowledged), priority, scheduledFor, calendarEventId, agentResponse, agentRespondedAt, webhookSource, webhookSignatureOk, metadata
- API routes in `command-log.ts`: GET/POST `/command-log`, PATCH/DELETE `/command-log/:id`, POST `/command-log/:id/schedule` (creates qs_calendar_event), POST `/command-log/:id/ask-agent` (calls KOJIE via OpenAI), GET `/command-log/webhook-info`, POST `/webhooks/command` (HMAC-secured inbound webhook)
- Frontend page: `/command-log` — compose panel (type selector: Note/Task/Ask KOJIE, priority, Ctrl+Enter shortcut), stats row, tabbed feed (All/Tasks/KOJIE/Scheduled/Incoming), entry cards with inline agent responses, schedule-to-calendar modal, "Acknowledge/Done" status flow, delete
- Admin-only Webhook panel: displays endpoint URL + HMAC token derived from CROSS_PLATFORM_SSO_SECRET; accepts `X-Command-Token` or `X-Signature-256` auth; payload logged as direction=inbound
- Added to globalNav in Sidebar.tsx (orange highlight, after Project Calendar)
- Route path pattern: routes declared WITHOUT `/api` prefix since mounted at `app.use("/api", router)` in app.ts

**Guardian QS — Supply Chain Intelligence & Intelligence Notebook (added April 2026)**:
- `qs_vendor_contacts` table: vendor name, category, risk level (critical/high/medium/low), status, contact info, risk reasons, source document
- `qs_supply_todos` table: action items with priority, due date, regulatory gap field, optional calendar event link
- `qs_intel_notes` table: sanitized intelligence notes with type (observation/recommendation/risk/action/vendor-note/compliance/report), industry context, tags, pin/unpin
- API routes: `supply-chain.ts` (vendors CRUD + AI document parse), `intel-notes.ts` (notes CRUD, pin, metrics, AI report builder)
- Frontend pages: `supply-chain.tsx` (3 tabs: Vendors | Action Items | Gaps), `intel-notes.tsx` (metrics dashboard + note editor + report builder)
- Both pages added to Sidebar under project nav (orange highlight) and App.tsx routes

**Sheet Metal & HVAC** (18th domain, added April 2026, orange-400 color scheme):
- Duct Sizing — Equal Friction (`/hvac-duct-sizing`): Round diameter, velocity, rectangular equivalents from CFM and friction rate — ASHRAE Fundamentals. Standard duct sizes, SMACNA velocity guidelines.
- Sheet Metal Bend Allowance (`/hvac-bend-allowance`): BA/BD/flat pattern, K-factor by material/gauge (galvanized/SS/aluminum/copper/mild steel), gauge thickness tables, SMACNA. JSX text `"` uses `{'"'}` syntax.
- CFM & Air Changes per Hour (`/hvac-cfm-calculator`): ACH↔CFM, room type targets (ASHRAE 62.1/62.2/170), ASHRAE 62.2-2022 whole-house ventilation sizing.
- Duct Static Pressure Loss (`/hvac-duct-pressure-drop`): Friction loss + SMACNA fitting equivalent lengths, 8 fitting types, ACCA Manual D.
- Refrigerant Saturation Chart (`/hvac-refrigerant-saturation`): R-410A/R-22/R-32/R-134a/R-454B; superheat/subcooling calculator; EPA 608 reference.

**Paint & Primer Calculator** (`/carpenter-paint-calculator`, Carpentry domain, added April 2026):
- Wall/ceiling area from room measurements, deduct doors/windows, 13 products (Kilz Original/Premium/2/Max, Zinsser BIN, latex paints), coats, waste factor, gallon/quart container split.

**Cross-connection tools added April 2026** (8 tools, 147 → 155 total, Machine Shop × Carpentry × Pipefitters):
- `machinist-wood-lathe` — Wood Lathe Speed (Machine Shop × Carpentry): AAW RPM chart, safe max = 6000/D, wood type factors, faceplate vs between-centers, SFPM
- `machinist-router-wood` — CNC Router Feeds & Speeds (Machine Shop × Carpentry): chip load, IPM, plunge rate, DOC; MDF/plywood/hardwood/acrylic/foam; O-flute/compression/straight (Onsrud/Whiteside data)
- `machinist-pipe-threading` — Lathe NPT Pipe Threading (Machine Shop × Pipefitters): thread depth (0.8/TPI), pass schedule, taper 3/4"/ft, compound rest 29°, all 12 NPT sizes; ASME B1.20.1
- `machinist-thread-repair` — Thread Repair/Helicoil (Machine Shop × Pipefitters): STI tap drill, insert length 1D–3D, Helicoil vs TimeSert vs E-Z Lok; UNC/UNF/metric 26 sizes
- `carpenter-joist-boring` — Joist Notching & Boring (Carpentry × Pipefitters): IRC 2021 §R502.8 max hole = d/3, notch zones by span, pipe clearance check, zone map
- `carpenter-fastener-torque` — Structural Fastener Torque (Carpentry × Machine Shop): NDS 2018 lag withdrawal W=1800×G^(3/2)×D^(3/4), pre-drill by species G, structural bolt torque (AISC/RCSC A325/A490)
- `pipefitter-drain-roughin` — Drain Rough-In Dimensions (Pipefitters × Carpentry): toilet/lav/sink/tub/shower/washer/utility standard rough-in heights; IPC 2021 Table 906.1 trap arm limits
- `pipefitter-hanger-spacing` — Pipe Hanger Spacing (Pipefitters): IPC 2021 Table 308.5 by material; MSS SP-58 hanger types; structural attachment reference (wood/steel/concrete)

**Pipefitters & Plumbers** (17th domain, added April 2026, blue-400 color scheme):
- Rolling Offset Calculator (`/pipefitter-rolling-offset`): True offset = √(rise²+spread²), travel & run for 22½°/30°/45°/60° fittings — all-angle comparison table
- Pipe Slope/Grade Calculator (`/pipefitter-pipe-slope`): Slope in/ft, grade %, ratio, total drop — IPC 2021 §708.1 min-slope code check, Manning's half-full velocity (n=0.013)
- Fitting Makeup & Spool Length (`/pipefitter-fitting-makeup`): NPT thread engagement per ASME B1.20.1 for 14 sizes, C-to-F for 90°/45°/tee, multi-leg spool cut-length calculator
- Water Supply Pipe Sizing (`/pipefitter-pipe-sizing`): Hunter's method — fixture count → WSFUs → GPM → Hazen-Williams copper Type L sizing (velocity + hf limits)
- Pipe Offset Calculator (`/pipefitter-pipe-offset`): Standard (1-plane) and rolling (2-plane) offset, travel & run for any fitting angle, all-angle table

**Carpentry & Construction Math** (16th domain, added April 2026, yellow-400 color scheme):
- Stair Calculator (`/carpenter-stair-calculator`): Riser count, height, tread, stringer length, plumb/seat cut, IRC 2021 code check, Blondel's formula, step layout table
- Rafter Calculator (`/carpenter-rafter-calculator`): Common, hip, valley, jack rafter lengths via unit-length method, ridge deduction, plumb/seat cut angles
- Crown Molding Angles (`/carpenter-crown-molding`): Compound miter+bevel for any corner/spring angle — flat-on-table and nested methods; formula: M=atan(sin(S)/tan(H)), B=asin(cos(S)×sin(H))
- Board Feet Calculator (`/carpenter-board-feet`): BF per piece, total BF, waste factor, cost estimate, nominal-to-actual size chart
- Post Footing Calculator (`/carpenter-post-footing`): Tributary area, total load, required footing area, Sonotube size, frost depth, concrete bags

Machine Shop cross-connection tools (each bridges Machine Shop with another domain):
- ALARA Machining Risk Calculator (`/machinist-alara`): Machine Shop × Nuclear D&D — 9 radionuclides, 7 operations, 5 control levels, 10 CFR 20 DAC.
- G-Code Security Scanner (`/machinist-gcode-scanner`): Machine Shop × Cybersecurity — 17 integrity checks, file upload, work envelope, runs 100% in-browser.
- Spindle Power & VFD Sizing (`/machinist-spindle-power`): Machine Shop × AutoSpec — net cutting HP/kW from kc method, MRR, spindle torque, VFD output frequency, motor adequacy.
- Moto Engine Builder (`/machinist-engine-builder`): Machine Shop × Motorsport — 3 tabs: compression ratio (geometric from measured head cc/deck/gasket), 2-stroke port timing (exact geometric crank model), gearing/speed/chain calculator.

## Production Readiness Status (April 2026)

All four deployable packages are at 0 runtime-breaking TypeScript errors and all 5 workflows boot clean.

### API Server
- **IPv6 rate limiter**: `aiLimiter` uses `validate: { keyGeneratorIpFallback: false }` — startup `ERR_ERL_KEY_GEN_IPV6` warning eliminated.
- **Auth hardening**: All 10 `db-intelligence.ts` routes guard `getUserEmail()` null with a `401` early return. All sensitive mutation routes enforce `X-User-Email` header.
- **Route safety**: `recommend-calculators.ts` `projectId` correctly typed as `Number()`. Migration config cleaned of invalid `schema` property.
- **Remaining TS notes**: TS7030 "not all code paths return" in Express async handlers (non-crashing, Express pattern limitation). TS7016 for `mssql`/`pg` missing `@types` (runtime-safe, `tsx` ignores).

### Guardian QS
- **API_BASE consistency**: All 34 pages and components now call `getApiBase()` from `@/lib/api` — no more manual `BASE_URL.replace()` fragmentation.
- **Auth headers**: `X-User-Email` now sent on every authenticated fetch across all pages and components.
- **Mutation safety**: `updateCompliance`, `updateMut`, `deleteMut` in cybersecurity all check `.ok` and throw on server errors.
- **NCR alert**: Mutation now sends auth headers.
- **TypeScript**: 0 errors.

### Kojie Tools / AutoSpec
- 0 TypeScript errors.
- `useCalcParam` hook simplified; all 15 calculator call sites updated.
- `SaveToProject` dead-state branches eliminated.
- **Dark/Light theme system COMPLETE**: `src/hooks/useTheme.tsx` (ThemeProvider + useTheme context, localStorage key `kj_theme`, defaults dark); `.light` CSS variables in `index.css`; nav always forced dark via `.light nav { ... }` override; theme toggle in Nav (desktop icon + mobile drawer row) and Footer; ThemeProvider wraps App.tsx.
- **text-white → text-foreground sweep COMPLETE**: All semantic content text across all 189 calculator pages now uses `text-foreground` (adapts to dark/light mode). Only genuine hardcoded-dark-background elements retain `text-white` (DownloadGate modal `bg-[#0f1117]`, Nav always-dark, RegulationsLibrary `bg-gray-950`, `bg-primary` buttons). 0 TypeScript errors.

## User Preferences

I want iterative development and prompt feedback on major changes. I prefer to use simple language and concise explanations. Ask before making major changes. I want to be able to understand the overall architecture and how different components interact. I prefer a clear and organized codebase. I want all code to be well-documented.

## System Architecture

The application is built as a monorepo using `pnpm workspaces`. The frontend is a React application with Vite, and the API server uses Express. PostgreSQL with Drizzle ORM handles data persistence.

### UI/UX Decisions
- **Color Scheme**: Primary: Teal (#00ffc8), Cyan (#00e4ff), Gold (#d4a843). MARSSIM accent: Safety Orange (#FF6B00). Background: Dark (#0a0f1c).
- **Fonts**: Space Mono (measurements), Inter (body).
- **Core Pages**: Projects Dashboard, Project Detail, Photo Library, Ask a Question (AI vision analysis with 3-step workflow), MARSSIM Surveys, Project Timeline, Risk Register, Executive KPI Panel, Project Calendar, Knowledge Graph, Database Intelligence.
- **Pro Tools (per-project)**: Engineering Calc Audit Log (SaveToProject on 47 Kojie Tools pages feeds Guardian QS), Instrument Loop Datasheet Generator (`qs_loop_datasheets`), SCADA Tag Register (`qs_tag_register`), Control Loop Performance Log (`qs_loop_performance`), Motor & Drive Asset Register (`qs_motor_assets`), OEE Production Dashboard (`qs_oee_records`).
- **AutoSpec Theme**: Dark theme with blue accent and monospaced numerics.
- **Kojie.works Software Engineering & DevOps Tools Theme**: Cyan theme.

### Technical Implementations & Feature Specifications
- **AI Agent Consensus**: Four distinct AI agents (xAI Grok Vision, OpenAI GPT-4o Vision, Google Gemini 2.5 Flash Vision, Anthropic Claude Sonnet Vision) analyze construction photos in parallel to reach a statistical consensus (UNANIMOUS, STRONG, MODERATE, or DISPUTED) and generate a Sovereign 144 hash.
- **Natural Language Vision Interface**: Users can ask plain-English questions about photos, with GPT-4o parsing intent and the 4-agent consensus mechanism providing aggregated answers.
- **Photo Upload & Storage**: Uses presigned URLs to Google Cloud Storage (GCS). Supports standard photos, 360° panoramas, and panorama segments with auto-stitching via Sharp.
- **MARSSIM Radiation Survey Module**: Fully implements MARSSIM guidelines for survey types, regulatory frameworks, and site classification, including statistical testing and AI guidance with regulatory citations.
- **In-Browser ML Analytics**: Five TensorFlow.js models run client-side for real-time radiation measurement analytics, contamination detection, and FSS pass/fail prediction.
- **ALARA Worker Dose Tracking**: Implements NRC 10 CFR 20.1201 for tracking worker dose and ALARA statuses.
- **NCR Auto-Trigger**: Non-Conformance Reports are automatically generated server-side upon DCGL_W or DCGL_EMC breaches.
- **Sample Count Live Validation**: Validates survey units against NUREG-1575 minimum sample counts in real-time.
- **Security & Authentication**: Project data tied to `ownerEmail`, `X-User-Email` header for API auth, and all API requests logged to `qs_audit_logs`.
- **Database Intelligence**: Secure remote SQL connector supporting SQL Server, PostgreSQL, and MySQL with read-only enforcement, AES-256-GCM credential encryption, and saved queries.
- **AutoSpec Gear Recommendations**: Integrated into 6 calculators (vfd-sizer, starter-selector, harmonic-thd, panel-heat, power-factor, braking-resistor), using a brand-agnostic product database (`src/data/gear.ts`) with 24 products across 7 categories including dynamic braking resistors (Ohmite/Vishay budget, Cressall EV2 mid, Post Glover premium).
- **AutoSpec AI Engineering Review** (`POST /api/autospec-ai`): GPT-4o senior-engineer peer review of any completed AutoSpec calculator. Reviews inputs/outputs against NEMA, IEEE 519, IEC, NEC standards. Returns severity-coded findings (info/warning/critical) with relatedTool cross-links. Wired into 5 calculators: VFD Sizer, Motor Load, Moment of Inertia/Servo, Harmonic THD, Accel-Decel Time. Component: `artifacts/autospec/src/components/AutoSpecAIPanel.tsx`.
- **Kojie Tools Nuclear AI Interpreter** (`POST /api/nuclear-ai`): GPT-4o senior Health Physicist peer review of nuclear calculator results. Returns NRC regulatory interpretation — NUREG section citations, 10 CFR clauses, margin analysis, remediation guidance. Wired into DCGL Calculator, WRS/Sign Test Calculator, and Hotspot Evaluator. Component: `artifacts/kojie-tools/src/components/NuclearAIPanel.tsx`.
- **Blog Post Ask-Anything Widget** (`POST /api/blog-ask`): Floating teal chat widget on every Kojie Tools blog post. Readers ask questions grounded in the post content + nuclear D&D knowledge base. GPT-4o responds with engineering authority citing NUREG/CFR when applicable. Component: `artifacts/kojie-tools/src/components/BlogAskWidget.tsx`, wired into `BlogPost.tsx`.
- **Guardian QS Page Intelligence** (`POST /api/projects/:id/page-intelligence`): GPT-4o "Kojie AI Partner" panel on every engineering Pro Tools page (risk, loop-datasheets, tag-register, loop-performance, motor assets/asset-register, oee-dashboard, controls/EVM, cybersecurity). Reads actual DB data per page, returns greeting (first-person as Kojie), insights (alert/warn/info), suggestions, cross-page navigation links, and pre-filled Kojie Tools calculator shortcuts. Inline "Ask Kojie" follow-up input via `POST /api/projects/:id/quick-ask`. Component: `artifacts/guardian-qs/src/components/AIInsightPanel.tsx`.
- **Regulatory Intelligence Assistant** (`POST /api/reg-assist`): GPT-4o compliance advisor covering all regulations across the platform: 10 CFR 20/30/35/50, MARSSIM (NUREG-1575), NUREG-1757, Kansas K.A.R. 28-35, DOE-STD-1098-2008, NEC 430/450, IEEE 519, NEMA MG-1, ASCE 7-22, IPC-2221A, and ASHRAE. Accepts natural language questions or citation-specific queries. Returns JSON: `summary`, `citations` (with `platformCoverage: covered|partial|gap`), `relatedTools` (cross-linked to Kojie Tools/Guardian QS/AutoSpec), `guidance`, and `gaps`. UI: Guardian QS `/reg-assist` page with category-filtered quick-chips (14 regulation shortcuts) and session query history. Sidebar nav entry with Sparkles icon. Route: `artifacts/api-server/src/routes/reg-assist.ts`. Page: `artifacts/guardian-qs/src/pages/RegAssist.tsx`.
- **Guardian QS Recommend Calculators** (`POST /api/projects/:id/recommend-calculators`): GPT-4o analyses project BOQ, risks, measurements, and saved calc history to return 5-8 AI-curated Kojie Tools calculator recommendations with pre-filled URL params. Displayed as a card grid on the Project Detail index page (`project/index.tsx`).
- **Site Intelligence Brief — Per-Project Scoping**: `qs_site_brief` table has a nullable `project_id` FK column. `GET /api/site-brief?projectId=X` resolves project-specific brief → falls back to global. `POST /api/site-brief` upserts within the scoped context. UI (`site-intelligence.tsx`) has a project selector dropdown. All 5 report routes (`/reports/weekly|monthly|deficiency|marssim-status|raw`) accept `?projectId=X` and pass it through `getLiveContext()`, which also tries project-specific before global fallback.

### System Design Choices
- **Monorepo**: Facilitates shared code, consistent configuration, and simplified dependency management.
- **Orval Codegen**: Generates API clients and Zod schemas from OpenAPI specifications for type safety.
- **Drizzle ORM**: Provides a type-safe interface for database interactions.
- **Google Cloud Storage (GCS)**: Used for robust and scalable object storage.
- **Containerization**: Designed for Replit environment, implying containerization best practices.

## Authentication & Security Architecture

**JWT Session Token System (implemented April 2026)**:
- `SESSION_SECRET` env var (Replit Secret) used to sign 30-day JWT tokens
- `jsonwebtoken` package added to `api-server` dependencies
- **`security.ts`**: `generateToken(email, isAdmin)`, `verifyToken(token)`, `requireAuth` middleware, updated `getUserEmail()` that prefers verified JWT over raw header
- **`auth.ts`**: All successful auth paths return `{ ..., token }` — covers signup (admin + user), verify-otp (admin + user paths)
- **`routes/index.ts`**: 32 sensitive route modules gated behind `protectedRouter` (requires valid Bearer token); 23 routes remain public (auth, leads, stripe, health, etc.)
- **`lib/api.ts`**: `storeSession(email, token)`, `clearSession()`, `getStoredToken()`; `apiHeaders()` now emits `Authorization: Bearer <token>`
- **`PaywallGate.tsx`**: Stores token on auth success, clears on sign-out; on mount if email exists without token → force re-auth (transition guard)
- **All guardian-qs API call sites fixed** (~25 files): every fetch to a protected endpoint now passes `apiHeaders()` with the Bearer token

**Email normalization**: `stripeStorage.ts` — `norm(email)` helper applies `.toLowerCase().trim()` to all 4 DB methods.
**Admin protection**: `ADMIN_KEY` env var checked for all `/admin/*` routes (fail-closed if not set).
**Admin emails**: `racollins@gmail.com`, `kojie@kojie.works`, `cpweaeo@gmail.com` — always `trialActive: true`.

## Live External API Integrations (Kojie Tools)

All proxied via `/api-server/api/` routes with CORS handling. No API keys required.

| Route | Source | Data |
|---|---|---|
| `/api/nudat/nuclide?symbol=Co-60` | IAEA NuDat 3 / ENSDF | Half-life, decay modes, gamma emissions, Γ constant |
| `/api/seismic/hazard?address=…` | USGS Seismic Hazard Design Services | ASCE 7-22/16/10: Ss, S1, SDS, SD1, SDC, spectrum |
| `/api/nist/properties?fluid=water` | NIST Chemistry WebBook | Saturation/superheated tables for 11 fluids (IAPWS-IF97) |
| `/api/soils/profile?address=…` | USDA NRCS SSURGO | Soil series, horizon texture, Ksat, pH, AWC, bulk density |
| `/api/fred/indicators` | BLS Public API v2 + US Treasury Yield Curve + NY Fed | CPI (YoY%), PPI, 10-yr Treasury CMT rate, EFFR. Wired: LaborRateCalculator (live inflation banner), DataCenterTCO |
| `/api/epa/radnet?state=KS` | NCRP Report No. 160 + EPA RadNet monitoring averages | Ambient gamma background by state (µR/hr, mrem/yr). Wired: AlaraCalculator (baseline entry), AirSampleCalculator |
| `/api/epa/facility?zip=66160` | EPA ECHO (two-step QueryID + CSV download) | Facility list by zip/address/state: name, address, RCRA flag, TRI, NAICS/SIC. Wired: Guardian QS NewProjectModal (address EPA search button) |
| `/api/epa/facility?state=KS&name=…` | EPA ECHO facility name search | Same as above via facility name search |
| `/api/noaa/precipitation?address=…` | NOAA PFDS Atlas 14 | Precipitation frequency (inches) by duration + ARI (1-1000 yr) |
| `/api/eia/electricity-rate?state=TX` | EIA API (requires `EIA_API_KEY` env var) | Commercial/industrial electricity rate by state |

Geocoding uses Census Bureau Geocoder (no key required). EIA energy data requires free EIA API key (`EIA_API_KEY` env var).

## External Dependencies

- **Replit Object Storage**: GCS-backed for photo and asset storage via `@google-cloud/storage`.
- **AI Model Providers**:
    - xAI Grok Vision (`grok-2-vision-1212`)
    - OpenAI GPT-4o Vision
    - Google Gemini 2.5 Flash Vision (`AI_INTEGRATIONS_GEMINI_*`)
    - Anthropic Claude Sonnet Vision (`AI_INTEGRATIONS_ANTHROPIC_*`)
- **PostgreSQL**: Relational database.
- **Uppy v5**: Client-side file upload library.
- **Sharp**: Image processing library for panorama stitching.
- **Recharts**: Charting library.
- **Framer Motion**: Animation library.
- **React Dropzone**: File drop component.
- **date-fns**: Date utility library.
- **TensorFlow.js**: In-browser machine learning.