---
name: Kojie Hub tab structure + training pack auth
description: KojieHub.tsx tab layout, training pack auth gate, and DeployCard download pattern.
---

## Tab structure (as of 2026-08-05)
`activeTab` type: `"installation" | "pi-scripts" | "fleet-deploy"`, default `"installation"`.

| Tab | Label | Contents |
|---|---|---|
| installation | ⬇ Installation | SpiderClaw curl, Field Toolkit (Win/Portable/Linux), DCSA 3-platform, Pi Bootstrap Pi1/Pi2 |
| pi-scripts | ⌘ Pi Scripts | SovereignPi deploy cards, Nuclear/DOE/OT/medical/drone cards, search/filter |
| fleet-deploy | 🚀 Fleet Deploy | FleetDeployTab component (bulk deploy, WUP, recertify) |

## Training pack auth gate
`GET /api/kojie/training-pack/:domain` now requires `requireAuth` middleware (was public).
`DeployCard` uses `<TrainingPackButton domain={trainingPack} />` which fetches with `apiHeaders()` and triggers a blob download — NOT a plain `<a href>` anchor (which would 401).

## InstallationTab callback prop
`<InstallationTab onSwitchToScripts={() => setActiveTab("pi-scripts")} />` — the Pi Scripts link inside the tab calls this to switch tabs.

**Why:** Training packs contain proprietary JSONL data that should not be publicly accessible. The direct anchor approach bypassed auth when requireAuth was added. The fetch+blob pattern works with Bearer token auth.
