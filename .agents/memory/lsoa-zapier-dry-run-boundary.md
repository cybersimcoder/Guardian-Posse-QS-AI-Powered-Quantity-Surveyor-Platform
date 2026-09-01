---
name: LSOA Zapier dry-run boundary
description: Defines what the LSOA Zapier console may validate before a user-owned native connector exists.
---

LSOA Zapier actions are limited to a bounded `zapier.dry_run` plan containing an app, event, dry-run mode, and non-secret data summary. Completing that action proves the plan was validated and receipted; it does not prove Zapier was contacted or that a Zap was created or fired. Live-style Zap payloads fail closed.

**Why:** The current relay signer is a platform-to-platform infrastructure credential, not a desktop-user Zapier credential. Reusing or exposing it would collapse the service boundary and create an unsupported execution claim.

**How to apply:** Keep planned, operator-validated dry-runs, and native runtime execution distinct. Enable live Zapier execution only through a user-owned OAuth or webhook connection in the native runtime, with server-derived approval and authenticated completion evidence.