# Customer communications — implementation and measured qualification

Recorded 2026-11-23 UTC. Scope: non-sensitive fixtures, development source and
disposable infrastructure. **CUI admission remains blocked.** This record does
not certify the cloud organization, customer tenant, government offering or
existing Google VM deployment.

## Delivered operating path

1. Open the existing white-label customer workspace link. Its normal branded
   runtime now exposes **Project communications** without replacing its branding.
   The operator console also exposes `/sovereign-wl-composer/communications`.
   The private staging pilot remains read-only and unchanged.
2. Sign in using the existing server-verified Clerk identity and active customer
   membership. Local platform tokens and global administrator status do not
   grant access to another customer's communications.
3. A workspace superuser who also owns an existing QS project binds it after
   NON-CUI confirmation. Each project can bind to only one customer workspace.
   The binding does not copy or ingest existing project documents.
4. Set exact permitted recipient domains and a 1–90 day retention period.
   Approve each recipient individually. Messenger/video recipients must already
   be active, identity-bound members of that customer workspace.
5. Save a NON-CUI-attested draft, review the exact content/recipient/digest, then
   separately authorize Send. Editing, policy/recipient changes or mailbox
   reconnection invalidate the prior review. Double sends cannot replay it.
6. Recipients receive messenger content through the authorized project feed and
   may acknowledge readback. Video requires a separate camera/microphone click.
   Email requires explicit connection of the currently verified owner's mailbox.
7. Revoke recipients or membership, end video, disconnect the mailbox, and delete
   retained content through the corresponding controls. Deletion warns that it
   cannot recall external email or erase provider/backup/participant copies.

## Storage and effect boundaries

- Subjects, bodies, addresses, mailbox bindings and SDP are encrypted with
  AES-256-GCM before PostgreSQL persistence. HKDF and associated data bind the
  ciphertext to its exact tenant/project. Missing/short key material fails closed.
  This is server-side encrypted custody, not end-to-end encryption or a FIPS claim.
- The operator must preserve `PLATFORM_ENCRYPTION_KEY` securely. Do not rotate it
  without a tested re-encryption/recovery procedure; no key rotation is performed
  by this workflow.
- Transactions lock project state and recheck current membership. External mail
  is durably marked dispatching before contacting the provider. Lost responses,
  timeouts or crashes do not result in automatic retransmission. An operator
  must reconcile uncertain outcomes at the provider; this release does not
  expose a “force retry” button.
- The Gmail adapter verifies the provider mailbox equals the requesting verified
  identity. It refuses ambiguous multiple connections. A platform connection is
  not a shared customer credential. Each deployment needs its intended owner's
  separately authorized connection and sufficient provider permissions.
- Readback can inspect only a provider message ID returned by this project's own
  outbound operation, and only minimal metadata. It cannot browse arbitrary
  inbox content or import attachments.
- Expiry is enforced on access and in an hourly sweep while the API is running.
  Manual maintenance is available with:
  `pnpm --filter @workspace/api-server exec tsx scripts/customer-comms-retention.ts`.
  A stopped service cannot sweep storage; backup expiry remains an operator duty.
- Project audit entries contain event IDs, action names, times and pseudonymous
  actor references, not message content/addresses/SDP. HTTP denial logs omit
  request bodies, credentials and query strings. These records are not claimed
  to be signed, append-only/WORM, or independent compliance determinations.

## Measured checks

