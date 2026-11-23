# White-label communications: requirements and evidence register

Review date: 2026-11-22 (America/Chicago).
Status: dated applicability and shared-responsibility register; not a CUI assessment or provider qualification.
Admission decision: **NON-CUI ONLY; CUI NOT AUTHORIZED.**

## Evidence labels

- **Built:** source implementation exists; not proof of deployed operation.
- **Measured:** a recorded test or observation establishes its stated scope.
- **Proposed:** intended architecture or integration; not implemented evidence.
- **Synthetic:** fixture or demonstration; never live delivery evidence.

## Initial applicability matrix

| Requirement | Applicability and current basis | Responsible party | Evidence still required |
| --- | --- | --- | --- |
| CMMC Level 2 | 32 CFR Part 170 explicitly incorporates 110 requirements from NIST SP 800-171 Rev. 2. Determine the required assessment type from the solicitation/contract and its assessment boundary, not a person's assessor credentials. | Contract owner and organization's accountable official; assessor for assessment | Applicable solicitation/contract, system scope, assessment status and affirmation records |
| DFARS 252.204-7012 | User previously confirmed DFARS applicability. Paragraph (b)(2)(i) references the NIST revision effective at solicitation or authorized by the contracting officer. That contractual question is distinct from CMMC's incorporated Rev. 2 baseline. | Contract owner and contracting officer; operator for implementation | Exact clause edition, solicitation date, modifications and applicable deviation/authorization |
| External cloud handling covered defense information | 7012(b)(2)(ii)(D) requires FedRAMP Moderate-equivalent security plus compliance with (c)–(g). A provider name, account domain or TLS connection does not establish this. | Contractor and contracted cloud provider | Exact offering, authorization/equivalency package, feature boundary and enforceable incident/forensic obligations |
| Federal system operated on government's behalf | 7012(b)(1) distinguishes this case and references 252.239-7010 for cloud services. Do not apply the nonfederal-system model indiscriminately. | Government authorizing official and contract owner | Operating relationship, contract requirements and system authorization |
| DFARS 7019/7020/7021 | 7019 requires current applicable assessment scores for award consideration (generally at most three years unless solicitation requires less); 7020 addresses government assessment access and subcontract requirements; 7021 requires the specified CMMC status throughout performance and applicable flowdown. Do not infer incorporation or status from 7012 alone. | Contract owner | Actual incorporated clauses, edition, assessment scope, SPRS/CMMC status and current affirmation |
| DOE CUI | DOE's published CUI order describes contract-incorporated Contractor Requirements Documents. Nuclear subject matter alone does not establish this contractual applicability. | DOE/site contract owner and information owner | Current applicable order/CRD, contract incorporation and category/dissemination instructions |
| DOE UCNI | 10 CFR 1017 protects specified nuclear design/security information; applicability follows authorized access and the information, not whether a vendor markets itself as nuclear. UCNI is blocked here. | Information owner and authorized DOE/site security officials | Applicable information category, authorized individuals, need-to-know and required handling measures |
| NRC safeguards information | 10 CFR 73.21 applies to persons producing, receiving or acquiring safeguards information; 73.22/73.23 specify measures according to category. SGI is blocked here. | Licensee/certificate holder and information custodian | Category decision and applicable protection system; not inferred from CMMC |
| NRC cybersecurity | 10 CFR 73.54 addresses covered licensee safety, security, emergency-preparedness and supporting digital systems; it is not a blanket requirement for every nuclear business document. It includes plan, training, incident/recovery and record obligations. | Covered licensee and site system owner | License/site applicability, approved plan and system impact analysis before any connection |
| Box | Government marketplace identifies product F1212191840A; current Class D terminology is corroborated by the FedRAMP classification page. Classes do not map one-to-one to system impact; the actual package and services still govern. This establishes neither this customer's licensed configuration nor authorization for GP's adjacent email/video services. | Procurement and provider; operator for tenant configuration | Exact package/features, customer eligibility, quote, tenant boundary and shared responsibilities |

## Sources inspected

1. [32 CFR Part 170](https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170):
   inspected incorporation, definitions, applicability and phased implementation;
   detailed scoping sections remain to be fetched separately.
