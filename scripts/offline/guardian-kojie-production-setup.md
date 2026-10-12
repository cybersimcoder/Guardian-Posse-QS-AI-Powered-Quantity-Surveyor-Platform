# Guardian Posse ↔ Kojie production setup

## Source candidate versus deployed acceptance

GitHub `master` must retain incoming remote work as well as the Mac installation
preflight and CRTA/telemetry navigation changes. A source commit, passing fixture,
or unsigned source inventory does not establish production deployment, a signed
native release, or live Mac/Pi acceptance. Use a fresh, independently pinned
checkout for testing. Preserve the working Mac Hub and its database, nginx,
credentials and Pi identities; do not treat source synchronization as cutover.

## Production receiver and independent credentials

Kojie's verified published primary URL is `https://kojieai.com`. Its read client
uses `https://gpcybersecurity.com`, not a development URL. The receiver repository
Cloud Build source names the candidate Cloud Run service `guardian-posse` in
`us-central1`; this is not live project, service, revision or domain-mapping proof.
Require an authorized Cloud Run readback for the actual Google Cloud project,
serving revision, service URL and custom-domain routing before production approval.

The receiver's existing `GP_RELAY_SECRET` and sender's dedicated
`GP_RELAY_READ_SIGNING_KEY` must contain the same existing approved value, provided
through their owning platforms' secure configuration. Never print, log, commit,
copy into this document, or substitute Operator, Fleet, application or evidence
credentials. A configured secret name does not prove the published process uses it.

For `GET /api/relay/portfolio`, sign the UTF-8 bytes
`GET\n/api/relay/portfolio\n<current Unix seconds>` with HMAC-SHA256 and send:

- `X-GP-Timestamp: <current Unix seconds>`
- `X-GP-Signature: sig=<lowercase hexadecimal HMAC>`

The maintained client fails before network access when its dedicated read key is
absent or blank, never follows redirects with authentication, and sanitizes
upstream failures. Require a real HTTP 200 from the production receiver. A
workspace-origin test does not independently validate Kojie's published revision.

## Owner-approved incoming evidence

The registered relay remains independently pinned. An authorized Guardian owner
must select an existing owner-bound project or deployment and approve it through
`POST /local-agent/api/relay/evidence/bindings`, using the receiver's normal
authenticated session and CSRF protection. Do not guess or provision a destination.
Securely store the newly returned `evidence_secret` as `GP_RELAY_EVIDENCE_SECRET`
and its approved relay as `GP_RELAY_EVIDENCE_RELAY_ID` on the sender. Never return
the one-time secret in chat or reuse another credential channel.

Require matching retained receiver acknowledgment and owner-authorized readback
of the exact receipt/digest/destination plus retry behavior. An ingestion
acknowledgment is not independent verification of the sender's verdict or a
signed CRTA certificate.

## Signed VeriGate/CRTA

Guardian's maintained receiver contract identifies
`migrations/partner_crta_postgresql.sql` as an additive migration to be executed
only through the approved Google Cloud SQL process. Production boot must not
automatically apply it. Verify the exact approved migration and live schema.

Guardian's existing signing identity is securely configured on Guardian using
`SOVEREIGN_144_ED25519_PRIVATE_KEY`. It must match its approved Sovereign trust
anchor and allowlist; never generate a substitute identity, export a private key,
or configure that private identity on Kojie.

Independently exchange and approve each platform's public Ed25519 key. Record
SHA-256 fingerprints of raw 32-byte public keys. Do not adopt a receipt's embedded
key as a trust anchor. Guardian's partner contract uses RFC 8785/JCS canonical JSON
and the domain-separated contexts `GuardianPosse-CRTA-Receipt-v1\n` and
`GuardianPosse-CRTA-Acknowledgment-v1\n`. Verify signatures, exact destination and
approved key, receipt hash, challenge, sequence/predecessor, freshness, approval
epoch and retained acknowledgment before claiming signed mutual acceptance.
Private identities remain solely on their owning platforms.

## Sanitized handoff report

### Intelligence and Sovereign-linked mathematical acceptance

Trace one explicitly approved event through source, relay, real intelligence
processing, retained evidence and signed acknowledgment. Retain its correlation
ID, timestamps, input digest, intelligence/model version, processing result and
receipt ID. Configuration, health, fixtures, cached output and unavailable
services do not establish that processing happened.

Verify the pinned Sovereign model version and constants hash against an
independently approved baseline. Retain actual inputs, method/version, computed
results, tolerances and every required pass/fail result. Report declared
normalized omega separately from computed raw omega; never change constants,
round away differences or assert unverified raw equality. Local model checks do
not prove authenticated participation or endorsement by sovereign144.com.

Required mathematical evidence that is missing, changed, stale or unverifiable
must block verified certificate issuance. Bind real intelligence provenance and
mathematical results directly into signed evidence, or bind the exact digest of
the retained evidence. Signing a failed check must never make it pass.

Run isolated positive and rejection tests for altered inputs/constants, missing
provenance, stale evidence, wrong signatures/keys, replay and revoked approvals.
Require the fresh destination-bound acknowledgment. A certificate never grants
agent execution or containment authority. Until live and isolated results exist,
mark them `not tested`, rather than inferring enforcement from this document.

Return production URLs, observed deployed revisions, configured secret names
only, approved relay/destination, independently verified public-key fingerprints,
live read-test result, retained ingestion acknowledgment and signed-CRTA
verification outcome. Explicitly mark inaccessible owner approvals, deployment
identity, schema, signing identity or readback as blocked. Do not infer success
from repository source, configuration labels, health checks or fixture tests.
