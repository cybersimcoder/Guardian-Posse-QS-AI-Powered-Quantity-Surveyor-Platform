---
name: Clerk live MFA check for privileged admin routes
description: How to enforce MFA on a Clerk-gated admin route, and how to scope the readiness/evidence claim honestly when only one admin surface is covered.
---

`@clerk/backend` exposes `user.twoFactorEnabled` (boolean, reflects TOTP or backup-code enrollment) on the `User` object returned by `clerkClient.users.getUser(userId)`. Check it live per-request inside the admin gate (not cached at login/session-issue time) — enrollment can change between requests. On failure, return 403 with a machine-readable `code` (e.g. `"mfa_required"`) so frontends/tests can distinguish it from a plain auth failure.

This repo has at least three separate admin-gating mechanisms that don't share code:
1. `legal-verify.ts`'s `requireClerkAdmin` (Clerk session + allowlist) — the one wired for live MFA enforcement so far.
2. `middleware/security.ts`'s JWT-based `requireAuth`/`requireAdmin` — NOT MFA-gated.
3. `routes/auth.ts`'s `x-admin-key`-header routes — NOT MFA-gated, no Clerk identity at all.

**Why this matters for STRICT-HONESTY claims:** flipping a readiness/evidence artifact to "published" for "MFA enforced on admin access" would be an overclaim if only mechanism #1 is covered. The honest phrasing is scoped: "MFA evidenced on the Verified Legal AI admin surface... one privileged path, not every admin route in the monorepo." Widening the claim requires actually wiring MFA into #2 and #3, not just editing the readiness copy.

**How to apply:** before bumping a CMMC IA-family (or similar) readiness item based on an MFA check, grep for every distinct admin-gate implementation and confirm which ones are actually covered; keep the evidence note's scope language in lockstep with the real coverage.