2. [DFARS 252.204-7012](https://www.acquisition.gov/dfars/252.204-7012-safeguarding-covered-defense-information-and-cyber-incident-reporting.):
   inspected full fetched clause, including cloud equivalency, incident reporting,
   forensic cooperation and at-least-90-day incident media preservation.
3. [DOE Controlled Unclassified Information](https://www.energy.gov/documents/controlled-unclassified-information):
   inspected order text concerning contract-incorporated CRDs; this does not
   establish the applicable edition for an unidentified customer contract.
4. [Box government marketplace entry](https://www.fedramp.gov/marketplace/products/F1212191840A).
5. [Box FedRAMP description](https://www.box.com/fedramp):
   vendor explanation, not the customer's authorization package or commercial quote.
6. [32 CFR 170.19](https://www.ecfr.gov/current/title-32/section-170.19):
   assessment assets, external providers and cloud scoping. Security-protection
   assets are not automatically out of scope just because they do not retain CUI.
7. [NIST SP 800-171 Rev. 3](https://csrc.nist.gov/pubs/sp/800/171/r3/final):
   publication exists and is intended for agency contractual vehicles; its
   publication does not silently replace CMMC's incorporated Rev. 2 baseline.
8. [DFARS 7019](https://www.acquisition.gov/dfars/252.204-7019-notice-nistsp-800-171-dod-assessment-requirements.),
   [7020](https://www.acquisition.gov/dfars/252.204-7020-nist-sp-800-171dod-assessment-requirements.),
   [7021](https://www.acquisition.gov/dfars/252.204-7021-contractor-compliance-cybersecurity-maturity-model-certification-level-requirements.):
   fetched current published provisions, including assessment, performance and flowdown distinctions.
9. [10 CFR 1017](https://www.ecfr.gov/current/title-10/part-1017),
   [10 CFR 73.21](https://www.ecfr.gov/current/title-10/section-73.21),
   [10 CFR 73.54](https://www.ecfr.gov/current/title-10/section-73.54):
   inspected applicability and protection requirements. This is not an assessment
   of an unidentified facility or contract.
10. [FedRAMP certification classes](https://www.fedramp.gov/2026/providers/start/class/):
    current government terminology and warning that a commercial cloud offering
    is generally only a component of a federal system, not that entire system.

## Initial implementation findings

- **Built:** enrollment routes authenticate platform administrators separately
  from workspace superusers. The enrollment service explicitly creates
  pending metadata only, not recipient keys, membership, activation or CUI access.
- **Built, unqualified:** SecureCommsHub contains enclave-specific document,
  recipient, transfer and status requests. Its presence does not prove an
  enrolled tenant, qualified deployment, or successful message delivery.
- **Synthetic/demo evidence present:** secure-comms pages contain demonstration
  state; video includes a demo identifier. Each transport must be traced and
  independently exercised before assigning any operational delivery claim.
- **User-confirmed organization model:** GuardianPosse.com is the cloud
  organization; public customer links should reach deployed white-label customer
  instances. The cloud claim refers to the prior shared-responsibility matrix
  and GP's assigned responsibilities, not domain-based CUI authority.
- **Not established:** exact selected tenant and contracted offering,
  hosting services/regions, subprocessors, encryption/key custody, contract
  coverage, licensed email service and authorized test account.
- **Recorded target evidence, not re-witnessed in this investigation:**
  `docs/deployment/GOOGLE_CLOUD_SIGNED_VM_STATUS.md` records a successful API
  promotion and rollback rehearsal on an existing Google VM. Preserve this
  affirmative deployment evidence. It explicitly leaves browser acceptance
  pending and does not establish a qualified CUI service boundary.
- **Operator-identified staging target:** Compute Engine VM
  `gp-wl-staging-vm`, zone `us-central1-a`, project
  `white-label-platform-515500`. The console URL identifies the resource;
  a read-only instance query could not authenticate from this workspace.
  Machine type, latest deployed revision, runtime and service boundary
  remain unverified. No new VM or dedicated hardware is selected.

### Compression performance gate for dedicated hardware

Keep the existing staging VM as the baseline. Nucleus NC2 performs lossless
compression; PCM supplies the governance path. Do not add a second
compression pass merely to put PCM alongside Nucleus. Using synthetic
representative payloads, first compare identical workloads on the existing VM:

1. Uncompressed delivery, Nucleus NC2 only, and Nucleus NC2 with PCM
   governance, held to the same payloads, concurrency and receiver checks.
2. Report codec encode/decode throughput separately from end-to-end
   p50/p95/p99 latency, CPU/memory and actual wire bytes including all
   overhead. Include structured messages and already-compressed or
   high-entropy controls; report expansion instead of discarding it.
3. Verify exact restoration and independently check the governed path's
   retained receipts. Require customer-defined speed, resource and cost
   limits before comparing a dedicated candidate. Keep WebRTC media and
   provider email outside the compression claim unless individually
   measured and admitted.

A local development check rebuilt the FreeRTOS POSIX-hosted NC2 worker.
In 20 measured fresh-process runs per 64 KiB synthetic payload after one
warm-up each, the structured sample encoded to 8,251 bytes (21.26 ms median,
25.62 ms p95) and the high-entropy sample expanded to 73,711 bytes (22.34 ms
median, 26.16 ms p95). All roundtrips matched the original input digest.
These timings include process launch, codec roundtrip and hash/report work.
They are not VM, network, durable PCM governance or native RTOS timing
evidence. No purchases, deployments, external sends or CUI processing
were performed.

## Reconciliation with the earlier matrix

The existing `docs/compliance/google-cloud-responsibility-matrix-draft.csv`
contains 320 objective rows sourced on 2026-11-14. Of these, 317 are
`NOT_ASSESSED` family-level proposals and three are explicitly excluded from
that engagement. All 320 assert no inherited status. The provider-CRM reference,
contract/edition, actual asset/service/region/data-flow, evidence record and
reviewer/result columns are currently unpopulated.

Use those allocations as the baseline rather than replacing them with a new
claim of completed compliance. Populate exact deployment and test evidence
alongside them; preserve the engagement's POA&M exclusion.

## Required admission evidence

For every channel, enumerate the client, identity provider, API, database,
content storage, key service, email provider or media/signaling/TURN service,
logs, backups, support access and subprocessors. Record exact offering, tenant,
region, approved features, contracts, authorization boundary and responsible
party. Obtain independent approval of the resulting system boundary before CUI.

Non-CUI qualification must demonstrate workspace/project isolation, verified
identity, recipient approval, classification blocking, encrypted custody,
review-to-send binding, actual transport response and receive/readback,
revocation, retention/deletion, failure handling and disconnect/reconnect.
Provider acceptance is not recipient delivery; signaling is not a completed
video session; checksum integrity is not a signature or compliance assessment.

## Exact deployment evidence gaps and responsibility allocation

| Boundary | Evidence available | Missing evidence / accountable owner |
| --- | --- | --- |
| Customer instance | Server-verified membership, project binding and saved branding in source; user-confirmed organization model | GP deployment operator: actual customer instance URL/DNS, deployed revision and acceptance; a preview link is not this evidence |
| Google VM/hosting | Recorded API promotion and rollback rehearsal in the existing deployment report | GP infrastructure owner: exact project/account, service SKU/features, region, networking, hardening, patching, backup/restore and current workload readback |
| Cloud control inheritance | Earlier responsibility matrix, all inheritance fields unasserted | GP assurance owner + Google: exact provider CRM revision and boundary, applicable authorization/equivalency package, exclusions, subprocessors and contract clauses |
| Identity | Existing server-verified Clerk email, scoped active membership; no platform-token or admin override | GP identity owner + customer admin: qualified tenant, identity lifecycle/MFA policy and evidence; customer owns invitations/disablement and periodic access review |
| Message custody | Per-workspace/project AES-256-GCM key derivation and AAD, content encrypted before PostgreSQL persistence | GP key/database operator: key escrow/recovery/rotation procedure, validated module evidence if required, DB/backups support access and residency; no FIPS validation claimed |
| Email | Owner-bound Gmail adapter; only tracked outbound IDs can be read back; no general inbox import | Mailbox owner + GP: exact Workspace/Gmail offering, contractual boundary and permissions. Connected account currently lists send and add-on scopes, not general inbox read scope; profile/readback may fail closed |
| Messenger | Application delivery/read receipts between approved active members of one bound project | GP application operator: deployed multi-session acceptance; customer: classification, exact recipients and authorizations. Server-mediated encryption is not end-to-end encryption |
| Video | Native browser WebRTC and encrypted project-scoped offer/answer; no recording, STUN or TURN service configured | GP/media operator: cross-network relay qualification, browser/device matrix and live customer acceptance. Client revocation stops cooperative clients after polling; it cannot forcibly recall media already sent or control modified clients |
| Retention/audit | Expiry checked on access; hourly cleanup and explicit maintenance script; content-free project audit metadata | GP operations: scheduled process health, backup/provider deletion controls and audit exports. Customer: retention selection, legal holds outside this pilot. Local deletion is not provider deletion, WORM storage or signed audit integrity |
| Contracts/subprocessors | No exact customer agreement or provider authorization package examined | GP procurement + customer contract owner: clause editions, data categories, incident/reporting/forensics terms, support personnel and subprocessor inventory |

No row grants inherited compliance. Non-CUI can still include FCI or other
contractually restricted information; this pilot is not automatic authorization
for those uses. Tests use non-sensitive synthetic content only.

## Box qualification and cost decision

Box remains an evaluated content-management candidate, not an installed email,
messenger or video transport. Do not silently substitute commercial Box for its
government-qualified offering or extend its authorization to GP's entire stack.
Before selection, procurement must obtain the exact eligible government SKU,
tenant/features/regions, authorization package, customer configuration duties,
external collaboration restrictions, support/subprocessor terms and DFARS
incident/forensic obligations where applicable.

No binding quote or government SKU price was supplied or verified. Cost is
**unknown, not zero**. No purchase is approved. Require a written total covering
minimum seats, annual commitment, government entitlement, required security/
governance/key-management add-ons, storage/transfer limits, API usage, migration,
support and renewal terms. Generic public seat prices cannot establish that total.
Keep it separate from Google hosting, communications relay/usage and GP's own
service/operator costs; do not consume an approved budget by assumption.

No third-party send, CUI upload or POA&M work is authorized by this investigation.
External test sends require explicit recipient/content authorization, including
send-to-self. See `customer-communications-verification.md` for measured checks
and remaining provider/hardware qualification gaps.
