# Guardian Posse / Kojie.works / AutoSpec — Multi-Product Platform

## Overview

This is a multi-product platform comprising Guardian Posse QS (an AI-powered quantity surveying and MARSSIM radiation survey management system), AutoSpec (a brand-agnostic automation engineering calculator suite), and Kojie.works (a collection of free engineering tools).

Guardian Posse QS revolutionizes construction quantity surveying and radiation survey management through advanced AI and robust data handling. It leverages multi-model vision AI with agent consensus for verifying installed quantities and offers comprehensive tools for environmental and radiation survey management, ensuring compliance with EPA, NRC, DOE, and DOD regulations. Key capabilities include object-backed photo storage, panorama stitching, and AI-driven analysis. It also includes new NRC D&D Document Builders and an AI-powered document co-pilot for regulatory guidance. AI security hardening with prompt injection defenses and audit logging has been implemented.

AutoSpec offers a suite of engineering calculators with integrated brand-agnostic gear recommendations, targeting industrial automation distributors and engineers. It includes AI-powered engineering review for completed calculations. All PROCESS & SAFETY tools include a "Copy Citation" button (`CitationExport`) outputting IEEE/APA-format engineering citations. The `CitationExport` component accepts both legacy individual props (`toolName`/`standard`/`standardCode`) and new `data={}` objects with `standards[]` array. The `AutoSpecAIPanel` accepts both `calculator`+`inputs`+`outputs` (legacy) and a `context` string (new tools). The PROCESS & SAFETY section now has 14 tools:

**Existing:** SIL/PFD, PID Tuning, Control Valve Cv, LOPA, Alarm Rationalization, PSV Sizing, PSM Applicability, Hazardous Area Classification (IEC 60079-10-1 / NEC 500/505), SFF/HFT Architectural Constraints (IEC 61508-2)

**Regulation-gap tools added:**
- **API 521 Flare Load & Emergency Depressuring** (`/api521-flare`) — Fire case Q = 21,000×F×Aw^0.82, flare header Mach/ρv² limit check (Ma ≤ 0.5), 15-min emergency blowdown orifice area. Refs: API 521 §5.15/5.4/5.16, API 520 Pt I, ASME UG-125(c)(2).
- **ISA-106 Procedural Automation Assessment** (`/isa106-proc-auto`) — 6-criterion automation mode scoring (Manual/Supervised/Semi-Auto/Automatic), process state transition model validator (orphan/dead-end/self-loop checks + matrix view), ISA-18.2 exception handling matrix. Refs: ISA-106.00.01-2013, ISA-106 Pt 2, ISA-18.2, OSHA 1910.119.
- **IEC 60079-14 Ex Installation Verification** (`/iec60079-14-install`) — Ex marking EPL/zone/gas-group/T-class 4-check verification, cable gland selection by protection concept (Ex d/e/ia/p/n), 55-item §10.2 initial inspection checklist (CV/V/D/T levels). Refs: IEC 60079-14 Ed. 5, ATEX 2014/34/EU, IECEx.
- **EPA RMP / 40 CFR Part 68 Threshold Screening** (`/epa-rmp-screening`) — 29-substance §68.130 TQ inventory table, Program 1/2/3 6-question guided determination, worst-case release qty with passive mitigation credits, ERPG-2/IDLH toxic endpoint and VCE LFL reference. Refs: 40 CFR §68.115/68.130/68.25, EPA RMP Guidance 2017, OSHA PSM.

Kojie.works provides over 198 free tools across 18 engineering domains, including new additions in Sheet Metal & HVAC, Carpentry, Pipefitting, and cross-connection tools. The Data Center infrastructure suite now includes: BESS Sizing Calculator (LFP/NMC/NaS/VRFB/VRLA — usable MWh, nameplate, C-rate, container count, CapEx, 10-yr degradation), Direct Liquid Cooling Rack Calculator (H100/H200/GB200/MI300X/Gaudi3 — kW/rack, CDU sizing, GPM, manifold pipe, RDHX/cold plate/immersion), On-Site Power Generation Sizing (simple cycle GT, CCGT, diesel, NG recip, microgrid — MMBTU/hr, fuel cost, CO₂, LCOE), Water Consumption & Texas Water Rights Estimator (MGD → acre-feet/yr, TCEQ threshold, Taylor County GCD, WUE), and WBGT / Construction Heat Stress Calculator (ISO 7243, OSHA/ACGIH work-rest, Abilene TX monthly reference conditions). It features live API integrations with various scientific and government databases and a Nuclear AI Interpreter for health physicist peer review. A Command Log and Supply Chain Intelligence modules enhance project management and intelligence gathering.

