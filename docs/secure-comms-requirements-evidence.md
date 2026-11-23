# White-label communications: requirements and evidence register

Review date: 2026-11-22 (America/Chicago).
Status: initial requirements investigation, not release acceptance.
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
| DFARS 7019/7020/7021 | Detailed current clause review remains pending. Do not infer these clauses or an assessment status from 7012 alone. | Contract owner | Actual incorporated clauses, applicable assessment and reporting obligations |
| DOE CUI | DOE's published CUI order describes contract-incorporated Contractor Requirements Documents. Nuclear subject matter alone does not establish this contractual applicability. | DOE/site contract owner and information owner | Current applicable order/CRD, contract incorporation and category/dissemination instructions |
| Nuclear-specific restrictions | UCNI, safeguards information, classified information, export restrictions and licensee cybersecurity requirements need separate applicability decisions. This workflow admits none of those categories. | Information owner, site/licensee security authority and contract owner | Classification/category determination and exact applicable DOE/NRC requirements; authoritative detailed review pending |
| Box | Government marketplace identifies product F1212191840A; vendor page currently describes Class D (High). This establishes neither this customer's licensed configuration nor authorization for GP's adjacent email/video services. | Procurement and provider; operator for tenant configuration | Current official transition rules, exact package/features, customer eligibility, quote, tenant boundary and shared responsibilities |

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

No service purchase, third-party send, CUI upload or POA&M work is authorized
by this investigation. External test sends require explicit recipient/content
authorization, including any proposed send-to-self exercise.
