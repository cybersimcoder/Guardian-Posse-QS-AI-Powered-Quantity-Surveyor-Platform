---
name: LSOA local-model boundary
description: The network boundary for the native LSOA local-chat feature.
---

LSOA local chat must only contact an Ollama endpoint on HTTP loopback (`127.0.0.1`, `localhost`, or `::1`). It must reject any remote, HTTPS, or non-HTTP endpoint before making a status or chat request.

**Why:** The native desktop release is explicitly local-first and has no automatic cloud fallback. Permitting an externally edited model URL would silently send prompts and responses outside the local machine, contradicting that trust boundary.

**How to apply:** Preserve the endpoint guard in any status, chat, model-discovery, or configuration path. If remote inference is ever introduced, make it a separately named, explicit, user-approved feature with distinct UI and evidence semantics—not a replacement for local chat.

Model selection is a scoped configuration effect, not inference consent. The
keyed completed receipt is the authority for the selected identity; a model
answer, remembered tag, bootstrap default or verify-only replay never changes it.

**Why:** A tag can be retargeted, and a separate config write could diverge from
the recorded outcome on restart. Loopback catalog identity does not attest the
runtime itself.

**How to apply:** Recheck exact origin, tag and digest before and after local
inference; require fresh native consent for a changed selection. Keep the
physical keychain/Ollama qualification separate from fixture coverage.

Keep native Jacob's model readiness, selected model, model selector and recovery
action together at the top of the dashboard, not behind operator tools.

**Why:** The operator reported losing the green readiness light and having to
find model selection elsewhere; operators would reasonably think the app broken.

**How to apply:** Make the reason and next action visible beside the indicator.
Unrelated tool failures must not imply a failed model; actual unknown or failed
model checks must never retain an unjustified green light.