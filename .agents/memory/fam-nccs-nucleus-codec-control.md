---
name: FAM-NCCS Nucleus Codec Control Suite
description: GP-#1135–#1140 — embedded codec mode, Start/Stop controls, animated demo panel, super admin tier
---

# FAM-NCCS — Nucleus Codec Control Suite

## Patents
- GP-#1135 NFSC — Nucleus Field Server Control (start/stop lifecycle routes)
- GP-#1136 NCLA — Nucleus Codec Live Animation (animated demo panel)
- GP-#1137 NECB — Nucleus Embedded Codec Bridge (in-process NC2-LZ77 singleton)
- GP-#1138 NVAM — Nucleus Vertical Adaptability Manager (per-vertical feature gates)
- GP-#1139 NSAD — Nucleus Super Admin Delegation (tiered permission layer)
- GP-#1140 SD-CR — Chain receipt for the suite
- **Next free: GP-#1141**

## Key Files
- `artifacts/api-server/src/lib/embeddedCodec.ts` — singleton state + nc2Encode/nc2Decode; imported by both nucleus-proxy.ts and nucleus-field-server.ts
- `artifacts/api-server/src/routes/nucleus-field-server.ts` — POST /nucleus/field-server/start|stop, GET /nucleus/field-server/state (admin-gated)
- `artifacts/api-server/src/routes/nucleus-proxy.ts` — checks embeddedCodec.active before forwarding to external VPS; status returns embedded state when active
- `artifacts/guardian-qs/src/components/NucleusStatus.tsx` — pulse dots + admin Start/Stop buttons; super-admin sees chain-depth + nodeId
- `artifacts/guardian-qs/src/components/NucleusCodecPanel.tsx` — animated NC2-LZ77 demo; 3 sample payloads; framer-motion byte-flow + compression bar; POST /api/nucleus/encode + decode round-trip

## Architecture
- `embeddedCodec` singleton is the shared truth: nucleus-proxy reads `.active` to decide embedded vs. external routing
- When embedded off → proxy tries `NUCLEUS_ENCODER_URL` (localhost:7340) and `NUCLEUS_DECODER_URL` (localhost:7341)
- When embedded on → encode/decode/status all run in-process; no VPS needed
- Routes mounted: `router.use(nucleusFieldServerRouter)` immediately after `router.use(nucleusProxyRouter)` in routes/index.ts

## Super Admin Tier
- `lib/admin-emails/src/index.ts`: `SUPER_ADMINS` array + `isSuperAdminEmail()` export
- `artifacts/api-server/src/middleware/security.ts`: `requireSuperAdmin` middleware (imports `isSuperAdminEmail`)
- Frontend: `isAdminEmail` controls Start/Stop visibility; `isSuperAdminEmail` controls chain-depth/nodeId display
- Both emails: `kojie@guardianposse.com`, `kojie@kojie.works`

**Why:** External VPS field servers are often offline in dev. Embedded mode lets Kojie demo the codec live from the dashboard without spinning up Go servers. Super admin tier separates platform-owner authority from the broader admin team.
