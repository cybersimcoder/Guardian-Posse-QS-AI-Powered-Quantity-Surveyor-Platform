# Jacob v1.1 specification: governed Hub evidence, PCM layers 1-7, network map

Status: DRAFT SPECIFICATION. No code, Hub configuration or live service is changed by this document.
Scope: after the v1 release (CMMC cited sources, spreadsheets, Hub, Zapier, MCP), which is frozen.
Not CMMC certification. Approval of this spec is not approval to deploy to the live Hub.

## Goals

1. Jacob reads evidence, asset inventory and System Security Plan (SSP) records from the Hub and cites them
   like regulation passages. Missing evidence is reported as "not observed", never inferred.
2. Jacob reasons over SpiderClaw network observations across PCM layers 1-7 (physical through application).
   Jacob never scans or discovers; he reads what the Hub already holds.
3. Jacob drafts a network map deliverable where every node and link cites an evidence record hash.
4. The asset inventory and SSP are kept on the Hub as the system of record. Jacob drafts changes; each change
   needs human approval and writes a receipt.

## Verified starting point (source, master 990335e08)

Hub routes that already exist (`artifacts/api-server/src/routes/`):
- `cmmc-evidence-hub.ts`: `/evidence`, `/evidence/artifacts`, `/evidence/artifacts/:id/download`,
  `/evidence/coverage`, `/poam`, `/evidence/export/oscal`, collector POSTs (admin only).
- `cmmc-inventory.ts`: `/scans`, `/scans/:piId/detail`, `/scans/:piId/history`, `/export/:piId`.
- `mac-hub-network.ts`: `status`, `observe`, `draft` (authenticate + admin).
Desktop client today (`desktop/lsoa-agent/src-main/spiderclaw-observation.ts`): one read, loopback only,
`GET /api/spiderclaw/overwatch/latest-hub-check`, 4 KiB cap, four signals (dns, connection, tls, health),
43-character session token, must report `signedReceipt: false`.
Gaps: the evidence routes require an admin login, which the desktop session must not hold. No SSP store route
was found (SSP text appears only in report generators). No PCM layer model exists in the desktop code.

## Design

### A. Read-only evidence API (Hub change, new PR, separate approval to deploy)
- New route family `/api/jacob/evidence/*`, GET only, no admin session. Authorization is a Hub-issued,
  least-privilege read token scoped to named record classes (evidence, assets, ssp, network-observations),
  revocable from the Hub, never shared across users.
- Every record carries `recordId`, `sha256`, `observedAt`, `source` and `layer` (1-7 or null).
- Hard caps: page size, per-response bytes, per-token rate limit. Responses are JSON with a strict schema;
  the client rejects any other shape and follows no redirects.
- Every read writes a Hub-side receipt (token id, record ids, time). Denied reads are logged.

### B. Desktop client (Jacob change)
- Reuse the existing fail-closed pattern: explicit configured Hub, bounded reads, schema validation.
- Transport: loopback HTTP is allowed today. A Hub reached over the VPN is remote, so the client must require
  HTTPS with a certificate valid for the Hub's VPN name. Plain HTTP over a VPN address stays refused.
- Answers cite record ids and hashes. If the Hub is unreachable or a record class is not granted, Jacob says so.

### C. PCM layers 1-7 and SpiderClaw networking
- Define a versioned layer map (observation type -> layer) in a data file on the Hub, not hard-coded in Jacob.
- Observations at layers 1-2 (links, switching), 3 (addressing, routing), 4 (ports, TCP/TLS state),
  5-7 (sessions, application health) are collected by SpiderClaw/the Hub. Jacob reads and explains them.
- Active scanning, discovery and any write to network devices stay out of scope for Jacob.

### D. Network map deliverable
- Generated from observations only: nodes (assets), edges (observed links), each with evidence hash and layer.
- Unobserved segments render as "not observed". Output is a reviewable file (diagram plus table) with a manifest
  of all cited record hashes. It is a draft until a human approves it.

### E. Asset inventory and SSP storage
- Hub is the system of record. Add versioned storage with append-only history (new version per approved change).
- Jacob proposes a diff; a named human approves; the Hub writes the new version and a receipt.
- CUI handling: records are classified at creation; export only through existing governed export paths.

## Boundaries and approvals

- Hub code changes go through reviewed PRs. Deploying to the live Hub, changing its configuration, issuing
  tokens or touching the VPN are separate, explicit approvals.
- No customer data in tests; use synthetic fixtures and a disposable Hub on a spare local port.
- Any change to desktop application bytes requires a rebuild, macOS signing and notarization, and a full
  retest on macOS and Windows bound to the final hashes.

## Acceptance tests (installed app, disposable Hub)

1. Valid token reads each record class; answer cites ids and hashes; hashes verify.
2. Missing, expired, revoked or wrong-class token is refused; Jacob reports it and invents nothing.
3. Oversized, malformed, redirected or wrong-schema response is rejected.
4. Plain HTTP to a non-loopback address is refused; HTTPS with an invalid certificate is refused.
5. Network map: every node and edge resolves to a record hash; unobserved segments are marked.
6. SSP/inventory change: unapproved draft changes nothing; approved draft creates a new version and receipt.
7. Hub unreachable: fail closed, no cached answer presented as current.

## Open questions

1. Which record classes should the first read token cover (evidence, assets, SSP, observations)?
2. Which VPN and which Hub name or certificate will Jacob reach (HTTPS is required for remote access)?
3. Who approves SSP and inventory changes (role) and how many approvers?
4. Where do layer 1-2 observations come from today (Pi collectors, switches, other)?
