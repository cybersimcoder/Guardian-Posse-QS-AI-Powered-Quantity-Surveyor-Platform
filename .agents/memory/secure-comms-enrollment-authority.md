---
name: Secure-comms enrollment authority
description: Confirmed admin scope and the separate White Label workspace-to-enclave admission gate.
---

Prepare both platform admins and White Label workspace admins, keeping access separate by workspace.

**Why:** The user explicitly selected both groups with workspace separation. A verified workspace role, platform-admin role and recipient mTLS/encryption enrollment are different authorities.

**How to apply:** Enrollment preparation must not create membership, credentials, recipient activation or CUI permission. Never infer an approved enclave tenant binding from a workspace slug or link. Require independently approved workspace-to-enclave admission before opening workspace CUI operations; preserve the existing independently authenticated principal-custody workflow.
