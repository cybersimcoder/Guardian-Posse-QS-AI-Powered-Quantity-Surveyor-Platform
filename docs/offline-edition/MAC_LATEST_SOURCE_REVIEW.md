# Latest Mac Hub source — isolated private review

**SOURCE ONLY / NOT INSTALLED / NOT MAC-QUALIFIED.**

This private branch carries the full workspace product source and this guide.
The one repository-automation exception is documented below. It is not a signed
Mac release, an installation, a database migration,
a service cutover, or evidence that every product works on the physical Mac.
Use the full GitHub commit supplied with the delivery, not a moving branch tip.
The GitHub snapshot commit can differ from the original workspace commit:
source-tree verification, not matching commit history, binds this transfer.

### Repository-automation exception

The configured GitHub OAuth connection has `repo` access but not `workflow`
access. It can transfer product source but cannot change GitHub Actions
workflows. Therefore `.github/workflows/mac-hub-baseline.yml` retains the
verified default-branch version. The exact latest workspace version is included
at `docs/offline-edition/review/mac-hub-baseline.workflow.yml` for review only.
Do not automatically copy it into the automation directory or call existing
CI coverage current. Updating GitHub automation requires separate permission.
No Mac runtime source is excluded by this exception.

## Preserve the working installation

Leave `$HOME/GuardianPosseHub`, nginx, local PostgreSQL, accounts, project IDs,
keys, Keychain entries, receipts, journals, models, power settings, launchd and
Pi services unchanged. Do not pull, reset, prune dependencies or run an installer
in the working tree. Do not copy `.env.offline` or point a candidate at the live
database merely to make it start.

`$HOME/GuardianPosseHub-fresh` remains the approved eventual fresh installation
location. An existing directory there is not permission to overwrite it. The
uniquely allocated directory below is **source review only**, not a replacement
runtime destination.

## Get the exact source on the Mac

Use your existing secure private-GitHub sign-in. Do not put credentials in a URL,
command, screenshot or chat. No API keys are requested by these steps.

Set `GP_MAC_SOURCE_PIN` to the full delivery commit before running this block.
It refuses a moved branch before checkout and uses a newly allocated directory.

```bash
export GP_MAC_SOURCE_PIN # set its exact value from the delivery first
bash <<'BASH'
set -euo pipefail
: "${GP_MAC_SOURCE_PIN:?Set the full verified delivery commit first}"
[[ "$GP_MAC_SOURCE_PIN" =~ ^[0-9a-f]{40}$ ]] || {
  echo "STOP: expected a full 40-character GitHub commit"; exit 1;
}
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY \
  GIT_ALTERNATE_OBJECT_DIRECTORIES GIT_CONFIG_COUNT GIT_CONFIG_PARAMETERS
export GIT_NO_REPLACE_OBJECTS=1 GIT_LFS_SKIP_SMUDGE=1
review_dir="$(mktemp -d "$HOME/GuardianPosseHub-source-review.XXXXXX")"
git -c core.hooksPath=/dev/null -c core.fsmonitor=false clone \
  --single-branch --no-checkout \
  --branch mac-hub/latest-source-2026-10-05-4538240 \
  https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git \
  "$review_dir"
actual="$(git -C "$review_dir" rev-parse HEAD)"
[[ "$actual" = "$GP_MAC_SOURCE_PIN" ]] || {
  echo "STOP: branch moved; retained source review at $review_dir"; exit 1;
}
git -C "$review_dir" -c core.hooksPath=/dev/null -c core.fsmonitor=false \
  checkout --detach "$GP_MAC_SOURCE_PIN"
bash "$review_dir/scripts/offline/verify-mac-hub-source-pin.sh" \
  "$review_dir" "$GP_MAC_SOURCE_PIN"
printf '\nSOURCE REVIEW ONLY: %s\n' "$review_dir"
printf 'Pinned commit: %s\n' "$GP_MAC_SOURCE_PIN"
BASH
```

If authentication, checkout or verification fails, retain the allocated
directory and report the failure. Do not delete either Hub installation,
force a checkout, or substitute `master`. This step installs no dependencies,
starts no product, performs no SQL, and changes no running service.

