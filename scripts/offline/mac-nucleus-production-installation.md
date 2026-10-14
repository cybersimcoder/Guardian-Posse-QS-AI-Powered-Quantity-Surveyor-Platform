# Nucleus compression / PCM governance: production installation steps

## Acceptance objective

Witness real operator-authorized telemetry passing through the native Nucleus
encoder and decoder, followed by retained, scope-bound PCM/governance evidence.
Installation success, endpoint health and compilation are prerequisites, not
the acceptance objective. Keep actual compression economics and governance
acceptance separate.

## Maintained source propagation

- `install-mac-hub.sh` requires existing Node 22+ and pnpm 10.26.1, disables
  workspace hooks early, freezes both online/offline dependency installation,
  forbids blanket dependency-hook approval, checks native esbuild and runs the
   Mac Hub source build (including the Mac/Nucleus regression gate, SDK,
   legal frontend, API and checked inventory) before local-auth and Nucleus
   identity provisioning, schema and activation. Earlier installer steps still
   prepare host dependencies, PostgreSQL and environment configuration; this
   build gate is not a promise that the full installer is mutation-free.
   `build:mac-hub-source` uses explicit shared-runtime integrity generation and
   readback checks rather than requiring every separate desktop/Linux/Windows
   release archive. The actual API, SDK, governed web and customer/legal frontend
   bytes remain hashed. The inventory records separate media, signing and
   activation as unverified, with productionReady false. This is a source
   installation profile, not a substitute for complete release qualification.
   Hook suppression is retained in the local service configuration.
- `build` and `build:sovereign-release` enforce that gate. The Sovereign release
  also builds Guardian QS, including its privacy and terms supplement, before
  generating and checking the delivered integrity inventory.
   `build:sovereign-release` retains complete declared-media checks and continues
   to reject a missing LSOA or standalone release payload.
- The versioned installation notice is maintained in
  `artifacts/guardian-qs/src/lib/nucleus-pcm-installation-notice.json`. Both
   privacy and terms display it; their PDF exports use the current displayed
   policy instead of the legacy project-specific condensed template, and refuse
   a missing/mismatched policy. Include the notice in offline customer media and
  verify its delivered bytes, accessibility and applicable customer review.
- The shared sovereign-installation procedure carries these requirements.
  Editing that procedure is not model training.

These source updates do NOT update default Git branches, old packages,
previously compiled legal bundles, an occupied Mac checkout or installed
agents. Any release containing these later changes is a different candidate:
pin, build, inventory, sign and qualify it separately. Do not rewrite an old
receipt or reuse its checksum as evidence for changed files.

## Release and target sequence

