# gpcybersecurity.com Local Agent Relay — Implementation Plan
**Local logging, reporting, and cybersecurity capabilities, grounded in the Guardian Posse / NeurPac PCM portfolio**

Prepared: 2026-07-09
Status: DRAFT for operator review — see "Current Relay Status (Honest)" before acting on the "we're live" assumption.

---

## 0. Current Relay Status (Honest) — read this first

You asked for the relay posture to be updated to reflect "we've gone live and it works." I checked the running code and live logs before writing this plan, and the evidence does not yet support that claim:

- **Credentials ARE configured** in this environment: `CROSS_PLATFORM_SSO_SECRET`, `GP_RELAY_ID`, and `GP_RELAY_JWT_SECRET` are all set. Per the relay's own registration logic, that's enough to mark the session `registered: true` locally without even contacting GP.
- **But the live checkin loop (every 30s) is not succeeding.** It's receiving an HTML page back from `GP_BASE` (defaults to `https://guardianposse.com`) instead of a JSON response — the checkin has been failing this way continuously in this session's logs. That means the relay is not actually exchanging data with the Fleet API right now, regardless of what the credentials say.
- **I also found and fixed a real bug** in `GET /verigate/relay-status`: it was checking for `relayApiKey` specifically to report `mode: "live"`, but the static-credential path you're using (`GP_RELAY_ID` + `GP_RELAY_JWT_SECRET`) never sets `relayApiKey` — it sets `jwtSecret`. So the status endpoint was silently unable to ever report "live" under your configuration, even in a world where checkin was succeeding. That's fixed now (`live = relayId && (jwtSecret || relayApiKey)`), so once checkin actually succeeds, the status page will reflect it correctly.

