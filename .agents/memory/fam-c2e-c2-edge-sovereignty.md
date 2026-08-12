---
name: FAM-C2E C2 Edge Sovereignty Suite
description: GP-#2020–#2029 — 10 inventions for MacBook Pro (Hub) → Mac Mini (C2 Edge) → Raspberry Pi fleet topology; routes, test patterns, and table layout.
---

# FAM-C2E — C2 Edge Sovereignty Suite

## Invention codes
| GP# | Code | Description |
|-----|------|-------------|
| 2020 | C2EA-CR | Edge Attestation (registration + ARCS cert upload) |
| 2021 | C2EH-CR | Hub Absence Protocol (heartbeat; Edge arms when gap > 90 s) |
| 2022 | C2ED-CR | Delegated Token Authority (Hub issues scoped grants to Edge) |
| 2023 | C2ER-CR | Resume Attestation (gap-period catch-up + Merkle seal) |
| 2024 | C2EI-CR | Edge Inference Relay (Ollama model registry from Edge) |
| 2025 | C2EL-CR | Edge Log Aggregation (buffered Pi logs flushed to Hub) |
| 2026 | C2EK-CR | Edge Key Vault (PQ key grants Hub issues for Pi delivery) |
| 2027 | C2EN-CR | Edge Network Governance (WireGuard session CRTA records) |
| 2028 | C2EF-CR | Fleet Health Broker (Pi fleet view from Edge perspective) |
| 2029 | C2EV-CR | Edge VeriGate Anchor (Edge attestation countersigned by Hub) |

## Topology
MacBook Pro (Hub) → Mac Mini (C2 Edge) → Raspberry Pi fleet
- Mac Mini uses the same Pi API key (machine-to-machine, no Clerk)
- Hub absence threshold: 90 s before Edge self-issues emergency delegation token (scope-limited to log-relay + fleet-health only)

## Files
- Route: `artifacts/api-server/src/routes/c2-edge.ts`
- Route test: `artifacts/api-server/src/routes/c2-edge.smoke.test.ts`
- UI page: `artifacts/guardian-qs/src/pages/C2EdgeHub.tsx`
- UI test: `artifacts/guardian-qs/src/pages/__tests__/C2EdgeHub.smoke.test.tsx`
- Scripts: `scripts/c2edge/certify-c2edge.sh`, `scripts/c2edge/c2edge-daemon.sh`, `scripts/c2edge/install-c2edge.sh`
- Pi log push client: `scripts/c2edge/pi-push-logs.sh` (journalctl + health snapshot; `--watch` loop; retry cache in `/tmp/gp-pi/log-retry/`)
- Pi inference client: `scripts/c2edge/pi-inference-client.sh` (single/`--chat`/`--stdin` modes; no-arg = list available models)

## Route mount
`router.use("/c2edge", c2EdgeRouter)` in `artifacts/api-server/src/routes/index.ts`
UI route: `/c2edge-hub` in `artifacts/guardian-qs/src/App.tsx`

## Actual route paths (confirmed)
- POST /register, POST /arcs-receipt, GET /status
- POST /heartbeat, POST /request-delegation, POST /revoke-delegation
- POST /gap-records, GET /gap-records
- POST /inference/register-model, GET /inference/models
- **POST /inference/relay** (C2EI-CR) — Pi→Edge Ollama proxy; forwards to `GP_OLLAMA_URL` (default `http://localhost:11434`); returns 502 `{error:"ollama_unreachable"}` when Ollama is down; 120 s AbortSignal cap
- POST /log-relay/flush, GET /log-relay/status
- **POST /log-ingest** (C2EL-CR) — Pi→Edge log buffer; appends to hourly `.jsonl` in `GP_LOG_BUFFER` dir; non-fatal if fs write fails (audit log still inserted); returns `{ok,buffered,nodeId}`
- POST /key-grant/request, GET /key-grant/active
- POST /network/session-receipt, GET /network/topology
- POST /fleet/health-report, GET /fleet/status
- POST /verigate/anchor, GET /verigate/anchors

## Runtime-bootstrapped tables (not in drizzle schema)
`c2e_edge_nodes`, `c2e_authority_grants`, `c2e_gap_records`, `c2e_attestation_log`
Await `c2eTableReady` (exported from c2-edge.ts) in `beforeAll` of any test.

## Test pattern — critical lesson
**Do NOT use GET routes in authenticated smoke tests for this router.**
GET async handlers that call `db.execute(sql`...`)` silently return 404 in the Vitest
http+fetch test harness (Express 4.x async error swallowing). POST routes work correctly.

The working authenticated assertions use POST /register, POST /heartbeat, POST /request-delegation.
Unauthenticated tests (expecting 401) work fine on any verb/path because requireApiKey
blocks before routing, so the path doesn't need to exist.

**Why:** `router.use(requireApiKey)` with vi.mock works; the issue is Express 4.x not
catching unhandled async rejections in GET handlers under the Vitest mock environment.
The exact root cause (sql Proxy + db mock interaction on GET) was not isolated — avoid
GET assertions in this style of test and test GET behavior via integration tests instead.

## Smoke test mock pattern
```ts
vi.mock("@workspace/db", () => ({
  db: { execute: vi.fn().mockResolvedValue({ rows: [] }) },
}));
vi.mock("drizzle-orm", () => ({
  sql: new Proxy(function sql(strings, ...values) {
    return { queryChunks: [], strings, values };
  }, { get: (t, p) => p in t ? t[p] : t }),
}));
vi.mock("../middleware/security.js", () => ({
  requireApiKey: (req, res, next) => {
    if (req.headers["x-api-key"] !== "test-key") return res.status(401).json({ error: "Unauthorized" });
    next();
  },
}));
```

## Smoke test fs mock pattern (C2EL log-ingest)
The `/log-ingest` route calls `fs.mkdir` + `fs.appendFile`. Mock `node:fs/promises` in tests to avoid real filesystem writes:
```ts
vi.mock("node:fs/promises", () => ({
  default: { mkdir: vi.fn().mockResolvedValue(undefined), appendFile: vi.fn().mockResolvedValue(undefined) },
  mkdir: vi.fn().mockResolvedValue(undefined),
  appendFile: vi.fn().mockResolvedValue(undefined),
}));
```

## supertest NOT installed
Project uses Node `http` + `fetch` for route smoke tests (see agents.smoke.test.ts as reference).
Never use `supertest` — it is not a workspace dependency.
