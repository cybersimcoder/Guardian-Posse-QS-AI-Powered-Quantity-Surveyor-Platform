# Guardian Posse Platform — read-only inventory

Checked: 2026-11-14 (UTC).

## Conclusion

**Project emptiness is UNKNOWN. This is not clearance to deploy.**

The intended project is `creatorvault-467515`, renamed from BartrBarn to
**Guardian Posse Platform**. The rename and unchanged project ID were verified
in an earlier console session, as recorded in
`.agents/memory/platform-google-cloud-target.md`; they were not reverified live
in this run. Earlier checks reported no linked billing account. That is a
historical observation, not a current billing check or evidence of no resources.

No authenticated Google Cloud inventory was accessible from this workspace.
There is consequently no verified live resource count, OAuth-client list,
dependency map, or confirmation that names are free for reuse.

## Access and evidence

- Google Cloud SDK 583.0.0 is installed.
- `gcloud auth list --filter=status:ACTIVE --format='value(status)'` returned
  no active account, with a warning that no resource had the filter key.
- A project-description request and four independent read-only inventory
  requests all stopped with **“You do not currently have an active account
  selected.”** This is an authentication barrier before any inventory response;
  it does not establish an API-disabled, permission-denied, or empty result.
- No default local Application Default Credentials file was present. Only file
  existence was checked; no credential-file contents were read.
- Secret-existence checks, not value reads, found none of
  `GOOGLE_APPLICATION_CREDENTIALS`, `GOOGLE_CREDENTIALS`,
  `GCP_SERVICE_ACCOUNT_KEY`, `GOOGLE_CLOUD_PROJECT`, or `GCP_PROJECT_ID`.
  This is not an exhaustive claim about every possible credential source.
- The integration lookup found an unconnected BigQuery integration, not a
  connected Google Cloud resource-inventory integration. Existing Google Sheets
  access was not treated as Google Cloud project authorization.
- No authenticated Cloud Console session was available through this task's tools.

### Live inventory coverage

| Check | Result in this run | Meaning / remaining gap |
|---|---|---|
| Project metadata, number, lifecycle, parent | Attempted; no active account | Rename remains historical evidence; project number and ancestry unknown |
| Billing linkage | Attempted; no active account | Earlier no-billing observation cannot be refreshed |
| Enabled APIs | Attempted; no active account | Current API enablement unknown |
| Cloud Asset Inventory | Attempted; no active account | No resource enumeration or asset coverage established |
| Compute instances, all zones | Attempted; no active account | Compute inventory remains unknown |
| Compute disks, snapshots, images, addresses, networks, firewall rules, load balancers | Unavailable; shared authentication barrier | Even a future empty VM list would not establish absence of these resources |
| Cloud Run services, revisions, jobs, domains and traffic | Unavailable; shared authentication barrier | Earlier API/billing-gated console views were not empty-resource evidence; all regions remain unverified |
| Cloud SQL instances, replicas, backups and connection dependencies | Unavailable; shared authentication barrier | Earlier API/billing gate unresolved; database contents were not queried |
| Cloud Storage bucket metadata and dependencies | Unavailable; shared authentication barrier | Earlier API/billing gate unresolved; no objects or stored data read |
| Artifact Registry / legacy container repositories | Unavailable; shared authentication barrier | Existing repositories, images and collision risks unknown |
| Cloud Build triggers, repository connections and build identities | Unavailable; shared authentication barrier | Repository configuration is not proof of an installed trigger |
| Service accounts and IAM policy metadata | Unavailable; shared authentication barrier | Roles, workload identities and cross-project dependents unknown; no keys requested |
| Google Auth Platform / OAuth consent, client metadata, origins and redirect URIs | Unavailable; shared authentication barrier | No client count or legacy sign-in dependency verified; client secrets must not be opened/exported |
| API-key metadata and restrictions | Unavailable; shared authentication barrier | No key strings requested or read |
| Secret Manager secret names and version-state metadata | Unavailable; shared authentication barrier | No payload/version-access operation attempted |
| Firebase, App Engine, GKE, functions, BigQuery and other services | Unavailable; shared authentication barrier | No assumption that unlisted products are unused |
| DNS, certificates, scheduler, Pub/Sub, event routing, service networking and external integrations | Unavailable; shared authentication barrier | No live inbound/outbound dependency graph established |

Commands actually attempted (all read-only; all failed before returning project
data):

```sh
gcloud projects describe creatorvault-467515 --format='json(projectId,projectNumber,name,lifecycleState,parent)' --quiet
gcloud billing projects describe creatorvault-467515 --format='json(projectId,billingEnabled)' --quiet
gcloud services list --enabled --project=creatorvault-467515 --format='value(config.name)' --quiet
gcloud asset search-all-resources --scope=projects/creatorvault-467515 --limit=100 --format='json(assetType,name,location,state)' --quiet
gcloud compute instances list --project=creatorvault-467515 --format='json(name,zone,status)' --quiet
```

