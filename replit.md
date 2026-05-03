# Guardian Posse / Kojie.works / AutoSpec — Multi-Product Platform

## Overview

This multi-product platform integrates AI-powered solutions for quantity surveying, radiation survey management, and engineering calculations. It aims to enhance efficiency, accuracy, and compliance in construction, industrial automation, and various engineering fields.

- **Guardian Posse QS**: An AI-powered system for quantity surveying and MARSSIM radiation survey management, utilizing multi-model vision AI for verification and offering comprehensive tools for environmental and radiation survey compliance. It includes AI-driven document builders and co-pilots for regulatory guidance.
- **AutoSpec**: A suite of brand-agnostic engineering calculators with integrated gear recommendations and AI-powered engineering review, targeting industrial automation. It features tools for process safety, electrical, and mechanical calculations.
- **Kojie.works**: A collection of over 198 free engineering tools spanning 18 domains, including specialized tools for data centers, sheet metal, HVAC, carpentry, and pipefitting, with live API integrations and an AI interpreter for peer review.

The platform provides advanced AI, robust data management, and comprehensive toolsets to revolutionize accuracy, and compliance in engineering and construction.

## User Preferences

I want iterative development and prompt feedback on major changes. I prefer to use simple language and concise explanations. Ask before making major changes. I want to be able to understand the overall architecture and how different components interact. I prefer a clear and organized codebase. I want all code to be well-documented.

## System Architecture

The application is a monorepo built with `pnpm workspaces`. The frontend is a React application using Vite, and the API server is built with Express. Data persistence is managed by PostgreSQL with Drizzle ORM. Orval Codegen is used for generating API clients and Zod schemas for type safety. Google Cloud Storage (GCS) handles object storage. The application is designed for containerization within the Replit environment.

### UI/UX Decisions
- **Color Scheme**: Primary: Teal, Cyan, Gold. MARSSIM accent: Safety Orange. Background: Dark. Specific themes for AutoSpec and various Kojie.works engineering domains.
- **Fonts**: Space Mono (measurements), Inter (body).
- **Core Pages**: Projects Dashboard, Project Detail, Photo Library, AI Vision Analysis, MARSSIM Surveys, Project Timeline, Risk Register, Executive KPI Panel, Project Calendar, Knowledge Graph, Database Intelligence, Command Log, Supply Chain Intelligence, and Regulatory Intelligence Assistant.
- **Calendar System**: Features include secure authentication, timezone-safe date handling, NCR and MARSSIM survey displays, natural language date extraction, and event management.
- **Pro Tools (per-project)**: Engineering Calc Audit Log, Instrument Loop Datasheet Generator, SCADA Tag Register, Control Loop Performance Log, Motor & Drive Asset Register, OEE Production Dashboard.
- **Theming**: A `useTheme.tsx` hook provides a Dark/Light theme system.

