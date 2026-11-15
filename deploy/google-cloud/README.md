# Fresh Google Cloud release preparation

## Confirmed scope

- Cloud-hosted GP platform: the API and ten selected cloud frontends.
- Synthetic data only.
- A separate Google Cloud organization, dedicated new billing and new projects.
- No reuse of the prior platform or receiver projects.
- No native Hub/Pi installer binaries in this first release. The LSOA entry here
  is its cloud product page, not a native-agent installation.
- No production promotion or live-data admission.

`fresh-cloud-profile.json` records this preparation boundary. Destination and
qualification fields are deliberately unconfigured, not fabricated identifiers.
Profile values are intent, not proof of an organization, identity, or approval.

## Read-only preparation commands

Run from the repository root:

```sh
node --test scripts/cloud/test-fresh-cloud-preflight.mjs
node scripts/cloud/fresh-cloud-preflight.mjs --report
node scripts/cloud/fresh-cloud-preflight.mjs
```

The first command runs the focused regression tests. `--report` emits JSON and
returns zero when it can produce the report, **not** when deployment is ready.
The final command returns **2** because this source-preparation tool does not
grant deployment admission. It cannot verify a real target or publisher
signature and will not turn supplied qualification labels into authorization.

No command above creates cloud resources, invokes cloud APIs, reads environment
credentials, installs dependencies, signs a release, or changes existing
installations. Tests write only disposable local fixtures.

The existing delivered-file consistency check is separate:

```sh
node scripts/generate-sovereign-package-integrity.mjs --check
```

Do not replace that inventory with this preparation report. Neither report
substitutes for independent publisher-signature verification.

## Findings from the initial preparation run

- The API and all ten selected frontend entrypoints exist in the workspace.
  Their presence is not proof of freshness or a portable cold installation.
- The legacy web image omits AI Governance Evidence, Guardian CRM, Sovereign WL
  Composer, the LSOA cloud product page, and Forward Plan Engine.
- That image also includes Autospec, which is not selected for this candidate.
  No Autospec source or existing deployment has been removed.
- Both legacy image recipes use `pnpm@latest`, and their base images lack digest
  pins. The new release needs an approved, immutable build toolchain.
- The old Cloud Build path deploys Cloud Run services; it is not the selected
  private always-on VM pilot.
- The old API image does not declare the PDF/OCR tooling required by the
  maintained production-staging checks. Verify this through a real cold build
  and runtime test rather than declaring the existing image qualified.
- New organization/billing/project verification, an approved source pin and
  signing authority, signed candidate/SBOM/provenance verification, and target
  install/recovery acceptance are still outstanding.

The old Dockerfiles, Cloud Build configuration, triggers and running services
were not changed. **This audit is not installed into any live deployment path.**
Do not connect or reuse the old deployment trigger for the new organization.
Inventory externally configured triggers before a source push intended for
cloud promotion; a configuration comment is not proof that a trigger is active.

## Next software work

1. Prepare a separate, reviewed build-only cloud release path covering the
   selected components and runtime dependencies, including PDF/OCR tooling.
   Reuse maintained build/staging logic where appropriate; do not alter live
   deploy triggers or introduce another publisher trust authority.
2. Select and pin the source, builder, Node/pnpm versions, runtime and image
   dependencies; prove artifact-route closure and isolated runtime dependencies.
3. Qualify an empty-database synthetic installation and restart/restore behavior.
4. Establish external signing custody, independent trust, immutable artifacts,
   provenance and negative verification cases before promotion.

## Next account work

Google's organization setup requires a Google Workspace or Cloud Identity
account associated with a domain. Confirm a suitable domain and independent
identity administration, then verify the resulting new organization. Check the
domain's existing tenant association before enrollment; do not accidentally
select the prior organization.

The domain and initial monthly pilot budget remain to be provided. Passwords,
private keys, payment information and cloud credentials must not be pasted into
chat or committed here. Organization verification and billing enrollment precede
billable infrastructure creation.

See `docs/deployment/FRESH_GOOGLE_CLOUD_SIGNED_RELEASE_PLAN.md` for the phased
foundation, release and acceptance plan.

Official organization setup reference:
https://docs.cloud.google.com/resource-manager/docs/creating-managing-organization
