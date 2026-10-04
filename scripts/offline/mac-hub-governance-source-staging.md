# Mac Hub governance — isolated source staging

This tool implements source staging only. It does not install or build an
application. Dependency installation and native builds need the next approved
step; database recovery, schema execution, signing, supervision and cutover
remain separate gates.

## Inputs

- The downloaded, byte-verified fresh source review.
- The existing `$HOME/GuardianPosseHub-fresh` checkout at the exact reviewed
  commit and Git tree. No fetch, reset, checkout or Git write is performed.
- A new `$HOME/GuardianPosseHub-governance-stage` directory. An existing path,
  including a broken symbolic link, is a refusal, not permission to overwrite.

The tool rechecks all 73 review files, 15 source preimages and 37 new-file
destinations. It also pins the review manifest, commit and complete Git tree.
It copies committed Git files rather than the working directory. Untracked
and ignored files, `.git`, credentials, Keychain items, dependency directories
and working runtime state are not copied.

Tracked credential/runtime paths, Git symlinks/submodules, case/Unicode path
ambiguity, partial/promisor repositories, oversized blobs and insufficient
disk space cause refusal. Git archive substitutions or omissions cannot pass
the subsequent exact-file inventory and Git-blob checks.

## Mac command

Use Node 22 or later as the existing operator, without sudo. After separately
checking and extracting the staging-tools ZIP, run:

```sh
node "$HOME/Downloads/mac-hub-governance-staging-tools/stage-mac-hub-governance-source.cjs" \
  --review "$HOME/Downloads/mac-hub-fresh-automatic-verification-source-review" \
  --source "$HOME/GuardianPosseHub-fresh" \
  --destination "$HOME/GuardianPosseHub-governance-stage"
```

This command needs only local Node, Git, tar and sufficient disk space.
It installs nothing and performs no network, SQL, Keychain or service calls.
It does not read or copy the older running Hub tree.

## Outputs

- `source/`: exact pinned tracked files, with four reviewed patches applied
  and all 37 payload files added. Every final source file is hash-checked.
- `pinned-source.tar`: retained original Git archive, not an executable release.
- `source-inventory.json`: retained exact preimage of the final inventory digest.
- `staging-receipt.json`: `SOURCE_STAGED_NOT_BUILT`, with `productionReady: false`.

The final receipt is unkeyed source-staging metadata, not a signed release or
primary Governor execution receipt. Source preimages and checkout identity are
rechecked before success is reported.

If a failure occurs after the new destination is created, the partial output
is retained with `staging-failed.json`. No success receipt is written, and a
second run refuses to overwrite it. Stop and report the error; do not delete
either existing Hub checkout or blindly rerun installers.

## Validation scope

Disposable Linux Git fixtures exercise successful staging, immutable input
preservation, credential/runtime exclusion, tamper/collision/identity/link
refusals, archive attribute failures and refusal of native CLI use on Linux.
The existing fresh-review regressions also pass.

These checks are not a native Mac build, installation, signing verification,
restart/reboot test, live governance acceptance or all-application coverage.