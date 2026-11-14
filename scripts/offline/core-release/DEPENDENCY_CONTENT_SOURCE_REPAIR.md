# Source-only dependency-content repair candidate

**Status: implemented and source-tested; policy NOT_GRANTED; native execution
disabled. Production copy is additionally blocked on deployment-lock provenance.**

## Approval and retained evidence

The operator approved **Prepare repair and tests** only. This did not authorize
policy activation, fixture removal on the Mac, another dependency attempt,
installation, signing, notarization, publication or a PR push.

- `reviewed-dependency-content.mjs` loads the hash-pinned 15-file public evidence.
- `dependency-content-copy.mjs` implements bounded read-only review and exclusive
  fresh-copy assembly. The generic engine accepts trusted scope for source
  fixtures; it is not host authorization. The production adapter cannot take
  arbitrary caller scope, and direct CLI execution refuses.
- `DEPENDENCY_CONTENT_POLICY_PROPOSAL.json` is the exact **inactive** proposal.
- [Fixture/source review](evidence/dependency-content-source-review.json) retains
  package export/main facts, bounded reference searches and the lock discrepancy.
- [Public provenance](evidence/public-dependency-marker-provenance.json) retains
  the exact 15 file pins, eight manifests and archive identities.

The original strict inventory, producer, mode-copy procedure and reviewed
commands are unchanged. No new Mac command is supplied or enabled.

## Proposed copy behavior

1. A separately approved exact policy and a separate explicit fresh-copy call
   would both be needed. Scope approval cannot grant execution; the proposal
   remains `executionAuthorized: false`.
2. Preserve all 13 exact documentation/parser/library delimiter files and their
   normalized executable modes. Bind complete file bytes, size, marker count,
   path, package name/version and exact manifest hash. No blanket extension,
   vendor, declaration, binary or directory exemptions.
3. Omit only these two exact public fixture files **from the new candidate**:
   - `@clerk/backend/dist/fixtures/index.d.ts`
   - `imapflow/test/fixtures/test-tls.js`
4. Require both fixture inputs to exist and match first. A previously pruned
   input, changed fixture, wrong path, extra marker or new package hash refuses.
   Preserve the original deployment, working Hub and all earlier attempts.
5. Do not copy the same two installer metadata files the original producer
   already excludes. Preserve other assets and licenses. Retain link, private-name,
   collision, 512 MiB/file, 2 GiB/tree, entry and non-relocatable shim guards.
6. Claim a new private output exclusively; never resume/delete/rename an occupied
   path. Re-read copy inputs, policy and output; reject drift and keep stopped
   output. Record input/output inventories and an exclusive transformation file
   binding exact omissions and retained scoped files. These are hashes, not
   signatures. The outer status receipt is mutable while the attempt runs.
7. Do not execute source, fixture, dependency or native-library code. No pnpm,
   network, service, application or installer invocation occurs in this engine.

The fixture review supports a **proposal**, not runtime compatibility. Clerk's
fixture declarations are not exported as a package subpath. ImapFlow's literal
fixture references were found in tests. The pinned selected app source had no
direct literal reference. None of those checks proves compiled or dynamic use.
Omitting a fixture declaration can still change the package's type-test surface.

## New blocker: original Git lock versus observed package versions

The exact Git source at `ccbab141b6e1101fefea2924ebe296e42d53d053` has root
lock SHA-256 `5474bdf35847b555f1acc338aa45f3b044461b4aa80d74c2f05733d403b4892d`.
Four of eight observed versions match its package integrity entries. These
four observed versions are absent:

- `@clerk/backend@3.28.0`
- `@google-cloud/storage@7.22.0`
- `imapflow@1.7.8`
- `jose@6.2.17`

This is **not** proof of tampering or proof about the actual retained postbuild
lock. Do not guess whether generated build inputs or deployment resolution
explains it. The retained build's hash-bound root lock and the stopped deployment
lock must be compared without modifying them.

The production adapter therefore refuses with
`DEPLOYMENT_LOCK_BINDING_REVIEW_REQUIRED` **even if the exact content policy
were marked approved**. This source candidate is not integrated into the native
handoff or pnpm producer. A future integration must preserve source/build/tool/
Node/policy bindings, hook-disabled deployment, scoped execution and all
before/after integrity checks. It must not let manager execution get ahead of
the unresolved lock evidence.

## Verification

```sh
node --test scripts/offline/core-release/tests/dependency-content-copy.test.mjs \
  scripts/offline/core-release/tests/production-dependencies.test.mjs
```

The new regression suite uses synthetic, non-credential data in disposable
directories, never actual downloaded fixture keys. It covers exact retention/
omission, inactive policy/authority, privacy, scoped packages, wrong hashes and
paths, escaped fixture material, new headers, encrypted headers, case collisions,
links, private filenames, metadata/shim restrictions, bounded inputs, occupied
outputs, source/policy/output drift, immutable transformation records, the
unchanged strict default and the production lock blocker.

Passing source tests is not Mac execution, full dependency/import/data closure,
native ABI acceptance, runtime-use proof, installed release acceptance, signing
or notarization. Keep the repair, observations, regressions and unresolved lock
gap in `FINAL_PR_REPAIR_REGISTER.md`.
