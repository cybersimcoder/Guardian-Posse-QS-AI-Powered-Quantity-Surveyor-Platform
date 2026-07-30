---
name: FAM-ARC Automated Rapid Certification Suite
description: ARCS™ Pi-mesh certification chain — GP-#1493–#1502; DARPA ARCOS-inspired; authContext.tsx offline Clerk fix root cause
---

## FAM-ARC — ARCS™ Suite (GP-#1493–#1502)

**Why:** User asked about DARPA ARCOS (Automated Rapid Certification of Software, BAA-HR001119S0013) and wanted Pi mesh software certified offline.

**Inventions:**
- ARCMR-CR GP-#1493 Machine-Readable Assurance Case Generator (JSON-LD / GSN)
- ARCPI-CR GP-#1494 Pi Node Self-Certification Boot Attestation
- ARCMN-CR GP-#1495 Mesh Certification Coordinator
- ARCEC-CR GP-#1496 Automated Evidence Harvester
- ARCDV-CR GP-#1497 Delta Verification Engine
- ARCOC-CR GP-#1498 Offline Certification Bundle
- ARCBV-CR GP-#1499 Formal Proof Bridge (SMT/Isabelle)
- ARCRP-CR GP-#1500 Rapid Re-Certification Pipeline
- ARCAM-CR GP-#1501 Assurance Manifest Seal
- ARCSD-CR GP-#1502 Suite Definition Compliance Receipt

**Next free GP:** #1503

**Files:**
- Page: `artifacts/guardian-qs/src/pages/ArcCertification.tsx`
- Route: `/arc-certification` in App.tsx + Sidebar (under "AI Governance through Alignment")
- API routes: `artifacts/api-server/src/routes/arc.ts` → mounted via `router.use(arcRouter)` in index.ts
- OTComply receipt: added to `otcomply-intelligence.ts` at `/arc/suite-receipt`
- End-to-end cert script: `scripts/arc/certify-pi-node.sh` (7-phase air-gap native)

## Clerk Offline Fix — authContext.tsx root cause

**Problem:** `AuthProvider` unconditionally called `useClerk()` and `useUser()` — both require a ClerkProvider ancestor. In offline mode OfflineApp renders AuthProvider without ClerkProvider → crash.

**Fix:** Split into `OnlineAuthProvider` (calls Clerk hooks) and outer `AuthProvider` that checks `isOfflineMode = !import.meta.env.VITE_CLERK_PUBLISHABLE_KEY`. When offline, returns stub `AuthContext.Provider` directly — no Clerk hooks called.

**How to apply:** Any component that calls Clerk hooks must either be: (a) rendered inside ClerkProvider, or (b) conditionally skipped via isOfflineMode. Never call useClerk/useUser at the top level of a component that might render without ClerkProvider.

**atombeam-grid:** Already handled correctly — `if (!clerkPubKey) return <AppInner />` keeps `PostHogIdentifier` (which uses `useUser`) inside ClerkProvider only.
