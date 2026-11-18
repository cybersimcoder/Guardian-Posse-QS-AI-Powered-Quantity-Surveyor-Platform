# Project validation repair — blocked draft

## Scope

This repair aligns the cloud workspace runtime with the canonical source's
Node 22 family. It does not merge the navigation review, publish anything,
change production data, or install software on a Mac or Pi.

Canonical repository:
`cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`,
branch `master`. The separate production repository is not the source target.
The existing navigation review remains separate and unmerged.

## Runtime repair

- Select the managed `nodejs-22` module rather than changing PATH alone.
- Declare pnpm 10.26.1 and the supported Node policy in the root manifest.
- Check both the lifecycle interpreter reported by pnpm and the child Node
  process, including the required `Object.groupBy` capability.
- Run that check and its four positive/negative regressions in canonical CI.
- Observed workspace runtimes: pnpm and child Node both 22.23.4. A real
  Node-20-pnpm/Node-22-child negative control was rejected.
- Frozen, hook-disabled installation passed without changing dependency
  resolutions or the lockfile.

No compatibility shim or governance assertion was removed.

## Dependency blocker

On 2026-11-18 UTC, GitHub's current advisory
[GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf)
reported picomatch `<=4.0.7` vulnerable, with no first patched version.
The registry's latest release was also `4.0.7`.

The installed graph includes picomatch 4.0.5 through Vite 7.3.7,
Vitest 4.1.12, tinyglobby 0.2.16 and fdir 6.5.0, among other consumers.
The workspace YAML's picomatch override is not the effective root lockfile
override; changing that text alone would not establish remediation.

The referenced upstream pull request is open and is not an accepted security
fix for this advisory. No vulnerable-version update, invented release, waiver,
baseline expansion, scanner disablement, severity reduction or unreviewed
local security patch was substituted for a published compatible repair.
The security gate still fails. A fixed dependency release or separately
approved broader tooling replacement is required before completion.

## Workspace verification

These observations describe the workspace candidate, not an independently
qualified canonical review checkout:

| Check | Result |
|---|---|
| Full configured `test` command | Passed, including every chained product command |
| API portion | 5,708 passed, 27 skipped; 1,030 files passed, 6 files skipped |
| Dedicated disposable-PostgreSQL governance suite | 66 passed |
| Focused Kojie Tools / FPE navigation regressions | 62 passed |
| Runtime guard regressions | 4 passed |
| `security` | Failed on the new picomatch advisory |
| `enclave-monitor` | Development command passed: 3 passes, 3 explicit skips |
| Other eleven configured validation commands | Passed |

The monitor's source SBOM was regenerated against the installed dependency
inputs. Its skips remain PQC signing configuration, the empty security audit
stream and the missing external audit anchor. None became a pass. The source
inventory is not image qualification, a signature or release acceptance.

## Pi build and archive observations

The earlier HTTP 503 was explained by missing/stale Pi frontend provenance.
Guardian QS and GP Grid were rebuilt at their required Pi base paths before
building the API. The delivered-file inventory was regenerated, then the API
was rebuilt again to carry matching inventory snapshots. That second build
did not change the inventory's governed file hashes.

Cold archive construction exceeded the unchanged freshness probe's 120-second
request limit. The maintained builder was therefore run to completion before
the existing probe. Neither its timeout nor any verification gate was weakened.

The subsequent probe passed with HTTP 200 and a gzip archive above the size
floor. A separate read-only inspection checked every regular file against
`MANIFEST.sha256`, required exact API/frontend input markers, and compared the
embedded inventory snapshots with the current source inventories.

Archive qualification remains bounded:

- Metadata declares x64 with `piInstallSupported:false`; this is not an ARM64
  Pi release and must not be installed on Pi hardware.
- One pnpm symlink points outside the archive's root. Regular-file manifest
  verification does not authenticate or establish portability of symlinks.
- Checksums are not publisher signatures. No installed-device or native
  acceptance evidence was obtained.
- Existing cache files are disposable build outputs, not historical signed
  release artifacts. No historical signed bundle or receipt was rewritten.

## Review boundary

The canonical review contains only scoped runtime declarations, the guard,
its regressions, CI wiring and this report. Workspace-generated PDFs, SBOM,
delivered-file inventories, dependency trees and gzip archives are not copied
into that review as canonical build evidence.

The review remains blocked and must not be merged as a completed validation
repair. Canonical checks and inventories must be regenerated/verified on the
exact eventual candidate with the full source present after dependency
remediation. The task completion check has not passed. Navigation completion
cannot yet be retried as an unblocked operation.
