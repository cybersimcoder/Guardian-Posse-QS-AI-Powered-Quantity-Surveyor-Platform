# Lock-preserving source repair and reproduced legacy deployment behavior

**Status: source reproduction passed; replacement frozen-install plan tested;
native assembly/integration remains blocked. No new Mac command or grant.**

The operator approved preparing the source-only deployment regression and repair.
That does not approve another Mac run, policy activation, installation, signing,
notarization, source promotion or opening/pushing the final PR.

## Reproduced mechanism, not an unchanged-lock assumption

The local pnpm **10.26.1** legacy deployment handler explicitly sets
`frozenLockfile: false`, `preferFrozenLockfile: false` and disables `useLockfile`
when `nodeLinker` is `hoisted`; it also overrides raw frozen configuration.
The source fixture records the exact local tool hashes. This is not a claim
that the Linux tool is independently attested as the Mac's tool.

The disposable loopback-registry fixture first generates a valid workspace
lock selecting `@fixture/value@1.0.0` for `^1.0.0`, then offers `1.1.0`.
It runs the maintained historical argument builder, including the frozen
configuration, hoisted linking and `deploy --legacy --prod`. The sole registry
substitution is confined to the test; the production plan has no registry
override API. **Deployment selects 1.1.0 while source lock bytes stay unchanged.**
The deployed modules lock records 1.1.0 and there is no deployment-root lock.
This reproduces the failure class observed on the Mac without touching it.

See [source reproduction](evidence/locked-workspace-source-reproduction.json) and
[actual operator lock observation](evidence/dependency-lock-operator-observation.json).
The fixture explains the same-version handler's behavior; it does not replay
every condition of the historical Mac operation or verify the complete Mac graph.

## Prepared repair boundary

`locked-workspace-plan.mjs` rejects legacy/deploy commands as a way to enforce
frozen selection. It constructs a separate **normal production workspace install**
with explicit frozen lock enforcement, existing hook/manager protections,
copy import method and an offline default. Exact plan validation refuses
argument drift, extra options and invented execution authority.

The real-pnpm fixture executes the candidate arguments in disposable copies.
It selects **1.0.0**, keeps source lock bytes unchanged and never requests the
newer tarball. It preserves required workspace assets/licenses. A changed
manifest fails with `ERR_PNPM_OUTDATED_LOCKFILE`; a missing lock fails with
`ERR_PNPM_NO_LOCKFILE` without generating one; an empty offline store fails
with `ERR_PNPM_NO_OFFLINE_TARBALL` without making registry requests.
Workspace/package hook and code tripwires remain unexecuted.

**This is not a drop-in portable deployment repair.** Normal installation leaves
a full workspace layout, including workspace relationships; a hoisted filter is
not proof of a minimal closure. This candidate does not invoke a manager in
production, assemble Hub resources or bypass any historical check.

## Native integration design and remaining gates

1. Keep all 13 historical procedure files and consumed attempts unchanged.
   A future separately reviewed producer must compose the existing source,
   retained-build, compiled-mode, private Node, pnpm tool/policy and receipt
   gates before creating one exclusive private workspace.
2. Populate that workspace only from verified retained source/build rows.
   Never install into the retained build, working Hub or stopped attempts.
   Use the established isolated environment and abort/process-group controls.
3. Invoke a verified frozen-install plan without weakening lock settings,
   enabling hooks, permitting manager self-provisioning, inheriting credentials
   or falling back to legacy deployment. Fail on settings/manifest/lock mismatch.
   Recheck bound source and lock bytes afterward.
4. Design the delivered workspace/resource mapping before claiming a portable
   bundle. Workspace links, hoisted layout, bin paths, compiled native modules,
   runtime assets/licenses and physical-target import/ABI closure still need
   explicit evidence. Do not run the old node_modules-only copy against this
   layout or relax its link guard to make it fit.
5. **Re-review dependency contents for the correctly locked versions.** The
   inactive 15-file content proposal is bound to the earlier re-resolved package
   versions. It cannot automatically authorize different locked versions or
   hashes. Preserve the previous public evidence and proposal; do not overwrite
   their history or turn old fixture omissions into wildcard exceptions.
6. Keep the production content adapter's
   `DEPLOYMENT_LOCK_BINDING_REVIEW_REQUIRED` refusal in place. Neither this source
   plan nor matching fixture versions clears native assembly, content review,
   dependency closure, installation or signing approval.

## Verification and final PR

```sh
node --test scripts/offline/core-release/tests/locked-workspace-plan.test.mjs
```

**6 passed, zero failed, zero skipped**, including the real-pnpm regression and
replacement install/mismatch/offline cases. Existing pnpm 10.26.1 is a required
test prerequisite; absence or another version fails instead of silently skipping.
Synthetic package bodies are not vendor keys. Only ephemeral fixture directories
are created and cleaned; no customer build, state or native services are used.

Retain this implementation, tests, source evidence and all remaining integration
and content-review gaps in `FINAL_PR_REPAIR_REGISTER.md`. Passing these focused
tests does not mean the full project workflows or native qualification passed.