**Regulation-gap tools added (Nuclear Licensing / Worker Safety):**
- **10 CFR 50.59 Change Screener** (`/cfr-5059-screener`) — 4-step wizard: change info → applicability screen → 8-criterion 50.59(c)(2) evaluation → LAR/NLAR/UNCERTAIN determination with printable record. Refs: 10 CFR 50.59, RG 1.187, NEI 96-07 Rev. 1, NUREG-1764.
- **NFPA 72 Detector Spacing** (`/nfpa72-detector-spacing`) — Multi-room spot heat/smoke detector coverage calculator applying NFPA 72 Table 17.6.3.5.1 ceiling-height CFs, slope correction (cos θ), beamed-ceiling pocket rule (2/3 spacing), temperature classification, and visual grid schematic. Refs: NFPA 72-2019 Ch. 17, 10 CFR 50 App. R, NUREG-0800 §9.5.1.
- **OSHA 1910.146 Confined Space Classifier** (`/confined-space-classifier`) — 4-step wizard: space info → PRCS/NPCS/Not-Confined classification (Appendix A flow) → atmospheric monitoring with O₂/LEL/CO/H₂S hazard-level assessment → 15-item entry permit checklist. Refs: 29 CFR 1910.146, ANSI Z117.1, 10 CFR 50.

## User Preferences

I want iterative development and prompt feedback on major changes. I prefer to use simple language and concise explanations. Ask before making major changes. I want to be able to understand the overall architecture and how different components interact. I prefer a clear and organized codebase. I want all code to be well-documented.

## System Architecture

The application is built as a monorepo using `pnpm workspaces`. The frontend is a React application with Vite, and the API server uses Express. PostgreSQL with Drizzle ORM handles data persistence. Orval Codegen generates API clients and Zod schemas for type safety. Google Cloud Storage (GCS) is used for object storage, and the application is designed for containerization within the Replit environment.

