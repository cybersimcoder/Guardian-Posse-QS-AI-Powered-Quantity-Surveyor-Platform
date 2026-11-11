---
name: Structured AI output acceptance
description: Why successful model transport must not bypass output validation or fallback.
---

Treat empty text and unparseable structured output as failed AI attempts, not successful model calls. Preserve explicit fallback provenance and fail clearly if no provider returns usable output.

**Why:** Reasoning models can consume a completion budget without emitting an answer even when the HTTP response succeeds. Transport-only success caused recruiting flows to bypass a working fallback provider.

**How to apply:** Validate the output contract before declaring a primary or fallback model successful. Use synthetic live checks with enough completion budget, and distinguish provider configuration from demonstrated successful inference.
