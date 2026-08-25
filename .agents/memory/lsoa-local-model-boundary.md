---
name: LSOA local-model boundary
description: The network boundary for the native LSOA local-chat feature.
---

LSOA local chat must only contact an Ollama endpoint on HTTP loopback (`127.0.0.1`, `localhost`, or `::1`). It must reject any remote, HTTPS, or non-HTTP endpoint before making a status or chat request.

**Why:** The native desktop release is explicitly local-first and has no automatic cloud fallback. Permitting an externally edited model URL would silently send prompts and responses outside the local machine, contradicting that trust boundary.

**How to apply:** Preserve the endpoint guard in any status, chat, model-discovery, or configuration path. If remote inference is ever introduced, make it a separately named, explicit, user-approved feature with distinct UI and evidence semantics—not a replacement for local chat.