1. Preserve the working Hub, both identities, state custody, old reviews and
   failed/completed stages. Identify the current source/runtime and recoverable
   backup without changing services. Verify launchd's actual Node/pnpm pair.
    The operator identified historical Hub sign-in as Clerk/SSO and selected
    a separate offline operator login, preserving SSO rather than migrating it.
    An empty local platform table does not establish loss of SSO accounts.
    First local superAdmin enrollment is conditional on verified runtime and
    accepted recovery; that choice does not authorize cutover/restart or Encode.
    `mac-offline-login-preflight-readonly.cjs` checks the owned local API and
    three bounded unauthenticated GET interfaces only. Expected platform-auth
    refusals are interface observations, not exact loaded-artifact attestation,
    accepted recovery or enrollment eligibility. It never POSTs or creates users.
     In maintained source, exact native loopback Nucleus codec and governance-read
     requests use local authority independently of optional Clerk key configuration.
     Anonymous requests stop at the local 401 gate; only a signature-verified
     platform bearer can enter the configured-Clerk local path. Cookie/SSO
     requests, non-native hosts, remote clients and unrecognized bearers retain
     hosted authorization. Read super-admin and native telemetry execution gates
     still apply; local emails never become cloud authority. This source repair
     does not attest or update the running Mac build, create an operator, or prove
     Nucleus/PCM data flow. Qualify and authorize activation separately.
    If existing local accounts are expected but setup-status reports an empty
    store, do not initialize replacement accounts. With separate operator
    approval, `mac-api-account-custody-readonly.cjs` can match existing API TCP
    sessions to the owned local PostgreSQL instance and report only fingerprints,
    account-table metadata and an aggregate count. It refuses ambiguous targets,
    unavailable local authentication and unsafe table shapes; it never reads app
    credentials or searches other databases for accounts. Its fixed 18080/5432
    profile must match prior target observations. A successful read is neither
    historical-store acceptance nor proof of the loaded application build.
    A separately approved same-cluster search can use
    `mac-same-cluster-account-discovery-readonly.cjs`, bound to the observed
    cluster and API-database fingerprints. It checks each wider SQL session's
    cluster identity before inspecting only `platform_users` metadata/counts,
    refuses more than 12 other non-template databases, and returns no database
    names or account contents. Uncountable targets remain explicit. Positive
    counts are possible store leads, never historical-identity acceptance or
    permission to switch the runtime, recover state, or initialize accounts.
    Comparing the protected Hub's configured target is a distinct permission:
    `mac-protected-hub-config-target-readonly.cjs` locally reads only its
    credential-bearing `.env.offline`, validates unchanged private file bytes,
    and returns target-match flags/fingerprints without configured credential
    use or value disclosure. It compares only the pinned cluster's catalog and
    leaves different configured endpoints unqueried. Never upload that file or
    equate a configured-target match with recovery of historical identities.
    With separately approved local backup/restore scope,
    `mac-hub-pinned-backup.cjs` binds the two observed fingerprints and creates
    a new private database archive plus local archive-list/schema-review files.
    It uses OS-user authentication, existing same-major clients and protected
    storage, never configured passwords or the working Hub's files. Operator
    sync/export exclusion is an attestation, not an observed enforcement claim.
    Keep all archive/schema contents Mac-local. Archive listing and schema
    extraction do not execute restoration or establish accepted recovery.
    Review the actual retained executable archive before using a separately
    targeted new recovery-test database; never restore over the original.
    `mac-hub-archive-review.cjs` binds operator-reported archive/list/schema bytes
    for a Mac-local read-only inventory and public routine-body comparison.
    It never executes SQL or returns private names, bodies or unknown hashes.
    Its lexical inventory does not review signatures, attributes, dependencies,
    expressions or trigger behavior and does not grant restore authority.
    The optional retained-archive routine policy classifies only finite supported
    PL/pgSQL bodies/headers and links zero-argument trigger calls by private
    archive identity. Unknown syntax, ambiguous targets and WHEN expressions
    remain review-required. Unqualified timestamp calls need search-path review.
    No private names, literal messages or unknown body hashes are returned.
    Even all matched classes leave full executable-schema review and recovery
    acceptance incomplete; this check never creates or restores a database.
    The private Mac-local review guide supplies read-only hash/pager commands,
    a qualified human checklist for the complete retained schema, and a
    sanitized unsigned status template. It requests no private SQL uploads and
    never turns operator-reported review completion into restore authority.
2. Transfer a clean immutable candidate into a new approved destination. Verify
   its complete source binding and selected installer/legal source. Install
   frozen dependencies under the qualified scoped manager, without inherited
   application secrets or automatically enabling hooks.
3. Build, record source and complete delivered-byte inventories, and verify
   only explicitly allowed generated changes. The read-only postbuild check
   verifies inventoried outputs and generated changes, not every source payload
   or unlisted file; close those gaps for complete release qualification.
4. Independently verify applicable release/payload/platform signatures and
   architecture. A local hash inventory is not signing. Deliver current legal
   disclosures and record actual agreement/review independently of compilation.
5. Establish accepted recovery and isolated native-runtime qualification.
   Audit compiled CLI targets and their actual launchers separately; compilation
   need not repair bin links created before those targets existed. Verify build
   process-group termination independently rather than inferring it from a
   completed receipt.
   Require separate explicit operator authorization before a working-Hub
   cutover, schema/state migration, key use or service restart. Retain rollback.
