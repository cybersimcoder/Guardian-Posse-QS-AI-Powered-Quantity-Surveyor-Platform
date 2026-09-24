---
name: Perplexity Computer authorization boundary
description: The distinction between Perplexity Agent API drafting and delegated Computer MCP access.
---

Perplexity Agent API access through the existing connector cannot be treated as authorization for Perplexity Computer MCP. Until a separate user-owned OAuth grant exists, Computer packets are manual, redacted handoffs only; never imply a packet was sent to Computer.

**Why:** Computer's MCP endpoint is an independent user-delegated OAuth service with connected-service actions. API-key access to Grok models establishes neither a Computer session nor permission for those actions.

**How to apply:** When adding Computer automation, require an explicit per-user OAuth flow, tenant isolation, revocation handling, bounded action permissions, and a separate human approval gate. Keep drafts and any imported output outside evidence/approval state until reviewed.