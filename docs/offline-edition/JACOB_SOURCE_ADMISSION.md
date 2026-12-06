# Jacob v1.1 source admission — blocked release, draft prerequisite

This is a source-review prerequisite, **not** an admitted Jacob v1.1 application,
a signing authorization or a native-build handoff. Do not merge or dispatch the
desktop workflow based on this document. A draft admission-controls PR does not
transfer the workspace's full unified application.

## Authorized scope

The operator authorized a dedicated review branch and PR against the canonical
repository, followed by the protection setup described below. That setup was
rejected; only its newly created, verified-empty unprotected environment was
removed. No lasting signing-environment change resulted. Merging, configuring
signing hosts, signing and publication remain outside that approval. No source
pin, input/tool variable, secret, Azure resource, role or working installation
has been changed.

Canonical repository:
`cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`,
branch `master`. Do not substitute the production repository.

### Conditional transfer and current dependency prerequisite

The operator conditionally authorized moving the original private repository to
`moonshot-repos` only after actual Enterprise eligibility is verified and the
full reconciled source is qualified and reviewed. Preserve history and private
visibility. The latest organization read still reports Free, and the required
signing/reader environments are absent. No transfer, plan purchase, App grant,
credential provisioning, signing or publication was performed. Current
repository identity and historical/recovery pins remain unchanged.

This prerequisite adds only dependency fixes and synthetic compatibility tests,
not the full unified Jacob application. DOMPurify is pinned to mature patched
3.5.1 for `GHSA-hrxw-jjj6-2g2j`; tar is pinned to the workspace's exact 8.0.4
for `GHSA-9239-v992-p74f`, within the repository's existing Node 22 contract.
The isolated candidate was installed from its own frozen lock with scripts
disabled, rather than borrowing the workspace's dependency graph.

`pnpm run test:release-dependency-security` passed 10 cases: both actual DOMPurify
consumer resolutions, inert nested-form reparsing, safe markup/script removal,
and gzip create/list/extract roundtrips through both packager versions and their
native-dependency builders. The 108 admission/reader regressions passed.
`pnpm run security:audit` passed with zero high/critical advisories and no new
waiver or baseline rewrite. These are dependency and refusal checks, not a
compiled manual, native build, complete source qualification or protected
source admission. Full application reconciliation and all live authority gates
remain outstanding; do not merge or dispatch based on these passes.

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

**Correction to the initial schema-only assessment:** the live GitHub REST
environment response **does expose `can_admins_bypass`**. A read-only GET of
the existing Preview environment returned `can_admins_bypass: true`. The REST
reference and GraphQL schemas inspected earlier omitted the field; that omission
was incorrectly treated as proof it could not be read. The verification-interface
gap is resolved; no replacement approval system is required for this field.

The GitHub Terraform provider documents `can_admins_bypass`, and the Go GitHub
client models it on both environment responses and create/update requests.
Production admission must still require an explicit boolean **false from a
fresh GET of the actual `jacob-native-signing` environment**. Preview's true
value correctly fails the shared predicate; it was not changed. A missing,
null or string-valued field still refuses. Do not substitute a configuration
variable, historical response sample or self-attestation for the live readback.

The sanitized Preview response retained in the portable test fixtures proves
the observed response shape only. Complete protected-environment success cases
remain synthetic: no actual signing environment, source or signer has been
admitted. The private-repository required-reviewer rejection remains unresolved.

#### Workflow-token permissions — read-only verification

The permission review also found that REST **Get branch protection** requires
repository `Administration: read`, which the normal workflow token cannot
request. A GraphQL reader was tested for the rule attached to the exact
`refs/heads/master`. It binds the returned repository identity and head commit
and still requires enabled status checks, strict up-to-date checks,
administrator enforcement and exact application IDs. However, the actual
source-only CI run at `d6c3d5baac24d48b492b36b25a8d83888045d575`
[failed with `Resource not accessible by integration`](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/actions/runs/47258085777).
**GraphQL is not a permission workaround.** The gate remains blocked; it does
not replace a denied read with weaker evidence or claim the read path works.

