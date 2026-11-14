# Production dependencies — guarded candidate producer

`materialize-production-dependencies.mjs` implements the production dependency
step. It does **not** assemble the entire Hub resource tree, sign or install an
app, approve dependencies, or establish native/application acceptance.

The single operator starting point is
`docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md`, WI-SIGN-25.
This reference is not an executable Mac handoff.

## Inputs and authority

- A clean canonical checkout at a full, independently selected source commit.
- A **completed Mac ARM64 build of that same source**, its staged source and
  original or resumed records directory. Supply the externally retained
  SHA-256 of `build-receipt.json`. The producer verifies its source identity,
  completion state, postbuild source inventory and complete compiled artifact
  inventory. Old Z5LE81 bytes remain historical; they cannot stand in for a
  newly selected source commit.
- The existing approved private Node v22.23.5 executable and its successful
  WI-SIGN-24 receipt, with an externally supplied receipt SHA-256. The running
  executable must be that exact private path and binary digest. The expected
  vendor Apple Team reference stays unresolved; GP certificate pins do not change.
- A regular-file pnpm **10.26.1** package root, including its complete tool
  contents, and a separate reviewed tool inventory with an external hash.
  An entry-script hash or `pnpm --version` alone does not approve the other files.
- A new, separate, owned private output. It must not overlap source, retained
  build, records, tools or the qualified Node directory. Existing outputs stop.

`--inspect-pnpm /absolute/package/root` reads the complete tool tree and prints
`gp.pnpm-tool-review-proposal.v1`; it does not run pnpm or grant approval.
The separately approved `gp.pnpm-tool-review.v1` document has exactly the reviewed
`version`, `entry` and sorted `files` records from that proposal. Its external
hash is an operator custody/approval input, not a signature or proof of vendor
authenticity. Never merely relabel a proposal or self-approve its generated hash.
Public registry/source provenance and all tool bytes must be reviewed separately.
Symlink-based global shims are not a tool package root.

## Read-only planning

The CLI accepts explicit `--plan` or `--materialize`, never implicit execution.
Plan verifies inputs and prints gaps/authority scope without starting pnpm,
creating output, downloading anything or changing files. These are reference
arguments; replace every variable with an actual reviewed value:

```sh
"$APPROVED_PRIVATE_NODE" \
  scripts/offline/core-release/materialize-production-dependencies.mjs \
  --plan \
  --source "$CLEAN_CANONICAL_SOURCE" --expected-source "$FULL_SOURCE_COMMIT" \
  --build-source "$MATCHING_COMPLETED_BUILD_SOURCE" \
  --build-records "$MATCHING_BUILD_RECORDS" \
  --build-receipt-sha256 "$EXTERNAL_BUILD_RECEIPT_HASH" \
  --pnpm-root "$REVIEWED_PNPM_PACKAGE_ROOT" \
  --pnpm-review "$APPROVED_TOOL_REVIEW_JSON" \
  --pnpm-review-sha256 "$EXTERNAL_TOOL_REVIEW_HASH" \
  --node-receipt "$SUCCESSFUL_PRIVATE_NODE_RECEIPT" \
  --node-receipt-sha256 "$EXTERNAL_NODE_RECEIPT_HASH"
```

Do not execute with unknown paths, pins or unreviewed tools.

## Explicit materialization

### Exact retained builds without root toolchain metadata

The default source-declared Node/pnpm gate is unchanged. A completed retained
build lacking **both** root `packageManager` and `engines` may instead use an
explicit reviewed policy with `--compatibility-policy <file>` and
`--compatibility-policy-sha256 <external-hash>`. See WI-SIGN-28 in the manual.
This is not a generic allow flag or authority to update source manifests.

The `gp.retained-build-dependency-policy.v1` document binds one source commit,
original source-inventory hash, build-receipt hash, actual build Node, preparation
Node, pnpm version/entry, and exact hashes of the root/API package manifests,
API compiler, frozen lockfile and workspace file. Each file must match both the
independently pinned canonical source and retained source. The historical pnpm
entry must also match the independently reviewed full tool. All other original
source/build/tool/runtime checks remain in force.

