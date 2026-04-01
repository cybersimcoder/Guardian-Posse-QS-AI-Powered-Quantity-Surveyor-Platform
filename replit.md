# Guardian Posse / Kojie.works / AutoSpec — Multi-Product Platform

## AutoSpec (artifacts/autospec) — NEW

AutoSpec is a brand-agnostic automation engineering calculator suite targeting industrial automation distributors and engineers. Pure frontend (no backend), all math runs in the browser. Dark theme with blue accent, monospaced numerics.

**Calculators:**
- **VFD / Drive Sizer** (`/vfd-sizer`): Sizes VFDs based on HP, load type (CT/VT), overload duty, altitude, ambient temp. Shows Motor FLA, derating factors, Required Drive Current, Required kVA.
- **Motor & Load Calculator** (`/motor-load`): Three tabs — Conveyor (force/HP/torque), Centrifugal Fan/Pump (affinity laws: Q₂/H₂/P₂), Ball Screw/Linear (torque/speed/HP/reflected inertia).
- **Moment of Inertia / Servo Sizing** (`/inertia`): Computes inertia for 5 geometries (solid cylinder, hollow cylinder, disk, rectangular mass, linear mass). Servo section calculates reflected inertia and inertia ratio with RAG status (≤3:1 green, 3-5:1 yellow, 5-10:1 orange, >10:1 red).
- **Braking Resistor Sizer** (`/braking-resistor`): Sizes dynamic braking resistors from KE, braking power, duty cycle. Shows peak and continuous wattage, DC bus voltage, estimated minimum resistance.

**Gear Recommendations (wired into 5 calculators):**
- `src/data/gear.ts`: Brand-agnostic product database — 8 VFDs (ABB, Siemens, AB, Yaskawa, Danfoss, WEG), 4 soft starters (Siemens, AB, ABB, Eaton), 2 line reactors (MTE 3%/5%), 2 harmonic filters (Mirus Lineator, Eaton Svelte), 2 capacitor banks (Eaton CL, Schneider VarSet), 3 panel coolers (Rittal, Hoffman/Seifert, Pfannenberg). All products have: bestFor, strengths, considerations, comms, enclosures, priceTier ($/$$/$$$ — budget/mid/premium), priceNote, leadTimeNote, certifications.
- `src/components/GearPanel.tsx`: Reusable collapsible comparison panel; disclaimer, cards sorted budget→premium, first card auto-expanded, all card content collapse/expand individually.
- Wired into: `vfd-sizer.tsx` (VFDs filtered by HP/voltage), `starter-selector.tsx` (VFDs vs soft starters vs both, driven by recommendation), `harmonic-thd.tsx` (line reactors or active filters based on compliance gap), `panel-heat.tsx` (panel coolers by BTU/hr), `power-factor.tsx` (capacitor banks by kVAR, shown only when correction needed).
- Lookup helpers exported from gear.ts: `getVfds(hp, voltage)`, `getSoftStarters(hp)`, `getLineReactors(hp)`, `getHarmonicFilters(hp)`, `getCapacitorBanks(kvar)`, `getPanelCoolers(btu)`

**Product positioning:** Brand-agnostic, shows formulas and physics. Targets distributors selling Siemens/AB/ABB/Schneider who need to spec equipment correctly. Flow: size requirements with calculator → gear panel surfaces matching products sorted by price tier.

# Guardian Posse QS — AI-Powered Quantity Surveyor Platform

## Overview

Guardian Posse QS is a full-stack web application designed for AI-powered construction quantity surveying and MARSSIM radiation survey management. Its core purpose is to leverage multi-model vision AI with agent consensus to accurately count, measure, and verify installed quantities on construction sites. The platform also provides comprehensive tools for environmental and radiation survey management, ensuring compliance with EPA, NRC, DOE, and DOD regulations. Key capabilities include object-backed photo storage, panorama stitching, and advanced AI-driven analysis for both quantity surveying and MARSSIM compliance.

## User Preferences

I want iterative development and prompt feedback on major changes. I prefer to use simple language and concise explanations. Ask before making major changes. I want to be able to understand the overall architecture and how different components interact. I prefer a clear and organized codebase. I want all code to be well-documented.

## System Architecture

The application is built as a monorepo using `pnpm workspaces`. The frontend is a React application with Vite, and the API server uses Express. PostgreSQL with Drizzle ORM handles data persistence.

