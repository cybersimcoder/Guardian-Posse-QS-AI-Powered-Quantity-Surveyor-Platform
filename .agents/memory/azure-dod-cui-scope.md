---
name: Azure DoD CUI migration scope
description: Contract scope and approval boundaries for the user's proposed Azure CUI enclave.
---

The user specified DoD or defense contracts as the governing context for the proposed Azure CUI enclave and software migration.

**Why:** The user confirmed this scope on 2026-11-10. Generic civilian-CUI hosting assumptions are insufficient for selecting the environment or defining acceptance.

**How to apply:** Establish the applicable contract clauses, CUI categories, export restrictions, service authorization scope, and organizational responsibilities before moving actual CUI. Azure Government is a recommended evaluation path, not an approved selection or evidence of compliance. Preserve the working deployment until an independently tested replacement and rollback path are accepted.

The user confirmed that the existing sandbox uses the Vercel Sandbox product, not merely a conventional Vercel application deployment. Its actual deployed source, runtime, and persistent state have not been independently inspected.

**Why:** A Vercel sandbox or deployment is distinct from the working Replit environment; assuming they have identical code, state, or export capabilities could migrate the wrong system.

**How to apply:** Inventory the actual sandbox's source of record, pinned release, runtime, persistent state, and external dependencies before choosing packaging or migration tooling. Do not infer that a sandbox snapshot is an Azure-importable machine image or export unclassified-by-assumption live state into the Replit workspace.
