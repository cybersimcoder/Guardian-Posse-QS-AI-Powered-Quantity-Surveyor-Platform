---
name: Azure DoD CUI migration scope
description: Contract scope and approval boundaries for the user's proposed Azure CUI enclave.
---

The user specified DoD or defense contracts as the governing context for the proposed Azure CUI enclave and software migration.

The organization serves federal customers as a contractor, not as a government agency.

**Why:** The user explicitly clarified its contractor status when asking about Azure Government purchasing eligibility.

**How to apply:** Use Microsoft's contractor/solution-provider eligibility route. Do not describe the organization as an agency or treat contractor status as either disqualification or automatic Microsoft approval.

**Why:** The user confirmed this scope on 2026-11-10. Generic civilian-CUI hosting assumptions are insufficient for selecting the environment or defining acceptance.

**How to apply:** Establish the applicable contract clauses, CUI categories, export restrictions, service authorization scope, and organizational responsibilities before moving actual CUI. Azure Government is a recommended evaluation path, not an approved selection or evidence of compliance. Preserve the working deployment until an independently tested replacement and rollback path are accepted.

The user explicitly requires FedRAMP when selecting the hosting provider.

**Why:** On 2026-11-10 the user stated that hosting “has to be fedramp” while comparing where this repository can be deployed.

**How to apply:** Prefer documented FedRAMP-authorized service offerings and verify exact service/region scope. Do not substitute a general security claim or an equivalency assertion without confirming the contract permits it. Clarify whether the requirement applies to underlying hosting or the application service itself; a provider's authorization does not automatically authorize the user's software.

A successful cloud MAC response is not evidence of the deployed module's
certificate/security policy, Government regional feature availability or
contract authorization. Keep service-operation success distinct from deployment
qualification.

**Why:** Enabling a cloud audit provider must not turn the platform's FIPS/CUI
posture green before independent target evidence exists.

**How to apply:** Qualify the actual service/region, module, identity, network and
operating scope before changing readiness claims; preserve offline limitations.

Azure SDK transport simulations must represent the authentication challenge,
including an initial request with its body withheld. A denied key-metadata read
can precede an authorized remote cryptographic operation.

**Why:** Constructor-level cryptography mocks omit these SDK behaviors and cannot
establish which message bytes actually reach the service operation.

**How to apply:** Test the real SDK pipeline with intercepted Government challenge
and response fixtures in addition to provider unit tests. Keep those simulations
distinct from live identity, HSM and FIPS acceptance.

The user confirmed that the existing migration source is an Ubuntu LTS environment deployed from Replit to Vercel Sandbox using the same repository as this project, not merely a conventional Vercel application deployment. A supplied screenshot shows an “Ubuntu LTS” environment entry; its account, deployed commit, exact OS/runtime versions, and persistent state have not been independently inspected.

**Why:** The user clarified the existing Ubuntu deployment repeatedly. Do not ask them to establish a replacement source environment or infer that it does not exist because a Sandbox SDK reference is absent from this repository. Assuming the Replit and Vercel copies have identical code, state, or export capabilities could migrate the wrong system.

**How to apply:** Use the existing repository and canonical-source instructions for migration preparation; do not ask the user to identify the repository again. Verify the actual deployed commit, runtime, persistent state, and external dependencies before cutover. Limited Vercel account access does not block repository-based preparation and does not prove the environment is absent. Do not assume a sandbox snapshot is an Azure-importable machine image, or assume live state is non-CUI before exporting it into the Replit workspace.

Approval to prepare the Ubuntu pilot covers the dedicated verification enclave package and synthetic checks, not a full multi-application Hub migration, an installation on the existing sandbox, Azure provisioning, or live data transfer.

**Why:** On 2026-11-10 the user accepted the explicitly bounded packaging proposal, which excluded changes to the working Vercel environment, resource creation, credential copying and CUI movement.

**How to apply:** Keep package preparation separate from target-host acceptance and later cutover authority. An unsigned reproducible workspace build can support pilot review, but cannot establish installed Ubuntu enforcement, database durability, release authenticity, or defense-CUI approval.

The user requested Microsoft Copilot and Microsoft ecosystem support alongside
the proposed FedRAMP enclave, and explicitly accepted **FedRAMP Moderate**.
Evaluate Microsoft 365 GCC with Copilot as the Moderate candidate; GCC High is a
contract-dependent alternative, not the assumed minimum. Keep collaboration
separate from the isolated verifier.

**Why:** The request on 2026-11-10 adds Microsoft productivity services to the
evaluation. Online SaaS cannot operate inside a zero-egress process; a provider's
authorization does not authorize a new source-to-SaaS data path.

**How to apply:** Verify current GCC Copilot authorization, feature availability,
license quotes and the selected service's DFARS commitments before committing.
Moderate acceptance does not waive incident-response/preservation obligations,
export controls or additional contract requirements. Keep base and Copilot seats
separate, avoid commercial-price substitution, and separately approve document
export, government SSO or application API integration. The request does not
authorize automatic CUI upload, subscriptions or a tenant migration.
