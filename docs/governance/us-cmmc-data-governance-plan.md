# Guardian Posse U.S. CMMC data governance plan

**Status:** The correction workflow has a Jacob offline pilot and a SpiderClaw synthetic baseline. The remaining controls are planned. This guide does not authorize release or submission, or establish compliance or certification. Guardian Posse is U.S.-based and CMMC is the primary use case.

## 1. Establish the governing basis for each project

- **CMMC program and assessment:** [32 CFR Part 170](https://www.ecfr.gov/current/title-32/part-170). [§ 170.14](https://www.ecfr.gov/current/title-32/section-170.14) identifies NIST SP 800-171 Rev. 2 as the Level 2 baseline (110 requirements). Cite the applicable editions of the official DoD CIO Level 2 scoping and assessment guides. Track Rev. 3 separately; do not silently substitute it or infer a contract's terms from the program baseline.
- **CUI and contract authority:** Use [32 CFR Part 2002](https://www.ecfr.gov/current/title-32/part-2002) for the federal CUI program, not the artwork's “32 CFR Part 171” label. Distinguish this from **NIST SP 800-171**, a publication. Record applicable clauses from the actual contract: [FAR 52.204-21](https://www.acquisition.gov/far/52.204-21) for basic safeguarding of covered contractor information systems, and applicable DFARS clauses such as 252.204-7012, -7019, -7020 and [‑7021](https://www.acquisition.gov/dfars/252.204-7021-contractor-compliance-cybersecurity-maturity-model-certification-level-requirements.). Record the required CMMC level and assessment type, scope, clause versions, and who verified them.
- **Other obligations:** Treat U.S. federal and state privacy obligations, HIPAA, and SOX as separate applicability decisions, not defaults. ISO/IEC 27001, DAMA-DMBOK, and OpenLineage may inform design or interoperability; they do not establish CMMC status.

## 2. Inventory data and map existing paths

| Path | Proposed control and record |
| --- | --- |
| Public sources → Jacob → human review | Record official source identity, edition, admission and citation. Bind each answer to the prompt and sources. Preserve the original and append a separate, human-reviewed correction. |
| SpiderClaw observation → Mac Hub evidence | Bind observation to registered source, owner and workspace. Catalog only approved metadata. A local observation is not a confirmed device action or a verified delivery. |
| Approved corpus or project evidence → authorized use | Distinguish public material, FCI, CUI, security protection data and ordinary internal material. Record unresolved classification and hold sharing until resolved. Retain raw material only in approved custody; don't copy it into a general catalog. |
| Local evidence → optional relay or export | Check allowed payload fields, purpose, recipient, scope and expiry. Preserve local proof separately from queued transport and verified receiver acceptance. No automatic federal submission. |

Keep the asset inventory, CMMC scope, SSP, applicable POA&M and evidence index as internal records. Treat SPRS and PIEE as external workflow destinations where applicable, and eMASS as integration-only where specifically required and authorized—not as the project's catalog. Limit POA&M use to what the governing program and contract permit.

## 3. Assign authority and enforce the handoffs

Separate data owners, stewards, custodians, security operators, and independent reviewers from the C3PAO, assessor, and affirming official roles. A C3PAO is an organization, not an individual role; CCA and CCP are human credentials. The governing assessment type determines who can make a finding or submit and affirm a result. Jacob and SpiderClaw do not inherit any of those authorities.

Add or verify purpose-bound access and least privilege at admission, use and export. Record applicable retention, legal and contract holds, revocation and disposition. Revocation blocks future use but does not rewrite historical records. Test tenant separation, expiry, blocked export, queued relay and exact receiving acknowledgment with synthetic data before handling customer material or touching installed services.

## 4. First implementation slice: Jacob correction pilot

Use Jacob's incorrect assessor certification claim as the first correction case. Bind the proposed correction to the exact original passage, answer hash, source locator, and reviewer decision. Preserve the original and present the correction alongside it. Verify that a second workspace cannot submit or view the correction, and that the correction does not grant source admission, publish an answer, mark a requirement MET, or certify a model. Expand to SpiderClaw and custody handoffs only after checking this path.

The [offline pilot instructions](../lsoa/jacob-correction-pilot.md) describe the
workspace key boundary, exact first-run inputs, and separate decision record.
The pilot does not connect to cloud workspace membership or write to the live
governance ledger. Those are separate integration and acceptance steps.

The [SpiderClaw custody baseline](spiderclaw-correction-baseline.md) reuses
the same review controls to distinguish a local observation, local chain
verification, queued relay, receiver acknowledgment, and device execution.
It does not enable live review or the export pathway.
