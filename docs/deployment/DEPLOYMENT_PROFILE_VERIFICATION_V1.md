# Deployment profile verification — implemented source v1

This implements profile-aware source verification, not a deployment switch.
The root vercel.json remains the twelve-app configuration. The explicit
scripts/vercel/deployment-profile.json selection remains multi-app-static-v1.
Nothing reads Vercel environment variables to choose or activate a profile.
The existing build commands, public directories, API denials and services
are untouched. No provider validation or release approval is conferred.

## Selection and independent references

Two frozen source references under scripts/vercel/profiles are independently
checked against their expected definitions:

- multi-app-static.v1.json preserves the current twelve-app configuration,
  service map, publication policy and API/private-path safeguards.
- customer-static.v1.json matches the unapplied customer-vercel.v1.json draft.
  It remains static-only, denies the entire API namespace, has four exact
  SPA shell routes and denies missing resources/unknown routes.

The source verifier requires both a known, explicit versioned selection and
an exactly matching root configuration. Changing only the root or only the
selection fails verification. Missing, unknown, extra-field, malformed,
linked or oversized selection metadata fails rather than selecting a default.
The marker uses canonical two-space JSON with a final newline; noncanonical
or duplicate-key marker text is refused rather than silently choosing the last.
Both source references are checked regardless of which is selected.
No file path, environment setting, build-command guess or partial match can
choose an unreviewed third configuration.

productionReady stays false. The source marker is neither consumed by Vercel
as an activation switch nor an authorization to publish or create an account.
A real root configuration change has effect at deployment independently of
this verifier; do not bypass the publication/CI gates by deploying unchecked
source. There is intentionally no apply/copy/deploy CLI in this module.

## Existing guards are preserved

Topology, static assembly and Governor profile tests retain their existing
twelve-app assertions. They first verify the actual selected root. When the
customer profile is selected in a test fixture, those multi-app suites inspect
their frozen multi-app reference, not a falsely labeled active configuration.
If the actual selected root drifts, reference-suite access fails too.

The customer publication suite checks the independent customer definition,
not an unconditional requirement that every root use the twelve-app command.
All API-function/binding activation assertions remain denied.

The existing QS qualification workflow gains a metadata/synthetic-source-test
step before inventory verification; its current stages are not removed.
Editing a workflow file here does not start GitHub CI. Its live execution and
required-check status will be established only after separately approved
publication. The profile tests run no real build, installation, HTTP service,
database, browser, credential selection or provider SDK.

## Focused verification and evidence limits

Tests cover matching selections for both profiles; stale/mismatched markers;
unknown or extra metadata; reference drift even when non-selected; retained
API/private denials; exact shell/asset selection; and non-runtime qualification.
Literal route models are not Vercel compilation, URL normalization or HTTP
evidence. Synthetic fixture selection is not activation in the working checkout.

Focused tests may be run on private source copies for each selection. A
customer fixture changes only that copy's root configuration and marker;
the working checkout remains multi-app. Do not report repeated suites as
additional unique coverage or carry a fixture result over to deployment.

Prior synthetic customer bundle and loopback results retain their exact input
identities and limitations. These changes do not add a new frontend build,
provider qualification or authenticated acceptance.

Tracked-source inventory changes bind only tracked eligible worktree bytes.
New untracked verifier/reference files remain separately fingerprinted until
tracking/publication preparation is explicitly approved; no release
qualification or complete committed-candidate coverage is claimed.

## Still required before applying customer hosting

On a separately approved isolated release branch, review the exact root
configuration and explicit selection together, including trigger risks for
other connected projects. Never merge a customer root replacement into the
shared multi-app branch as a shortcut.

Complete provider schema and fresh-install qualification; method/header/cache
policy; the selected canonical origin and genuine production Clerk setup;
verified protection for a production-context candidate; and separately scoped
API function/raw-body/host-TLS/database acceptance. The customer API remains
unavailable, so a public, functioning customer product is not established.

The original v1 draft/note remain unchanged historical artifacts. This source
implementation addresses their root/test-selection conflict, not all release
blockers. No domain, project, branch, setting, grant, commit, push, merge or
deployment is selected or authorized by this document.
