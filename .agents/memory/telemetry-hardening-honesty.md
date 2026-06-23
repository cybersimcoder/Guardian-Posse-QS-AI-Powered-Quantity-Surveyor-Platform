---
name: Telemetry hardening honesty
description: Honesty + correctness boundaries for the NeurPac telemetry chain and the VeriGate receipt-ingest freshness gate.
---

# Telemetry hardening — honesty & correctness boundaries

The NeurPac harness telemetry is SYNTHETIC by design and already disclosed.
Hardening it for "production readiness" must NOT fake live data or weaken
disclosures. The durable rules:

## Keyed authenticity is a dormant tier, not the default
- `TelemetryLog` writes `entry_hmac`/`prev_hmac` ONLY when an HMAC key is
  supplied; committed demo runs are UNKEYED (no hmac fields).
- Key comes from `NEURPAC_TELEMETRY_HMAC_KEY` via `key_from_env()` (blank/unset
  → dormant/None).
- `verify_chain(path, hmac_key)` MUST be called with the SAME key the log was
  written under. `pipeline.py` uses one `key_from_env()` value for BOTH write and
  verify so the modes can't mismatch.
- **Why:** unkeyed = tamper-EVIDENCE only (anyone can recompute the SHA-256
  chain, so a fully forged chain verifies). Keyed = authenticity under that key.
  It is stdlib HMAC (NON-FIPS) with single-env-var custody — never describe it as
  certified/FIPS. Report/compliance copy must say "optional, dormant by default".
- Verifier symmetry: writer's HMAC body = canonical(body + entry_hash +
  prev_hmac); verifier reconstructs the same and also checks prev_hmac chaining.
  Unkeyed verify ignores any hmac fields (back-compat).

## Ingest freshness gate is staleness-bounding, NOT anti-replay
- `routes/verigate.ts` `receiptFreshness(issuedAt)`: 400 unparseable, 422
  stale (older than ~10min) or future (skew > ~2min), applied AFTER the digest
  check and BEFORE persist/relay.
- **Why:** the digest is replayable forever. The window + the ledger's
  `receiptId` PK (onConflictDoNothing, idempotent) BOUND replay; they are not a
  cryptographic nonce ledger. Keep the comment honest — a nonce store is future
  work, and `issuedAt` is the issuer's own clock.

## Committed web fixture is pinned, not regenerated
- Harness output is NOT reproducible (wall-clock ts + timestamped run_id), so the
  public `/atombeam-grid/testbed/neurpac-telemetry.jsonl` is a PINNED mirror of
  one canonical `out/telemetry-run-*.jsonl`, synced by `gen:telemetry-fixture`
  and locked byte-for-byte by `verigateTelemetryFixture.drift.test.ts`. To freeze
  a new run: update the canonical filename in BOTH the gen script and drift test,
  re-run the script, commit both files.

## Frontend relay is best-effort and must never block the demo
- `lib/relay.ts`: AbortController timeout + bounded retry/backoff; retry ONLY on
  network/timeout/5xx/429, never on other 4xx (a contract/freshness rejection
  won't fix itself). Surfaces a status line; both Verigate and LivePipeline
  consume the structured outcome.
