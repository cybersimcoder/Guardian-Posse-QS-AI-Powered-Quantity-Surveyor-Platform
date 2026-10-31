# LSOA sandbox oversight — first slice

## GP_RTOS evidence layer

The separate GP_RTOS panel identifies the GuardianPosse NC2-LZ77 and CRTA C
implementation and its MIT-licensed FreeRTOS GCC/POSIX scheduler dependency.
It does not claim an independently written GuardianPosse kernel. Source
references and committed demo samples do not establish a fresh run,
receipt-chain verification, on-target behavior, WCET or certification.
The runtime evidence adapter is unavailable and run/import controls are
disabled. No proofs, harness, device or service commands are executed.
Isabelle proof evidence and GP_RTOS runtime evidence remain distinct.

A standalone development-only review desk, not a production control plane.
No existing application route, authentication gate or permission is modified.
The dedicated HTML entry is not an input to the standard production build.
It renders only when Vite is in DEV mode **and**
`VITE_LSOA_OVERSIGHT_SANDBOX=1`. Otherwise it displays an unavailable message.
This flag gates fixture presentation; it is not authentication or authorization.

## Preview

From `artifacts/guardianposse-grid`, using the existing repository dependencies:

```sh
PORT=5312 BASE_PATH=/guardianposse-grid/ VITE_LSOA_OVERSIGHT_SANDBOX=1 pnpm exec vite --config vite.config.ts --host 0.0.0.0
```

Open `/guardianposse-grid/oversight-sandbox.html` on that Vite endpoint.
Do not use the export/install scripts or start a Hub, proof runner or device.
This starts only a frontend development server; it does not connect production.

## Implemented and intentionally absent

- Four synthetic requests: resync review, incomplete service-restart proposal,
  source-only Isabelle evidence and an expired diagnostic request.
- One evidence inbox and a decision card containing exact target, policy,
  scenario expiry, impact/recovery plan, evidence references and blockers.
- Approve/reject/request-more-evidence rehearsal with a required bounded reason,
  request SHA-256 binding, freshness checks and one decision per request.
- A fixed, explicitly synthetic scenario clock and a 15-minute advance button.
  No wall-clock freshness or real health measurement is claimed.
- Read-only Isabelle status: NOT CONNECTED, no version/source identity or
  validated completed session loaded; kernel acceptance remains BLOCKED.
- Optional operator-triggered JSON download with its own rehearsal-only schema,
  authority `none`, and execution/hardware/kernel flags explicitly false.

All decisions are memory-only and clear on reload or reset. The fixture reviewer
is not authenticated; no real approval token is produced. Request hashes bind
the displayed synthetic metadata, **not** artifact bytes or signatures. The
fixture IDs are references, not filesystem paths or downloadable real logs.
Asynchronous decision hashing cannot apply a decision after its review context
changes. A pending decision cannot be submitted twice.

No fetch, API, Hub connection, filesystem access, proof launch, device command,
service activation, database write, browser storage, model training, automatic
memory learning or threat replay is implemented. The disabled execution buttons
have no handlers. Replaying this UI cannot execute an attack or repair.

## Verification

```sh
pnpm exec vitest run src/oversight
pnpm exec tsc -p tsconfig.json --noEmit
```

Unit and component tests exercise scope, digest binding, evidence/freshness
blockers, required reasons, duplicate prevention, no API/storage calls,
reset/reload semantics and disabled live controls. Browser evidence must be
labeled **fixture rehearsal**, never authenticated approval or completed proof.

## Next integration gate

The next step needs an authenticated, owner/workspace-scoped read adapter and
documented evidence schemas. Connect a real decision to the existing admin
approval authority and enforce it **before** any local effect. Native execution,
receipt custody, proof provenance and replay protection require separate
acceptance. Do not reuse this rehearsal JSON as an approval or proof receipt.
Live memory and MITRE replay remain separate bounded deliveries. Existing PRs
remain separate; this branch is based on master and does not merge them.

Enhancement opportunity: after that read-only adapter is reviewed, replace the
synthetic evidence references with safely redacted, source-bound records while
retaining explicit unavailable/blocked states. This is not silently included.
