# Hub application-data demo — scoped readiness review

Reviewed: 2026-10-12.

**Verdict: NOT_READY for an end-to-end live demonstration covering all Hub application data.**

## Agreed scope

The operator selected **All Hub application data**, not one telemetry sample and
not all network traffic. Acceptance must account for every participating
application's operational input/output, service handoff, stored business payload
and import/export path.

This selection does not authorize live capture, changes to the working Mac,
receiver replacement, credential rotation, agent execution or a network gateway
change. Credential material must not be intercepted or reported. Any required
security/control-plane exclusions must be explicitly documented and approved;
they cannot silently become claims of complete coverage.

## Evidence reviewed

- Independent source review of the native launcher, Nucleus SDK, field receipt
  admission/reverification, governed-runtime integration and dashboard views.
- Fresh deployed GP worker evidence showed rejected check-ins, pinned identity
  recovery and no usable Fleet credential. This does not identify a mismatched
  secret or prove receiver-side configuration.
- The operator's latest Mac evidence did not establish codec listeners on the
  default ports, running signer identity or admitted native events.
- SDK build succeeded. Focused checks passed: 50 SDK tests, 56 API tests and
  53 telemetry/dashboard tests, with no skipped SDK tests.
- These are source/fixture checks, not physical-Mac, signed-in production UI,
  receiver credential-match or end-to-end live acceptance.

No host restart, installer, enrollment, mirror activation or relay mutation was
performed during this review.

## Hub application inventory and coverage

The maintained full-Hub launcher and read-only link checker identify these
applications. A page responding does not establish its complete data path.
The entries below are an installation-level inventory, not an exhaustive
route-by-route coverage certification.

| Application | Source identity | Established coverage |
|---|---|---|
| Guardian QS / Hub | `guardian-qs` | Explicit codec operations and telemetry views exist; universal application-data coverage is not established. |
| Forward Plan Engine | `forward-plan-engine` | Participating workflows need individual ingress, handoff, storage and export qualification. |
| GP PCM/RTOS | `guardianposse-grid` | Product/evidence views are not proof that every application payload crosses a codec or native RTOS enforcement boundary. |
| Guardian CRM | `guardian-crm` | Record custody, save/reload and exports require qualified data-path coverage; preserve existing records. |
| Verified Legal AI | `verified-legal-ai` | Document and verifier workflows need exact-byte restoration and unchanged evidence/signature semantics. |
| AI Governance Evidence | `ai-governance-evidence` | Evidence display does not establish that all source payloads were compressed or all controls executed. |
| Kojie Tools | `kojie-tools` | Calculator, document and reporting paths require individual qualification; a numerical result is not routing evidence. |
| Talent Scout | `kojie-talent-scout` | Local supported workflows remain separate from cloud-owned recruiting records and external integrations. |
| Sovereign WL Composer | `sovereign-wl-composer` | Linked products retain their own authority and custody; navigation is not a compression adapter. |
| LSOA product page | `lsoa-desktop-agent` | The public product page is distinct from the installed native agent. |
| AutoSpec | `autospec` | Document/specification workflows require individual input, persistence and output qualification. |

Also include the shared API, integrated SpiderClaw workflows and actual native
LSOA agent in the operational coverage ledger. Pi-origin data admitted into Hub
applications must be accounted for without changing existing Pi identities or
granting new command authority.

Selected Nucleus integrations already exist:

- Governed LSOA compression execution.
- Explicit Nucleus encode/decode and manual NC2 routes.
- Compression helpers used by selected GRC and corpus routes.
- Signed field telemetry/receipt ingestion and owner-scoped dashboard reads.

These do **not** establish a mandatory Nucleus boundary across every application.
The GRC helper is route-invoked, not evidence of a universal body/response
wrapper. A source search of the sibling frontends did not establish universal
GRC/codec participation; backend coverage must still be traced per workflow.

## Blocking findings

1. **The GP connection remains unresolved.** Preserve the selected
   `https://ai-comic-art.replit.app` receiver and pinned relay. Receiver-side
   validation of the existing record and authentication contract remains needed.
   Configuration presence does not prove a match.
2. **The installed native path is unqualified.** A source-only receiver-base
   correction does not update the Mac. Verify its actual source, supervisor,
   ports, signer identities and per-role logs before any approved cutover.
