# Native build regression and propagation procedure

## Diagnose without altering retained hardware evidence

Preserve the working Hub, review checkouts and failed stages. Bind observations
to the exact source commit and stage. Classify compiler failures separately from
postbuild source-integrity failures; a missing final inventory is not proof that
no products compiled. Use bounded read-only diagnostics before another build.

## Repair the canonical source

- Keep pnpm 10.26.1 on the selected native Node, including nested product scripts.
  Use `--config.ignore-pnpmfile=true` for exec/run and early, inherited
  `NPM_CONFIG_IGNORE_PNPMFILE=true`. The install-only flag is not valid on exec.
  Keep private HOME, empty npm configuration, frozen lockfiles and disabled hooks.
  Numeric registry options must use typed flags (`--network-concurrency=4`,
  `--fetch-retries=3`, `--fetch-timeout=180000`), never generic `--config.*`
  assignments. Qualify them with an actual frozen dependency install, not only
  a version query. Preserve the failed stage and its cached downloads.
  Use the maintained install-only resume command rather than patching retained
  source or deleting its store. Bind the original receipt hash and toolchain,
  acquire the exclusive stage lock, and record each attempt separately.
  Compiled outputs, an earlier passed install, or an unknown/stale lock require
  review; never broaden resume into automatic application or schema execution.
- `NucleusCodecPanel` must guard an optional API-token method and fail explicitly
  when it is absent or returns no token. Never substitute an unverified identity,
  session key, anonymous request or browser cookie as a workaround.
- Generated compliance exports may renew production timestamps without renewing
  their technical evidence. The timestamp guard accepts only literal UTC
  `generatedAt` replacement for the two exact reviewed metadata paths. All other
  bytes must equal the pinned preimage. Reject substantive fields, source hashes,
  whitespace changes, duplicate dates, invalid calendars and lookalike paths.
- Retain before/after hashes and the timestamp-only validation basis in the
  postbuild receipt. Never broadly exempt `*.generated.*` files or remove the
  source-integrity check. Keep compiler success distinct from signed release,
  native execution, live compression measurements and PCM/VeriGate acceptance.
- Keep source-pin protocol parsing in the C locale. A caller's collation must
  never cause ordinary Git `H` index tags to be mistaken for hidden flags.
- The isolated Mac builder must allocate an owned mode-0700 short temporary
  sibling inside the approved build parent, record its path, and retain it.
  Account for the complete UTF-8 `tsx-UID/PID.pipe` pathname and terminating NUL
  within Darwin's 104-byte Unix-socket bound. Never inherit arbitrary TMPDIR,
  use a shared temporary directory, shorten an occupied stage by moving it, or
  disable the source/pnpm/identity gates. A tsx IPC `listen EINVAL` before either
  build script runs is not a TypeScript diagnostic or permission to change Node.
  Keep earlier receipts and outputs immutable; compiler-phase recovery still
  needs its own reviewed evidence protocol, not the install-only resume path.
- After SDK compilation, create or verify the explicit-selected-Node
  `nucleus-field` launcher in the isolated API's `.bin` directory. Inventory its
  exact bytes; never execute it during packaging or overwrite a foreign file or
  symlink. A launcher is not live compression, governance or runtime acceptance.
- A successful resumed build can have a new completion receipt alongside its
  historical failure. Repair tooling must bind both and preserve them; do not
  relabel the failed receipt. Checksum comparisons are not release signatures.
  Inject launcher write, chmod and fsync failures in the shared exclusive writer.
  Keep partial output visible and invalid for exact-byte acceptance; failed
  invalidation requires quarantine. Carry the writer module with either repair
  tool. Synthetic I/O failures are not power-loss or filesystem qualification.

## Regression and source propagation

1. Run `pnpm run test:mac-nucleus-build` after installing the pinned development
   dependencies in an appropriate build environment. It runs disposable source
   and real pnpm-parser/hook fixtures plus the panel authentication tests.
   The root build and Sovereign release build invoke this gate automatically.
2. Preserve all existing release checks. The gate does not substitute for
   frontend typechecking, complete product builds, package freshness, integrity
   generation, release signing, clean-hardware testing or governed acceptance.
3. If a helper is imported by a transferred builder, include and hash-pin that
   helper, not just the caller. The final-fix staging manifest must include the
   timestamp guard. Carry the regression tests, root build gate and these shared
   instructions with the reviewed source.
4. Verify the live private repository and original review/default branch tips.
   Publish corrections to a new immutable private review candidate. Do not move
   the default branch, force-push or overwrite an occupied Mac checkout.
5. Source staging needs an approved new destination and must remain separate
   from compilation, installation, data migration, runtime cutover or service
   changes. Stop on occupied paths. Staging success is not production readiness.
6. Following native qualification and separately approved release promotion,
   rebuild and sign affected customer packages, regenerate complete delivered
   byte inventories, verify the downloadable versions and exact included source,
   and propagate the reviewed instructions to actual agent deployments.
   Workspace edits do not update already-installed agents or old archives.
7. Older generic installers may have different manager/configuration behavior.
   Audit their actual call graph before extending the fix; never infer that
   correcting this source-review builder fixes every installer or package tier.
