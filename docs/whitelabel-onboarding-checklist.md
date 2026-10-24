# White-Label Customer Onboarding Checklist
**Guardian Posse Platform · CMII Process Document**
*Version 1.0 · 2026-07-25 · Owner: Engineering*

---

> **Process rule:** Write down what you will do. Then do what you wrote down. Every checkbox below must be marked before the deployment goes live. This document is the source of truth — if reality diverges from it, update this document first.

---

## Phase 0 — Pre-Flight: Gather Everything Before Touching Anything

Before a single file is changed, collect every item in this table from the customer. Nothing in Phase 1+ is blockable if this phase is complete.

| # | Item | Where It Comes From | Notes |
|---|------|---------------------|-------|
| 0.1 | Customer brand name (short) | Customer brief | e.g. "AcmeCorp" |
| 0.2 | Customer brand name (legal) | Customer brief | e.g. "Acme Corporation, LLC" |
| 0.3 | Primary brand color (hex) | Brand guide | Replaces `#00E5FF` |
| 0.4 | Secondary / accent color (hex) | Brand guide | Replaces `#F2A900` |
| 0.5 | Logo file (SVG + PNG, transparent) | Brand guide | min 512×512 |
| 0.6 | Favicon (ICO or PNG 32×32) | Brand guide | |
| 0.7 | Primary domain | Customer | e.g. `app.acmecorp.com` |
| 0.8 | API subdomain | Customer | e.g. `api.acmecorp.com` |
| 0.9 | Company address (for email footer) | Customer | CAN-SPAM required |
| 0.10 | Admin email addresses (all team members) | Customer | These become ADMIN_EMAILS |
| 0.11 | From-address email (transactional mail) | Customer IT | e.g. `platform@acmecorp.com` |
| 0.12 | Calendly / booking link | Customer | Welcome email CTA |
| 0.13 | Stripe account (live keys) | Customer Stripe | Or GP provisions |
| 0.14 | Whop account access | Customer / GP | Product + plan IDs |
| 0.15 | Twilio account SID + Auth Token | Customer / GP | Voice + SMS |
| 0.16 | ElevenLabs API key | Customer / GP | TTS voice |
| 0.17 | Resend API key (verified domain) | Customer IT | Domain DNS record needed |
| 0.18 | OpenAI API key | Customer / GP | |
| 0.19 | Gemini API key | Customer / GP | |
| 0.20 | Anthropic API key | Customer / GP | |
| 0.21 | OtComply API key + Node key | OtComply partner | Nucleus field auth |
| 0.22 | Nucleus encoder URL | Customer / GP | e.g. `https://api.acmecorp.com` |
| 0.23 | Nucleus decoder URL | Customer / GP | e.g. `https://vps2.acmecorp.com` |
| 0.24 | List of features to enable/disable | Customer brief | Paywall tiers, verticals, etc. |

**Checkpoint:** All 24 items collected and stored in the GP secure credential vault before proceeding.

---

## Phase 1 — Fork & Infrastructure

- [ ] **1.1** Fork the main Replit project into a new Replit workspace named `[customer-slug]-platform`
- [ ] **1.2** Set the Replit workspace to **private** before any config begins
- [ ] **1.3** Confirm `pnpm install` succeeds in the new workspace with zero errors
- [ ] **1.4** Confirm all workflow runners start (api-server, each artifact web server)
- [ ] **1.5** Provision a **dedicated PostgreSQL database** for this customer — never share the GP main DB
- [ ] **1.6** Record the new `DATABASE_URL` in the credential vault

---

## Phase 2 — Secrets & Environment Variables

Set every secret via Replit Secrets (never hardcode). Work through this list top to bottom. After each group, restart the api-server workflow and confirm no startup errors.

### Database
- [ ] **2.1** `DATABASE_URL` → customer's dedicated PostgreSQL connection string