### UI/UX Decisions
- **Color Scheme**: Primary: Teal (#00ffc8), Cyan (#00e4ff), Gold (#d4a843). MARSSIM accent: Safety Orange (#FF6B00). Background: Dark (#0a0f1c).
- **Fonts**: Space Mono (measurements), Inter (body).
- **Pages**:
    - **Projects Dashboard (`/`)**: Overview of all construction projects.
    - **Project Detail (`/projects/:id`)**: Project statistics and details.
    - **Photo Library (`/projects/:id/photos`)**: Manages photo uploads, panorama stitching, and AI guidance.
    - **Ask a Question (`/projects/:id/ask`)**: Photo vision analysis — 4-agent AI consensus on site photos. Page redesigned with explicit 3-step photo-first workflow (Select Photos → Ask Question → Get Consensus). Photo section has prominent card with dashed border and "required for vision analysis" label.
    - **MARSSIM Surveys (`/projects/:id/marssim`)**: Comprehensive radiation survey management.
    - **Project Timeline (`/projects/:id/timeline`)**: Gantt/swimlane timeline view pulling from existing data.
    - **Risk Register (`/projects/:id/risk`)**: Full project risk register with 5×5 probability×impact heat map, RAG status (High≥15/Medium5–14/Low1–4), CRUD risks, mitigation tracking, trend indicators. Data stored in localStorage per project. Pre-seeded with 6 nuclear D&D demo risks on first load.
    - **Executive KPI Panel**: Added to project overview page — Schedule Index (SPI proxy), Risk Level (from risk register), Completion %, and Project Status with RAG color coding for upper management reporting.
    - **Project Calendar (`/calendar`)**: Monthly grid calendar auto-populated from various project dates, with document intelligence integration for event extraction.
    - **Knowledge Graph (`/knowledge-graph`)**: D3 force-directed interactive network visualizing project data domains and their connections with live API data badges and detailed panels.
    - **Database Intelligence (`/database-intelligence`)**: Secure remote SQL connector supporting SQL Server (MSSQL), PostgreSQL, and MySQL. Two-panel UI: connection manager + schema browser (left) and SQL editor + results table (right). Read-only enforcement on server-side, AES-256-GCM credential encryption, 500-row result cap, CSV export, saved queries. Backend: `db_connections` and `db_saved_queries` tables; encryption via `dbCrypto.ts`; multi-DB executor in `dbConnector.ts`; API route `db-intelligence.ts`.

### Technical Implementations & Feature Specifications

- **AI Agent Consensus**: Four distinct AI agents (SecuritySentinel, AiOracle, DataWizard, ComplianceChief) from different model providers (xAI Grok Vision, OpenAI GPT-4o Vision, Google Gemini 2.5 Flash Vision, Anthropic Claude Sonnet Vision) analyze construction photos in parallel. They reach a statistical consensus (Mean, Median, StdDev) categorized as UNANIMOUS, STRONG, MODERATE, or DISPUTED, and generate a Sovereign 144 hash.
- **Natural Language Vision Interface**: Users can ask plain-English questions about photos. GPT-4o parses intent, and the 4-agent consensus mechanism processes the images to provide aggregated answers.
- **Photo Upload & Storage**: Utilizes a presigned URL flow to Google Cloud Storage (GCS) for secure and efficient photo uploads. Supports standard photos, full 360° panoramas, and panorama segments with auto-stitching capabilities using Sharp.
- **MARSSIM Radiation Survey Module**: Fully implements MARSSIM guidelines for survey types (Scoping, Characterization, FSS), regulatory frameworks (EPA, NRC, DOE, DoD), and site classification. Includes statistical testing (Wilcoxon Rank Sum, EMC, Binomial sign test). AI provides context-aware guidance with regulatory citations.
- **In-Browser ML Analytics**: Five TensorFlow.js models (Rate of Change, Ulcer Index, DCA-BiLSTM, Bagging, CLAM, Random Forest) run client-side for real-time radiation measurement analytics, detecting contamination events, and predicting FSS pass/fail.
- **ALARA Worker Dose Tracking**: Implements NRC 10 CFR 20.1201 for tracking worker dose, annual limit progress, and ALARA statuses (ok, warning, critical).
- **NCR Auto-Trigger**: Non-Conformance Reports (NCR) are automatically generated server-side upon DCGL_W or DCGL_EMC breaches, with a lifecycle (open, acknowledged, resolved, waived).
- **Sample Count Live Validation**: A component validates survey units against NUREG-1575 minimum sample counts in real-time.
- **Security & Authentication**:
    - **Ownership Model**: Project data is tied to `ownerEmail`. Admins have global access.
    - **API Auth**: `X-User-Email` header required for protected routes, validated against `localStorage`.
    - **Audit Logging**: All API requests are logged to `qs_audit_logs`.

### System Design Choices

- **Monorepo**: Facilitates shared code, consistent configuration, and simplified dependency management across frontend and backend.
- **Orval Codegen**: Generates API clients and Zod schemas from OpenAPI specifications, ensuring type safety and reducing manual errors.
- **Drizzle ORM**: Provides a type-safe interface for database interactions, enhancing developer experience.
- **Google Cloud Storage (GCS)**: Used for robust and scalable object storage of images.
- **Containerization**: The system is designed to be runnable within a Replit environment, implying containerization best practices.

## Production Readiness — Completed Fixes (April 2026)

- **GET /api/projects/:id/photos**: New route queries `photosTable` filtered by `projectId`, ordered by `uploadedAt desc`. Photos page now loads real DB photos on mount via `useEffect`.
- **`x-user-email` headers**: All fetch calls in `documents.tsx` now use `apiHeaders()` from `@/lib/api.ts`.
- **Knowledge bank user-scoping**: `KnowledgeEntry` has `uploadedBy` field. GET `/documents/knowledge`, GET `/documents/history`, and DELETE `/documents/knowledge` are all scoped: non-admin users only see/delete their own documents; admins see all.
- **In-memory bank sync**: `uploadedBy` is set on the in-memory entry before push, keeping it consistent with the DB row.
- **`useCalcParams` dual-mode hook** (`kojie-tools/src/lib/useCalcParams.ts`): Now supports both `useCalcParams()` (returns full URL params record, used by older calculators) and `useCalcParams(key, defaultValue)` (returns `[value, setter]` state tuple initialised from URL param, used by newer mechanical/computer engineering calculators). This fixed runtime crashes in `RaidCalculator`, `ShaftKeyCalculator`, and several other new tools.
- **Storage ACL (deferred)**: Private object ACL cannot be secured without cookie auth (img tags can't send custom headers). Deferred until cookie-based auth is added.

## Kojie.works Free Tools (kojie-tools artifact)

**84 free tools** total at `/kojie-tools`, no login required. 8 engineering domains (nuclear, electrical, mechanical, computer, civil, data center, O&G, project controls). Recent additions (batch 4 — NLS Solutions targeted):

| Tool | Path | Notes |
|---|---|---|
| TCPI Calculator | `/tcpi-calculator` | To-Complete Performance Index — BAC and EAC methods, RAG status |
| EAC Method Selector | `/eac-calculator` | All 4 EAC methods (CPI, remaining-at-budget, CPI×SPI composite) |
| Float Burn Rate Calc | `/float-burn-rate` | Schedule float consumption, projected float at completion |
| Schedule Compression | `/schedule-compression` | Crashing vs fast-tracking cost/risk trade-off |
| Pipeline Pressure Drop | `/pipeline-pressure-drop` | Darcy-Weisbach + Churchill friction factor, US/SI, 9 fluids |
| Pump BHP / Motor HP | `/pump-calculator` | Centrifugal pump BHP, shaft kW, specific speed, NEMA frame |
| Compressor Power | `/compressor-calculator` | Adiabatic BHP, stage count, discharge temp for natural gas/CO₂/air |
| ASME B31.3 Pipe Wall | `/pipe-wall-thickness` | B31.3 t_min, CA, mill tolerance, weld joint factor, MAWP |

**Software Engineering & DevOps** (6 tools — cyan theme):
| Tool | Route | Description |
|---|---|---|
| DORA Metrics Calculator | `/dora-metrics` | Deployment freq, lead time, MTTR, CFR → Elite/High/Medium/Low tier per Google DORA research |
| Semantic Version Calculator | `/semver-calculator` | SemVer 2.0 bump engine: major/minor/patch/pre-release with git tag + npm version commands + version comparator |
| CI/CD Pipeline Analyzer | `/ci-pipeline` | Stage DAG builder → critical path, wall time, parallelization savings, bottleneck detection |
| Jenkins Capacity Planner | `/jenkins-capacity` | Daily builds + avg duration → executor count, queue time, agent CPU/RAM sizing with Jenkinsfile snippet |
| Git Command Builder | `/git-command-builder` | 10-category interactive builder: undo/reset, cherry-pick, rebase, reflog, archive/bundle, tags, stash, bisect, submodules, worktrees |
| Jenkinsfile Generator | `/jenkinsfile-generator` | GUI wizard → full declarative Jenkins pipeline with parallel stages, env vars, tools, artifacts, Slack/email notifications |

**Tool count**: 78 unique calculator routes (auto-computed dynamically via `TOOL_COUNT` constant from CATEGORY_META unique slugs in Home.tsx).
**Blog articles**: 74 total (auto-computed dynamically via `BLOG_COUNT = BLOG_POSTS.length` in Home.tsx).

## External Dependencies

- **Replit Object Storage**: GCS-backed for photo and asset storage via `@google-cloud/storage`.
- **AI Model Providers**:
    - xAI Grok Vision (`grok-2-vision-1212`)
    - OpenAI GPT-4o Vision
    - Google Gemini 2.5 Flash Vision (`AI_INTEGRATIONS_GEMINI_*`)
    - Anthropic Claude Sonnet Vision (`AI_INTEGRATIONS_ANTHROPIC_*`)
- **PostgreSQL**: Relational database for all application data.
- **Uppy v5**: Client-side file upload library for presigned URL flow to GCS.
- **Sharp**: Image processing library for panorama stitching.
- **Recharts**: Charting library for data visualization.
- **Framer Motion**: Animation library for UI.
- **React Dropzone**: Component for file drop functionality.
- **date-fns**: Date utility library.
- **TensorFlow.js**: In-browser machine learning for analytics.