The preflight explicitly requests `checks: read` for check-run retrieval, in
addition to its existing read permissions. The source-only CI workflow probes
GraphQL protection, check-run and REST environment reads using its own normal
workflow token. This is hosted-only diagnostics, not a signing dispatch,
environment approval or source admission. A local administrator's successful
read is not credited as proof of the workflow token's access; the actual CI
result must be recorded separately. The first probe stopped at GraphQL, so its
later check-run/environment reads were not verified. The updated diagnostic
attempts each read independently and still fails overall if any is denied.
No new credential, role or paid account is required merely to attempt these
read-only checks.

The [completed diagnostic at the updated review commit](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/actions/runs/47258855889)
`505b6391eb1faa41b8d33310652f2a47c2027a6f` confirmed:

- All 58 source-admission regression tests passed, zero skips.
- The workflow token can read check runs and the REST environment bypass field.
- The workflow token **cannot** read full source-protection policy.
- The overall diagnostic failed closed for `source-protection`; source was not
  admitted and no native job was dispatched.

This separates a resolved bypass-field assumption from a real source-policy
permission blocker. No further permission workaround is presumed to work.

Completing automated source-policy verification therefore needs a separately
approved reader, not a plan purchase alone. One least-privilege design is an
owner-controlled GitHub App installed on this repository only, with
`Administration: read` and implicit metadata read for REST branch-protection
inspection. The normal workflow token can retain other reads where verified.
Creating/installing the App, granting its permission, generating a key or
configuring credentials is **not authorized or implemented** by this proposal.
Do not copy the existing integration token into Actions. Any owner-controlled
key provisioning must use a separately approved protected credential flow, not
chat or source files.

#### Restricted App preparation — no activation

[The owner setup checklist](JACOB_POLICY_READER_SETUP.md) and the separate manual
`verify-jacob-policy-reader.yml` diagnostic are prepared for review. The diagnostic
checks an independent tool-only master pin and actual protected key storage
before any App action, requests only repository-restricted Administration read,
and produces bounded **not-source-admission** output. Its credential workflow
uses immutable action pins and never triggers on a pull request or push.

No App, installation, permission, key, variable or secret was configured.
No App-authenticated live probe was run. The signing workflow is unchanged:
the reader must be independently tested and its production handoff reviewed
before it can supply policy evidence there. Private reviewer-plan eligibility
also applies to the proposed protected key store; never move the key to
repository-wide secrets or waive review to avoid that blocker.

Read-only canonical master was subsequently observed at
`d48aabed59574484f2a9fb5a26797372a936f77b`. Earlier divergence/conflict counts
remain historical comparisons against their recorded commits, not a claim
that this newer master has been reconciled.

The six protected source checks subsequently passed for prerequisite commit
`c38705cbbf24766d69f796e04c746bd5ad4cbc8b`. Its additional Vercel status failed
commit-author account verification. Those results apply to that exact
prerequisite commit, not a later PR head or the unreconciled full application.

### Supported private setup assessment — planning only

The operator authorized investigation of supported private-repository setups,
not a purchase, trial, transfer, account rename or signing dispatch. Read-only
repository metadata reconfirmed a private repository owned by a **User** account,
and the environment listing still contained only Preview and Production.

GitHub's current documentation establishes these distinctions:

| Setup | Required environment reviewers on private source | Effect on this task |
|---|---|---|
| Keep the current personal-account repository; use Free or Pro | Not supported | A personal Pro upgrade is not a fix |
| Transfer to an organization using GitHub Team | Not supported | A Team subscription or organization alone is not a fix |
| Private repository in an organization covered by GitHub Enterprise Cloud | Supported feature | Candidate supported route; organization entitlement and policy still require verification |
| GitHub Enterprise Server | Supported deployment option with different hosting | Infrastructure/source migration, not an in-place GitHub.com setting; not proposed for this task |

