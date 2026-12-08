---
name: Engineering hazards
description: Focused runtime, dependency, serialization and source-validation lessons.
---

- [Native test environments](native-test-environment-boundaries.md) — align Electron boot fixtures; a crashing host inspector must not weaken lifecycle ownership checks.
- [PostgreSQL fault-test errors](postgres-fault-test-error-channels.md) — query rejection and client disconnect events are independent; a checked-out client's error may bypass pool listeners.
- [Workspace browser runtime](workspace-browser-runtime.md) — discover system Chromium when Playwright's expected browser cache is absent; do not download a duplicate automatically.

- [Packaged cloud API qualification](cloud-api-cold-start-boundary.md) — test outside the workspace; isolated namespace quirks and metadata versus canonical-source custody.
- [Package-manager runtimes](package-manager-runtime-selection.md) — a fixed pnpm shebang can differ from the Node runtime selected for child builds.
- [JSON calendar dates](json-calendar-date-validation.md) — generated Date validators can reject valid JSON date strings; normalize strictly and test the HTTP boundary.
- [Generated API declarations](generated-api-declaration-refresh.md) — this workspace's codegen does not build declarations; refresh libs before leaf typechecks.
- [Drizzle table-filter enum safety](drizzle-table-filter-enums.md) — reduced-schema pushes can target unrelated global enums and exit zero after a database error.
- [Fail-closed Bash exit handling](fail-closed-bash-exit-handling.md) — security gates must not rely on `set -e`; conditional callers and cleanup traps can erase failures.
- [Native process lifecycle](native-process-lifecycle.md) — IPC loss can strand Node's aggregate close event; bounded completion and verified process-group exit are separate requirements.
- [Port preflight parity](port-preflight-configuration-parity.md) — diagnostics and startup must resolve the same literal configuration; failed probes and missing LAN evidence stay unknown.
- [Test runner compatibility](frontend-test-worker-contention.md) — bound worker fan-out, check installed Vitest flags, and distinguish runner/import failures from failed assertions.
- [Filesystem-bound test fixtures](filesystem-bound-test-fixtures.md) — free-space guards and ancestor asset discovery make temporary-directory placement part of test isolation.
- [Catalog wire qualification](scoped-catalog-wire-qualification.md) — exact-version server fixtures catch JSON framing, metadata type and libpq-isolation differences missed by mocks.
- [Tailscale policy concurrency](tailscale-policy-concurrency.md) — retain provider-side conditional writes; a rejected weak ETag never justifies an unconditional policy replacement.
- [Temporary Tailscale collector](tailscale-collector-boundary.md) — enrollment is not SSH authority; memory-only state, real credential pipes and a separate process lifetime bound the client.
- [Shared-workspace edit safety](shared-workspace-edit-safety.md) — global stashes can hide another helper's edits and invalidate intermediate diagnostics.

- [Vitest mock and hook scoping](vitest-mock-hoisting-scoping.md) — hoisted factories and returned cleanup callbacks.
- [API date-time transport](api-wire-datetime-validation.md) — generated Date validators can reject valid HTTP ISO strings; validate the actual wire representation.
- [GHN embedded-script escaping](ghn-script-embedding-pitfall.md) — nested TS/bash/JS templates and runtime heredocs.
- [pdf-parse import](pdf-parse-import.md) — callable v1 versus class-based v2.
- [Nix packaging qualification](nix-packaging-qualification.md) — closure content and managed-install support differ.
- [Python dependency validation](python-dependency-validation.md) — wheel resolution does not prove Nix installation.
- [PDFKit explicit layout](pdfkit-explicit-layout.md) — fixed coordinates can create unexpected overflow pages.
- [PyMuPDF table sizing](pymupdf-table-layout.md) — percentage widths can collapse cells; use explicit points and inspect the render.
- [Scoped source validation](scoped-source-validation.md) — slice success does not prove a full application build.
- [API date validation](api-date-validation-boundary.md) — PostgreSQL timestamp text and generated Date validators.
- [Drizzle disjunctions](drizzle-raw-disjunction-boundary.md) — group raw OR predicates and retain tenant/state tests.
- [Read-only Git execution](read-only-git-execution-boundary.md) — worktree filters may execute during no-mutation checks.
- [Drizzle BigInt defaults](drizzle-bigint-defaults.md) — raw BigInt can break schema diffing.
- [Structured AI output](structured-ai-output-boundary.md) — HTTP success does not establish usable structured output.
- [Excel leading-equals text](excel-leading-equals-text.md) — force string type for explanatory text starting with an equals sign.
- [Native staging capacity tests](native-staging-capacity-tests.md) — temporary and workspace filesystems have independent space budgets; preserve installation capacity checks.
- [Browser verification boundary](browser-verification-boundary.md) — do not rely on tree shaking to isolate native signature verification from web clients.
- [Protected subrouter mounting](protected-subrouter-mounting.md) — unscoped guards in root-mounted child routers can block unrelated later API routes.
- [Bounded log forwarding](bounded-log-forwarding.md) — cap retries without discarding unsent positions; tie cursors to file identity and stream large batches instead of argv.
- [Native field bundle execution](native-node-stdin-entrypoints.md) — preserve library/CLI boundaries; test real OS lookups and symlinked temporary-path launches through delivered bytes.
- [Trigger dependency publication](trigger-dependency-publication.md) — installed triggers need history tables in the actual dev schema before Publish; disposable-schema tests are insufficient.
- [Artifact namespace migration](artifact-namespace-migration.md) — preserve immutable registry IDs; stop the old managed listener before moving its directory.
- [Shared verifier CLI entrypoints](shared-verifier-cli-entrypoints.md) — bundled ESM imports must not mistake API startup for an offline verifier invocation.
- [SQL export result encoding](sql-export-result-format.md) — JSON query values can arrive inside CSV; decode before parsing and log counts, not customer records.
- [Isolated preview compatibility](isolated-preview-compatibility.md) — missing preview provisioning is not a reason to remove working services or change product dependency resolution.
- [Windows installer evidence](windows-installer-evidence.md) — exercise maintained code and actual cross-language consumers; mocked success never establishes native target acceptance.
