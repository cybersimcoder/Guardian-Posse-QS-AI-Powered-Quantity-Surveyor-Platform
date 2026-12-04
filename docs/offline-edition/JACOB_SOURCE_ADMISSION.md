# Jacob v1.1 source admission — blocked release, draft prerequisite

This is a source-review prerequisite, **not** an admitted Jacob v1.1 application,
a signing authorization or a native-build handoff. Do not merge or dispatch the
desktop workflow based on this document. A draft admission-controls PR does not
transfer the workspace's full unified application.

## Authorized scope

The operator authorized a dedicated review branch and PR against the canonical
repository. That permission excludes merging, changing GitHub protections,
configuring signing hosts, signing and publication. No environment, source pin,
input/tool variable, secret, Azure resource, role or working installation has
been changed.

Canonical repository:
`cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`,
branch `master`. Do not substitute the production repository.

## Read-only observations

The following observations bind the compared source, not the PR's eventual head:

| Observation | Exact value |
|---|---|
| Selected workspace baseline | `a9f47e7b7fb1031f9daf6e4224e7b9b52c4be22b` |
| Retrieved canonical master | `d10bafae86b5db218ce1754c9be56a42b23277ce` |
| Common ancestor | `d5bd7daf4f7fc46ec6dc400022a3a384c3821970` |
| Commits unique to workspace / canonical | 492 / 459 |
| Paths differing between the two tips | 5,065 |
| Paths conflicted in a non-mutating three-way trial | 226 |
| Canonical master protection | Enabled, strict required checks, enforced for administrators |
| Required approving source PR reviews | 0 in the observed repository configuration |
| Signing environment | `jacob-native-signing` absent; environment listing contained only Preview and Production |
| Workspace baseline through canonical commit API | Not retrievable (HTTP 422) |
| Desktop workflow through canonical master contents API | Not retrievable (HTTP 404) |
| Full Jacob release contract on canonical master | Absent |

Required source checks at the observed master: `qs-source-and-build`,
`source-regressions`, `audit`, `lint`, `api-regressions`, `ui-regressions`.
The existence of a protection rule is not evidence these checks passed for a
future source commit. The account's push/admin permissions are not operator
consent to merge or change protections.

### Authorized protection setup was rejected

The operator subsequently authorized protection setup with `cybersimcoder`
as the required reviewer. The account resolves to the repository administrator
and the authenticated operator. Self-review was not waived: that account cannot
approve a deployment it initiates.

The documented create/update API was called with the approved required reviewer,
`prevent_self_review: true` and a custom branch policy. GitHub returned HTTP 422:

> Failed to create the environment protection rule. Please ensure the billing
> plan supports the required reviewers protection rule.

