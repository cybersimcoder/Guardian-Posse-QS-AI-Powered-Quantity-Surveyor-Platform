---
name: ClaraNotes Clinical Documentation AI
description: Standalone react-vite artifact at /claranotes/ — AI-assisted SOAP notes, prior auth, appeals, summaries with human-in-the-loop approval gate.
---

## Architecture

- **Frontend**: `artifacts/claranotes/` — react-vite, Wouter router, teal/slate Clinical Clarity design system
- **Backend**: `artifacts/api-server/src/routes/claranotes.ts` — Express router mounted at `/api/cn/*`
- **DB tables**: `cn_cases`, `cn_outputs`, `cn_audit_log`, `cn_usage` (all `cn_*` prefix)
- **OpenAPI**: all `/cn/*` endpoints in `lib/api-spec/openapi.yaml`, hooks in `lib/api-client-react/src/generated/api.ts`

## Key design decisions

- **No real PHI**: "Sample data only" banner always visible; backend enforces synthetic-data gate
- **Human-in-the-loop mandatory**: outputs created as `draft`; `POST /cn/outputs/:id/approve` is the only path to `approved` status; export blocked on drafts
- **AI disclosure**: `AI_DISCLOSURE` string added to every generated output, non-dismissible on drafts
- **Phase 1 auth**: IP-based userId (no hard Clerk gate) so demo works without auth. Task #557 adds Clerk gate.
- **Usage cap**: free=20 req/mo, pro=200; enforced in backend before every AI call

## Known gotchas

- `lib/api-client-react` exports from `./src/index.ts` via `exports` field — but TypeScript project references use `dist/*.d.ts`. Must run `tsc` in `lib/api-client-react` after any codegen to update dist types.
- `getOrCreateUsage()` uses `INSERT ... ON CONFLICT DO UPDATE` to avoid duplicate key race on concurrent requests
- `@clerk/clerk-react` is NOT in claranotes package.json (Phase 1 intentional). Adding it requires `pnpm install` and Clerk wrapping in App.tsx + Layout.tsx (see Task #557).

## AI generation endpoints

All POST, require `{ symptoms?, notes?, … }` body:
- `POST /cn/cases/:id/generate/clinical-note` — SOAP note
- `POST /cn/cases/:id/generate/prior-auth` — prior authorization letter
- `POST /cn/cases/:id/generate/appeal` — denial appeal
- `POST /cn/cases/:id/generate/summary` — document summary
- `POST /cn/outputs/:id/refine` — refine an existing output
