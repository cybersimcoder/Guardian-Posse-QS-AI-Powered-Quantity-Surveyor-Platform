---
name: Legal-verify chain-head serialization
description: How the cross-run transparency chain head is bound atomically so concurrent runs can't fork it.
---

The cross-run transparency chain (each run's compliance-bundle root chains to the
prior run's root) is bound authoritatively inside `recordRun` (legalVerifyLedger.ts),
NOT in the engine. recordRun wraps the insert in a `db.transaction` guarded by a
Postgres advisory lock (`pg_advisory_xact_lock`, fixed key, `::bigint` cast), then
re-reads the current committed head (ordered by the monotonic serial `id`, not
createdAt — timestamps can tie) and recomputes `bundlePrevRoot`/`bundleChainedHead`
before inserting.

**Why:** read-then-insert was previously unserialized — two concurrent runs both
read the same prevRoot and forked the chain into two heads.

**How to apply:**
- The bundle's Merkle `root` is independent of prevRoot, so only the chain-link
  fields are recomputed in recordRun. The engine's `getLatestBundleRoot()` is now
  just a tentative seed for building the bundle object.
- recordRun mutates `manifest.bundle.prevRoot`/`chainedHead` in place so the audit
  returned to the caller matches what is persisted — don't reintroduce a separate
  audit source that reads the engine's tentative value.
- Posture stays tamper-EVIDENT, not tamper-proof: serialization stops forks from
  concurrent writers; it does not stop a store owner from rewriting history. Keep
  honesty notes (legalVerifyLedger.ts getLatestBundleRoot doc + legalVerifyBundle.ts
  header) consistent with that.
- Rows written before this shipped may already be forked; there is no auto-repair.
