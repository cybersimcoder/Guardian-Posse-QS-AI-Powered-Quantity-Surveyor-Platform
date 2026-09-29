---
name: SpiderClaw Agent Hub execution
description: Trust boundary and offline fallback rules for Hub status, commands, briefings, and audit records.
---

Operational Agent Hub actions must execute on the local Mac Hub, not on the cloud application host. Cloud views may direct the operator to the Hub but must not create local-system evidence remotely.

**Why:** System status, shell output, model availability, and audit records describe the computer that actually ran the operation. Running those routes in cloud infrastructure would produce evidence about the wrong machine.

**How to apply:** Route operational tabs through the Hub loopback API. Keep reads free of generation side effects. If Ollama is unavailable, use only a clearly labeled deterministic metrics or read-only-command fallback and retain its receipt; never present that output as model-generated.

The Hub's SpiderClaw field-status route is prerequisite telemetry, not proof that
the separately delivered service or a Pi agent is installed, and not proof that
the defense-case tool, egress, or upload controls enforce anything.

**Why:** A route can respond with a boot phase even when the native service and
actual enforcement points were never activated. The defense-case scenarios are
proposals with synthetic replay, not observed stop outcomes.

**How to apply:** Keep route availability, exact-byte runtime installation,
agent enrollment, and measured non-bypassable enforcement as separate claims
and release gates. Never promote a JSON status response into a defense claim.