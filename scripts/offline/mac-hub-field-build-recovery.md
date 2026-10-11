# Mac Hub source-build field fixes

These changes improve source compilation and staged packaging. They do not
install or restart a Hub, migrate PostgreSQL, modify Pi roles, grant command
authority, provide release signatures, or establish production readiness.

## Maintained fresh-build path

- Source-pin verification parses Git's ASCII index tags under `LC_ALL=C`.
  A host collation must not classify a normal uppercase `H` as a hidden flag.
- Use the selected private pnpm 10.26.1 with the existing selected Node.
  Keep build HOME, configuration, cache and environment separate from the
  running Hub. Hook suppression stays active for install, exec, run and nested
  commands; the lockfile stays frozen.
- Registry retry options are typed: `--network-concurrency=4`,
  `--fetch-retries=3`, `--fetch-timeout=180000`. Generic `--config.*` numeric
  assignments can leave concurrency as a string. The regression gate exercises
  a real frozen offline tarball install and a failing generic-flag control.
- Compile shared declarations and the Nucleus SDK before consumer targets.
  Once the SDK CLI exists, create or verify the explicit-selected-Node
  `nucleus-field` launcher in the staged API's `.bin` directory. Its bytes are
  included in the output inventory. A foreign launcher, occupied symlink,
  linked parent, changed target, or missing parent is an explicit blocker,
  never a reason to overwrite, chmod existing files or reinstall dependencies.

## Historical retained-stage repair

`repair-retained-nucleus-launcher.cjs` is intentionally bound to one reviewed
retained build and its exact operator-reported inventory hashes. It is not a
generic installer, and cannot be repointed by changing environment flags.

It preserves the original failed receipt alongside the separate successful
compilation receipt, checks the compiled target and selected toolchain, and
creates exactly one missing launcher exclusively. The repair record is printed
to the terminal; no build receipt is rewritten. Never rerun after success or
delete a partial launcher to bypass a stop. Return the diagnostic for review.

The older `repair-staged-nucleus-launcher.cjs` targets a different historical
stage and receipt contract. Do not substitute it for the retained-stage tool.

## Evidence and propagation

Run `pnpm run test:mac-nucleus-build` before source publication. This gate is
also invoked by the maintained source/release build commands. Include
`ensure-staged-nucleus-launcher.cjs` when transferring the updated isolated
builder; transferring only the caller omits an executable dependency.

The operator supplied successful Apple Silicon compilation, output/source
byte checks, and a one-file launcher-repair result. These are bounded build
observations, not live application or Nucleus/PCM workflow acceptance.
Compilation under Node 26 does not expand the qualified runtime range.
Generated-document refreshes are not renewed compliance evidence.

Publish through a normally checked pull request with branch protections
unchanged. Preserve the existing working Mac and its older runtime until a
separate read-only preflight, approved isolated runtime checks, accepted recovery
and controlled cutover authorize installation. Updating GitHub master alone
does not update physical devices or already-delivered customer media.