| Check | Result and scope |
| --- | --- |
| Policy helpers | 9 passed: exact review/send binding, editing invalidation, recipient revocation/reapproval without unsent disclosure, classification/attestation blocking, ciphertext tamper/cross-scope/key rejection, video roles, reconnect invalidation, expiry and role denial |
| HTTP boundary | 3 passed: unsigned/cross-tenant denial before storage, forbidden classification/client identity fields, server-derived scope and no-store responses |
| Disposable PostgreSQL | 10 passed, 14.75 seconds suite duration in the final scoped run: tenant/project binding denial, persisted draft/review/delivery/readback, ciphertext custody, concurrent single email dispatch, foreign mailbox rejection, actual HTTP connect authorization with injected provider, delayed profile completion after timeout and revocation with no send POST, uncertain outcomes/reconnect, disabled membership, native video and deletion/retention maintenance |
| Native WebRTC within that integration run | Both Chromium peers reached `connected` and decoded at least one synthetic video frame. Offer/answer traveled through actual encrypted project storage. Camera tracks ended on cleanup. Same-host synthetic media, not a remote customer/hardware trial |
| Customer component tests | 4 passed: review must precede a separate authorized send; workspace switching clears old content; delayed camera permission after unmount stops tracks without signaling; Gmail connects only with explicit owner authorization and consumes the returned connection state |
| Existing enrollment boundary regressions | 11 passed; pending enrollment and workspace separation remain unchanged |
| Existing launch tests | 9 passed after the branded communications embed |
| Type checks | API server, WL Composer and Guardian Posse Grid passed |
| Running preview | API, Composer and Grid started. Anonymous communications API request returned HTTP 401. Screenshot showed the verified sign-in gate |
| Generated deployment checks | Regenerated source SBOM and production API/consumer SPA builds. Enclave development posture passed with explicit signing/anchor skips; delivered-file integrity and Pi archive smoke check passed (HTTP 200, gzip, 159,457,992 bytes). Not hardware or CUI acceptance |

### Reproduction

```sh
pnpm --filter @workspace/api-spec run codegen
pnpm run typecheck:libs
pnpm --filter @workspace/api-server exec vitest run \
  src/services/customerCommsPolicy.test.ts \
  src/routes/customer-communications.test.ts
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/services/customerComms.integration.test.ts
pnpm --filter @workspace/sovereign-wl-composer run test:communications
pnpm --filter @workspace/sovereign-wl-composer run test:launch
pnpm --filter @workspace/api-server run typecheck
pnpm --filter @workspace/sovereign-wl-composer run typecheck
pnpm --filter @workspace/guardianposse-grid run typecheck
```

The PostgreSQL suite refuses fixture writes unless connected to the runner-owned
disposable cluster; ordinary unit runs skip that suite. The measured run used
the disposable runner and did **not** skip it. Its media check requires Chromium
at `/repl/tools/bin/chromium` or an explicit `CHROMIUM_PATH`. It uses fake media
devices, not customer cameras, and an injected email provider, not live mail.

## Remaining provider and deployment qualification gaps

- **No external email was sent.** Live recipient delivery and receive/readback
  need a separate explicitly approved non-sensitive recipient/content test.
  The installed connection's advertised send/add-on scopes do not establish
  general mailbox profile/inbox permissions; failures remain visible.
- A new customer's provider account is not automatically onboarded by launch.
  Its deployment operator must configure the intended account. A shared cloud
  deployment wanting many independently connected mailboxes needs a separately
  qualified per-user OAuth transport, not reuse of the platform mailbox.
- Video currently has host candidates only. No STUN/TURN relay was selected,
  purchased or qualified. Cross-network/NAT reliability is **not established**.
  Reconnect uses a new explicitly authorized video session, not replayed SDP.
  Revocation closes cooperative clients on their next refresh; it cannot force
  a modified peer client to stop already established direct media.
- Signed-in production/customer UI was not visually verified. Component tests
  and isolated native browser transport checks do not substitute for that.
- Exact cloud/tenant/contracts, backup deletion, key recovery and government
  boundary evidence remain the gaps in `secure-comms-requirements-evidence.md`.
  Box is not purchased or installed; its total qualified offering cost is unknown.
- Immutable cloud-pilot builds suppress automatic communications schema creation
  and retention scheduling. Schema provisioning and maintenance in that profile
  require the deployment's explicit operator procedure. Normal customer builds
  retain automatic local expiry maintenance.
- Existing startup logs included unrelated payment-webhook reconciliation and
  legacy service activity. Communications verification does not qualify those
  services or change their responsibility allocations.
