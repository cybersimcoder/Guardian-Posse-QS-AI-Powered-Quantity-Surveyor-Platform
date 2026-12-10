# Source-only frozen-workspace assembly adapter

**Implemented and source-tested; no native producer/CLI integration or execution
grant. Customer resource projection, fresh content review and native acceptance
remain blocked. Preserve all retained builds and consumed attempts.**

The operator approved preparing this source-only assembly adapter. It does not
authorize another Mac preparation, installation, source promotion or signing.

## Implemented behavior

`frozen-workspace-assembly.mjs` provides a read-only inventory review and an
explicit, exclusive fresh-copy engine for already installed frozen workspaces.
The generic engine accepts externally pinned review bytes and separate copy
consent. These bind bytes, **not native authority or proof of frozen installation**.
The fixed `assembleReviewedMacWorkspace` entry always refuses, regardless of
caller-supplied approval labels. Direct CLI execution refuses too.

- Bind the root lock to a supplied SHA-256; require root package/workspace
  metadata and the installed modules lock. Compare the complete current
  file/directory/link inventory against an externally hash-bound review.
- Preserve the workspace layout, files/assets/licenses, empty directories and
  normalized 0644/0755 file modes. Do not flatten workspace packages into an
  unrelated node_modules layout.
- Admit only canonical relative workspace-package **directory** links beneath
  node_modules. Targets must remain in real workspace directories outside every
  node_modules tree; target package names and manifest hashes must match and
  appear in the inventory. Reject escapes, cycles, missing targets, linked
  ancestors, store/file links, wrong names and changed link text.
- Retain both root and modules lock bytes. Exclude only pnpm's
  `.modules.yaml` and `.pnpm-workspace-state-v1.json` files beneath node_modules,
  with their full input metadata recorded in the transformation. The real-pnpm
  fixture exposed host-absolute paths in these installer caches. Do not rewrite
  them or drop dependency lockfiles to bypass path checks.
- Keep strict private-name/private-key-marker and supported credential-metadata
  refusals. There are **no content exceptions** and the previous version-bound
  15-file proposal is not accepted here. This is not a universal secret detector.
- Bound scans to 100,000 entries, 512 MiB per ordinary file, 2 GiB total content
  reads (including repeated link-manifest reads), 2 MiB per link manifest and
  32 MiB per externally pinned review. Preserve case/NFC collision guards and
  reject embedded absolute input-root paths in delivered payloads.
- Claim a new private output exclusively, never resume or overwrite it.
  Recheck inputs, inventory bytes and copied output after assembly. Write an
  exclusive transformation binding the input/output inventories, retained links,
  metadata omissions and unchanged root lock. Guard the live receipt against
  replacement/hardlink overwrites. Any failure retains output and a bounded,
  sanitized stopped receipt when that receipt remains writable.

No manager, package code, application, service, key, signing or network operation
is performed by the assembly engine. The source integration fixture separately
uses the approved local synthetic-registry test to generate its disposable input.

## Verification

```sh
node --test scripts/offline/core-release/tests/frozen-workspace-assembly.test.mjs \
  scripts/offline/core-release/tests/locked-workspace-plan.test.mjs
```

**23 focused tests passed, none skipped**: 17 assembly tests and six plan/pipeline
tests. The extended real-pnpm 10.26.1 fixture reproduces legacy version drift,
performs a normal frozen install, and then assembles that actual workspace with
real internal package links and the locked dependency still at 1.0.0. No payload
code executes. Source fixtures cover mode/asset/lock preservation, changed inputs
and output, unsafe links, privacy refusals, inventory drift, occupied outputs,
read bounds and receipt hardlink replacement. This is source evidence, not a
claim that every project workflow or a native acceptance gate passed.

## Remaining production gates

1. A separately reviewed native wrapper must compose the existing exact source,
   retained build, compiled-mode policy, private Node, pnpm qualification,
   single-use approval, process-group cancellation and receipt gates. The generic
   inventory cannot self-grant any of these. Existing 13 procedures stay unchanged.
2. Define a qualified Hub resource projection and entrypoint map. The adapter
   copies its entire reviewed input; it does not determine which monorepo source,
   frontend resources or runtime files a customer should receive. Do not ship an
   unreviewed full repository or treat a hoisted filter as minimal closure.
3. Generate and independently review the correct-version content inventory.
   Known marker matches still fail; old vendor-file hashes/fixture omissions
   cannot authorize different correctly locked package versions.
4. Verify full selected dependency/import/data/native ABI closure and actual
   relocation/startup on the target. Internal-link byte equality is not runtime
   qualification. These source tests do not prove installed enforcement.
5. Keep `DEPLOYMENT_LOCK_BINDING_REVIEW_REQUIRED`, the inactive content proposal,
   working Hub and all consumed attempts unchanged. No new Mac command is supplied.

Implementation, regressions, the installer-cache finding and unresolved gates
are retained in `FINAL_PR_REPAIR_REGISTER.md`; no PR was opened or pushed.
