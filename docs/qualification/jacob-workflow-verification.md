# Jacob workflow verification

Date: 2026-11-30. Environment: development preview, not a published or installed release.

## Scope

Check the unified Jacob entry, project creation and selection, safe action handoffs,
connection navigation, access failures, history and source-release status.
Keep the modular tools, existing permissions and native application identities.
This record does not authorize signing, installation, publication or changes to
existing customer records.

## Findings corrected

- Five admin guards on routers composed without a mount prefix were also
  rejecting unrelated owner routes. Each now guards its own existing namespace.
  Admin-only routes remain admin-only; the outer authentication wall remains.
- A failed authorized-project refresh retained previously cached details.
  Jacob and Connection Fabric now hide those details until access is confirmed.
  Malformed project-list responses are errors, not empty successful lists.
- A creation dialog and its callbacks could cross an account/session change.
  Dialog state and callback acceptance are now scoped to that identity.
- The shared creation modal scheduled a legacy project-page redirect after
  Jacob had selected the new project. Jacob now owns its navigation; the
  original dashboard retains its default redirect. Unmount cancels the timer.
- Jacob does not automatically import the legacy, unscoped browser Knowledge
  Bank draft. Existing import behavior is preserved in the original tool.
- Setup and review labels now distinguish suggested agents from activation
  or an executed consensus.
- Connection Fabric's Jacob return link now preserves its explicit project
  query. This is navigation context only: Jacob still checks its authorized list.
- The source compatibility contract rejects missing current-candidate pairings
  and malformed records. No candidate label becomes qualified compatibility.

## Browser observations

A synthetic, verified non-admin account was used. The initial real project-list
request exposed the admin-guard defect. After its correction, the same journey
continued using real project, setup, history, connection and release APIs:

- Owner project listing succeeded; admin-only release listing still returned 403.
- Created one synthetic project through the actual wizard.
- Creation selected the project in Jacob, without a delayed legacy redirect.
- Reload preserved selection. Questions loaded and returned to the same project.
- The new project's history accurately showed no recorded claims, NCRs or surveys.
- Connection Fabric selected the same project. No device or connection actions ran.
- A temporary browser-only project-list 403 caused retained details/actions to
  disappear. Retry restored the real authorized data.
- An unauthorized project query did not trigger its stats or timeline requests.
- The 402-pixel layout had no horizontal overflow.
- Release status stayed candidate/not qualified; desktop observation stayed unknown.

The browser also found the Fabric return-link and final review-label defects.
Their final corrections were confirmed with focused regression tests, not another
full browser journey.

### Fixture and data boundaries

The synthetic account had no purchased subscription. Only its browser GET for
subscription status was fulfilled with a test entitlement so the workspace could
be inspected. Real billing entitlement and checkout were **not verified**.
The project-list 403 was a separately labelled, temporary browser failure fixture.
Successful project and connection responses were not fabricated.

One synthetic project was retained as test evidence. The verification actions
did not modify existing customer records, Stripe entitlements, native
installations or credentials.

Normal API startup jobs were not disabled during the preview restart. Startup
logs reported managed Stripe webhook reconciliation and warnings about retained
unsigned audit records. This was therefore not an external-side-effect-free
startup test. Billing webhook/environment configuration and actual signing
authority still need release review; this pass did not attempt to repair either
or promote old unsigned records to verified evidence.

## Reproducible source checks

Outcome: 71 focused regression tests passed (32 frontend, 35 API and four shared
release-contract tests), both TypeScript checks passed, and the final
current-source development build and bundle-freshness checks passed.
The release check still reported `SOURCE_CONTRACT_VALID_NOT_RELEASE_ACCEPTED`,
one customer-facing Hub app, eleven web modules and `releaseReady: false`.

- Guardian QS TypeScript check.
- API TypeScript check.
- Frontend regression suites: `JacobEntry.test.tsx`,
  `use-guardian-fabric.projects.test.tsx`, `GuardianConnectionFabric.test.tsx`,
  `NewProjectModal.workflow.test.tsx`, `jacob-navigation.test.ts`.
- API regression suites: `jacob-admin-mount-isolation.test.ts`,
  `health.jacob-release.test.ts`, `projects.retention.test.ts`.
- `node --test scripts/offline/test-jacob-release.mjs`.
- `git diff --check`.
- Current development builds and bundle freshness through the existing
  `with-build-evidence.sh` wrapper, followed by `check-jacob-release.mjs`
  and `check-pi-bundle-freshness.sh`.

HTTP mount-isolation tests use an isolated server with explicit authorization
fixtures and a stub database; they are not a substitute for the real signed-in
owner/admin-denial browser observations above. Source checks and regenerated
development inventories are not Apple signatures or installed-target evidence.

## Remaining release gates

1. Qualify the actual signed/notarized Mac artifact on the chosen clean target
   and retain exact-byte, launch, recovery and rollback evidence.
2. Observe and approve the actual installed desktop/published-cloud pairing.
   Source version labels alone cannot prove installation or compatibility.
3. Verify a real customer's subscription/access path without the browser fixture.
4. Review migration of legacy shared-browser imports before making them
   automatically available across identities in the unified entry.
