# Jacob — Unified Workspace

## Patent Portfolio (STRICT-HONESTY — public-facing math labels)

> **All patent markers on public-facing pages follow the legal requirement:**
> Only inventions listed as `filed` with a real application number may display
> "Patent Pending."  All current inventions display "Patent application in
> preparation."  Do not change any marker to `pending` until STATUS.md shows
> that invention as `filed` with a real application number.
>
> Authoritative source of truth: `patent-filing/STATUS.md`

| # | Invention | Stage | Public math label | Product / page |
|---|-----------|-------|-------------------|----------------|
| 01 | CRTA — Codeword Round-Trip Attestation (+ Chain Binding) | disclosure-ready | *Patent application in preparation* | Guardian Posse VeriGate `/verigate` |
| 02 | VeriGate Edge Attestation + Trust Score (VTS) | disclosure-ready | *Patent application in preparation* | Guardian Posse VeriGate `/verigate` |
| 03 | Talent Scout — BEM Calibrated Matching | disclosure-ready | *Patent application in preparation* | Kojie Talent Scout `/` |
| 04 | Verified Legal AI — Replay-Identity + Verdict | disclosure-ready | *Patent application in preparation* | Verified Legal AI `/demo` |
| 05 | OPM — Outvoting-Prevention Monitor | disclosure-ready | *Patent application in preparation* | Guardian Posse VeriGate (runtime) |
| 06 | Adversarial-Verifier Duality + VTS Sensitivity Analysis | disclosure-ready | *Patent application in preparation* | Guardian Posse VeriGate pipeline |
| 07 | Legal Citation Round-Trip Attestation (LCRA) | disclosure-ready | *Patent application in preparation* | Verified Legal AI `/demo` |
| 08 | Platt Calibration Formal Bounds — machine-checked monotonicity | disclosure-ready | *Patent application in preparation* | Verified Legal AI `/demo` |
| 09 | Domain-Agnostic Formally Verified AI Confidence Certification — parent lemma + protocol (DARPA-rigor) | disclosure-ready | *Patent application in preparation* | All products (cross-portfolio parent) |

### Where formal math lives

| Isabelle theory file | Theorems | Invention(s) | Role |
|---|---|---|---|
| `formal/LegalVerify/Calibration_Certification.thy` | 9 sorry-free theorems | **#09** | **Parent lemma — domain-agnostic CERT1/CERT2/CERT3** |
| `formal/LegalVerify/Calibration_Properties.thy` | 7 sorry-free theorems | #08 | First certified child instantiation of #09 |
| `formal/LegalVerify/LCRA_Properties.thy` | 7 sorry-free theorems | #07 | Legal citation attestation chain |
| `formal/VeriGate/VTS_Properties.thy` | 6 sorry-free theorems | #01 #02 #05 #06 | Edge attestation + adversarial duality |
| `formal/compliance-manifest.json` | Machine-readable theorem registry | All | Cross-product manifest |

### DARPA formal methods posture (Invention #09)

Invention #09 is the **cross-portfolio parent theorem**: a domain-agnostic
Isabelle/HOL proof that any AI confidence pipeline satisfying the
`cert_pipeline` interface is:

- **CERT1 probability-valid** — output ∈ (0, 1), always a valid probability
- **CERT2 monotone** — higher raw score always → higher certified score
- **CERT3 conservative** — audit reconciliation can only lower confidence

This is the same Isabelle/HOL proof infrastructure used for the **seL4
formally verified OS kernel** (Klein et al., SOSP 2009), and the target
assurance level of DARPA's ARCOS and ANSR programs.

Every domain product (legal AI, Guardian Posse edge signal, kojie-tools nuclear
criticality, Guardian Posse verdict) becomes a **certified instantiation** of
the same three theorems. The machine-checked build log is the certificate.

### Law platform patent detail (Inventions #04, #07, #08, #09)

The **Verified Legal AI** platform is the flagship law-facing product.  Four
inventions address distinct layers of the verification pipeline:

- **#04 Replay-Identity**: `inputHash = SHA-256(question || jurisdiction || effectiveConfig)` pins every run to its exact model, prompt, and temperature — any replay with different inputs produces a different hash and a new ledger entry.
- **#07 LCRA**: `lcraTag = HMAC(key, {queryHash, docId, contentHash, citationText, position[, prevTag]})` — each grounded citation is cryptographically bound to the corpus document it was retrieved from.  Detects corpus drift, citation reordering, and forgery.
- **#08 Calibration Bounds**: Platt scaling applied to the 4-agent audit confidence, with machine-checked formal proofs that the calibrator is bounded in (0,1), strictly monotone, and that the reconciliation layer is conservative (caps only lower confidence).
- **#09 Confidence Certification (parent)**: Domain-agnostic parent lemma + certification protocol. #08 is the first child instantiation. Guardian Posse signal confidence and kojie-tools safety flags are planned instantiations. The Isabelle build log is the regulatory artifact.