**Recommendation:** If an existing Enterprise Cloud organization is available,
assess that named organization read-only before proposing any migration or cost.
At the initial planning review, no organization membership, Enterprise
entitlement or billing account was inspected or assumed. The subsequent named
organization assessment is recorded below. Do not buy a personal Pro or organization Team plan
expecting it to remove this particular restriction.

#### Named organization assessment: moonshot-repos

The operator supplied `https://github.com/moonshot-repos` for read-only review.
GitHub's organization endpoint confirms `type: Organization` and reports
`plan.name: free`. The authenticated account has an active `admin` organization
membership; GraphQL independently confirms membership and administration access.
Those access rights establish neither Enterprise coverage nor private-repository
deployment-reviewer eligibility. No Enterprise entitlement has been verified
for this organization.

Do not transfer the canonical source there on the strength of administrator
access. A transfer to an organization reporting Free does not provide the
required gate; GitHub's transfer documentation also warns that private
repositories transferred to Free accounts can lose protected-branch features.
The existing canonical repository remains private and personally owned.

This assessment used metadata reads only. No organization billing/usage,
member-directory or private-repository inventory was collected, no test
environment was created, and no repository/settings/plan change was made.
Before this organization can be considered a signing target, verify actual
Enterprise Cloud coverage or obtain separate approval for an eligible setup.
The actual signing environment must still return bypass explicitly disabled,
and full-source reconciliation remains unfinished. Field observability itself
is no longer a blocker.

This is **not an in-place fix preserving every current constraint**. GitHub
documents personal accounts as Free/Pro; Enterprise repositories are owned by
organizations. Transferring the repository to an Enterprise organization changes
its owner and canonical `owner/repository` identity. Old repository URLs normally
redirect, but a redirect is not approval to change exact repository checks.
The admission verifier currently binds the original repository literally.
Workflow identity, repository variables, branch/environment protections, access,
OIDC provider trust and integration dependencies need an explicitly reviewed
transition. Keep historical source/recovery pins immutable; do not substitute
the separate production repository or copy credentials.

GitHub also documents retaining a username for a new organization by first
renaming the personal account, creating the organization with the old username,
and moving the work. That can retain the textual repository path, but changes
account identity and can affect unrelated repositories/integrations. The named
reviewer would no longer be that personal-account username. It is not a minor
plan change, is not recommended merely to unblock this release, and is not
authorized. Older automatic-conversion documentation currently resolves to
Enterprise Server documentation; do not apply it as a GitHub.com procedure.

Enterprise eligibility does **not** solve all admission gates:

- Configure an actual required reviewer and prevent self-review. If the named
  reviewer initiates the deployment, a different authorized reviewer must approve
  it; changing plans does not waive this requirement.
- GitHub's supported environment settings UI can disable **Allow administrators
  to bypass configured protection rules**. The live REST environment GET also
  exposes `can_admins_bypass`; the verifier requires the actual signing
  environment to return boolean false. Unknown or enabled policy still refuses.
- Explicit master-branch-only deployment policy, full application reconciliation,
  protected source qualification, exact source/manual/build review, approved
  non-secret inputs and separate signing authorization remain required.

#### Enterprise setup proposal — not activated

The operator selected a billing/setup contact for Enterprise onboarding only.
That selection does not change a GitHub login, repository owner, signer,
publisher, application contact or historical identity. It is not approval of a
charge, account creation, trial, terms acceptance or source transfer.

Proposed target: the existing `moonshot-repos` organization, using an Enterprise
Cloud enterprise **with personal accounts on GitHub.com**. This preserves the
existing user-account model rather than introducing Enterprise Managed Users,
a new identity provider or GHE.com data residency. It is a proposal, not an
activated enterprise or a migration authorization.

