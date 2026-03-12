# Guardian Posse QS — AI-Powered Quantity Surveyor Platform

## Overview

Full-stack web application for AI-powered construction quantity surveying. Uses multi-model vision AI with agent consensus to count, measure, and verify installed quantities on construction sites. Connected to Guardian Posse ecosystem.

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
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Application Features

### Core Concept: Agent Consensus
4 AI agents independently analyze construction photos and reach statistical consensus:
- **SecuritySentinel** (Grok Vision) — Image integrity, chain of custody
- **AiOracle** (GPT-4o Vision) — Object identification, predictive estimates
- **DataWizard** (Gemini 2.5 Flash) — Statistical analysis, consensus calculations
- **ComplianceChief** (Claude 3.5 Sonnet) — Standards validation, precise counting

Consensus protocol: Mean, Median, StdDev → Agreement level (UNANIMOUS/STRONG/MODERATE/DISPUTED) → Sovereign 144 verification hash

### Pages
1. **Projects Dashboard** (`/`) — All construction projects with photo counts, completion %
2. **Project Detail** (`/projects/:id`) — Overview with stats, quick actions
3. **Photo Library** (`/projects/:id/photos`) — Organized by building/wing/floor with upload
4. **Ask a Question** (`/projects/:id/ask`) — Natural language interface with AI agent analysis
5. **Measurement Dashboard** (`/projects/:id/measurements`) — BOQ progress bars, charts, alerts
6. **Progress Claims** (`/projects/:id/claims`) — Payment claims management
7. **Reports** (`/reports`) — Weekly/monthly/variance/deficiency reports
8. **Settings** (`/settings`) — Project config, integrations, AI model settings

### Database Tables
- `qs_projects` — Construction projects
- `qs_photo_sets` — Photo sets organized by building/wing (Multivista format)
- `qs_photos` — Individual photos with GPS, panorama flag, analysis status
- `qs_measurements` — AI measurements with agent results JSON, consensus data
- `qs_questions` — NL questions with parsed intent, agent breakdown, consensus stats
- `qs_boq_items` — Bill of Quantities per trade (electrical, mechanical, structural)
- `qs_progress_claims` — Monthly progress payment claims with Sovereign 144 hash
- `qs_analysis_jobs` — Background vision analysis job tracking

### Branding (Guardian Posse)
- Primary: Teal (#00ffc8), Cyan (#00e4ff), Gold (#d4a843)
- Construction accent: Safety Orange (#FF6B00)
- Background: Dark (#0a0f1c)
- Fonts: Space Mono (measurements), Inter (body)

## API Routes

All routes under `/api/`:
- `GET/POST /projects` — List/create projects
- `GET /projects/:id` — Get project
- `GET /projects/:id/stats` — Project statistics
- `GET/POST /projects/:projectId/photosets` — Photo sets
- `GET /projects/:projectId/photos` — Photos
- `GET /projects/:projectId/measurements` — Measurements
- `GET/POST /projects/:projectId/questions` — Questions (POST triggers AI analysis)
- `GET /questions/:id` — Poll question for answer
- `POST /photos/:id/analyze` — Trigger vision analysis job
- `GET /analysis/:jobId` — Poll analysis job status
- `GET/POST /projects/:projectId/boq` — BOQ items
- `GET/POST /projects/:projectId/claims` — Progress claims
- `POST /photos/upload` — Upload photo

## TypeScript & Composite Projects

- Typecheck from root: `pnpm run typecheck`
- Codegen: `pnpm --filter @workspace/api-spec run codegen`
- DB push: `pnpm --filter @workspace/db run push`

## Demo Data

Seeded project "Project Liano (10001 Lima Road)" with:
- 11 photo sets (Building 1 & 2, Multivista format, 1,046 total photos)
- 12 BOQ items across electrical/mechanical/structural/finishes trades
- 6 measurements with 4-agent consensus data
- 4 sample questions (3 answered, 1 analyzing)
