# Guardian Posse Google Cloud release preparation

## Confirmed scope

- Cloud-hosted GP platform: the API and ten selected cloud frontends.
- Synthetic data only.
- Reuse the existing Guardian Posse Platform project, `creatorvault-467515`.
- Preserve its organization, billing link, IAM, resources and data.
- Keep the separate receiver project `cpwe-ai-pcaas` excluded.
- No native Hub/Pi installer binaries in this first release. The LSOA entry here
  is its cloud product page, not a native-agent installation.
- No production promotion or live-data admission.

These last restrictions describe the temporary pilot, not the intended finished
product. The user's goal is a fully working live platform on applicable FedRAMP
Moderate-or-higher authorized services. The RTOS governance-receipt workflow is
a priority for end-to-end diagnosis and acceptance, not something assumed fixed
by cloud relocation.

`fresh-cloud-profile.json` records the revised preparation boundary. Its
destination is pinned to the selected project; organization/billing identifiers
and qualification evidence remain unverified. The user reports adding billing
and configuring permissions. Neither these reports nor profile values are
independent proof of provider state, effective access, or release approval.

The retained `fresh-cloud` filenames are compatibility names for preparation
tools, not an instruction to create a separate organization. This destination
decision supersedes earlier planning text and follow-up descriptions.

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
It is not yet the live-data cutover mechanism. A reviewed production
configuration and promotion path must be implemented and qualified rather than
declaring success by changing a preparation flag.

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
- Existing project/billing/effective-permission verification, an approved source pin and
  signing authority, signed candidate/SBOM/provenance verification, and target
  install/recovery acceptance are still outstanding.

The old Dockerfiles, Cloud Build configuration, triggers and running services
were not changed. **This audit is not installed into any live deployment path.**
Do not automatically reuse the old deployment trigger for the signed pilot.
Inventory externally configured triggers before a source push intended for
cloud promotion; a configuration comment is not proof that a trigger is active.

## Next software work

The cloud candidate builder, external-trust verifier and managed-KMS signing
adapter are now implemented. See [SIGNING.md](SIGNING.md) for the build command,
operator-approved signing-key scope, trust requirements, limitations and tests.
The operator completed key activation and returned a genuine signature.
Independent verification succeeded against the pinned public key for the
unchanged manifest and all listed files; no test signature is used as a release
authority. Source/build approval, target acceptance and live-data admission
remain separate gates. Existing pilot-host deployment helpers remain outside
this scoped source reconciliation; this branch does not authorize changing or
activating that host. Use [CLOUD_BOOT_QUALIFICATION.md](CLOUD_BOOT_QUALIFICATION.md)
to qualify the exact cloud-only bytes before a signing handoff.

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

### Read-only console observations — 2026-11-14

- Confirmed the project name **Guardian Posse Platform** and immutable ID
  `creatorvault-467515` after interactive sign-in.
- Resource Manager lists the project under **No organization**, with no folder.
  Review the organization/folder requirements of the selected deployment boundary;
  this observation alone neither establishes nor disproves FedRAMP compliance.
- A billing overview showed a **Paid account**, but the selected project's exact
  billing linkage/enabled state was not directly confirmed.
- IAM displayed **Owner (Legacy)**. Effective permissions were not tested.
- No services appeared in the Cloud Run Services list, and no user-managed
  service accounts appeared in its visible table. These views are not a complete
  cloud-resource inventory.
- The Compute Engine view redirected to an API page with an **Enable** button.
  It was not clicked; VM inventory remains unverified.
- The browser connection closed before the final billing check. Treat that check
  as unavailable, not failed billing. No cloud settings or resources were changed.

Review `creatorvault-467515` read-only: freshly confirm identity, billing status,
organization parent, effective permissions, service accounts, enabled services
and existing workloads. Do not assume an inaccessible inventory is empty.
No new identity domain or organization setup is requested. Assess use of the
user's existing organization if the selected service boundary requires it;
moving the project requires a reviewed, separately approved change.

Retain the user's existing permissions and billing settings. Establish a pilot
cost estimate and obtain approval before billable changes. Passwords, private
keys, payment information and cloud credentials must not be pasted into chat or
committed here. Use interactive provider sign-in when required.

See `docs/deployment/FRESH_GOOGLE_CLOUD_SIGNED_RELEASE_PLAN.md` for the phased
foundation, release and acceptance plan.

Official organization setup reference:
https://docs.cloud.google.com/resource-manager/docs/creating-managing-organization