GitHub's public pricing page reviewed for this proposal lists **USD 21 per user
per month** for Enterprise. Two licensed people would illustrate USD 42 per
month before tax, metered usage or optional paid products. This is **not a final
quote, minimum seat commitment or spending approval**. The actual license
footprint, billing model, term, discounts, taxes and checkout total must be
reviewed before payment. Do not invent a ten-seat minimum or an annual-billing
requirement: current usage-based licensing documentation describes monthly
charges for licenses actually consumed, while older volume agreements differ.

GitHub also documents a **30-day Enterprise Cloud trial with no payment method
required**, but it must not be started automatically. Bringing an existing
organization into the trial can disable features including Git LFS, Codespaces
and some Marketplace-app capabilities; installed Marketplace apps can prevent
bringing the organization into the trial. These dependencies have not been
inventoried. Trial expiration reverts transferred organizations to their
previous plan/settings, which would remove the intended private reviewer gate.
Linking an Azure subscription to a personal-account Enterprise trial ends the
trial and begins paid usage; do not do so.

The documented owner workflow is the organization's **Settings → Billing and
licensing → plan upgrade → Upgrade to Enterprise**, followed by the enterprise
account and billing review. The operator must supply payment details directly
to GitHub, not chat or source files. Stop before any trial activation, terms
acceptance, payment submission or final upgrade until its exact scope and cost
have been approved. Do not add optional paid products or enable metered usage
merely because they appear in onboarding.

Upgrading the organization affects that organization, not the personally owned
canonical repository. It therefore does not by itself admit Jacob source or
authorize moving it. The canonical-identity transition, full source reconciliation
and actual signing-environment protection readback remain separate gates.

Setup and pricing references:

- [GitHub public pricing](https://github.com/pricing)
- [Organization upgrade steps and personal-repository separation](https://docs.github.com/en/billing/how-tos/manage-plan-and-licenses/upgrade-plan)
- [Enterprise license billing and additional charges](https://docs.github.com/en/billing/concepts/enterprise-billing/billing-for-enterprises)
- [Usage-based license billing](https://docs.github.com/en/enterprise-cloud@latest/billing/concepts/enterprise-billing/usage-based-licenses)
- [Trial features, exclusions and expiration](https://docs.github.com/en/enterprise-cloud@latest/admin/overview/setting-up-a-trial-of-github-enterprise-cloud)
- [Personal-account versus managed-user enterprises](https://docs.github.com/en/enterprise-cloud@latest/admin/concepts/enterprise-fundamentals/choose-an-enterprise-type)
- [GitHub provider: administrator-bypass configuration](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment#can_admins_bypass-1)
- [Go client environment response/request model](https://github.com/google/go-github/blob/master/github/repos_environments.go)
- [REST branch-protection permission requirement](https://docs.github.com/en/rest/branches/branch-protection#get-branch-protection)
- [GraphQL branch-protection fields](https://docs.github.com/en/graphql/reference/objects#branchprotectionrule)

Authoritative references for the protection assessment:

- [Deployment environment feature availability and review/bypass rules](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)
- [Account types and personal Free/Pro ownership](https://docs.github.com/en/get-started/learning-about-github/types-of-github-accounts)
- [GitHub plans: Enterprise private deployment protection rules](https://docs.github.com/en/get-started/learning-about-github/githubs-plans#github-enterprise)
- [Enterprise Cloud environment settings](https://docs.github.com/en/enterprise-cloud@latest/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
- [Repository transfer and URL redirection consequences](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository)
- [GitHub Cloud: moving work and retaining a username for an organization](https://docs.github.com/en/enterprise-cloud@latest/account-and-profile/how-tos/account-management/moving-your-work-to-an-organization)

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
- Verify the actual signing environment's fresh REST readback contains
  `can_admins_bypass: false`; field observability was confirmed without changing
  settings, but the signing environment itself is still not qualified.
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
