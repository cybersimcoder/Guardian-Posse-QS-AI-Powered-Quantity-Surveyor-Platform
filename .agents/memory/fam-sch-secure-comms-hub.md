---
name: FAM-SCH Secure Comms Hub
description: GP invention family for the CRM Sovereign Secure Comms Hub — PQ channel composer, contact key binding, relay bridge.
---

# FAM-SCH — Sovereign Secure Comms Hub Family

**GP Numbers:** GP-#1743–#1745  
**Filed:** 2026-08-01  
**Next free:** GP-#1746

## Inventions

| GP# | Code | Title |
|-----|------|--------|
| GP-#1743 | SCSH-CR | Sovereign CRM Secure Comms Hub — CRM-native PQ channel composer bound to GP Relay |
| GP-#1744 | SCKB-CR | Contact-Record Key Binding Receipt — ML-KEM-768 session anchored to CRM contact/deal via CRTA |
| GP-#1745 | SCGR-CR | Secure Comms GP Relay Bridge — Zapier/MCP/Slack sovereignty channel over GP Relay |

## Implementation
- Page: `artifacts/guardian-crm/src/pages/SecureCommsHub.tsx`
- Nav: `artifacts/guardian-crm/src/components/layout/Layout.tsx` — "Secure Comms" → `/secure-comms`
- Route: `artifacts/guardian-crm/src/App.tsx`
- MeetingDetail: "Secure Channel" quick-link button added
- SalesAi: "Secure Comms Bridge" section (GP Relay / MCP / Slack cards + hub link) added before CTA

**Why:** CRM is becoming an admin CM records repo; sovereign comms needed to bind sales notes and meeting records to a PQC-encrypted relay chain (CMMC SC.L1-3.13.1).

**How to apply:** Next Secure Comms invention = GP-#1746. The Slack bridge is stubbed (needs SLACK_BOT_TOKEN + /api/relay/slack route). KEM round-trip is client-simulated (the real /api/rtos-pqc-kem route requires requireAdmin auth — not callable from CRM frontend directly).