The asset search's limit is not a completeness criterion. Any later authorized
inventory must exhaust pagination and account for supported asset types, regions,
permissions and API gates. Do not interpret a partial asset search as universal
coverage. Unsupported or inaccessible services require explicit separate entries.

## Repository dependency findings — not live cloud inventory

The scoped search covered project references in `docs`, `scripts`, `artifacts`,
`lib`, and project memory; it excluded Git internals, dependencies, uploaded
assets and generated source inventories. This is not an audit of external
BartrBarn repositories, deployed configuration, or runtime databases.

### Deployment configuration targets another project by default

`cloudbuild.yaml` defaults `_PROJECT` to `guardian-posse-prod` and `_SQL_INSTANCE`
to `guardian-posse-prod:us-central1:gp-postgres`, not the intended reused project.
It describes dependencies on:

- Artifact Registry repository `guardian-posse`, with API and web images;
- Cloud Run service names `api-server` and `web`;
- Cloud SQL, Secret Manager bindings, Cloud Build and a GitHub trigger;
- a web-to-API URL dependency and public service exposure.

The API deployment command does not explicitly supply `--project`, whereas the
web deployment does. The pipeline therefore must not be used unchanged as a
validated deployment route into `creatorvault-467515`. Neither trigger presence
nor the existence of any named cloud resource has been established. No build,
trigger, image push, configuration change or deployment was executed.

### Legacy BartrBarn integration remains in this platform's source

- `artifacts/guardian-qs/src/pages/hub.tsx` lists BartrBarn and its public domain.
- `artifacts/api-server/src/app.ts` configures the BartrBarn receipt callback's
  raw-body parsing paths.
- `artifacts/api-server/src/routes/relay.ts` defines
  `/relay/bartrbarn/contract` and `/relay/bartrbarn/receipt`; receipt acceptance
  requires a signed callback, BartrBarn service binding and permitted tenant.
- `lib/db/src/schema/compliance-receipts.ts` and
  `artifacts/api-server/src/lib/createIndexes.ts` define BartrBarn governance
  receipt storage and indexes.

These are integration/dependency candidates to preserve and trace, not evidence
that the BartrBarn application, its database or its OAuth clients reside in the
renamed Google Cloud project. No live relay was called and no stored receipts
or database rows were read.

## Safe continuation before deployment

1. An authorized operator must provide an authenticated, read-only inspection
   session for **this project only**, without sharing credential values in chat.
   This task did not initiate login or alter account configuration.
2. Refresh metadata and billing, then enumerate enabled services and accessible
   assets. Record successful empty lists separately from denied, disabled,
   billing-gated, unsupported and incomplete checks.
3. Enumerate service-specific resources across applicable regions/zones.
   Do not enable an API or link billing to make an inventory page work.
4. Review Google Auth Platform client metadata and consent configuration without
   revealing client secrets. Record approved origins, redirects, associated
   domains and external application owners in an appropriately restricted record.
   Include service-account consumers, build triggers and external integrations.
5. Trace dependencies using resource names and configuration metadata only.
   Do not dump full service environments, build substitutions, connection
   strings, credentials, secret payloads or stored application data.
6. Obtain owner decisions for any legacy dependencies and validate deployment
   project selection separately. A display-name change does not authorize
   deletion, migration, credential rotation or workload replacement.

`us-central1` is the proposed deployment region, not a limit on inventory scope.
The project itself is global.

## Changes and exclusions

The original inventory added only this repository report. No resources were deleted; no APIs
enabled; no billing linked; no IAM changed; no cloud configuration changed; and
no application deployed. No secret values were requested, accessed or displayed.
The separate GP receiver project **`cpwe-ai-pcaas` was not queried or modified**.

### Subsequently authorized local validation repairs

The operator separately authorized repairing the repository checks that blocked
task completion. This authorization did not grant cloud deployment or cloud
configuration changes.

- Rebuilt shared TypeScript declarations so API checks use the current generated
  contracts.
- Isolated native credential-provisioning entrypoints in the synthetic installer
  test fixtures. The fixture records only its temporary configuration path;
  it does not read credentials, generate identities or access macOS Keychain.
  The production provisioning requirements remain unchanged.
- Regenerated the source/dependency SBOM using the maintained `enclave:sbom`
  command rather than touching its timestamp or relaxing the freshness limit.
  This is not a built-image SBOM or installed-enclave qualification.
- Rebuilt local delivery outputs and refreshed their exact-byte inventory.
  These local checksums remain unsigned; they do not grant release approval,
  prove native hardware acceptance, or establish cloud inventory.

Development monitoring may explicitly skip absent PQC signing, an empty audit
chain or an absent external anchor. Those skips are not verified evidence.
Production policy continues to fail when required evidence is missing.
