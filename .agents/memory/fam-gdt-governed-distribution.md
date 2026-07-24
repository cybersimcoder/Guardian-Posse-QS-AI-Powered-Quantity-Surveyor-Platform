---
name: FAM-GDT Governed Distribution Token Chain
description: Server-side installer token gate for SpiderClaw paywall + 10 GP patents for governed distribution evidence chain.
---

## Summary
FAM-GDT hardens the SpiderClaw paywall so no UI-only bypass is possible. Every installer download is a governed evidence event tied to an active Whop subscription.

## GP/PCM Range
- GP-#1065 through GP-#1074
- PCM-CXXXVIII through PCM-CXLVII
- Next free: GP-#1075, PCM-CXLVIII

## 10 Inventions
| Code | GP | Title |
|------|-----|-------|
| GDTK-CR | #1065 | Governed Distribution Token Key |
| GDTS-CR | #1066 | Governed Distribution Subscriber Seal |
| GDTA-CR | #1067 | Governed Distribution Access Receipt |
| GDTV-CR | #1068 | Governed Distribution Validity Gate |
| GDTL-CR | #1069 | Governed Distribution Lapse Revocation |
| GDTR-CR | #1070 | Governed Distribution Revocation Receipt |
| GDTP-CR | #1071 | Governed Distribution Provenance |
| GDTC-CR | #1072 | Governed Distribution Chain |
| GDTD-CR | #1073 | Governed Distribution Defense |
| GDTSD-CR | #1074 | Governed Distribution Standards Delineation |

## Key Files
- `artifacts/api-server/src/routes/spiderclaw-install.ts` — POST /api/spiderclaw/installer-token + GET /api/spiderclaw/install.sh
- `artifacts/api-server/src/routes/whop.ts` — webhook lapse revocation handler
- `artifacts/atombeam-grid/src/components/SpiderClawPaywallGate.tsx` — showInstallToken prop + InstallTokenPanel
- `artifacts/atombeam-grid/src/pages/GovernedDistribution.tsx` — FAM-GDT chain page at /governed-distribution
- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_1065–1074 appended at end

## showInstallToken Wired To
- GetSpiderclaw.tsx — 2 gates (install command + CTA curl pill)
- OnPremDeploy.tsx — TerminalDemo gate
- OfflineGovernanceProof.tsx — curl pill gate
- OfflineBusinessOps.tsx — curl pill gate
- NeurPacFieldTopology.tsx — encoder + decoder VPS install gates (T003)

## Architecture
- POST /api/spiderclaw/installer-token: Clerk Bearer auth → Whop subscription check → HMAC-SHA256 token → DB hash → returns curlCommand with 24h TTL
- GET /api/spiderclaw/install.sh?token=…: validates hash + TTL + IP + active membership → 302 redirect or JSON error
- POST /api/whop/webhook: HMAC-verified; membership.went_invalid/deleted/cancelled/expired → bulk revoke; membership.activated/renewed → restore
- DB table: spiderclaw_installer_tokens (id, token_hash, user_key, issued_at, expires_at, ip, used_at, revoked, revoke_reason)

**Why:** UI paywall alone can be bypassed by direct URL to the install script. Server-side token binding ensures only active subscribers can run the installer, and subscription lapse is automatically enforced without any UI interaction.
