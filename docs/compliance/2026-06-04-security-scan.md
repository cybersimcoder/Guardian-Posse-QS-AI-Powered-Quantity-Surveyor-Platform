# Security Scan Record — 2026-06-04

> Evidence artifact for the AtomBeam × Energration CMMC Control-Family Readiness
> Map (`CMMC-MAP-001`), families **RA 3.11 (Risk Assessment)** and
> **CA 3.12 (Security Assessment)**. This records a *performed* scan; it is not a
> certification, a C3PAO assessment, or a continuous-monitoring program.

## Scope

Whole pnpm monorepo (`artifacts/*`, `lib/*`, `scripts/*`). Three scanners were
run and their findings triaged by hand.

| Scanner | Type | Result (raw) |
| --- | --- | --- |
| Dependency audit | Known-CVE / SCA | 55 advisories — 1 critical · 23 high · 25 moderate · 6 low |
| SAST | Static taint / pattern | 184 findings — 15 high |
| Dataflow / privacy (HoundDog) | PII & secret flow | 3 low |

## SAST high-severity triage (all 15 dispositioned)

Every high-severity static finding resolved to a **false positive** or a **safe,
intentional pattern**:

- **SQL-injection flags** — parameterised Drizzle queries; the flagged
  `parts.ts` site is a template literal used for a log line, not a query.
- **Allowlist key access** (`cm.ts`, `variations.ts`) — object indexing against a
  fixed, in-code allowlist of literal keys; no user-controlled property access.
- **SSRF flag** (`objectStorage.ts`) — request targets the internal Replit object
  -storage sidecar over loopback, not a user-supplied URL.
- **Hardcoded credential flags** — a non-secret sample JWT in a decoder demo
  (`JWTDecoder.tsx`), public NRC ADAMS accession identifiers (`adams-search.tsx`),
  and the documented synthetic CRTA demo key (`registry.ts`, already disclosed as
  a demo stand-in, never a real per-link key).

No code change was required for the SAST findings.

## Dependency vulnerability register (tracked, NOT yet remediated)

The dependency advisories are **transitive** and are tracked here as an open
risk register rather than auto-upgraded (upgrades require regression testing of
the affected artifacts). This is an explicit, accepted gap pending a periodic /
CI-gated remediation cadence — see the RA family "gap" on the readiness map.

## Operator action item (out of band, not in this repo)

- `attached_assets/_1779184656685.env` is a committed environment file. **It must
  be removed from version control and any values it contains must be rotated.**
  Do not store real secrets in tracked files; use the platform secret store.

## Honest boundary

This is a point-in-time scan with manual triage. It does **not** establish a
documented risk-assessment program, a scored/periodic risk register, CI gating,
or remediation SLAs. Those remain open under RA 3.11 and SI 3.14.