Source checks and Git object hashes are not release signatures. The repository
also contains historical bundles and Linux archives; their presence does not
make them the latest Mac installers. Do not execute them as this update.

## Native build is a separate next step

The older governance review/staging packages have their own pinned preimages
and receipts. They cannot be reused as if they covered this new source.

Before dependency installation or native builds:

1. Inspect the Mac's existing Node/pnpm selection. Use Node 22+ and the reviewed
   pnpm 10.26.1; do not globally relink tools, upgrade the live PostgreSQL server
   or replace the lockfile to make installation pass.
2. Prepare an isolated build stage from the verified source. Build credentials
   must not inherit working application or signing secrets. Review dependency
   lifecycle hooks before enabling any that are required for native modules.
3. Install with the frozen lockfile, then build shared TypeScript outputs,
   Nucleus SDK, the shared API, Guardian QS **and every required sibling
   frontend**. Build/typecheck failures are blockers, not optional skips.
4. Retain the exact source and output inventories, architecture, tool versions,
   logs and honest failed/degraded results. Source or Linux checks do not prove
   macOS compilation or signed native application availability.

No root recursive build, installer or runtime-start command is authorized by
this source-delivery guide.

## Product-by-product acceptance

Inventory what actually works on the existing Mac before evaluating its
replacement. Preserve cloud-connected dependencies unless an offline conversion
is separately requested. Local platform identities must not be joined to
Clerk-owned records by an email match or given subscription access implicitly.

| Product / component | Required acceptance before claiming parity |
| --- | --- |
| Shared API | Native build, correct local routing, isolated database configuration and approved migrations |
| Guardian QS / Sovereign Hub | Existing login and records; Nucleus visibility; ledger refresh/detail; candidate review; explicit target staging and blocked stale/revoked trials |
| AI Governance Evidence | Existing owner-scoped evidence, uploads, review and export behavior |
| Guardian CRM | Existing contacts, projects, history, save/reload and permissions |
| Forward Plan Engine | Existing project access, controls, calculations and retained data |
| Verified Legal AI | Existing access, document/verifier flows and evidence limits |
| GP PCM^RTOS (`guardianposse-grid`, legacy directory name) | Existing product routes, access and proof/testbed behavior; no implied appliance qualification |
| Kojie Talent Scout | Recruiting-only routes, authorized records and integrations; no duplicate dispatch |
| Kojie Tools | Calculator routes, library availability, report access and commercial gates |
| Sovereign WL Composer | Existing customer identity, configuration, integrations and evidence boundaries |
| LSOA desktop-agent public page | Page and links; native desktop binary/signing/startup acceptance is separate |
| BFS recruiter guide reference | Existing reference content and navigation; not an agent runtime |
| Nucleus | Existing keys, stream continuity, local runtime and measured round-trip behavior; no unapproved codebook activation |
| Integrated SpiderClaw | Existing local execution and governance adapter; no new service or implied containment authority |
| Pi 1 / Pi 2 / C2 Edge connections | Existing identities and approved connections preserved; no restart, enrollment or new active commands |

Start candidates only after reviewing isolation and recovery. A restored test
database can still contain schedules and destinations: disable outbound jobs,
email/dispatch, billing, relays and device commands before any candidate boot.
Do not start a second operational Hub with copied live credentials.

Missing credentials, cloud ownership, licenses, integrations, native binaries
or adapters must be reported as missing, not bypassed. A built frontend does
not establish functional product acceptance.

## Recovery and eventual cutover

Separately approve a backup/restore rehearsal with matching PostgreSQL clients
against the uniquely identified local cluster. Confirm recovery of real records
and custody without mutating the working database.

Only after successful native product acceptance may the operator approve exact
source/schema publication and a bounded service switch. Preserve nginx's
gateway ownership and the Pi topology. Review database compatibility before
claiming that switching back to older code is sufficient rollback.

The recent Hub workflow records remain checksum-bound metadata, not signatures,
training, deployment, codebook qualification, delivery or certification. See
`HUB_EVIDENCE_WORKFLOW.md` for those boundaries.
