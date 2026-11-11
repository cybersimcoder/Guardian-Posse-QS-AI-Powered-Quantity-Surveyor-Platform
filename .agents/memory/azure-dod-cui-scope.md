---
name: Azure DoD CUI migration scope
description: Contract scope and approval boundaries for the user's proposed Azure CUI enclave.
---

The user specified DoD or defense contracts as the governing context for the proposed Azure CUI enclave and software migration.

**Why:** The user confirmed this scope on 2026-11-10. Generic civilian-CUI hosting assumptions are insufficient for selecting the environment or defining acceptance.

**How to apply:** Establish the applicable contract clauses, CUI categories, export restrictions, service authorization scope, and organizational responsibilities before moving actual CUI. Azure Government is a recommended evaluation path, not an approved selection or evidence of compliance. Preserve the working deployment until an independently tested replacement and rollback path are accepted.

The user confirmed that the existing migration source is an Ubuntu LTS environment deployed from Replit to Vercel Sandbox using the same repository as this project, not merely a conventional Vercel application deployment. A supplied screenshot shows an “Ubuntu LTS” environment entry; its account, deployed commit, exact OS/runtime versions, and persistent state have not been independently inspected.

**Why:** The user clarified the existing Ubuntu deployment repeatedly. Do not ask them to establish a replacement source environment or infer that it does not exist because a Sandbox SDK reference is absent from this repository. Assuming the Replit and Vercel copies have identical code, state, or export capabilities could migrate the wrong system.

**How to apply:** Use the existing repository and canonical-source instructions for migration preparation; do not ask the user to identify the repository again. Verify the actual deployed commit, runtime, persistent state, and external dependencies before cutover. Limited Vercel account access does not block repository-based preparation and does not prove the environment is absent. Do not assume a sandbox snapshot is an Azure-importable machine image, or assume live state is non-CUI before exporting it into the Replit workspace.