### Authentication (Clerk)
- [ ] **2.2** Create a **new Clerk application** for this customer (never reuse GP's Clerk tenant)
- [ ] **2.3** `CLERK_SECRET_KEY` → from new Clerk app
- [ ] **2.4** `CLERK_PUBLISHABLE_KEY` → from new Clerk app (also update `VITE_CLERK_PUBLISHABLE_KEY` in each artifact's `.env`)
- [ ] **2.5** In the Clerk dashboard: enable Email/password + Google OAuth (or per customer preference)
- [ ] **2.6** In the Clerk dashboard: set the **allowed origin** to the customer's domain

### AI Providers
- [ ] **2.7** `OPENAI_API_KEY` → customer key (or GP pooled key if contracted)
- [ ] **2.8** `GEMINI_API_KEY`
- [ ] **2.9** `ANTHROPIC_API_KEY`

### Payments
- [ ] **2.10** `STRIPE_SECRET_KEY` → customer's live Stripe key
- [ ] **2.11** `STRIPE_WEBHOOK_SECRET` → from Stripe dashboard after registering webhook endpoint
- [ ] **2.12** `WHOP_WEBHOOK_SECRET` → from Whop dashboard

### Communications
- [ ] **2.13** `RESEND_API_KEY` → customer's verified Resend domain key
- [ ] **2.14** `TWILIO_ACCOUNT_SID` → customer Twilio
- [ ] **2.15** `TWILIO_AUTH_TOKEN`
- [ ] **2.16** `TWILIO_PHONE_NUMBER` → provisioned outbound number
- [ ] **2.17** `ELEVENLABS_API_KEY`

### Nucleus Codec / Field Nodes
- [ ] **2.18** `OTCOMPLY_API_KEY` → fresh key from OtComply for this customer's node
- [ ] **2.19** `OTCOMPLY_NODE_KEY` → node registration secret (separate from API key)
- [ ] **2.20** `NUCLEUS_ENCODER_URL` → customer encoder VPS URL (default: `http://localhost:7340` in dev)
- [ ] **2.21** `NUCLEUS_DECODER_URL` → customer decoder VPS URL (default: `http://localhost:7341` in dev)
- [ ] **2.22** `AUTHENTIA_API_KEY` → if customer uses Authentia C2 bridge

### Verifier Signing
- [ ] **2.23** Generate a **new verifier signing key** for this customer:
  ```bash
  pnpm --filter @workspace/api-server run gen:verifier-assets
  pnpm --filter @workspace/api-server run gen:verifier-signature
  ```
  Store the public key in `artifacts/verified-legal-ai/public/verifier-public-key.pem`. Never reuse GP's signing key.

**Checkpoint:** `pnpm --filter @workspace/api-server exec tsc -p tsconfig.json --noEmit` passes with no errors after all secrets are set.

---

## Phase 3 — Authentication & Access Control

### Admin Email List
- [ ] **3.1** Open `lib/admin-emails/src/index.ts`
- [ ] **3.2** Replace the GP admin email list with the customer's admin emails (from 0.10)
- [ ] **3.3** Remove all `@guardianposse.com` and `@kojie.works` entries
- [ ] **3.4** Add the GP delivery/support email (`support@guardianposse.com`) only if the customer contract includes GP managed support
- [ ] **3.5** Rebuild the shared lib: `pnpm --filter @workspace/admin-emails run build`

### CORS & Allowed Origins
- [ ] **3.6** Open `artifacts/api-server/src/app.ts`
- [ ] **3.7** In the `ALLOWED_ORIGINS` array (lines ~36–51), add the customer's domains:
  - `https://app.acmecorp.com`
  - `https://*.acmecorp.com`
  - Keep `*.replit.dev` / `*.replit.app` for dev/staging
  - Remove `kojie.works`, `guardianposse.com`, `gpcybersecurity.com` if pure white-label
- [ ] **3.8** If keeping GP branding (co-brand), leave GP origins in place

### Clerk Proxy Host
- [ ] **3.9** In `artifacts/api-server/src/app.ts`, update `publishableKeyFromHost()` to map the customer domain to the new Clerk publishable key
- [ ] **3.10** In each frontend artifact's Vite config, set `VITE_CLERK_PUBLISHABLE_KEY` to the customer key

---

## Phase 4 — Database Bootstrap

Run these in order. Each step is idempotent — safe to re-run.

- [ ] **4.1** Run DB migrations: `pnpm --filter @workspace/db run migrate` (or `drizzle-kit push` via raw SQL script)
- [ ] **4.2** Confirm all tables created: `audit_logs`, `projects`, `gp_receipts`, `kev_catalog`, `kev_scorecard`, `whop_memberships`, `whop_trial_usage`, `nucleus_keys`, `nucleus_field_nodes`, `nucleus_receipts`, `candidates`, `companies`, `job_postings`, `saved_jobs`, `recruiting_sessions`
- [ ] **4.3** Seed lookup / reference tables if applicable (NRC reactor list, NIST control families)
- [ ] **4.4** Confirm audit log table has HMAC key column initialized
- [ ] **4.5** Run the KEV ingest to pre-populate the vulnerability catalog:
  ```bash
  curl -X POST https://api.acmecorp.com/api/kev/ingest \
    -H "Authorization: Bearer <admin-token>"
  ```
- [ ] **4.6** Verify row counts: `kev_catalog` should have ≥ 1,600 rows after first ingest

---

## Phase 5 — Branding & Domain

### Brand Tokens
- [ ] **5.1** Open `lib/brand-tokens/src/palette.ts`
- [ ] **5.2** Replace `#00E5FF` (neon cyan) with customer primary color
- [ ] **5.3** Replace `#F2A900` (amber gold) with customer secondary color
- [ ] **5.4** Rebuild: `pnpm --filter @workspace/brand-tokens run build`

### Logos & Wordmarks
- [ ] **5.5** Replace `artifacts/guardianposse-grid/public/guardian-posse-logo.png` with customer logo
- [ ] **5.6** Replace the wordmark in every artifact's `App.tsx` or `Layout.tsx` — search codebase for `KOJIE.WORKS`, `GUARDIAN POSSE`, `Kojie AI`, `Guardian Posse` and update each
- [ ] **5.7** Replace favicon: `artifacts/*/public/favicon.ico`
- [ ] **5.8** Update `<meta name="description">` and `<title>` tags in each artifact's `index.html`

### Domain
- [ ] **5.9** In Replit: set the **custom domain** for each artifact:
  - `app.acmecorp.com` → kojie-tools (or primary artifact)
  - `legal.acmecorp.com` → verified-legal-ai
  - `talent.acmecorp.com` → kojie-talent-scout
  - `api.acmecorp.com` → api-server
- [ ] **5.10** Configure DNS at the customer's registrar (CNAME records pointing to Replit)
- [ ] **5.11** Confirm TLS certificates issued (Replit handles this automatically)
- [ ] **5.12** Update Replit artifact `previewPath` slug if needed

### Nucleus Field Server Endpoints (in code)
- [ ] **5.13** Open `artifacts/api-server/src/lib/nucleusKeyProvisioner.ts`
- [ ] **5.14** Update `NUCLEUS_ENDPOINTS`:
  - `VPS_IN_URL`: `https://api.acmecorp.com`
  - `VPS_PT_URL`: customer's VPS-2 URL (or OtComply if using shared)
  - `VPS_CO_URL`: customer's compliance output VPS URL
- [ ] **5.15** Update the `.npmrc` registry line if customer will distribute Nucleus SDK packages:
  Change `@guardian-posse:registry` → `@acmecorp:registry`

---

## Phase 6 — Payments & Entitlements

### Stripe
- [ ] **6.1** In customer's Stripe dashboard: create products matching the GP tier structure (or customize)
- [ ] **6.2** Register webhook endpoint: `https://api.acmecorp.com/api/stripe/webhook`
- [ ] **6.3** Update `STRIPE_WEBHOOK_SECRET` with the new signing secret

### Whop
- [ ] **6.4** In Whop dashboard: create the customer's company and products
- [ ] **6.5** Open `artifacts/api-server/src/routes/whop.ts`
- [ ] **6.6** Update `COMPANY_ID` to the customer's Whop company ID
- [ ] **6.7** Update the `PRODUCTS` map — replace all GP plan/product IDs with customer's:
  - Talent Scout plan ID
  - Legal AI plan ID
  - AI Governance plan ID
  - Cybersecurity plan ID
- [ ] **6.8** Register Whop webhook: `https://api.acmecorp.com/api/whop/webhook`
- [ ] **6.9** Create a test Whop membership and verify the trial flow works end-to-end

### Free Trial Limits
- [ ] **6.10** Confirm `whop_trial_usage` table is fresh (zero rows) for the new customer DB
- [ ] **6.11** Confirm the 5-free-action trial counter resets correctly per user

---

## Phase 7 — Email & Communications

### Resend
- [ ] **7.1** In Resend: add the customer domain and verify DNS (SPF, DKIM, DMARC)
- [ ] **7.2** Open `artifacts/api-server/src/emailService.ts`
- [ ] **7.3** Update `from` address: `"AcmeCorp <platform@acmecorp.com>"`
- [ ] **7.4** Update the company name in email footers (CAN-SPAM: address block)
- [ ] **7.5** Update the Calendly link in the welcome email to the customer's booking link
- [ ] **7.6** Update the Stripe customer portal URL to the customer's Stripe portal link
- [ ] **7.7** Send a test OTP email to each admin address and confirm delivery + formatting

### Twilio / Voice
- [ ] **7.8** In Twilio: configure the outbound caller ID for the customer
- [ ] **7.9** Update webhook URLs in Twilio console to `https://api.acmecorp.com/api/voice/*`
- [ ] **7.10** Run a test outbound call and verify HMAC webhook signature verification passes

---

## Phase 8 — Nucleus Codec Field Servers

The Nucleus Codec status widget on the dashboard requires two running field-server processes. In dev they're optional (the widget just shows amber). For production they are required.

- [ ] **8.1** Provision two VPS nodes (or reuse existing if customer has them):
  - Encoder node: `NUCLEUS_ENCODER_URL`
  - Decoder node: `NUCLEUS_DECODER_URL`
- [ ] **8.2** Install the Nucleus field server on each node:
  ```bash
  bash <(curl -s https://api.acmecorp.com/nucleus-sdk/install.sh)
  ```
- [ ] **8.3** Provide each node with the `OTCOMPLY_API_KEY` and `OTCOMPLY_NODE_KEY`
- [ ] **8.4** Start the field servers: `bash scripts/offline/start.sh`
- [ ] **8.5** Confirm registration:
  ```bash
  curl https://api.acmecorp.com/api-server/api/nucleus/field/nodes
  ```
  Both encoder and decoder should appear with `status: "active"`
- [ ] **8.6** Confirm the dashboard widget turns **green** (both nodes up, chain receipts flowing)
- [ ] **8.7** Confirm `kev_scorecard` table is receiving CRTA receipts from the codec chain

---

## Phase 9 — Content & Compliance Customization

### Legal / Patent Attribution
- [ ] **9.1** Decide with the customer: **co-brand** (GP patents visible) vs **pure white-label** (GP IP hidden)
- [ ] **9.2** If pure white-label: remove or replace patent wall references; do NOT remove GP patent numbers from underlying code comments (IP remains GP's)
- [ ] **9.3** Update the "About" page / team page with the customer's team data (`team.ts`)
- [ ] **9.4** Update or remove `replit.md` project overview for the customer workspace
- [ ] **9.5** Update any hardcoded `gpcybersecurity.com` URLs in the UI to the customer's domain (grep the codebase)

### Feature Flags
- [ ] **9.6** Decide which artifact tabs / verticals to expose (Nuclear D&D, Legal AI, Talent Scout, etc.)
- [ ] **9.7** Disable or hide any verticals not in scope (comment out routes in App.tsx or gate with env flag)
- [ ] **9.8** Confirm the Whop paywall tiers match what's enabled

### Verifier Assets
- [ ] **9.9** Confirm the verifier hash surface is updated after any UI/content changes:
  ```bash
  pnpm --filter @workspace/api-server run gen:verifier-assets
  pnpm --filter @workspace/api-server run gen:verifier-signature
  ```
- [ ] **9.10** Commit the new `verifier-public-key.pem` and `verifier-hashes.json` to the customer workspace

---

## Phase 10 — Smoke Tests (Every Item Must Pass)

Run these manually before handing off. Document the result (pass/timestamp) inline.

| # | Test | Expected | Result |
|---|------|----------|--------|
| 10.1 | `GET /api-server/api/health` | `{"status":"ok"}` | |
| 10.2 | `GET /api-server/api/nucleus/status` | HTTP 200 (encoder/decoder up or amber) | |
| 10.3 | `GET /api-server/api/nucleus/field/nodes` | Both nodes listed | |
| 10.4 | OTP email to each admin email | Delivered, renders correctly | |
| 10.5 | Admin login → OTP → `/api/auth/verify-otp` | `{active:true, isAdmin:true}` | |
| 10.6 | Non-admin login | `{active:true, isAdmin:false}` | |
| 10.7 | Whop free trial flow | 5 actions free, paywall on 6th | |
| 10.8 | Whop paid membership bypass | No paywall | |
| 10.9 | Legal AI demo → CRTA receipt generated | Receipt visible in chain | |
| 10.10 | KEV catalog loads | ≥ 1,600 exploits | |
| 10.11 | Nucleus key provisioning | Key returned + stored in DB | |
| 10.12 | Voice call (Twilio) | Connects, HMAC verified | |
| 10.13 | Custom domain resolves (HTTPS) | Green lock, no mixed content | |
| 10.14 | CORS: cross-origin fetch from customer domain | 200, not blocked | |
| 10.15 | CORS: fetch from unauthorized origin | 401/403 | |
| 10.16 | Favicon and wordmark show customer brand | Visual check | |
| 10.17 | `pnpm --filter @workspace/api-server exec tsc --noEmit` | 0 errors | |
| 10.18 | Enclave egress test | All PASS | |
| 10.19 | Proofs check | PASS | |
| 10.20 | Security audit | 0 critical/high findings | |

---

## Phase 11 — Go-Live

- [ ] **11.1** Set all Replit artifacts to **always-on / autoscale** (production deployment)
- [ ] **11.2** Confirm `DATABASE_URL` points to production DB (not dev/staging)
- [ ] **11.3** Confirm Stripe is in **live mode** (not test mode)
- [ ] **11.4** Confirm Whop webhooks are pointed at production URL
- [ ] **11.5** Confirm Clerk is in **production** mode (not development)
- [ ] **11.6** Remove any `console.log` or debug output that leaks PII or keys
- [ ] **11.7** Send the customer's team a "platform ready" email with:
  - Login URL
  - Admin OTP setup instructions
  - PDF of this checklist (marked complete)
  - Emergency contact for GP support
- [ ] **11.8** Record go-live timestamp in the CMII vault entry for this customer

---

## Phase 12 — Handoff & Ongoing Maintenance

### What Renews / Rotates

| Item | Frequency | Owner | Action |
|------|-----------|-------|--------|
| OTCOMPLY_API_KEY | Per contract | GP + OtComply | Rotate in Replit Secrets + update field nodes |
| Clerk signing keys | Clerk auto-rotates | Clerk | No action needed |
| RESEND_API_KEY | Annual | Customer IT | Update Replit Secret |
| STRIPE_WEBHOOK_SECRET | If webhook URL changes | Customer / GP | Regenerate in Stripe dashboard |
| Nucleus Codec verifier key | Per major release | GP Engineering | Re-run gen:verifier-assets |
| ADMIN_EMAILS list | As team changes | GP Engineering | Edit lib/admin-emails + rebuild |
| KEV catalog | Auto (nightly ingest) | API server | Monitor `kev_catalog` row count |
| Whop plan IDs | If plans are restructured | Customer / GP | Update whop.ts |
| SSL/TLS certs | Auto (Replit manages) | Replit | No action unless custom cert |

### What Carries Over From GP (Never Replace)

These items are GP IP and must NOT be replaced even in a white-label:
- Patent numbers and GP-# markers in code comments
- CRTA chain algorithm and receipt format
- VeriGate chain-head logic
- Enclave egress guard rules
- Proofs / Isabelle formal logic source files

---

## CMII Vault Entry Template

When filing this deployment in the CMII vault, use the following record:

```
CMII Record Type:      Customer Deployment
Customer ID:           [CUST-XXXX]
Deployment Date:       [YYYY-MM-DD]
Platform Version:      GP-#[last patent] · PCM-[last roman numeral]
Admin Emails:          [list]
Primary Domain:        [domain]
DB Instance:           [db-identifier]
Clerk App ID:          [clerk app id]
Whop Company ID:       [whop company id]
Checklist Completed:   [GP Engineer name] on [date]
All Smoke Tests Pass:  YES / NO
Go-Live Timestamp:     [ISO 8601]
GP Support Contact:    [name + email]
Next Review Date:      [date + 12 months]
```

---

*Guardian Posse, LLC · White-Label Onboarding Process · CMII-WL-001*
*This document is a controlled process record. Any change requires a new revision and CMII vault update.*
