---
name: MCP + ZEB public webhook routing
description: Critical routing rule — protectedRouter has no path prefix so it intercepts everything after it; public API-key routes must mount before it; internal calls to protected routes need a service JWT.
---

## The Rule

`protectedRouter` is mounted at approximately line 962 of `routes/index.ts` with **no path prefix**:

```ts
router.use(protectedRouter);   // catches ALL paths — requireAuth fires first
```

Any router registered **after** this line will never be reached by unauthenticated callers — `requireAuth` sends 401 before Express tries the later routes.

## What Must Live Before `protectedRouter`

- The MCP intelligence router (`mcp-intelligence.ts`) — handles API-key auth internally; must be reachable without a user JWT.
- Any Zapier webhook routes that accept `KOJIE_API_KEY` / `MARKETING_API_KEY` / `ADMIN_KEY` instead of a session JWT.

Both are now mounted via a block just before `router.use(protectedRouter)`:

```ts
// ── GP Intelligence Layer MCP Server — MUST be before protectedRouter.
import mcpIntelRouter from "./mcp-intelligence.js";
router.use(mcpIntelRouter);

router.use(protectedRouter);   // line ~962
```

## Internal HTTP Calls to Protected Routes

When code inside a public router needs to call an endpoint that lives inside `protectedRouter` (e.g. `/api/documents/parse-universal`, `/api/projects`, `/api/zapier/evidence`), the call **must** include a service JWT:

```ts
import { generateToken } from "../middleware/security.js";

function serviceToken(): string {
  return generateToken("mcp-service@guardian-posse.internal", false);
}

// Then in the fetch:
headers: { "Authorization": `Bearer ${serviceToken()}` }
```

Without this, `requireAuth` returns 401 on the internal HTTP call.

## Knowledge Bank Table Name

The actual PostgreSQL table is `knowledge_bank` (not `knowledge_bank_documents`).
Schema declared in `lib/db/src/schema/projects.ts` as `pgTable("knowledge_bank", ...)`.

**Why:** Discovered when `gp_kb_summary` queried the wrong table name and got a "relation does not exist" error at runtime.
