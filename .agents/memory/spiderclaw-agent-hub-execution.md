---
name: SpiderClaw Agent Hub execution
description: Trust boundary and offline fallback rules for Hub status, commands, briefings, and audit records.
---

Use readable model names and a deterministic plain-English memory sentence for
observed model fingerprints in Jacob and the SpiderClaw Hub.

**Why:** The user wants operators to recognize a model without reading long
hexadecimal strings. Different tags can point to the same bytes.

**How to apply:** Derive the sentence only from an available full model
digest; show unavailable otherwise. Keep exact tags and digests accessible.
Sentences are not unique, never replace receipt or approval identifiers, and
do not imply verified installation or model suitability.

Operational Agent Hub actions must execute on the local Mac Hub, not on the cloud application host. Cloud views may direct the operator to the Hub but must not create local-system evidence remotely.

**Why:** System status, shell output, model availability, and audit records describe the computer that actually ran the operation. Running those routes in cloud infrastructure would produce evidence about the wrong machine.

**How to apply:** Route operational tabs through the Hub loopback API. Keep reads free of generation side effects. If Ollama is unavailable, use only a clearly labeled deterministic metrics or read-only-command fallback and retain its receipt; never present that output as model-generated.

The chosen installation split is Nucleus on the Apple Silicon Hub and standalone SpiderClaw on a separate ARM64 Pi; retain the Hub's local SpiderClaw status route without treating it as a Pi installation.

**Why:** The deployment requires an additional physical collector, separate from the existing Sovereign Pi 1 and Pentesting Pi 2. Enhancing their role-local agents does not authorize replacing their units with the collector. Mixing hosts would misattribute keys and readiness evidence.

**How to apply:** Automate each installation on its intended host. Preserve each existing Pi's role-local governance connection; the additional collector is not a replacement. Never copy a Pi signing identity onto the Mac to improve a local phase result; require separate on-device Pi acceptance before claiming the combined deployment is ready.

The Hub's SpiderClaw field-status route is prerequisite telemetry, not proof that
the separately delivered service or a Pi agent is installed, and not proof that
the defense-case tool, egress, or upload controls enforce anything.

**Why:** A route can respond with a boot phase even when the native service and
actual enforcement points were never activated. The defense-case scenarios are
proposals with synthetic replay, not observed stop outcomes.

**How to apply:** Keep route availability, exact-byte runtime installation,
agent enrollment, and measured non-bypassable enforcement as separate claims
and release gates. Never promote a JSON status response into a defense claim.

For host diagnostic tools, a command prefix allowlist is not a safety
boundary if dispatch uses a shell. A permitted prefix can be followed by
another operation; even an authenticated command endpoint must not accept
arbitrary shell syntax.

**Why:** The live command path accepted read-only-looking prefixes and then
passed the entire string to a shell, allowing a second operation to escape
the intended diagnostic purpose.

**How to apply:** Approve exact argument vectors for each reviewed operation,
dispatch without a shell, require verified operator identity and local-host
activation, and test that denied attempts cause no child-process invocation.
This is only a bounded tool control, not proof of package-manager, egress, or
upload enforcement.