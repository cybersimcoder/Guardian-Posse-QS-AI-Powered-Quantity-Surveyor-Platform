# Mac archive consolidated read-only review

Continue from Part I, I-04 of the Guardian Posse Operations Manual. This is a
targeted recovery-review work instruction, not an installation/startup stack.

## Operator SOP

1. Retain the successful private database archive, listing and full schema
   extraction. Never create another export merely to repeat an inventory.
2. Bind review to the exact reported directory, three file sizes and hashes.
   Supply the actual verified source-stage path relative to the operator's home;
   the renderer refuses missing, absolute, traversing or shell-expanded paths.
3. Generate a self-contained handoff using
   `render-mac-hub-consolidated-review.cjs`:
   `render(binding, { sourceRelativePath })`. Keep conversation-specific bindings
   and generated handoffs outside tracked source.
4. On the existing Apple Silicon Mac, use the qualified existing Node 22 or
   newer as the service owner. Inspect/copy the complete visible command from
   the handoff. Do not use sudo, install tools, patch the verified source stage,
   change services, create a test database or touch the Pis.
5. Return only the complete sanitized JSON. Keep all SQL, archives, record
   contents, private identifiers and raw database errors on the Mac.
6. Preserve `NOT_VERIFIED` recovery and the separate restore-approval gate.
   Stop on access, hash or lexical-format mismatches; do not repair files or
   weaken checks to proceed.

## Configuration-management evidence checklist

- Exact retained archive/listing/schema binding and current reader-helper hashes.
- Generated command checksum and bundled analysis-source checksum; neither is
  a signature or hardware/runtime attestation.
- Owner/private access, no granting ACLs, no symlinks, single-link files, stable
  identities and all three hashes checked before and after local analysis.
- Every lexical statement counted once in a primary class, including an explicit
  unclassified bucket; sample totals and omitted counts visible.
- Separate findings for types, extensions, defaults, generated/check
  expressions, constraints, indexes/predicates, call sites, session and
  owner/privilege statements. Unknown identifiers/literals remain private.
- No PostgreSQL connection, retained-SQL execution, archive modification,
  new backup, test database, service restart or source activation.
- No semantic, dependency, search-path, cast/operator, extension-code or
  environment assurance inferred from a recognized lexical shape.

## Limits and interpretation

This tool is deliberately not a PostgreSQL parser, SQL safety certifier or
automatic restore gate. Expression call scanning can conservatively include
type modifiers or other call-like syntax. Counts describe the bounded lexical
inventory; line-range samples direct further private review, not automatic
acceptance. Recognized public names, including explicitly qualified names, do
not establish OIDs, overloads, ownership, argument types, installed code or
execution context. Known session-setting identifiers do not approve their
values or effects.

Generated expressions must be bounded to their own parentheses, never the
remainder of a table. Identity clauses are a separate inventory class, not
generated-expression/default counts. Table declarations and numeric cast type
modifiers are not function calls; their dependencies still require semantic
review. Unsupported extraction boundaries remain explicit. Historical totals
from overlapping scans must not be interpreted as actual function counts or
archive defects. Compare independently bound file hashes, not changed analyzer
totals, when assessing whether retained bytes changed.

## Targeted archive-only continuation

After the corrected inventory is observed, the same renderer accepts
`targetedExpectation: { priorAnalysisSha256, counts }` alongside the verified
relative source path. Use only the previously returned source checksum and
inventory counters; keep these conversation-specific inputs in generated
handoff data, not tracked source.

The bundled targeted analyzer groups remaining non-allowlisted call-like
occurrences as hardcoded public spelling candidates, SQL-word/type-conversion
candidates, or opaque private/unlisted groups. Private keys remain in memory:
group ordinals are per-run positions, not object identities or hashes.
Expression observers reuse the corrected extraction and call scan; every count
must align internally and with the previously observed inventory or stop.

Non-simple index key rows distinguish column-like/expression-like keys,
public operator-class spelling candidates, private/unlisted operator classes,
collation clauses, parameter clauses and unknown suffixes. Partial-index
predicates are grouped by overlapping public token features only, never
evaluated. Samples and omissions stay bounded and explicit.

The targeted run returns a single-line sanitized JSON result with
`TARGETED_ARCHIVE_REVIEW_OBSERVED` or `STOPPED`. It uses the same three exact
retained files, verifies their hashes before and after analysis, and never
connects to PostgreSQL, executes SQL, writes Mac files, patches the verified
stage, restarts services or touches a Pi. Public spellings and matching counts
do not establish live catalog identity, signatures, safe dependencies or restore
approval. Full executable-schema/environment review and separately authorized
restore testing remain required.

For the proposed next authority boundary, see the
[bounded catalog-review scope](MAC_ARCHIVE_CATALOG_REVIEW_SCOPE.md).
Preparing or reading that scope does not authorize a database connection.

Routine classifications preserve the existing restrictive policy. A simple
unqualified timestamp call remains unresolved; neither routine bodies nor the
live database are rewritten to make a test pass. Full executable-schema and
environment review must finish before separately authorizing a controlled
restore. Database roles, application files and signing keys remain separate
recovery scopes from a per-database archive.