**What I'm not doing:** flipping any documentation from "dormant" to "live" language. Per the project's own honesty rule (`/cmmc` etc. must say "wired but dormant," never "live," until GP's ingest endpoint is confirmed), I'd need to see one of these before updating that language:
1. A `[Relay] Registered with Guardian Posse` or successful JSON checkin log line, or
2. `GET /api/verigate/relay-status` returning `"mode": "live"` with a real `evidencePushed` count > 0, or
3. Confirmation from the GP side that `gpcybersecurity.com/local-agent/api/relay/evidence` (or wherever `GP_RELAY_BASE` is pointed) is actually answering.

If "went live" refers to a *different* deployment (e.g., production, or a GP-side endpoint I can't see from here), tell me which one and I'll check it directly rather than take it on faith — the whole point of this system is that verdicts get re-derived, not asserted.

The rest of this plan is independent of that status question — it's the capability build-out you asked for.

---

## 1. Goal

Give the gpcybersecurity.com relay (and, per your note, your own cybersecurity platform) the same three local-safety capabilities already proven out in this codebase, so the relay can do its job — logging, reporting, local cybersecurity — **without a network round trip for the sensitive part of the work**, and with tamper-evidence instead of a bare assertion of trust.

This plan deliberately reuses **already-implemented, already-tested** primitives from the PCM/NeurPac portfolio rather than proposing new cryptography. Nothing below requires a new invention; it's a wiring plan.

---

## 2. Capability 1 — Local-Safe Logging & Reporting Content

**Primitive:** PCM-XXXIX, *Local Cryptographic Safety Suite* (LCSS, Invention #59)
**Source:** `lib/neurpac-pcm/src/localCryptographicSafetySuite.ts` — 18 passing tests, no network calls in the module.
**Server-only import:** `@workspace/neurpac-pcm/server` (do NOT import this into any browser bundle — it uses `node:crypto` directly; the browser-safe barrel `@workspace/neurpac-pcm` intentionally excludes it).

What it gives the relay:
- `encryptLocal` / `decryptLocal` — AES-256-GCM authenticated encryption for any log line, scan result, or report body the relay writes to its own disk/DB before it's ever transmitted. Tamper-evident: a corrupted or altered record hard-fails on read instead of silently returning garbage.
- `hashLocal` — SHA-256 fingerprint for integrity-checking a report body independent of encryption (e.g., "this is the exact scan result we generated").
- `generateLocalSigningKeypair` / `signLocal` / `verifyLocal` — Ed25519 signing so a report or log entry can be proven to have come from this specific relay instance and not be altered afterward.
- `sealLocal` / `openLocal` — the composed envelope: signs the *ciphertext* (not the plaintext), so a forged signature is rejected before any decryption is attempted (closes a decryption-oracle attack that naive encrypt-then-sign implementations leave open).

**Where this plugs in on gpcybersecurity.com's relay:**
- Local scan/finding logs written before (or instead of) being pushed upstream.
- Any cached report body the relay holds while GP's Fleet API is unreachable (exactly the "local-only" fallback mode this relay already has — see Capability 3).
- Local audit notes the relay generates about its own health/actions, sealed so a compromised process can't quietly rewrite its own history without detection on next verify.

**What this is honestly NOT:** a FIPS-140-3-validated module, or an email/interop protocol. It's the same AES-GCM/Ed25519 `node:crypto` primitives Node ships, composed with an honest scope doc — see the file header for the full caveat list (key custody is the caller's responsibility, GCM detects tampering but is not itself a replay-prevention mechanism).

---

## 3. Capability 2 — Tamper-Evident Audit Trail (the "trace" you asked about last turn)

**Primitives:** `audit-integrity.ts` (AU-3.3 keyed HMAC), `audit-chain.ts` (hash-chained records), `audit-anchor.ts` (tail-truncation anchor).
**Source:** `artifacts/api-server/src/lib/`.

What it gives the relay:
- Every relay action (registration, checkin, evidence push, command received/executed) can be written as a chained, HMAC-signed record: each entry's MAC binds to the previous entry's MAC, so deleting or reordering history breaks verification.
- The anchor file catches the one thing a pure hash chain can't: someone truncating the *newest* records and claiming the shorter chain is complete.
- `enclave:monitor` already knows how to re-verify this chain on a schedule and fail loudly (non-zero exit) if it's broken — this is a scheduling/wiring task, not new code.

**Where this plugs in:** wrap the relay's own event log (register/checkin/evidence/command lifecycle, already logged via `console.log`/`console.warn` today) into real `audit_logs` rows instead of stdout-only logging. Right now the relay's history exists only in process logs — ephemeral, unsigned, and lost on restart. Chaining it turns "what did the relay do" from a log-grep exercise into something you can hand to an auditor and have them independently re-verify.

---

## 4. Capability 3 — Local Cybersecurity Enforcement (network egress control)

**Primitive:** `egressGuard.ts` — application-layer default-deny for all outbound network primitives (`net.connect`, `tls.connect`, `dns.lookup`, `fetch`).
**Source:** `artifacts/api-server/src/enclave/`.
**Continuous check:** `enclave:monitor` re-asserts the allowlist invariant on a schedule; `posture.ts` renders it for a human operator at `/api/enclave/status`.

What it gives the relay, specifically:
- The relay already has a "local-only, no-op" fallback mode (`submitEvidence()` returns `{status: "local-only"}` when no live GP session exists) — that's the *data-layer* half of local safety. The egress guard is the *network-layer* half: even if a bug or a compromised dependency tried to make the relay reach out somewhere it shouldn't, the guard denies it and records the attempt.
- Installing the guard on the relay process means "the relay can only ever talk to `gpcybersecurity.com`/`guardianposse.com`/loopback" becomes an enforced invariant, not a code-review assumption — closing exactly the class of gap you flagged last turn ("what's keeping [a process] from making unconfigured changes").

**Where this plugs in:** the relay client (`guardianPosseRelay.ts`) already funnels every outbound call through `fetch(GP_BASE + path, ...)` with a single `resolveGpBase()` + `isApprovedRelayHost()` gate. Installing `egressGuard` at process start (as `api-server` already can) adds a second, independent enforcement layer beneath that application-level allowlist — so even a bug in `resolveGpBase()` doesn't become an exfiltration path.

---

## 5. Extending this to your own cybersecurity platform

Everything above is portable because none of it depends on this repo's specific schema or routes:
- LCSS (`localCryptographicSafetySuite.ts`) is a ~260-line, dependency-free TypeScript file. Copy it, or depend on `@workspace/neurpac-pcm/server` directly if your platform is in this monorepo.
- `audit-integrity.ts` / `audit-chain.ts` / `audit-anchor.ts` need a key (`HMAC` key material) and a place to persist chained records (Postgres table or append-only file) — no dependency on this app's domain tables.
- `egressGuard.ts` is a pure Node process-level control; it patches global primitives and takes an allowlist array as configuration.

The honest sequencing for your platform: adopt Capability 1 (local encrypt/hash/sign) first — it's fully standalone and has zero coupling to anything else. Capabilities 2 and 3 benefit from being adopted together (an audit trail of blocked-egress attempts is much more useful than either alone).

---

## 6. Suggested Implementation Order

1. **Fix relay status honesty** (done this session — `relay-status` now agrees with `register()`'s own "live" definition).
2. **Diagnose the checkin HTML-response issue** — confirm what `GP_BASE`/`GP_RELAY_BASE` is actually resolving to in the target deploy and why it's serving an HTML page instead of the Fleet API's JSON response for `/local-agent/api/relay/checkin`. This blocks everything else being verifiably "live."
3. **Wire LCSS into relay-local logging** (Capability 1) — lowest risk, no schema changes required if you start with file-based local logs.
4. **Chain the relay's own event log into `audit_logs`** (Capability 2) — turns the relay's action history into independently-verifiable evidence.
5. **Install the egress guard on the relay process** (Capability 3) — enforces the network boundary the application-layer allowlist already assumes.
6. **Only then** update any customer-facing or diligence document to say "relay live" — backed by a real `evidencePushed` counter and a passing `enclave:monitor` run, not by configuration presence alone.

---

## 7. Files referenced in this plan

| Capability | File |
|---|---|
| Local encrypt/hash/sign (PCM-XXXIX, #59) | `lib/neurpac-pcm/src/localCryptographicSafetySuite.ts` |
| Server-only import path | `lib/neurpac-pcm/src/index.server.ts` |
| Keyed audit integrity (AU-3.3) | `artifacts/api-server/src/lib/audit-integrity.ts` |
| Hash-chained audit stream | `artifacts/api-server/src/lib/audit-chain.ts` |
| Tail-truncation anchor | `artifacts/api-server/src/lib/audit-anchor.ts` |
| Egress guard (network default-deny) | `artifacts/api-server/src/enclave/egressGuard.ts` |
| Continuous posture monitor | `artifacts/api-server/src/enclave/monitor.ts` |
| Operator posture page | `artifacts/api-server/src/enclave/posture.ts` |
| Relay client (register/checkin/evidence) | `artifacts/api-server/src/lib/guardianPosseRelay.ts` |
| Relay status endpoint (bug fixed this session) | `artifacts/api-server/src/routes/verigate.ts` |