`RETAINED_BUILD_DEPENDENCY_POLICY_PROPOSAL.json` is **NOT_GRANTED** and permits
only planning. It does not approve the recorded Node 26 runtime, execute pnpm,
download packages or authorize a deployment. Only separate explicit operator
approval may yield an `OPERATOR_APPROVED_DEPENDENCY_PREPARATION_ONLY` document,
with a newly retained external hash. Never merely relabel a proposal to make a
blocked operation pass. A policy delivered with its own hash is not independent
attestation, and this local CLI cannot authenticate the operator's identity.

The operator has now approved **the policy alternative only** for the exact
retained source/receipt in `RETAINED_BUILD_DEPENDENCY_POLICY_APPROVED.json`.
The original proposal is unchanged. Approved document SHA-256:
`ddc31e02b03b6d6c559518884695a2ed715d6464f0ebd2b0c1d59ef9c86bcf4b`.
The schema's `OPERATOR_APPROVED_DEPENDENCY_PREPARATION_ONLY` value approves the
source-policy basis; it does **not** authorize executing a preparation command.
No downloads, dependency copying, package-manager or application execution,
installation, service changes, real signing, notarization or publication were
approved. Obtain separate exact-command consent before any such Mac operation.

The compatibility document is reverified after preparation. A changed hash,
wrong source/receipt/Node/manager/file, additional policy field or incomplete
approval stops the operation. Candidate dependencies remain unqualified even
after an approved preparation; Node syntax/import/native ABI/data behavior and
full resource assembly remain separate gates. Do not execute this reference
with unknown private paths or treat source tests as a successful Mac plan.

After separate approval for that exact Mac operation, use the same reviewed
inputs with `--materialize --output "$NEW_PRIVATE_OUTPUT"`.
By default the manager runs **offline with no fallback**, in a fresh empty
private store. Thus registry dependencies will normally stop in this mode.
For a connected preparation run, the additional **`--fetch`** flag explicitly
permits locked registry downloads into the new private store. It never
silently falls back from offline to online. No historical cache/store is reused
or written; cache-assisted/disconnected production preparation is not implemented.

The producer copies only inventoried source/build bytes and reviewed tool bytes
to its own private working area, then uses the same qualified Node to run pnpm
version validation and:

```text
pnpm --filter=<source-bound API package> deploy --legacy --prod
```

The actual argv also fixes the isolated store/config/state directories, frozen
lockfile, hook disabling, manager-version handling, registry and hoisted linker.
`npm_config_ignore_pnpmfile=true` and `npm_config_ignore_scripts=true` are set
in the stripped child environment **before manager startup**. Command flags
alone did not prevent a project pnpmfile from running during `--version` in the
real local fixture. No source hooks, lifecycle scripts or package entry points
are intentionally run.

pnpm's maintained hoisted linker creates the new dependency layout. The producer
does not dereference/flatten the original pnpm store or rewrite package imports.
It explicitly disables symlink-preferred executables and extended Node paths;
ordinary pnpm defaults can otherwise produce forbidden `.bin` links.
Unexpected links, virtual stores and shims pointing into the private build
directory stop the operation rather than being silently rewritten or dropped.

## Outputs and later gates

```text
new-private-output/
  dependencies/node_modules/...
  dependency-bundle-receipt.json
  dependency-review-proposal.json
  dependency-file-map.json           # private absolute inputs; unapproved assembly data
  pnpm-version.log
  pnpm-deployment.log
  work/...                         # NOT package payload
```

Every deployed package file, license and data asset is retained, including nested
dependencies and bins. Only the exact install metadata `.modules.yaml` and
`.pnpm/lock.yaml` is excluded from the payload; its hashes remain in the proposal.
Nothing removes tests/templates merely to pass inspection. Key material, unsafe
names, case/Unicode collisions, special files, links, excessive sizes and input
drift cause a stop. Credential-named source npm configuration is refused.
Original build/source/tool inputs and the frozen lockfile are rechecked.

The candidate is intended for the future resource location
`hub/artifacts/api-server/node_modules`, **not** as the entire app input.
The canonical release assembler `assemble-native-bundle.mjs` accepts the emitted
`gp.native-hub-dependency-file-map.v1` file and the receipt's map SHA-256.
It contains exact private candidate file paths, delivery paths, sizes, modes and
hashes. Keep this map private; returning the redacted receipt does not require it.
Producing/hash-binding a map is not approval to run assembly or ship its contents.
Full API/SDK/frontend outputs, owner helper/protocol, Node runtime and license,
other runtime data and source-to-output binding remain separate assembly inputs.
`prepare-native-resources.mjs` still requires a complete existing resource tree.
This dependency proposal is not a `gp.native-hub-resource-review.v1` approval.
Potentially legitimate vendor `.pem`/database assets are reported for separate
native-resource review; the producer does not rename them or weaken that scanner.

