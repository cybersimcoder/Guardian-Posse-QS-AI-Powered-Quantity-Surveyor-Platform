# Critical-stack first-install capture and commissioning

This is a checklist supporting **Part I of GP-OPS-001**, not a competing
installer. Start with `GUARDIAN_POSSE_OPERATIONS_MANUAL.md`. A source gate,
successful build, process health or installer exit is never installation acceptance.

## 1. Before changing the target

1. Record the approved canonical source commit and selected Mac/Pi topology.
2. Run `node scripts/offline/audit-first-install-coverage.mjs` from that source.
   Require `SOURCE_COVERAGE_PASS`; `installationReady` must remain false.
3. Review the protected PR's required source/build, API/UI, audit and lint checks.
4. Stage verified native Isabelle2024, qualified Node/pnpm, native dependencies,
   model bytes and signed component media. Strict-offline preparation is on the
   same target Mac; missing bytes are a blocker, not permission to download.
5. Use the manual's production-baseline command **with `--with-isabelle`**.
   The production-baseline profile also enforces this gate when the explicit
   proof flag is omitted; ordinary non-production evaluation remains separate.
   Do not run that command on an existing Hub without the separately approved
   migration, preserved identities/state and witnessed recovery procedure.

## 2. RTOS and Isabelle — two different gates

- The explicit proof option must fail if the pre-staged toolchain, any required
  LegalVerify, VeriGate, GP_RTOS or PCM kernel session, or the SMT gate fails.
- Retain actual kernel/session results and exact source/toolchain identity.
  A source audit, skipped session or SMT arithmetic result is not kernel proof.
- Run the manual's on-Mac hosted harness. If the site requires a native RTOS
  service/Hub adapter, require its independently trusted signed candidate and
  actual service, restart, timing and adapter evidence. A hosted POSIX result
  does not qualify that service; leave the installation BLOCKED.

## 3. Nucleus — commission every in-scope live session

- Inventory encoder/decoder roles, native runtime versions, API origins,
  enrolled public identity references and preserved sequence counters.
- The installer provisions a private, separate Hub chain key only when none
  exists. Existing dedicated keys and historical platform-key fallback stay
  unchanged; unsafe or process-only configuration blocks activation rather
  than rotating history. This is not a release-signing or operator-approval key.
- For **each** approved live API session, retain session/correlation ID, exact
  approved source, encode/decode roundtrip digests, both role results, signed
  heartbeat/terminal receipt, owner scope and persisted readback after reload.
- A last-heartbeat summary or a five-receipt sample does not cover all sessions.
  Reconcile the session inventory; an absent, failed, interrupted or stale
  session remains an explicit gap. Do not fabricate a live session to close it.
- Legacy heartbeat/receipt POSTs go directly to the canonical signed handlers.
  Exact-byte retries are idempotent; tampering, revoked keys and out-of-order
  events remain rejected. No key rotation, reenrollment, redirects or sequence
  resets are required merely to repair the URL.

## 4. VeriGate — retained evidence must remain usable

- As the verified owner, open the native receipt readback and reload it.
  Verify each relevant retained receipt, enrolled historical signing key,
  immediate predecessor, credential state and freshness independently.
- `/api/verigate/native-evidence` is authenticated, read-only and bounded to
  five recent receipts per source. It is not an all-session archive, automatic
  payload verdict, calibration, certification or installation approval.
- Pi and Nucleus source availability are independent. Missing tables, missing
  receipts, invalid signatures, stale data and owner mismatches cannot become
  positive results. Anonymous/wrong-owner reads must fail or reveal no records.
- Keep the standalone 0.1.0 evaluation archive and unkeyed legacy ledger separate.
  New platform readback does not retroactively upgrade those artifacts.

## 5. Handover and repeatability

Retain exact source/build inventories, signed release verification, recovery
evidence, on-target proof output, the complete commissioned-session inventory,
VeriGate readback and restart/reboot observations in the approved private store.
Never commit keys, tokens, raw customer data or machine-local backup files.
Repeat these gates on a fresh target and after approved updates; never copy the
old target's acceptance to a replacement Mac.

The automated source contract and its negative tests run in the baseline CI.
They prevent missing source/wiring from being silently promoted; only actual
target evidence can close the installation acceptance checklist.
