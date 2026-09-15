---
name: GP_RTOS release signing boundary
description: Trust and receipt rules for customer-executable GP_RTOS proof media.
---

Customer-executable GP_RTOS media must carry a detached signature from a dedicated release authority, and installation must require an independently pinned public key and exact key ID before extraction or execution. A same-origin checksum or convenience key download is not independent publisher authentication.

**Why:** The installer can execute archive-controlled build steps with elevated privileges. Delivering an archive and checksum through the same channel proves byte consistency only, not publisher identity.

**How to apply:** Keep archive authenticity, limitations acknowledgement, and runtime readiness as separate receipt facts. Persist the verified publisher key ID in acceptance evidence. Do not reuse another product's signing authority, bundle the trust key as the sole trust source, or describe formal source inclusion as package-executed proof.