Even successful output is `PRODUCTION_DEPENDENCIES_STAGED_NOT_QUALIFIED`.
Hoisted resolution changes layout; version constraints, exports/peers, singleton
semantics, dynamic imports, disabled-hook generated assets, native ABI/libraries,
data paths and target runtime behavior still require qualification. Never
reinterpret the earlier 22 external import candidates or 129 loader-alias
initializers as a complete dependency graph.

Children have a stripped environment, bounded logs/deadlines and private process
groups. This is not an OS filesystem/network sandbox, hostile-host defense or
disk quota. Preserve failed stages and receipts; no automatic retry or cleanup.
No working Hub/LSOA, historical build, global tools, keys, trust or services are
changed. No app is launched, installed, signed, notarized, published or marked ready.

## Source verification

### Exact compiled-CLI copy-mode policy

The operator approved **permission policy only** for the observed
`lib/nucleus-sdk/dist/bin/nucleus-field.js` executable-bit change.
`DEPENDENCY_EXECUTABLE_MODE_POLICY_PROPOSAL.json` is preserved unchanged.
The separate approved document is
`DEPENDENCY_EXECUTABLE_MODE_POLICY_APPROVED.json`, SHA-256:
`114ea642b994627d1f2ac1cb20cb973b3fa6018dbdf7485a65c161396d6a763f`.
Its `executionAuthorized` remains **false**. Approval of that document does not
grant another Mac command, download, application launch or signing operation.

`compiled-cli-copy-preparation.mjs` implements this as a **new producer**, not a
change to the previously delivered nine-file procedure or the strict producer:

1. Reuse the original producer's read-only plan to verify clean canonical source,
   exact retained source/compiled inventories, tool review, Node receipt and
   compatibility policy. Verify the exact stopped receipt and external mode-policy
   hashes, source-pinned bin manifest, and compiled artifact path/size/hash.
2. A proposal can only plan. Materialization additionally requires the separately
   approved mode-policy marker and an explicitly selected new operation. The
   source CLI does not authenticate an operator or supply execution consent.
3. Only after a future exact-command approval and qualified runtime check, claim
   a fresh, disjoint private output. Never reuse or nest under the consumed output.
   Copy inventoried retained inputs to `normalized-build-source/`, preserving
   every byte and other mode. Require a new owned, single-link regular file for
   the exact CLI; verify descriptor-bound bytes, set only its copied mode to
   `0755`, and verify identity/bytes/modes afterward.
4. Retain `copy-input-inventory.json` and immutable
   `compiled-cli-copy-transformation.json`, hash-bound in
   `copy-mode-preparation-receipt.json`. They record the **current retained copy**
   mode, not historical compiled-mode attestation.
5. Invoke the **unchanged** strict producer using that explicitly normalized
   input copy, original byte-bound build records, and a new sibling
   `dependency-candidate/`. Its staged-source integrity checks remain enabled.
   Reverify original retained inputs, manifest, policy and stopped receipt after
   deployment. Failure preserves the new claim and all partial evidence.

Successful source execution is only
`MODE_AWARE_DEPENDENCY_CANDIDATE_NOT_QUALIFIED`, never native acceptance, signing
or release readiness. Keep the outer transformation/receipt with the downstream
dependency evidence; never present the normalized copy as an untouched historical
build. A future command must account for both the normalized input copy and the
strict producer's own working copy and dependency store. No such command has
been approved or run on the Mac under the policy-only grant.

```sh
node --test scripts/offline/core-release/tests/production-dependencies.test.mjs
```

Fixtures exercise actual file copies and refusal paths. The integration fixture
uses real installed pnpm 10.26.1 in offline mode, workspace-only packages and
deliberately failing pnpmfile/lifecycle/package-code sentinels. It preserves data,
licenses and bins and omits development dependencies without running those
sentinels. A test-only runtime-gate injection permits this on Linux; CLI users
have no bypass flag. This is not actual Mac dependency/native qualification.
