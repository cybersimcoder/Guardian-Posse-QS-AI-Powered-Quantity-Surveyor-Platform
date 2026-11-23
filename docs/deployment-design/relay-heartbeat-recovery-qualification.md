# Pinned relay heartbeat recovery

## Scope and authority

Observed 2026-11-23 UTC. This is a non-sensitive transport repair, not a CUI
authorization, certification, FIPS validation, native reboot qualification or
business-evidence delivery certificate. Existing identities and environment
files are preserved. No receiver credential was generated or rotated.

Security basis: the official [DoD CMMC Level 2 Assessment Guide](https://dodcio.defense.gov/Portals/0/Documents/CMMC/AssessmentGuideL2v2.pdf),
AU.L2-3.3.8, requires protection of audit information and logging tools from
unauthorized access, modification and deletion. Its detailed objectives were
read for this work. Encrypted custody, explicit administrator recovery and
tamper-rejection tests are bounded implementation evidence, not proof that all
control objectives or system-wide compliance requirements are satisfied.

## Established receiver behavior

- The configured Fleet origin is `https://ai-comic-art.replit.app`. It was
  preserved. The public read client remains pinned to `https://gpcybersecurity.com`.
- Both origins returned an operator-authenticated connection contract matching
  the existing relay identity and advertising `relay-heartbeat.v1`.
- Environment-supplied heartbeat credentials failed dry-run preflight. The
  current credential retrieved for the same existing Fleet record passed the
  read-signature, heartbeat-credential and Fleet-authority checks.
- A live v1 check-in returned the exact heartbeat ID and sequence with a
  tenant/relay-bound acknowledgement.
- Repeating a heartbeat ID is rejected, not acknowledged idempotently with the
  original receipt. Do not describe this as receiver-side exact-ack retry support.
- Older deployed check-ins returned 409 after v1 admission. Publishing the
  repaired sender is separate from changing code in Preview.

The uploaded Python contract and heartbeat modules informed the implementation.
Their source contents do not independently establish the entire serving revision,
receiver schema constraints, image provenance or all route wiring.

## Implemented behavior

- Current pinned credentials are authenticated-encrypted in the existing
  PostgreSQL database. No development encryption-key fallback is allowed.
  An explicitly configured private persistent directory remains an optional
  native adapter; legacy environment files are not rewritten.
- On startup, retained credentials are recovered before registration. Existing
  Fleet synchronization admits only the pinned record. No new identity is
  provisioned by the recovery control.
- Each v1 heartbeat is committed to an encrypted outbox before sending.
  PostgreSQL advisory locking serializes participating senders. A pinned owner
  hash prevents adopting a changed tenant for the same configured binding.
- Exact acknowledgements are retained encrypted. Nested VeriGate labels and
  pending commands are not treated as verified receipts or execution authority.
- An interrupted attempt remains uncertain. Subsequent attempts reconcile the
  receiver's next sequence. Receiver sequence regression is denied rather than
  silently resetting local history.
- Healthy cadence is 15 seconds. Failures back off with jitter, bounded at
  60 seconds. Authentication rejection pauses attempts pending explicit recovery.
- Administrator recovery is available independently of source-baseline setup
  in the SpiderClaw bridge. It displays connection, encrypted persistence and
  recorded accepted/pending/uncertain/rejected delivery counts.

## Measured recovery and duplicate rejection

At `2026-11-23T01:26:56.920Z`, a fresh process:

1. Recovered the current credential from PostgreSQL without using the stale
   environment credential or performing a Fleet lookup.
2. Obtained a live exact acknowledgement and read that retained local
   acknowledgement back.
3. Observed the receiver's sequence advance.
4. Repeated the heartbeat ID/sequence with refreshed authentication; received
   replay rejection and observed no additional receiver sequence advance.

Reproduce only with explicit non-sensitive heartbeat authorization:

```sh
pnpm --filter @workspace/api-server exec tsx scripts/qualify-relay-recovery.ts --confirm-heartbeat
```

The script intentionally requires existing encrypted custody. It never falls
back to Fleet provisioning or executes returned commands. It reports boolean
qualification results without printing credentials or tenant identifiers.

After the final API restart, the 2026-11-23T01:40 UTC readback recorded 59
accepted outbox rows through sequence 60. The latest encrypted request and
acknowledgement were decoded and their exact binding and freshness revalidated.
The final focused checks passed: 74 API/service tests, 17 component/page tests,
and both API and frontend TypeScript checks. The mobile preview rendered the
sign-in boundary; no signed-in visual acceptance is claimed.

## Operator recovery

1. Open the VeriGate Sovereign Bridge and its **Relay connection recovery** panel.
2. Inspect persistence, the last acknowledgement and recorded delivery states.
3. As an administrator, explicitly approve **Recover existing connection**.
   This refreshes the existing pinned record and restarts the local worker.
4. Ownership changes, receiver sequence regression, missing encryption authority
   and unavailable custody require investigation. Do not reset history or create
   replacement credentials to clear a warning.

## Release limits and outstanding original scope

- Changes are in the workspace; no production publish was performed.
- The published sender currently uses Autoscale. Durable restart recovery does
  not make an idle/suspended web process an always-on worker. Continuous presence
  requires an always-running sender deployment or installed Hub.
- A physical restart of the receiver or native Hub was not witnessed.
- Full business/project evidence custody remains unqualified: the separate
  evidence-binding authority is absent, and no retained business-receipt readback
  or exact original-ack retry contract was established. Heartbeat success does
  not close those requirements.
- The signed-in interface was exercised through isolated component and route
  tests, not an authenticated visual browser session.
- Existing downstream native and combined-acceptance work must retain these
  limits; this transport repair alone does not complete broader qualification.
