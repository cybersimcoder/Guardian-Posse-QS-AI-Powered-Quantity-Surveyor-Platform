# Jacob single-application consolidation

## Unified desktop release preparation update

The maintained Mac app-only path now selects one complete Jacob frontend, not
one build per historical tool. Capability inventory, canonical module resources,
literal confined compatibility aliases, native local/loopback profile, source
and artifact checksums, required SpiderClaw delivery, SDK CLI and monitor remain
checked. Follow the existing operations manual's QS-08a/WI-SIGN-04 and app-only
engineering supplement. Real Mac build/signing/install/recovery and observed
desktop/cloud compatibility are still **NOT_VERIFIED**.

The entry and shared sign-in explain “Engineering AI tools for the field,” with
compliance auditing and software-driven compliance support. Customer-branded
access remains separate; no permissions or record ownership were merged.

Release dependency remediation keeps the current major lines: cross-spawn 7.1.0,
minimatch 11.0.8 and ws 8.23.0. Tar is deliberately pinned to 7.5.21, outside the
reported `>=7.5.22 <8.0.0` regression, rather than making an unqualified major
installer dependency upgrade. Re-audit exact final lockfile bytes; these choices
are not waivers or proof of native packaging behavior.

Preview startup no longer reconciles shared managed Stripe endpoints, because
the library may remove another origin's webhook. Production initialization,
schema migrations, read backfill and existing checkout/webhook handlers stay
intact. This change does not restore or certify any prior remote configuration.

## Scope

This pass consolidates the hosted frontend implementations into the Jacob
application. It is not merely a common launcher and it is not a native
signing, installer, deployment, or hardware-acceptance record.

- `artifacts/guardian-qs` is the active frontend, with `/` opening `/jacob`.
- Ten tool implementations live under `lib/jacob-*/src` and are lazy-loaded
  into the same frontend dependency graph.
- Original artifact `src` locations are compatibility symlinks, not second
  copies. Original public resources and reference configurations remain.
- The historical transfer inventory records 3,031 byte-identical source
  files before intentional host-integration edits. Do not regenerate that
  baseline as evidence that later edits were the original bytes.
- Nine registered reference frontend services were retired. AutoSpec,
  previously unregistered, is included in the unified host. The API remains
  its own backend service.
- The normal workspace build retains library/backend builds but excludes
  the ten old frontend wrapper packages.

## Experience and preserved boundaries

Jacob supplies the entry, shared navigation, mobile drawer, account controls,
project selection, connection return links and searchable tool catalogue.
The catalogue inventories 1,178 literal routes across eleven source modules;
that is an inventory, **not** 1,178 exercised browser tests.

The Guardian Hub's eight reference menu groups and original domain controls
remain available. Tool pages render directly in the host rather than through
separate frontend services or new application frames. Original calculations,
actions and integration code remain behind their existing permissions.

The host shares an actual Clerk provider only when the module's publishable
key matches the actual parent provider. It does not fabricate authentication
hooks or join local and cloud identities. Module caches are cleared on verified
identity changes. A different admitted session resets dormant credential
stores; a transient signed-out event must not interrupt SDK revocation.

The Legal public verification anchor is embedded from its exact declared
public file. Private PEM access remains denied; no keys, verifier signatures,
signed receipts or historical recovery pins were regenerated. AutoSpec and
Engineering have separate language instances. Original appearance and error
providers are retained.

## Verification performed

- Source migration/bootstrap and prebuilt-admission tests: 12 passed.
- Final targeted host tests: 27 passed, including session transitions,
  module asset boundaries, cache handling, entry and cloud authentication.
- Source-provenance API tests: 22 passed.
- Entry tests after changing internal tool links: 10 passed.
- Shared-library and primary frontend type checks passed. All ten original
  module configurations passed; Engineering and AutoSpec were checked again
  after their language changes.
- The final post-fix combined production frontend build passed. Vite completed
  in 1 minute 40 seconds; the build command exited successfully. Chunk-size
  and some source-map-location warnings remain. The preview was restarted
  afterward and its startup logs were clean.

The signed-in browser pass used synthetic users and one synthetic project
created through the real authorized project API. Existing customer records
were not edited or deleted. A GET-only, email-scoped subscription fixture
allowed viewing gated pages; **billing and real entitlements were not tested**.

Verified browser flows:

- Authorized project selection, reload persistence and connection-view return.
- Ten module entry views rendered inside the Jacob shell after fixes.
- A retained sum-of-fractions calculation produced 0.5 for 1.5 divided by 3.
- Mobile navigation opened without horizontal page overflow.
- Legal loaded its real page after the public-anchor loader fix.
- Automation displayed translated labels, with no raw translation keys.
- Real sign-out completed with no remaining Clerk session.
- In the same browser context, the second user saw an empty authorized
  project list from the real API and did not see the first user's project.
- Evidence and WhiteLabel redirects remained within their own route prefixes.

Expected authorization denials remain denials; an admin probe returning 403
was not bypassed.

## Remaining qualification and limits

The later character-identity update is documented in
`docs/qualification/jacob-character-assets.md`. Its new artwork is source- and
component-checked, not covered by the earlier combined-build result above.
Rebuild the unified frontend from the final source candidate before desktop
packaging; do not reuse a prior exact-byte acceptance record.

1. The AI-dependent New Project modal was not run end-to-end because no AI
   call was authorized for this test. The retained project fixture used the
   real project API instead. No paid AI action was invoked.
2. Separate tools retain separate project records and histories. This pass
   does not merge those entities or automatically authorize cross-tool
   mappings. The primary project flow is connected; a universal cross-domain
   project/history model is not established.
3. Not every inventoried page, integration, import/export, device operation,
   calculation or historical browser draft was exercised. The optional
   Engineering-to-Automation language-switch journey was not browser-tested.
4. The combined initial JavaScript chunk remains large. The earlier build
   reported roughly 18.7 MB minified / 4.8 MB gzip. Route-level splitting and
   dependency reduction remain performance work, not a proven optimization.
5. Existing module copy and capability claims were preserved as source
   information; rendering them is not independent verification of those claims.
6. Native export/install scripts required adaptation after this earlier UI pass;
   the maintained Mac preparation now selects the single frontend and checks its
   resources, auth profile and inventories. Exact-byte target qualification is
   still required. No Mac, Windows or Pi install,
   operating-system signature, notarization, or hardware test was performed.
   Embedded executables can still need their own required signatures.
7. The full workspace/release/API build was not executed in this final pass;
   its existing verifier-signature generation is outside this change's
   authorization. The frontend build and isolated API provenance tests are
   distinct from that release pipeline.
8. Nothing was published, no credentials were changed, no customer ownership
   was migrated, and working native installations were not modified.
9. The preview uses Clerk's development instance. Production authentication
   configuration was not qualified by this pass.
