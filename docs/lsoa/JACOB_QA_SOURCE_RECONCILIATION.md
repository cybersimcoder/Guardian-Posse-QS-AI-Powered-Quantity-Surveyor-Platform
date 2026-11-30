# Jacob desktop QA source reconciliation

## Source and scope

Reconciled the desktop QA changes from canonical PR 154, merged into
`cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`
at `627cb47e43d8b8a5ff34a9f52187374c36d66acf`.
The merge was verified through the existing authenticated GitHub CLI.
This workspace is divergent; this was not a whole-tree pull, source overlay,
canonical push, release build, signing operation or installation.

The reconciliation preserves the workspace's local-model dashboard, separately
configured Hub dashboard address, chat attachments, network-report handoff,
exact-model consent and signed-model verification. No model was downloaded,
selected, trained or approved, and no existing operator configuration was migrated.

## Imported behavior

- JSON evidence export no longer shadows the browser document. Its regression
  exercises the actual button, Blob, anchor download and object-URL cleanup.
- Electron IPC error prefixes are removed while useful denials and recovery
  messages remain visible, including spreadsheet errors.
- A fresh configuration uses `llama3.1:8b`. Existing configured, governed-selected
  and signed-approved models retain their existing precedence.
- A rejected single-instance lock produces visible recovery guidance, not a
  silent quit. It does not declare the lock stale, delete evidence or kill a
  process.
- The welcome view and Nucleus/governance view open the same isolated SpiderClaw
  window. Missing bridges hide the shortcuts; concurrent clicks cannot start
  duplicate opens. Its separate preload exposes only the fixed observation read.
- The observation read uses native consent, a dedicated credential held in the
  main process, a fixed IP-loopback endpoint, no redirects, bounded response size,
  allowlisted projection fields, a 60-second observation lifetime, and before/after
  configuration checks. It does not start a check, enroll anything or issue a
  command.
- Nucleus text/file guidance preserves staging and separate send approval.
  Unlike the broader canonical copy, it explicitly states that image/PDF diagrams
  are unsupported and does not claim automatic asset-inventory or SSP population.
  View controls fail closed when local status becomes unavailable.
- Manual unsigned macOS QA clears partial signing credentials before packaging;
  tagged-release signing, notarization and exact-byte admission gates remain.
- Combined bootstrap tests exposed a pre-existing unclassified Hub-dashboard IPC
  action. It is now classified under the existing `navigation.open` governance
  action rather than bypassing governance.

The canonical dashboard referenced earlier Layer 2/3 review components. They are
not needed for this PR's open/read behavior and were not imported as unrelated
features. Likewise, the canonical desktop hardening file was not copied wholesale:
the reconciled tests exercise the actual combined workspace entrypoint and frames.

## Explicit remaining boundaries

This workspace's API does **not** currently expose the canonical
`/api/spiderclaw/overwatch/latest-hub-check` feed. The native reader can consume
that protocol from a compatible same-device Hub; a missing/incompatible feed
produces an unavailable result, never a simulated observation. Providing and
qualifying a corresponding Hub feed is separate work. No credential was requested
or provisioned, and no Hub was contacted as part of this reconciliation.

All native effects were exercised only with disposable homes, synthetic
credentials, fake Electron adapters and local fixture responses. The actual
dashboard HTML was also rendered through the existing development server without
a native bridge, showing the explicit disconnected state. That rendering is not
an Electron/macOS installation or live-feed test.

The combined desktop build passed. The complete Node desktop suite produced
**204 passed, 1 failed, 1 skipped**. The one failure is the unchanged source-review
inventory test referencing the absent `docs/nucleus-codec-position.md`, associated
with the non-admitted `gp-codec-historical-conflict` candidate. That document is
also absent from the workspace HEAD; no historical content was resurrected and no
review hash, approval or source-admission guard was weakened to make the test pass.
The skipped test is the pre-existing optional Chromium network-report test, not a
new dashboard test. Focused export, shortcut, observation, window/IPC, configuration,
model-governor and staging regressions passed.

Source-inventory hashes remain unsigned candidate metadata. They are not publisher
signatures, native runtime measurements, recovery acceptance or production gates.
The working Mac Hub, installed Jacob, PostgreSQL, backup files, services and Pis
were not changed.