3. **Installed decoder forwarding remains unverified.** The maintained launcher
   now supplies the actual local decoder endpoint by default and preserves an
   explicit endpoint. This source correction is not an installed repair.
   Without forwarding, the SDK rejects verified-roundtrip requests.
4. **Codebook metadata is not compression participation.** The field roundtrip
   retains original block bytes and restores from those bytes. Its codeword
   ratio is not measured delivered or wire savings. NC2 is a separate lossless
   path; Codebook Full remains evaluation-only until its independent gates pass.
5. **The live dashboard handoff is unproven.** Public-key enrollment, separately
   authorized role mirrors, advancing native acknowledgements and retained
   owner-scoped readback must be demonstrated, not inferred from configuration.
6. **Measurements are incomplete.** Current field dashboard metrics do not
   report measured delivered/wire bytes, processing duration or roundtrip
   evidence. A fresh heartbeat cannot make an old compression receipt current.
7. **VeriGate source binding needs stronger evidence.** The reviewed live-source
   join can select a latest Nucleus receipt without separately re-verifying it
   or matching its session/freshness. A signed-metadata label cannot substitute
   for exact-source, retained-verdict acceptance.
8. **Complete action coverage is not proven.** Governance views and a hosted
   RTOS harness do not establish native enforcement or complete execution and
   recall across every participating workflow.

## Required application coverage ledger

For each participating workflow, record:

- Application, boundary and actual live source.
- Verified actor/owner, approved input scope and authorization.
- Exact source-byte hash, byte count and custody location.
- Participating codec/version and exact book digest, mode and approval.
- Whether the book actually affects the encoded/restored bytes or is
  governance-only metadata.
- Encoded and restored hashes; exact restoration result.
- Serialized payload size, attributable transport bytes and distribution,
  framing/correction overhead. Expansion remains negative savings.
- Admission acknowledgement and retained receipt identifiers for each role.
- Freshness, sequence/predecessor continuity and independent reverification.
- Dashboard readback source, timestamp and correlation ID.
- Terminal workflow result and separately established governance disposition.
- Direct/bypass paths, explicit approved exclusions and unsupported boundaries.

Until each required path is accounted for, the ledger must remain incomplete.
Do not implement a blanket response/body rewrite that changes existing auth,
raw-body signature checks, document signatures or receiver protocols.

## End-to-end acceptance sequence

1. Inventory the working Mac read-only; preserve its gateway, state and keys.
2. Qualify candidate source and recovery separately before an approved,
   exact-service cutover. Do not rerun the installer over the working Hub.
3. Exercise each approved live application workflow through its actual adapter.
   A manual example or seeded record cannot stand in for that workflow.
4. Demonstrate exact restoration, book participation and complete byte-cost
   measurements; compare distinct codec modes on the same input where relevant.
5. Retain at least two advancing native observations from each participating
   field role, verify them, and recall them in the owner-scoped live dashboard.
6. Reload and re-verify retained governance/VeriGate records; prove terminal
   effect evidence for explicitly authorized actions.
7. Verify denied, stale, disconnected, interrupted and tampered cases without
   displaying retained data as live or treating missing evidence as success.

The GP relay's health and the Nucleus data path are separate acceptance items.
Neither one becoming healthy proves the other or resolves all-application
coverage. No production or compliance approval is issued by this review.

## Source references

- `scripts/offline/start.sh`
- `scripts/offline/check-full-hub-links.mjs`
- `lib/nucleus-sdk/src/codec.ts`
- `lib/nucleus-sdk/src/server.ts`
- `lib/nucleus-sdk/src/telemetryMirror.ts`
- `artifacts/api-server/src/middleware/grcCodec.ts`
- `artifacts/api-server/src/lib/nucleusCompress.ts`
- `artifacts/api-server/src/lib/governedNucleusRuntime.ts`
- `artifacts/api-server/src/lib/nucleusFieldReceiptVerification.ts`
- `artifacts/api-server/src/routes/lsoa.ts`
- `artifacts/api-server/src/routes/nucleus-proxy.ts`
- `artifacts/api-server/src/routes/nucleus-field.ts`
- `artifacts/api-server/src/routes/verigate-squared.ts`
- `artifacts/guardian-qs/src/components/NucleusOperatorTelemetry.tsx`
- `artifacts/guardian-qs/src/lib/nucleus-operator-telemetry.ts`
