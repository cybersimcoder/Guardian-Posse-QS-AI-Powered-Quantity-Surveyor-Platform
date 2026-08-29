---
name: Installation readiness receipts
description: Honesty boundary for common installation readiness evidence across local, Pi, Hub, and simulated installers.
---

An installation may report READY only after bounded live checks pass for every component the installation owns. Configuration creation, service enablement, launch-manager acceptance, package assembly, and simulated phase completion are not readiness evidence.

**Why:** Different installers previously used “ready,” “installed,” and “verified” for different states. In particular, a simulator can finish successfully without proving that any target runtime is operational.

**How to apply:** Emit NOT_READY during setup and simulation. Upgrade to READY only from live target checks, preserve the receipt predecessor chain, and use deterministic exits for valid NOT_READY versus malformed receipt evidence. Optional components that are absent must remain `ready: false`; bypass their gate through `required: false`, never by inventing readiness. Treat a self-computed SHA-256 receipt hash as an unauthenticated checksum, never as a signature or issuer proof.