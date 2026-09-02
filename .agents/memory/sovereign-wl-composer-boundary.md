---
name: Sovereign WL Composer product boundary
description: Defines how the standalone white-label Composer integrates existing Guardian Posse products without weakening their security boundaries.
---

The GP Sovereign WL Composer is a thin customer control plane for branding, module selection, readiness, and governed automation visibility. It should integrate existing products through stable links and adapters rather than copying their application, evidence, or transport implementations.

It is also the deployment front door for Raspberry Pi operations and SOC 2 readiness. The Composer may provide live Pi operations only through the existing governed Hub contracts: admin-authenticated reads and mutations, per-node credentials, durable command lifecycle receipts, and server-enforced white-label workspace membership. It must not infer live node state from local configuration or represent SOC 2 self-assessment as an issued report.

**Why:** Duplicating CRM, calculator, evidence, or enclave logic would increase repository size, create inconsistent authorization paths, and risk presenting weaker look-alike workflows as equivalent to the governed source products.

**How to apply:** Keep AI Governance Evidence as the evidence system of record; keep CUI operations inside the separately configured dedicated enclave; bind Pi inventory, alerts, command dispatch, command receipts, and enrollment to the configured partner workspace on the server; never rely on client-side filtering for fleet isolation; label unavailable, dry-run, planned, and self-assessed states honestly.