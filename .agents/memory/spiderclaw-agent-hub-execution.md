---
name: SpiderClaw Agent Hub execution
description: Trust boundary and offline fallback rules for Hub status, commands, briefings, and audit records.
---

Operational Agent Hub actions must execute on the local Mac Hub, not on the cloud application host. Cloud views may direct the operator to the Hub but must not create local-system evidence remotely.

**Why:** System status, shell output, model availability, and audit records describe the computer that actually ran the operation. Running those routes in cloud infrastructure would produce evidence about the wrong machine.

**How to apply:** Route operational tabs through the Hub loopback API. Keep reads free of generation side effects. If Ollama is unavailable, use only a clearly labeled deterministic metrics or read-only-command fallback and retain its receipt; never present that output as model-generated.