# Public telemetry and observation snapshot review

This source candidate adds the minimum metadata feed needed by the cybersecurity
observation popup and offline snapshot export. It is not a release signature,
incident-response system, approval workflow or physical RTOS qualification.

## Scope

- A read-only `GET /api/public/landing-telemetry`, also available through the
  existing `/api-server/api` mount. Other methods and paths retain existing
  authentication; there is no public write, enrollment or execution route.
- Actual allowlisted API HTTP response observations. Only response metadata is
  published, never request bodies, query data, customer identity or addresses.
- A shared, environment-separated, 15-minute public metadata window, capped at
  128 eligible observations; at most 20 are shown. This is not the private audit
  ledger. The bounded retry queue can shed pending metadata during a prolonged
  outage, and a crash can lose not-yet-persisted observations.
- A popup showing the recorded response and timestamp. HTTP rejection is not
  incident mitigation. No mitigation status, time or independent closure
  evidence is invented.
- Complete selected-snapshot JSON plus a dependency-free Node.js offline
  verifier. Both use the same verification core. Unsupported fields, a missing
  selected event and a checksum mismatch fail explicitly.

The landing page's existing artwork, navigation and schematic are preserved.
This candidate does not import the separate office-governance demonstration.
Governor and RTOS producer callback seams are not connected to private ledgers
or devices here. No signed RTOS timing intake, source approval installation,
Mac execution, signing, service installation or device enrollment is added.

## Storage and deployment boundary

The `public_landing_observations` table is declared in the existing Drizzle
schema. Managed production schema changes belong to the normal reviewed Publish
flow. Neither public GET nor application startup creates or migrates this table.
Startup performs a bounded read-only table check. A missing table, failed
initialization, pending persistence or unavailable database produces HTTP 503,
not a fabricated fresh empty feed.

This PR does not apply any development or production database changes, publish
the application, or modify a working offline installation. Existing offline
deployments need their separately reviewed schema/setup procedure.

## Offline verification

Open a cybersecurity observation and download both files. With Node.js 20+:

```sh
node verify-cybersecurity-snapshot.mjs gp-cybersecurity-OBSERVATION_ID.json
```

Use the actual downloaded filename. The verifier reads only that local JSON,
makes no network calls and writes no data. Exit 0 means the full snapshot's
canonical checksum and selected-event membership match; exit 1 means failure.
Input is bounded to 1 MiB.

The checksum omits only `projection.digest` from its own preimage. The original
snapshot stays fixed while the live feed refreshes. Public-window expiry does
not invalidate historical integrity and does not establish current freshness.

An unsigned checksum can be recomputed by anyone. A match does not authenticate
the publisher, independently establish provenance, prove mitigation or
compliance, or turn a locally selected event ID into a signed selection.

## Qualification

Focused tests exercise anonymous GET, unchanged downstream auth guards, explicit
storage errors, public-only reads, privacy, source freshness, popup behavior,
exact browser exports, canonical hashing and standalone verifier bytes.
Repository CI must separately qualify the exact proposed commit. Fixture checks
do not establish production installation, physical target acceptance or live
incident-response effectiveness.