#### Law firm workflow integration (community service angle)

The system is designed to serve law firms using enterprise AI platforms
(internally deployed Claude, GPT-4, co-pilot tools):

| Workflow gap | How this system addresses it |
|---|---|
| **Enterprise Claude outputs are not independently auditable** | The 4-agent dual-pass system re-derives the answer and produces a signed receipt; the receipt is bound to the effective config via `inputHash`, making any unilateral model change detectable |
| **Spreadsheet digitization → corpus** | Firm uploads spreadsheet rows as corpus documents; LCRA (#07) binds AI analyses to the specific spreadsheet rows cited, giving the digitized data a provenance chain |
| **CRM / matter integration** | `inputHash` can include a `matterId`; every receipt is per-matter, so the firm's CRM (or Guardian Posse API) can query: "show all verified analyses for matter #1234" with full audit trail |
| **Citation drift** | When case law is superseded or overruled, the corpus updates; LCRA tag mismatch flags any prior analysis that relied on the changed authority |
| **Regulatory submissions** | LCRA receipts give machine-checkable audit trail for AI-assisted briefs, motions, or regulatory filings — the court or regulator can independently verify which corpus documents were cited |

---

## Overview

**Application brand: Jacob** by Guardian Posse, LLC.
Entry point: `/` → `/jacob`. One workspace for projects, tools, connections and history.

Feature areas and retained routes, served by the single Jacob frontend:

| Product | Audience | URL |
|---|---|---|
| **Verified Legal AI** | Law firms, legal-tech | `/verified-legal-ai` |
| **Guardian Posse Nucleus Grid** | Defense / embedded systems — Nucleus Codec, VeriGate, RTOS PCM | `/guardianposse-grid` |
| **Kojie Talent Scout** | Engineering recruiting | `/kojie-talent-scout` |
| **Kojie Tools** | Engineering calculators (nuclear, electrical, mechanical, ICS) | `/kojie-tools` |
| **AutoSpec** | Industrial automation (VFD, IEEE 519, NEMA WK²) | `/autospec` |
| **Jacob (including Guardian QS)** | Unified workspace and nuclear D&D project management | `/` |

**Legacy module lockup pattern:** Atom-icon-square + product
wordmark + gold "A VERIFIED AI SYSTEMS PRODUCT" tagline (#d4a843, 9px
font-mono, uppercase, tracking-widest).  Footers across all apps + email
templates use "Verified AI Systems · Guardian Posse, LLC · Kansas City, KS".
Jacob's entry and shared navigation use Jacob branding. Domain names, legal
notices, and customer-specific branding are not permission to rename identities,
transfer record ownership, or change a customer's approved brand.

---

## User Preferences

I want iterative development and prompt feedback on major changes.  I prefer to
use simple language and concise explanations.  Ask before making major changes.
I want to be able to understand the overall architecture and how different
components interact.  I prefer a clear and organized codebase.  I want all code
to be well-documented.

**STRICT-HONESTY posture** (applies to all public-facing copy): only claim what
the system actually does.  Never describe a verifier that "re-derives" unless
it truly re-runs the computation from inputs.  Never set a patent marker to
`pending` until the application is actually filed with a real number.

**Always look for enhancement opportunities** (standing instruction to the
coding agent): while working on any task, proactively scan for ways to improve
the work beyond the literal request — correctness, robustness, performance,
UX/consistency, and STRICT-HONESTY-posture wins.  Surface these opportunities
for sign-off rather than silently making major changes (see "Ask before making
major changes" above).  Capture each opportunity and its rationale in thorough,
well-organized documentation — detailed written instructions kept in alignment
with the enhancement itself — so the *reasoning*, not just the change, is
preserved for future work.

---

## System Architecture

The application is a pnpm monorepo.  The frontend is React + Vite; the API
server is Express.  Data persistence is PostgreSQL with Drizzle ORM.  Orval
Codegen generates API clients and Zod schemas.  GCS handles object storage.

### Single-application boundary

- `artifacts/guardian-qs` is the active Jacob frontend; the API remains its
  separate backend service. Do not restore a frontend service per tool.
- The other tools' canonical source is in `lib/jacob-*/src`; their original
  artifact source paths are compatibility symlinks, not duplicate codebases.
  Original configs and public resources remain available for compatibility.
- Shared navigation includes the Guardian Hub's reference menus and a generated,
  searchable source-route catalogue. Original domain controls are retained.
- Keep calculations, actions, backend data ownership, and permission checks.
  Sharing an interface does not merge identities or authorize another tenant.
- Jacob desktop is the front end, with logging and evidence collection/intelligence
  workflows. Keep menus simple and deduplicated. Hide CRM, Talent Scout and Legal
  AI from navigation/search without deleting any action page or engineering tool.
- This consolidation does not establish native signing, installer completeness,
  or hardware acceptance. Qualify native exports against the canonical sources
  and unified build before releasing them. Never regenerate historical recovery
  pins merely to make source freshness checks pass.

### Monorepo layout

```
artifacts/
  api-server/           — Express API, Gemini/Claude AI calls, verification engine
    src/services/
      legalVerifyEngine.ts       — 2-pass legal verification + LCRA chain
      legalVerifyCalibration.ts  — Platt calibration (Invention #08)
      plattCalibration.ts        — sigmoid / Platt primitives
  guardian-qs/          — Active Jacob frontend (including existing QS pages)
  other tool folders/   — Compatibility configs/public assets; src links to lib

lib/
  jacob-shell/           — Shared Jacob navigation, host context and route catalogue
  jacob-*/src/           — Canonical source for the ten integrated tool modules
  verigate-contract/    — Shared contract types + CRTA + LCRA + VTS schemas
    src/
      crta.ts           — Codeword Round-Trip Attestation (Invention #01)
      lcra.ts           — Legal Citation Round-Trip Attestation (Invention #07)
      schemas.ts        — AttestationReceipt, VTS, CRTA schemas
  verigate-edge/        — VTS engine + OPM (Inventions #02, #05, #06)
  db/                   — Drizzle ORM schema

formal/
  VeriGate/
    VTS_Properties.thy           — 6 sorry-free Isabelle theorems (#01 #02 #05 #06)
  LegalVerify/
    LCRA_Properties.thy          — 7 sorry-free theorems (Invention #07)
    Calibration_Properties.thy   — 7 sorry-free theorems (Invention #08)
  LeapA/, LeapB/                 — Nucleus / DARPA formal models
  compliance-manifest.json       — Machine-readable theorem registry

patent-filing/
  STATUS.md             — Single source of truth for all 8 inventions
  inventions/           — Invention disclosure documents 01–08
```

### UI/UX Decisions
- **Main platform branding**: Match the live `/services` page and its readable top navigation: forest backgrounds, gold actions and bright-white headings. Preserve domain-specific status colors and approved customer branding.
- **Fonts**: Reuse the shared Services font tokens for Jacob; retain measurement and technical monospaced fonts in engineering tools.
- **Verification Bar**: Thin sticky header strip across all apps — pulsing teal dot, `VERIFIED AI` label, `4× agent consensus · CV ≤ 1.0% · Fleiss' κ ≥ 0.75 · sha256 receipted`.

### Technical Implementations & Feature Specifications
- **AI Agent Consensus**: xAI Grok Vision, OpenAI GPT-4o Vision, Google Gemini 2.5 Flash Vision, Anthropic Claude Sonnet Vision — statistical consensus + Sovereign 144 hash.
- **Natural Language Vision Interface**: Natural language queries processed by GPT-4o with 4-agent consensus.
- **Photo Upload & Storage**: Presigned URLs to GCS; Sharp for auto-stitching 360° panoramas.
- **MARSSIM Radiation Survey Module**: MARSSIM guidelines, WRS tests, DCGL compliance, NUREG-1575 validation, ALARA Worker Dose Tracking, NCR auto-triggering.
- **AI Security Hardening**: `promptSanitizer.ts` — prompt injection defense with comprehensive detection patterns and audit logging.
- **Authentication & Security**: JWT session token system (`security.ts`), `requireAuth` middleware, Clerk Auth for Verified Legal AI.
- **Database Intelligence**: Secure remote SQL connectors (SQL Server, PostgreSQL, MySQL) with read-only enforcement and AES-256-GCM credential encryption.
- **AutoSpec AI Engineering Review**: GPT-4o peer review of calculations against industry standards.
- **Kojie Tools Nuclear AI Interpreter**: GPT-4o Health Physicist peer review including NRC regulatory interpretations.
- **Regulatory Intelligence Assistant**: GPT-4o compliance advisor.
- **NRC D&D Document Builders**: License Termination Plan, Decommissioning Funding Plan, MARSSIM Survey Plan & DQO Summary, and more.
- **AI Document Co-Pilot**: `/api/document-assist` — per-section NRC regulatory guidance with confidence levels.
- **Cross-Document Data Flows**: `useProjectHub.ts` + `HubAutoFill.tsx` facilitate data sharing between document builders.
- **Command Log**: Centralized notes, tasks, agent communication, webhook processing.
- **Supply Chain Intelligence**: Vendor contacts, action items, regulatory gaps, AI report building.
- **Issue Log**: Formal risk materialization pathway with CRUD for active issues.
- **Risk Report Generator**: Monthly risk management report from Risk Register, Issue Log, EVM Snapshots.
- **Cross-App localStorage Data Bridges**: Bidirectional flows between Guardian QS, AutoSpec, Kojie.works.
- **Program Dashboard KPIs**: Fund Coverage %, Risk EMV, Business Development Pipeline, Operations Intelligence, Infrastructure Reliability, Supply Chain Risk.
- **CMII Configuration Management Vault**: EIA-649C, ASME NQA-1 Req.3, 10 CFR 50.59, DOE O 413.3B — 7 tables, full lifecycle, baseline diff, Sweep 28–30.1.
- **Trust / Self-Compliance page** (`/trust`): Public-facing self-compliance posture — NIST CSF 2.0 Tier 3, IEC 62443-3-3 SL-T 2, NIST AI RMF, 10 CFR 73.54 CDA self-screen.
- **Math Verification Layer** (`/math-verification`): Four-gate statistical pipeline — Numerical Consensus (CV ≤ 1.0%), Modified Z-score outlier rejection (|Mᵢ| > 3.5), Fleiss' κ ≥ 0.75, Vote Quorum ≥ ⌈3n/4⌉.
- **Audit Trail page** (`/audit-trail`): SHA-256 hash-chain receipt viewer, 4-block chain, "Why a hash chain not a log file" value-prop.
- **About page** (`/about`): Unified VAS brand story — deployed across Kojie Tools, AutoSpec, Guardian QS.
- **RTOS SDK Validator**: Static scan + AI guidance for VxWorks/ARTOS portability; Gemini 2.5 Flash proxy.
- **Guardian Posse VeriGate CRTA Pipeline** (`/pipeline`): Live 5-attack-mode demo (clean, drift, inject, crta_forge, chain_break), ledger, receipt stream, adversarial-verifier duality table.
- **Guardian Posse Readiness Ladder** (`/readiness`): L0–L4 shared model in `readiness.ts`, single source of truth for `/readiness`, `/cmmc`, terminal.
- **Talent Scout**: BEM-calibrated matching, DisciplineId taxonomy, sitemap.xml, llms.txt.
- **Sweep 26–30.1 (TS Hardening, Nuclear CM, CMII)**: Progressive hardening passes closing architect review items.
- **Offline Local-Model Export Edition** (`docs/offline-edition/`): self-hosted deployment target for users outside the hosted whitelist — full local run (Postgres + monorepo, no Replit dependency), AI proxy swappable to a local OpenAI-compatible model server (Ollama/LM Studio/MLX) via `AI_PROVIDER_DEFAULT=local`, model/hardware guidance for 48GB unified memory, and MLX-LM LoRA fine-tuning tooling (`export:offline-training-data` + `scripts/offline/mlx-lora-finetune.sh`). One-click install: `scripts/offline/install.sh` (installs Postgres + Ollama, creates the DB, writes `.env.offline`) then `scripts/offline/start.command` (macOS double-click) / `start.sh` to launch — not a signed/notarized app, an idempotent installer + launcher pair.

---

## External Dependencies

- **Replit Object Storage**: GCS-backed via `@google-cloud/storage`.
- **AI Model Providers**: xAI Grok Vision, OpenAI GPT-4o Vision, Google Gemini 2.5 Flash Vision, Anthropic Claude Sonnet Vision.
- **PostgreSQL**: Relational database (Drizzle ORM).
- **Uppy v5**: Client-side file upload.
- **Sharp**: Image processing.
- **Recharts**: Charting.
- **Framer Motion**: Animation.
- **React Dropzone**: File drop component.
- **date-fns**: Date utilities.
- **TensorFlow.js**: In-browser ML.
- **Live External APIs (proxied)**: IAEA NuDat 3 / ENSDF, USGS Seismic Hazard, NIST Chemistry WebBook, USDA NRCS SSURGO, BLS Public API v2, US Treasury Yield Curve, NY Fed, NCRP Report No. 160, EPA RadNet, EPA ECHO, NOAA PFDS Atlas 14, EIA API, Census Bureau Geocoder.
- **Isabelle 2024**: Formal proof checker (offline; not a runtime dependency and **not pinned in the Nix environment** — removed to keep the deployment image under the 8 GiB limit). The committed `.thy` proofs stay sorry-free and machine-checkable by any standard Isabelle/HOL install; the `proofs:check` gate enforces this continuously via its source audit, and runs the full kernel build whenever Isabelle is installed (`PROOFS_ALLOW_MISSING_ISABELLE=1` lets it pass source-audit-only when Isabelle is absent, loudly reporting the skip).
