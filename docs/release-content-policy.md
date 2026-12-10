# Retired release content policy

The retired third-party testbed, its proposal research and its old integration
guides are not current products. They must not be renamed to Nucleus.
No review of these keywords establishes FCI classification.

Run `python3 scripts/release-content-gate.py STAGED_DIRECTORY ARCHIVE` on actual
delivery bytes, not only a filename manifest. The gate checks mixed-case paths,
raw and UTF-16 content, PDFs via local `pdftotext`, ZIP/Office, tar and gzip
members and Electron ASAR entries recursively. Missing inputs, unsafe entries, unreadable documents,
unsupported container formats and exceeded inspection budgets fail closed.
It never extracts document copies or emits matched contents. Diagnostics are
generic. Maximum expanded inspection is 2 GiB per input, with 512 MiB per member; larger deliveries
must be split into bounded components, not silently skipped.
Relative dependency links are allowed only when their delivered target stays
inside the stage/archive and is independently scanned. Escaping links fail.
The API ships the exact checker as a fingerprinted runtime asset. The known
pnpm API self-link is rebound only after verifying its original checkout
target; no general escaping-link exception is granted.
The locked `pdf-parse` 1.1.1 development test directory contains deliberately
invalid PDFs. It is removed only from the staged dependency copy; the parser
runtime and license remain. No unreadable PDF is waived through inspection.

## Technical compatibility inventory

Two legacy field-event POST aliases are retained only in the Nucleus field
router. Their consumers are the signed-path authentication matcher and existing
installed field senders (the number still using these paths is unknown).
The router dispatches directly to the same enrolled Ed25519 heartbeat/receipt
handlers as canonical `/api/nucleus/field/heartbeat` and
`/api/nucleus/field/receipt`. No product UI, SDK integration or codec is retained.
Their auth/smoke tests and first-install audit explicitly verify this boundary.
The same exact source-file inventory applies at the standalone API layout
`api-server/src/`; nested retained copies receive no layout alias.
The local diagnostic log summarizer also recognizes the legacy mode variable
in operator-supplied scripts; that recognition never grants authority.

The gate lists exact maintained compatibility files and removes only the
legacy token before testing the rest of those bytes. New unrelated occurrences
still fail. Exact policy/test tooling paths are allowed to name denied strings.
Their bytes must match the maintained tool exactly; a renamed document or
modified archive copy does not receive an exemption.
No retained source subdirectory receives those exceptions. Patent-tooling
exclusions are negative ownership statements, not retired product delivery.
Compiled API entrypoints permit only the two exact legacy event URL tokens
and their exact signed-path matcher;
this does not permit retired prose or a third-party SDK. In tracked-source mode,
the maintained QS public-tree symlink is allowed only at its exact path and target; both public
trees are separately scanned.

## Protected records and history

Seven pre-existing local release archives were inspected and rejected: the
control-center component ZIP at version 1.0.0, all four Verified Legal AI 1.0.0
platform archives, and the macOS/Windows GPOS Stack 1.0.0 archives. Their exact
version prefixes and companions are excluded from hosted delivery. The old
archive bytes remain unchanged; distributing a replacement requires a new
qualified release version, not rewriting these historical copies.

Retained SpiderClaw `dist` manifests are excluded from both hosting and the Pi
script payload. They are not edited or relabeled as new source evidence.

Original patent materials and historical hash-chain telemetry remain unchanged
in their private source locations. They are excluded from general delivery.
An affected protected record is not edited to make a gate pass: stop delivery
and request a specific owner-approved disposition.

Current-source deletion and new-build rejection do not delete old checkpoints,
published releases, external repositories, caches or installed machines.
Those locations require a separate owner-authorized inventory and disposition.
Do not publish, rewrite history, rotate credentials or modify an installed Hub
as part of this cleanup.
