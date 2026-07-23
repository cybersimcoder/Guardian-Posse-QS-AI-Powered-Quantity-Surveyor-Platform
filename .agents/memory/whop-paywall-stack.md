---
name: Whop paywall stack
description: Whop paywall implementation — 5 free trial uses then paid subscription for Talent Scout and Legal AI.
---

# Whop Paywall Stack

## Products & Plans (live on Whop)
- Talent Scout:      `prod_cSTbjkYxnNAou` / `plan_LYNghcysjSh9S` — $49/mo
- Legal AI:          `prod_2jDPFuj0k9mSJ` / `plan_lwNz80U7lNHce` — $39/mo
- Bundle (TS+LA):    `prod_MFh9bNtfZ5RMV` / `plan_HUz0zy6a7jFTC` — $69/mo (both apps)
- Guardian QS:       `prod_mxlcskBnf1o1S` / `plan_gpjuNUnxjyKSF` — $99/mo
- AI Governance:     `prod_mf4Ic0zoUhGwb` / `plan_0FNBNpaPkLJFe` — $249/mo
- Cybersecurity:     `prod_DJMSmIjPYR3Cf` / `plan_ArChbEgBnLxN9` — $199/mo
- Company: `biz_zZRPw0dOeSuWYS`
- IDs hardcoded as fallback in whop.ts; env vars WHOP_* (shared)
- Whop API: POST /api/v1/products (title, company_id) + /api/v1/plans (product_id, billing_period: 30, base_currency: usd, initial_price: N, renewal_price: N) — prices in DOLLARS not cents

## DB Tables (raw SQL, not Drizzle schema)
- `whop_memberships (id, user_key, product_key, whop_checkout_config_id, whop_plan_id, active, created_at, updated_at)`
- `whop_trial_usage (id, user_key, product_key, usage_count, created_at, updated_at)` — UNIQUE(user_key, product_key)
- user_key = Clerk userId (from getAuth(req)) OR verifiedEmail fallback

## API Routes (api-server/src/routes/whop.ts)
- `GET  /api/whop/access?productKey=` — check subscription + trial remaining
- `POST /api/whop/checkout` — create Whop checkout config, return purchaseUrl
- `POST /api/whop/activate` — verify payment via list_payments, store membership
- `POST /api/whop/trial/use` — increment trial counter, return new status

## Auth Pattern
- Server: `getAuth(req)` from `@clerk/express` for Clerk userId; fallback `(req as any).verifiedEmail`
- Frontend: `useSession().session?.getToken()` → Bearer token in Authorization header
- Bundle plan unlocks BOTH talent-scout AND legal-ai (checked in hasAccessToProduct())

## Frontend Integration
- Talent Scout: `PaywallGate` in `src/components/PaywallGate.tsx`; wired inside `Protected` component in App.tsx; `incrementOnMount=true` tracks page visits
- Legal AI: `PaywallGate` in `src/components/PaywallGate.tsx`; wraps `<main>` content in Demo.tsx; `recordTrialUse()` called after each successful run; reloads after trial exhaustion

## Whop API Client
- `artifacts/api-server/src/services/whopClient.ts` — fetches api_key from Replit connector proxy; caches 5min; resets cache on 401

## Trial Flow
1. User signs in → PaywallGate checks access (GET /api/whop/access)
2. If trialUsesRemaining > 0: show content + amber banner
3. After each use: POST /api/whop/trial/use (Talent Scout on mount, Legal AI after run)
4. When trialUsesRemaining === 0 && !isSubscribed: show PaywallModal
5. User clicks Subscribe → POST /api/whop/checkout → redirect to Whop
6. Whop redirects to app with ?checkoutConfigId=ch_xxx
7. PaywallGate detects param → POST /api/whop/activate → clears URL → grants access

**Why:** Track trial in our DB (not Whop trial_period_days) so 5 uses = 5 page visits or queries, not time-based.