6. On the correctly bound native runtime, sign in with the authorized local
   operator identity. For a separate manual codec check, **Encode Payload**
   defaults to the API-host NC2 route; **Verify Integrity** checks restoration
   against the submitted input. It does not require external field servers or
   Codebook activation. A failed explicitly selected field request can be
   switched to NC2 only by the operator, without an automatic retry. Manual
   success is not native telemetry, a field-service readiness check or retained
   PCM acceptance; transfer seals are transient envelopes.
   For the actual native-data qualification, use a verified Hub-computer
   installation-operator session or an authorized local Mac super-admin.
   The installation operator is admitted only under explicitly selected native
   local mode from the Hub computer itself, with no proxy/forwarding headers or
   browser cookies. Its captures are attributed to the installation, not a human
   or administrator. This grants no enrollment, Codebook lifecycle, cloud, PCM
   approval or general super-admin authority. These source changes do not update
   an older installed build; transfer and qualify a reviewed candidate separately.
   Use the Nucleus panel's **Encode live Mac host telemetry**
   one-shot action first. Native capture requires server-collected input and
   explicit roundtrip verification; client-provided `data` is refused. Both
   configured field-service base URLs must be loopback with no embedded
   credentials, query, fragment or path, and proxy POST redirects are refused.
   These are configuration checks, not listening-process or collector attestation.
   After a witnessed one-shot, the page-bound **Start live Mac telemetry flow**
   requests a capture every 30 seconds, with one browser operation at a time.
   Stop, identity change and page exit invalidate pending browser work and late
   results; they do not prove that a dispatched server action stopped. Never
   infer cross-tab, cross-process or native execution serialization from this.
   Browser receipt time and page-local verified-run counts are not sensor
   freshness or PCM acceptance. Qualify retained server receipts independently.
   Never substitute pasted text or a fixture. The
   authenticated loopback native-host route must use actual field services.
   Embedded-mode refusal is a boundary to investigate, not a reason to switch
   to a synthetic payload and declare success.
7. Witness repeated real samples with input/restored SHA-256 correspondence,
   exact bytes, verified codec chain and actual encoder/decoder receipt
   references. Report raw, codeword, full application-payload and transport
   bytes separately. Raw-retaining GCQ payloads can expand; net bandwidth
   savings remains UNMEASURED without equivalent transport measurements.
   If an operator-specific Codebook has not been created and published, follow
   `scripts/offline/MAC-HUB-CODEBOOK-PUBLICATION.md` from a verified source stage.
   Its native preparation command creates a separate unsigned host-telemetry
   candidate and held-out smoke report; it never replaces the running Codebook.
   Publication requires a detached offline-authority signature and independently
   pinned public-key fingerprint. Publication is not activation, independent
   workload acceptance, or proof that SpiderClaw/LSOA events use that artifact.
   The panel's live-run history holds only the latest ten verified results or
   failed requests in page memory. It is not a retained audit ledger, and manual
   examples never enter it. Its API duration excludes session acquisition but
   includes request/response and roundtrip checks. Effective input bytes per
   second is input size divided by that duration, not codec-only throughput,
   sensor freshness or measured network capacity. Failed requests carry no
   verified byte/rate measurements; invalid timing remains UNMEASURED. Reconcile
   retained native and receiver records separately, including work that may have
   completed after a browser stop.
8. Re-verify retained local receiver records, applicable signatures,
   owner/workspace/actor and policy scope, continuity, freshness and recorded
   disposition under the actual PCM/governance acceptance procedure.
   References, a 200 response and codec-chain validity are not PCM approval.
   Optional mirrors need separate enrollment, authority, destination custody
   and retained acceptance; never enable them implicitly.
9. Mark unresolved gates NOT_READY or UNMEASURED. Do not call a digest signed
   unless it is actually bound by the versioned signature contract; do not infer
   VeriGate acceptance or compliance certification from a codec roundtrip.

## Next copy/paste observation

The runtime observer performs only bounded unauthenticated GETs to the two
known loopback Hub ports (8080 and 18080) and encoder/decoder health ports
(7340 and 7341). It emits only route identifiers, response classification,
codec mode and up/down booleans. Existing servers may log these requests.
It reads no configuration, credentials, keys, working data or build stages,
and does not start processes or capture telemetry.

`RUNTIME_ROUTES_OBSERVED_NOT_FLOW_PROOF` means a status route returned JSON,
NOT that the candidate is running or data passed through it. Return only the
sanitized JSON. Missing or unsupported routes remain visible; do not reinstall,
restart, alter ports, disable authentication or widen collection to bypass them.