This private, personal-account repository cannot obtain the requested reviewer
gate under its observed setup. GitHub's
[deployment environment documentation](https://docs.github.com/en/actions/reference/deployments-and-environments)
states that Free, Pro and Team required reviewers are public-repository-only.
Do not make this source public, transfer the repository, buy a plan or weaken
the reviewer requirement as an automatic workaround.

The failed request was **not atomic**: it left a new empty environment with no
protections. Readback confirmed zero secrets, zero variables and zero deployments,
no rules and no branch policy. Only that newly created empty environment was
deleted, and the environment listing was verified to contain only the preexisting
Preview and Production entries. No signing pin or input/tool variable was set.

The documented REST environment API and the live GraphQL `Environment`,
`CreateEnvironmentInput` and `UpdateEnvironmentInput` schemas also do not expose
an administrator-bypass setting. Do not send an undocumented parameter or
interpret its absence as bypass being disabled. The verifier explicitly refuses
`ADMIN_BYPASS_POLICY_NOT_OBSERVABLE` when reviewer evidence is otherwise complete
but this policy cannot be observed. Its success fixture supplies synthetic
complete evidence; it is **not a supported live-admission recipe**. Even an
eligible reviewer setup still needs a separately reviewed policy-verification
path before this gate can admit source. There is no confirmation-variable or
unsigned-receipt fallback.

The six protected source checks subsequently passed for prerequisite commit
`c38705cbbf24766d69f796e04c746bd5ad4cbc8b`. Its additional Vercel status failed
commit-author account verification. Those results apply to that exact
prerequisite commit, not a later PR head or the unreconciled full application.

### Baseline file fingerprints

SHA-256 of the exact **workspace baseline** files, before admission-control
edits; these are observations, not approval pins or final build fingerprints:

| File | SHA-256 |
|---|---|
| `lib/verigate-contract/src/jacob-release.json` | `3b193fdb18c490ea66d142b5d26e9a34d3f29e21d9da35b22af15c41adebd1d7` |
| `.github/workflows/release-jacob-desktop.yml` | `bbfbb1baa5dc2a68e5c1313025537cdcbd5847f3dd4ae66eb86873e23102b1fb` |
| `scripts/offline/core-release/APP_ONLY.md` | `bdb174dfa91487b79ab184eb55273a1841e1ab3e2f9ea63add3e1652782658c0` |
| `docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md` | `6a532fae0f5774f36979af4d1033ad4afa9435b670d3967f03542641e0358e79` |
| `pnpm-lock.yaml` | `ba7ac5d548f667f591666cec5ad3ecb16ae76c5fca6de4913a624ab7f6ea4c26` |
| `source-manifest.json` | `2d815705ed44650614f28a4255443ac2f0d44b5ee82754fde0cfbf73e2daefb5` |

## Reconciliation is not complete

The trial merge wrote Git objects only; it did not merge into the workspace,
resolve conflicts, alter master or update a working installation. The conflict
set includes:

- API identity/security middleware, authorization routes, approval operations,
  audit chains, key integrity and evidence journals.
- Unified frontend relocations and canonical-only navigation, session and
  module changes. Original paths and relocated modules must both be accounted
  for; do not restore a duplicate implementation to silence a conflict.
- Native Jacob controller/renderer, skills, receipts, Pi setup and versioned
  interfaces. The selected full-product candidate's isolated native helper
  must not silently adopt another branch's identity or state.
- Mac input validation, app builders, retained dependency procedures, installer
  dispatch, byte bindings and operator-manual assembly.
- OpenAPI/generated clients, root package configuration, lockfile, export
  policy, source inventory and security advisory policy.

Recent canonical fixes include app-bundle counting, nested dependency exclusion,
Apple identity selection, Windows publisher configuration, release-gate startup
and telemetry mirror sequence selection. They must remain accounted for even
where analogous workspace fixes already exist. Keep the newer canonical CI,
authentication and audit contracts; local workspace passes do not qualify a
different combined tree.

For a repeatable trial on the pinned, clean source objects:

```sh
git merge-tree --write-tree --name-only \
  d10bafae86b5db218ce1754c9be56a42b23277ce \
  a9f47e7b7fb1031f9daf6e4224e7b9b52c4be22b
```

A nonzero exit from that command is expected for this unresolved comparison.
Do not use a blanket conflict-side selection or wholesale workspace overlay.
Retain canonical-only files, exclude unrelated upload/asset-cleanup changes,
never resurrect remote-deleted private uploads, and preserve all historical
source/recovery pins. The narrow prerequisite PR intentionally does not copy
the 5,065-path application diff or represent it as reconciled.

## Fail-closed admission controls

The hosted `source-admission` job precedes both native jobs, so it can refuse
before scheduling a self-hosted signer or referencing a nonexistent signing
environment. Its read-only verifier requires:

1. Manual dispatch, explicit signing-network approval, the canonical repository
   and the workflow from `refs/heads/master`.
2. A full lowercase source SHA matching the workflow commit, current protected
   master and independently approved **repository-level**
   `JACOB_RELEASE_SOURCE_COMMIT`. Missing pins refuse. Do not set this variable
   until the complete reconciled application commit is independently reviewed.
3. Administrator-enforced, strict, application-bound required source checks,
   all successful on that exact commit. Skips, pending checks, wrong-head checks,
   spoofed applications and incomplete API results refuse.
4. An existing signing environment with real required user/team reviewers,
   self-review prevented and administrator bypass disabled. Its explicit
   deployment policy must contain only the branch `master`, not tags,
   wildcards or every protected branch.
5. Retrievable workflow, full release contract, builders, source instructions,
   operator manual and lockfile at the exact commit. Their bytes must equal
   checkout. A branch containing admission tooling alone cannot pass.

Missing or unauthorized API evidence fails; no permissive fallback, environment
creation or credential copying occurs. The API read permission must be confirmed
using the real workflow token only after a separately authorized dispatch; no
live workflow dispatch was used to test this source change. Do not weaken
protection checks to work around inaccessible evidence.

The source receipt contains SHA-256 observations for the retrieved files. It
does not attest every build input, a signature, publisher identity, dependency
closure or target behavior. Protection state can change after observation:
reviewers must recheck the exact head and live policy at their approval.

## Remaining admission work

- Reconcile the actual application/dependency closure with canonical master,
  including the conflicted security, audit, frontend and native interfaces.
- Generate the manual/build helpers from the reconciled source, refresh defense
  binding before the source inventory, and run source qualification on that
  resulting exact tree. Do not reuse another checkout's compiled helpers.
- Complete protected source checks and retain actual reviewer approval; review
  the exact final commit and manual/build fingerprints after any base update.
- Select an explicitly approved private-repository setup that actually supports
  required reviewers. Protection setup with the named reviewer was authorized
  but rejected; do not reuse that permission for purchases, repository transfer,
  public visibility or a different approval design.
- Resolve the unobservable administrator-bypass policy through a separately
  reviewed supported verification path, without replacing missing evidence
  with a boolean variable or self-attestation.
- Through an approved configuration flow, set only independently approved
  non-secret source/input/tool variables. No signing pin has been configured.
- Retrieve the admitted commit and exact workflow from the canonical repository
  and run the read-only admission check against real protections. A review
  branch alone is not admission.

Do not dispatch signing, provision Azure, grant roles, accept terms, copy keys,
change the working Hub, merge master or publish without separate permission.

## Verification boundaries

`pnpm check:jacob-release` and `pnpm test:jacob-desktop` passed in the selected
workspace. The desktop suite includes the portable admission-refusal fixtures.
The standalone canonical prerequisite regression command is:

```sh
node --test scripts/offline/jacob-source-admission.test.cjs
```

Synthetic success/refusal cases prove verifier behavior, not live GitHub
admission. The full unified desktop commands do not yet exist on the observed
canonical baseline; a narrow prerequisite PR cannot claim to have run them
there. A compiled manual, complete native runtime, native signatures and clean
Mac/Windows acceptance remain separate evidence.
