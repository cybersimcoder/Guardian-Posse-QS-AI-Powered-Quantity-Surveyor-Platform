# Bounded connector qualification

## Scope and evidence level

The operator tested Jacob from canonical source
`eb2300a11b65a208367eef8471ce3215d2e64294` in the isolated Mac test
checkout. Results below are operator-supplied excerpts and attestations, not
remote access to the Mac, a signed hardware qualification, or an independently
verified export of its complete local ledger. Receipt hashes identify the
reported records; they are not signatures or standalone integrity proofs.

The underlying canonical source passed 152 Node tests. Controlled fixtures
exercise the actual Governor and loopback HTTP transport, including keyed
ledger verification, denial, stale/revoked approval, changed scope/catalog,
duplicate requests, HTTP rejection, offline failure and no reconnect replay.
Native-window tests cover hash navigation and rejection of other windows,
frames, processes, documents and query strings.

## User-owned Zapier test

- The operator supplied a result with `requested: true`, `attempted: true`,
  `sent: "http-response-observed"`, `accepted: "http-accepted"` and HTTP 200.
- Its event ID was `2228ac24-e9ba-4080-8522-c2e1e66e2cb7`.
- The exported send action ID was `bf1cc5af-5998-4c09-aefa-61d611f92180`,
  with terminal record
  `947ce8ec1666a5927b338b8c12d992115118740fc0d8e96ab72bcc360d9044d3`.
  The export omits the result hash and complete chain and cannot be verified
  independently as a ledger.
- The operator reported that the matching Zapier run worked when asked about
  run history. No independent run-history export or downstream step receipt
  was supplied to the agent.
- Jacob correctly retained `downstreamCompletion: "not-verified"`. The HTTP
  response and operator report do not change that machine-recorded state.
  No second Zap was sent to collect evidence.

## Approved synthetic MCP test

Endpoint: `http://127.0.0.1:18765/mcp`. Protocol: JSON Streamable HTTP,
`2025-03-26`. The reviewed helper has one fixed read-only test tool:
`read_test_status`, with exactly `{"label":"jacob-test"}`.
It reads no files, runs no commands and makes no outbound requests.

1. Configuration: `configured-locally`, `networkChecked: false`.
   Action `de5aa798-a020-4f26-8c01-7017857b42d7`; terminal record
   `454c9404115f9fd58489a201528dc142073a79e1d3be817cfc879425cf408d3e`.
2. Approved catalog: `tool-allowlisted`.
   Action `de668b87-3c4a-490c-a11e-04518e57dc67`; terminal record
   `58eb332dc4451ab5293ad194a1cdff4d4fdad44e217ffb1690e4ed6f831aa7df`.
   Descriptor SHA-256:
   `6770e5b975b3932f178a7abb511b6614801f8c8001ec512df3e341ee8ac55ce3`.
3. Separately approved read: the operator supplied
   `state: "tool-result-received"`, `toolAttempted: true`,
   `toolReportedError: false` and the exact text
   `SYNTHETIC TEST ONLY: Jacob MCP read succeeded.`
   Output remained under `untrustedOutput`; it grants no authority.
   The operator did not supply this final read's receipt ID or chain record.
   Its event time was not supplied. Do not invent or infer those fields.
4. The operator previously confirmed disconnect blocked another MCP read.
   No exported disconnect record was supplied. Controlled fixtures separately
   test disconnection, revocation and no silent replay.

An earlier catalog attempt returned `discovery-failed` with no HTTP response,
before the helper was started. Its action
`e1bb49b6-f1d1-4f1b-b293-1909dae20b99` remained in the ledger as a completed
attempt with a failed outcome. `phase: "completed"` alone is never discovery
or tool success. That export predated the successful catalog and read and
must not be reused as proof of them.

## Explicit limits

This records a bounded operator-run Catch Hook test and synthetic MCP exchange,
with the evidence gaps above. It does not qualify the operator's independently
developed MCP server, OAuth, SSE, stdio, arbitrary tools, production workflows,
or a signed/notarized native release. No automatic network discovery is claimed.
Fixtures do not establish live downstream completion or verify Mac receipts.

The optional Hub connection is separate. nginx was observed listening on Mac
port 8080 and `/api/health` returned HTTP 404. No gateway, listener, production
credential or installed Hub was modified to make these connector tests pass.