### UI/UX Decisions
- **Color Scheme**: Primary: Teal (#00ffc8), Cyan (#00e4ff), Gold (#d4a843). MARSSIM accent: Safety Orange (#FF6B00). Background: Dark (#0a0f1c). AutoSpec theme is dark with blue accents. Kojie.works Software Engineering & DevOps Tools theme is cyan. Sheet Metal & HVAC uses orange-400, Pipefitters & Plumbers uses blue-400, and Carpentry & Construction Math uses yellow-400.
- **Fonts**: Space Mono (measurements), Inter (body).
- **Core Pages**: Projects Dashboard, Project Detail, Photo Library, Ask a Question (AI vision analysis), MARSSIM Surveys, Project Timeline, Risk Register, Executive KPI Panel, Project Calendar, Knowledge Graph, Database Intelligence, Command Log, Supply Chain Intelligence, and Regulatory Intelligence Assistant.
- **Calendar System (fully fixed)**: Auth headers on GET/DELETE, timezone-safe date comparisons (noon UTC), month navigation resets selected date, `/upcoming` endpoint now includes NCRs and MARSSIM surveys, document extraction regex extended to match natural language dates ("March 15, 2026", "15 Mar 2026"), duplicate extraction prevention across runs, Add Event modal has end-date field and Type selector as separate row, Jump to Today button appears when navigating away from current month, Send Digest button fires POST `/calendar/notify-deadlines` which emails an HTML deadline digest via Gmail SMTP (uses GMAIL_EMAIL + GMAIL_APP_PASSWORD). Intel-notes urgentDeadlines/soonDeadlines also use noon-UTC timezone fix.
- **Pro Tools (per-project)**: Engineering Calc Audit Log, Instrument Loop Datasheet Generator, SCADA Tag Register, Control Loop Performance Log, Motor & Drive Asset Register, OEE Production Dashboard.
- **Theming**: Dark/Light theme system is implemented via `useTheme.tsx`, allowing semantic content text to adapt.

### Technical Implementations & Feature Specifications
- **AI Agent Consensus**: Utilizes xAI Grok Vision, OpenAI GPT-4o Vision, Google Gemini 2.5 Flash Vision, and Anthropic Claude Sonnet Vision for analyzing construction photos, reaching a statistical consensus, and generating a Sovereign 144 hash.
- **Natural Language Vision Interface**: Allows plain-English questions about photos, with GPT-4o parsing intent and a 4-agent consensus for answers.
- **Photo Upload & Storage**: Uses presigned URLs to GCS, supporting standard photos, 360° panoramas, and auto-stitching via Sharp.
- **MARSSIM Radiation Survey Module**: Implements MARSSIM guidelines, including statistical testing and AI guidance with regulatory citations. In-browser ML Analytics (TensorFlow.js) provides real-time radiation measurement analysis and FSS prediction. ALARA Worker Dose Tracking (NRC 10 CFR 20.1201) and NCR Auto-Triggering for DCGL breaches are included. Sample count validation against NUREG-1575 is live.
- **WRS 2-Sample Statistical Test (NUREG-1575 §9.3.3)**: Survey unit statistical test route (`POST /marssim/units/:unitId/statistical-test`) now runs a full 2-sample Wilcoxon Rank Sum test with mid-rank tie correction when a reference area unit (`isReferenceArea=true`) exists in the same survey. Falls back to Sign Test (NUREG-1575 §9.3.4) for Class 2/3 units or Class 1 with no reference area. SOF (Sum of Fractions) auto-aggregation per NUREG-1575 §4.4.2 is embedded. DB schema has `isReferenceArea` and `nuclideType` columns on `surveyUnitsTable`.
- **Scan MDC Calculator (NUREG-1575 §6.6)**: MDA Calculator now has a "Scan MDC" tab for field survey instruments. Currie formula: MDC (dpm/100cm²) = (2.71 + 4.65√(R_B×t)) / (E × t × A_f). Includes probe presets (Ludlum 44-9, LND-489, NaI, ZnS), survey adequacy check (MDC ≤ DCGL_W/3), and auto-loads DCGL_W from the bridge if set by DCGL Calculator.
- **PrintButton component**: Shared `PrintButton.tsx` component in Kojie Tools calls `window.print()`. Added to MDA Calculator (both tabs), DCGL Calculator, and Arc Flash Calculator. Print CSS in `index.css` hides nav/banners/CTAs and resets backgrounds for paper output.
- **AI Security Hardening**: Prompt injection defense using `promptSanitizer.ts` with 20+ detection patterns. All user-controlled AI inputs are sanitized, and `PromptInjectionError` triggers HTTP 400 and audit logs.
- **Authentication & Security**: JWT session token system for API authentication (`SESSION_SECRET`), with `security.ts` handling token generation and verification. All sensitive routes are guarded by `requireAuth` middleware. `X-User-Email` header used for API auth. Email normalization is applied. Admin access is controlled via `ADMIN_KEY`.
- **Database Intelligence**: Secure remote SQL connector for SQL Server, PostgreSQL, and MySQL with read-only enforcement and AES-256-GCM credential encryption.
- **AutoSpec Gear Recommendations**: Integrated into calculators with a brand-agnostic product database.
- **AutoSpec AI Engineering Review**: GPT-4o provides peer review of AutoSpec calculations against industry standards, returning severity-coded findings.
- **Kojie Tools Nuclear AI Interpreter**: GPT-4o provides Health Physicist peer review of nuclear calculator results, including NRC regulatory interpretations.
- **Guardian QS Page Intelligence**: GPT-4o "Kojie AI Partner" panel on Pro Tools pages provides context-aware insights, suggestions, and cross-page navigation.
- **Regulatory Intelligence Assistant**: GPT-4o compliance advisor for various regulations (NRC, MARSSIM, NEC, IEEE, etc.), providing summaries, citations, related tools, guidance, and gap analysis.
- **Guardian QS Recommend Calculators**: GPT-4o analyzes project data to recommend AI-curated Kojie Tools calculators with pre-filled parameters.
- **Site Intelligence Brief**: Per-project scoping with a `qs_site_brief` table supporting project-specific or global briefs.
- **NRC D&D Document Builders**: New builders for License Termination Plan, Decommissioning Funding Plan Status Report, License Termination Readiness Checklist, MARSSIM Survey Plan & DQO Summary, Decommissioning Work Plan, and Survey Unit Classification Report.
- **AI Document Co-Pilot**: `/api/document-assist` endpoint provides per-section NRC regulatory guidance with confidence levels and data usage tracking.
- **Cross-Document Data Flows**: `useProjectHub.ts` and `HubAutoFill.tsx` facilitate data sharing across document builders.
- **Command Log**: A centralized system for notes, tasks, agent communication, and webhook processing, with a dedicated frontend page.
- **Supply Chain Intelligence**: Tracks vendor contacts, action items, regulatory gaps, and allows for intelligence notes with AI report building.

## External Dependencies

- **Replit Object Storage**: GCS-backed for photo and asset storage via `@google-cloud/storage`.
- **AI Model Providers**:
    - xAI Grok Vision (`grok-2-vision-1212`)
    - OpenAI GPT-4o Vision
    - Google Gemini 2.5 Flash Vision
    - Anthropic Claude Sonnet Vision
- **PostgreSQL**: Relational database.
- **Uppy v5**: Client-side file upload library.
- **Sharp**: Image processing library for panorama stitching.
- **Recharts**: Charting library.
- **Framer Motion**: Animation library.
- **React Dropzone**: File drop component.
- **date-fns**: Date utility library.
- **TensorFlow.js**: In-browser machine learning.
- **Live External APIs (proxied via API server)**:
    - IAEA NuDat 3 / ENSDF (`/api/nudat/nuclide`)
    - USGS Seismic Hazard Design Services (`/api/seismic/hazard`)
    - NIST Chemistry WebBook (`/api/nist/properties`)
    - USDA NRCS SSURGO (`/api/soils/profile`)
    - BLS Public API v2 + US Treasury Yield Curve + NY Fed (`/api/fred/indicators`)
    - NCRP Report No. 160 + EPA RadNet monitoring averages (`/api/epa/radnet`)
    - EPA ECHO (`/api/epa/facility`)
    - NOAA PFDS Atlas 14 (`/api/noaa/precipitation`)
    - EIA API (`/api/eia/electricity-rate`, requires `EIA_API_KEY`)
    - Census Bureau Geocoder (for geocoding)