### Technical Implementations & Feature Specifications
- **AI Agent Consensus**: Leverages xAI Grok Vision, OpenAI GPT-4o Vision, Google Gemini 2.5 Flash Vision, and Anthropic Claude Sonnet Vision for analyzing construction photos, achieving statistical consensus, and generating a Sovereign 144 hash.
- **Natural Language Vision Interface**: Allows natural language queries about photos, processed by GPT-4o with a 4-agent consensus for answers.
- **Photo Upload & Storage**: Utilizes presigned URLs to GCS, supporting standard photos and 360° panoramas with Sharp for auto-stitching.
- **MARSSIM Radiation Survey Module**: Implements MARSSIM guidelines with statistical testing, AI guidance, regulatory citations, in-browser ML analytics (TensorFlow.js), ALARA Worker Dose Tracking, NCR auto-triggering, and sample count validation against NUREG-1575.
- **AI Security Hardening**: Implements prompt injection defense using `promptSanitizer.ts` with comprehensive detection patterns and audit logging.
- **Authentication & Security**: JWT session token system with `security.ts` for token management and `requireAuth` middleware for route protection. Admin access is controlled via `ADMIN_KEY`.
- **Database Intelligence**: Provides secure remote SQL connectors for SQL Server, PostgreSQL, and MySQL with read-only enforcement and AES-256-GCM credential encryption.
- **AutoSpec Gear Recommendations**: Integrated into calculators with a brand-agnostic product database.
- **AutoSpec AI Engineering Review**: GPT-4o provides peer review of calculations against industry standards.
- **Kojie Tools Nuclear AI Interpreter**: GPT-4o offers Health Physicist peer review of nuclear calculator results, including NRC regulatory interpretations.
- **Regulatory Intelligence Assistant**: A GPT-4o compliance advisor for various regulations.
- **NRC D&D Document Builders**: Provides builders for License Termination Plan, Decommissioning Funding Plan Status Report, License Termination Readiness Checklist, MARSSIM Survey Plan & DQO Summary, Decommissioning Work Plan, and Survey Unit Classification Report.
- **AI Document Co-Pilot**: An endpoint `/api/document-assist` offers per-section NRC regulatory guidance with confidence levels.
- **Cross-Document Data Flows**: `useProjectHub.ts` and `HubAutoFill.tsx` facilitate data sharing between document builders.
- **Command Log**: A centralized system for notes, tasks, agent communication, and webhook processing.
- **Supply Chain Intelligence**: Tracks vendor contacts, action items, regulatory gaps, and supports AI report building.
- **Issue Log**: Formal risk materialization pathway with CRUD functionality for active issues.
- **Risk Report Generator**: Formatted monthly risk management report aggregating live data from Risk Register, Issue Log, and EVM Snapshots.
- **Cross-App localStorage Data Bridges**: Bidirectional data flows connect Guardian QS, AutoSpec, and Kojie.works for seamless data sharing (e.g., Risk Register to Program Dashboard, DCE to Funding Plan, Arc Flash to Supply Chain, Motor & Compliance data to Program Dashboard).
- **Program Dashboard KPIs**: Expanded KPI strip to include "Fund Coverage %" and "Risk EMV" cards, Business Development Pipeline health, Operations Intelligence, Infrastructure Reliability Benchmark, and Supply Chain Risk Portfolio panels.
- **Payment Structure**: Project-configurable payment tranches stored in the database, with API routes for management and dynamic rendering on the claims page.
- **Monthly PM Report**: Full project controller's monthly deliverable, pulling data from multiple API endpoints, including EVM performance, change order status, look-ahead activities, risk register summary, and open issues. Includes Format 1 and Format 5 EVMS templated outputs.
- **EVM Snapshot Entry Form**: Allows logging EVM periods, updating real SPI/CPI data on the KPI strip.
- **PCO / Change Log Summary Panel**: Surfaces pending/approved PCOs and quick-add functionality on the project overview.
- **EVM Bridge**: EVM Calculator in Kojie Tools auto-populates a live EVM dashboard on every Guardian QS project page.
- **3-Week Look-Ahead Panel**: Displays planned activities, tracks progress, and manages overdue items using localStorage.
- **Data Center Tab Audit**: Ensured all Data Center tools are routed correctly and integrated with relevant bridges.
- **Cybersecurity Governance Tools**: NIST CSF 2.0 Maturity Assessor, IEC 62443 Security Level Assessor, NIST AI RMF Governance Scorer, and 10 CFR 73.54 CDA Screener, integrated into Kojie Tools and the Guardian QS dashboard.
- **Universal Data Atom Pipeline**: Parses various inputs into typed atomic units (`DataAtom`) for consistent processing across MARSSIM entries, WRS tests, DCGL compliance, and FSS reports.
- **Sweep 28 (CMII Configuration Management Vault)**: Built CMII-Institute-aligned (Vince Guess, 13 Principles) Configuration Management Vault for Guardian QS, anchored on EIA-649C, ASME NQA-1 Req.3, 10 CFR 50.59, DOE O 413.3B. (1) Schema: 7 new tables — `qs_cm_config_items` (CIs typed document/drawing/photo/spec/procedure/software/firmware/hardware with safety classification + change authority), `qs_cm_revisions` (immutable, hash-chained: `contentHash` includes the parent's hash for cryptographic chain-of-custody), `qs_cm_baselines` (Functional/Allocated/Product/Operational, snapshotting current released CIs), `qs_cm_repositories` + `qs_cm_commits` + `qs_cm_branches` + `qs_cm_tags` (git-style version control for software/firmware/config-as-code, with optional baseline-pinning of tags). (2) API router `artifacts/api-server/src/routes/cm.ts` exposes full CRUD + lifecycle: `/cm/config-items` (CRUD), `/cm/config-items/:id/revisions` (POST commits new rev, alpha/numeric/semver schemes, `approve` flag), `/cm/baselines` (GET/POST), `/cm/baselines/:id/approve`, `/cm/baselines/:idA/diff/:idB` (added/removed/changed/unchanged sets), `/cm/repositories` + `/log` + `/branches` + `/tags` + `/commits`, and `/cm/records-export` (auto-generates a Markdown Records Management Plan covering CMII Principles 1, 2, 4, 6, 7). (3) UI page `artifacts/guardian-qs/src/pages/project/cm-vault.tsx` with 4 tabs (Config Items, Baselines, Software Repos, Records Plan), KPI strip, baseline diff selector, repo-detail dialog with commit log + branch/tag managers, and live MD preview. (4) Sidebar link added under Risk & Project Controls; route registered in App.tsx. (5) Hardening pass after architect review closed three HIGH findings: project-scope guards (`ownsCi/ownsBaseline/ownsRepo`) on every mutating + sensitive-read endpoint to defeat cross-project IDOR (returns 404 `not_found_in_project`); baseline approval and revision lifecycle wrapped in `db.transaction(...)` for atomicity; draft revisions no longer supersede the currently released revision (CMII Principle 6 requires the prior baseline remain in force until the successor is approved). End-to-end smoke test PASSED: cross-project IDOR rejected, draft rev leaves released rev intact, atomic baseline approve releases & supersedes correctly.
- **Sweep 27 (Nuclear Change-Control Hardening)**: Closed three CM/regulatory gaps in Project Controls. (1) `changeLogTable` extended with `designBasisImpact` (none/indirect/direct/unknown), `licensingImpact` (none/tech-spec/license-amendment/unknown), `safetyClassification` (non-safety/augmented/safety-related/safety-significant/unknown), `screeningStatus`, `screeningAnswers` jsonb, `screeningCompletedBy/At`, `cdGateBreached`, and `rebaselineApprovalId`. PCO modal now captures CM Classification per ASME NQA-1 Req.3. Tags shown in change-register table and `ChangeLogSummaryPanel` chips. (2) New `Section5059ScreeningModal` implements 10 CFR 50.59 / NEI 96-07 Rev.1 — 3-question applicability screening + conditional 8-question 50.59(c)(2) evaluation, deriving status (`screened-out` / `proceed-under-50.59` / `requires-license-amendment`); persisted via `POST /change-log/:id/screening`. Trigger button auto-shown on rows with direct/indirect design-basis impact. (3) DOE O 413.3B CD-Gate auto-flag: `evm.ts` `reconcileCdGate()` recomputes cumulative approved cost/schedule deltas on every PCO write, breaches when |Δcost| > min($5M, 5% BAC) or |Δschedule| > 180d, auto-creates a pending `re-baseline-required` approval in `qs_approvals`, and toggles `cdGateBreached` on all approved PCOs. Red banner above the Change Register surfaces breach status and links to the auto-generated CCB approval. New `GET /change-log/cd-gate-status` powers the UI. `lib/db` dist rebuilt to expose new columns to the api-server typecheck.
- **Sweep 26 (TS Hardening)**: Drove all 5 artifacts (guardian-qs, api-server, kojie-tools, autospec, mockup-sandbox) to **0 TypeScript errors**. Fixes: (a) `guardian-qs/pages/project/index.tsx` coerces route param `id` to `""` when undefined; (b) `api-server/routes/demo-seed.ts` computes required `oeePct` from availability×performance×quality; (c) `api-server/routes/marssim.ts` uses `null` (not `undefined`) for nullable Drizzle columns; (d) `api-server/routes/worldsocial.ts` coerces nullable `image_url` via `?? undefined`; (e) `autospec/components/AutoSpecAIPanel.tsx` Props extended with optional `toolName?`/`toolId?`; (f) `lib/db/dist` rebuilt via `tsc -b` (was stale, missing `nuclideType`); (g) added `build`/`typecheck` scripts to `lib/db/package.json` to prevent recurrence; (h) fixed `kojie-tools/index.html` favicon path to base-prefixed `/kojie-tools/favicon.svg`. Architect review: PASS (no critical/high issues). E2E smoke test: PASS across guardian-qs, autospec (lopa, psv-sizing), kojie-tools.

## External Dependencies

- **Replit Object Storage**: GCS-backed object storage via `@google-cloud/storage`.
- **AI Model Providers**: xAI Grok Vision, OpenAI GPT-4o Vision, Google Gemini 2.5 Flash Vision, Anthropic Claude Sonnet Vision.
- **PostgreSQL**: Relational database.
- **Uppy v5**: Client-side file upload library.
- **Sharp**: Image processing library.
- **Recharts**: Charting library.
- **Framer Motion**: Animation library.
- **React Dropzone**: File drop component.
- **date-fns**: Date utility library.
- **TensorFlow.js**: In-browser machine learning library.
- **Live External APIs (proxied)**: IAEA NuDat 3 / ENSDF, USGS Seismic Hazard Design Services, NIST Chemistry WebBook, USDA NRCS SSURGO, BLS Public API v2 + US Treasury Yield Curve + NY Fed, NCRP Report No. 160 + EPA RadNet, EPA ECHO, NOAA PFDS Atlas 14, EIA API, Census Bureau Geocoder.