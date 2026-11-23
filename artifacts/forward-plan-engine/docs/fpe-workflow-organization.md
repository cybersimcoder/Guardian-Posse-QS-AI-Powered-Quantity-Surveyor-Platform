# FPE workflow organization

Guardian Posse Forward Plan Engine turns project inputs into governed forward plans and reviewable deliverables. Navigation follows that workflow; it is not a technology catalogue.

## Default navigation (retained)

Workspace: Dashboard `/`, Projects `/projects`, Baseline Studio `/baseline-studio`, Project Intelligence `/intelligence`.

Per project (`/projects/:id/...`): Overview, Activity Register, Variance, Interrelations, Simulation (analytical Monte Carlo tool), Forward Plan, Action Queue, Spend Forensics, AI Governer (unchanged), Export Center.

Supporting access (optional operational capability): Pi Connect `/pi-connect`, Pi Fleet `/pi-fleet` (operational fleet view). Pi2 signed presence, signed evidence and fleet strip remain on the dashboard under "Supporting access", below planning content, with all existing warnings.

Ecosystem bar: PCM Chain and AI Governance Evidence only (Trust, Nucleus, About, Products removed). The dashboard header has no Pen Testing Pi CTA; Pi2 links and warnings remain in the Supporting access section.

## Hidden from default navigation (routes preserved)

`/agentic`, `/revenue`, `/clients`, `/upgrades` (SovereignPi product page), `/pi-fleet/defense-case`, `/samples/x326`, `/projects/:id/harvest-demo`. All still resolve by direct URL in `src/App.tsx`; no data or backend was removed. The list is exported as `HIDDEN_ROUTES` from `src/components/fpe/shell.tsx`.

## Capability evidence (hooks in `src/lib/api.ts`)

- Inputs: `useImportFpeFile` (xer, p6xml, csv_schedule, csv_cost, excel, json, wbs), `useCreateFpeProject`; Baseline Studio `useBsUpload`, `useBsGenerate`, `useBsGenerateSchedule`, `useBsGenerateRisks`, `useBsAsk`.
- Analysis: `useListFpeActivities`, `useGetFpeVariance`, `useGetFpeInterrelations`, `useGetFpeSimulation` / `useRunFpeSimulation`, `useGetFpeTornado`, `useGetFpeForensics`, `useGetFpePatternIntelligence`.
- Plan and deliverables: `useGetFpeForwardPlan`, `useExportFpeProject`, `useGenerateFpeWeeklyReport`.
- Portfolio: `useGetFpeDashboard`.

Outputs depend on imported data; the dashboard does not claim live results, device readiness, offline installation health or testing authorization.

## Tests

`pnpm --filter @workspace/forward-plan-engine test` (navigation: `src/components/fpe/shell.navigation.test.tsx`, `shell.test.tsx`, `src/pages/__tests__/dashboard.smoke.test.tsx`).
