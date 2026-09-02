# Guardian Posse™ White-Label Delivery Package
## Brown Federal Services AI — Partner Configuration Guide

**Tier:** Professional Partner  
**Issued:** July 2026  
**Package version:** WL-1.0

---

## What this package contains

```
deploy/whitelabel/
├── DELIVERY.md          ← this file
├── env.whitelabel.template   ← all brand + integration env vars
├── branding.template.json    ← UI theme tokens to customize
└── c2-schema/
    └── telemetry-schema.json ← C2 telemetry input spec for your adapter layer
```

---

## Step 1 — Branding configuration

Fill out `env.whitelabel.template` with your brand values. These control:
- The platform name shown in all UI headers and reports
- Your support URL and contact email
- Your logo URL (served from your own CDN or internal asset server)
- Your NRC / CMMC license identifiers for pre-filled evidence headers

```bash
cp deploy/whitelabel/env.whitelabel.template deploy/.env.whitelabel
# Merge into your main deploy/.env or pass as Docker --env-file
```

---

## Step 2 — Deploy the stack

Follow the main offline deployment runbook at `docs/offline-deployment/RUNBOOK.md`.  
Additional whitelabel-specific environment variables are in `env.whitelabel.template`.

---

## Step 3 — Register your OTComply node

1. Log into the OTComply admin portal at `https://admin.otcomply.com`
2. Navigate to **Nodes → Register Node**
3. Select node type: **SpiderClaw-VPS-IN**
4. Copy the generated **Node Key** into your `OTCOMPLY_NODE_KEY` env var
5. Verify with: `curl http://your-server/api/spiderclaw/pipeline/status | jq .seals.node_key_provisioned`

---

## Step 4 — C2 telemetry adapter

If you are integrating Nucleus C2 session receipts with your command-and-control system,
see `deploy/whitelabel/c2-schema/telemetry-schema.json` for the exact JSON schema your
adapter must POST to `/api/nucleus/c2/ingest`.

The Guardian Posse C2 layer does NOT implement protocol adapters (Link 16, STANAG, MIL-STD-188).
Your engineering team writes the adapter; GP signs and chains the governance receipts.

---

## Delivery checklist

- [ ] Signed Partner Agreement received and countersigned
- [ ] `OTCOMPLY_NODE_KEY` provisioned
- [ ] Branding env vars configured (logo, name, support URL)
- [ ] Clerk organization provisioned (Guardian Posse delivers keys)
- [ ] Offline deployment stack healthy (all 5 services)
- [ ] First pipeline pull successful (`node_key_provisioned: true`)
- [ ] C2 telemetry schema reviewed and adapter scoping complete
- [ ] NRC 73.54 license number entered in `WL_NRC_LICENSE_ID`

---

## Support

- Priority support channel: Slack `#gp-partner-brownai` (access granted with Professional tier)
- Emergency: **+1 (xxx) xxx-xxxx** (in signed partner agreement)
- Guardian Posse delivery lead: via partner agreement cover page
