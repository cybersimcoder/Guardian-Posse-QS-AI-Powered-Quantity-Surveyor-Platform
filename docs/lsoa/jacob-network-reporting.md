# Jacob network reporting — source integration and acceptance

## What was missing

The existing native recipient receiver already exchanges signed requests with
`/api/vgs/spiderclaw-v2/jacob/exchange`. It receives source-integrity findings and
the strictly two-role Pi inventory. The `networking-skills` source-integrity
finding verifies a document digest, not a network observation. Legacy LSOA
pairing is not an authorization for broader observations.

The Hub already retains owner-scoped native operations observations under
Network → Nucleus. Its readback verifies the owner-bound manifest, encrypted
artifact, compressed bytes and exact restored source. The source itself has
no device signature. Legacy SpiderClaw lace files are not adopted: they lack
this owner-scoped custody boundary. No collector is activated by reporting.

## Operator flow

1. On the existing local Apple Silicon Hub, sign into the intended platform
   workspace and open Network → Nucleus. Inspect an already-authorized retained
   observation with **View evidence**. If it is stale, explicitly collect a
   new observation through the existing capture-confirmation flow.
2. In a source-built Jacob desktop session, open **SpiderClaw network reports**
   from the welcome area. Show its process-local recipient public key.
3. Expand **Share a sanitized network report with Jacob** on the selected Hub
   record. Paste that key and explicitly approve sharing this record.
   The existing V2 state directory, independent signing key and source-root
   configuration are prerequisites; reporting does not provision or replace them.
4. Copy the exact code and workspace scope to Jacob. Select network-summary
   mode, enter the existing loopback HTTP `/api` listener, and approve receipt.
   There is no remote/cloud fallback, new listener or automatic source upload.
5. Jacob retains the exact approved metadata before acknowledgement. It shows
   observed facts separately from its fixed advisory explanation, unsigned
   source verification limits, unknown fields, freshness and evidence gaps.
   Original host evidence stays inspectable on the Hub, not in Jacob's metadata.

## Contract and lifecycle

The additive `spiderclaw-jacob-network-summary/1` envelope is **not** an expansion
of `spiderclaw-jacob-pi-inventory/1`. It contains the Hub ID, opaque workspace
scope, source record ID/digest, observation time, fixed two-minute expiry,
recipient fingerprint, approval ID, source-verification result, a default-route
observation/interface label, a wired-interface count (or null), and fixed gaps.
No IP addresses, raw host reports, traffic, commands, arbitrary narrative,
Pi roles, enrollment credentials or model prompts are included.

The copied digest binds every field. Requests prove possession of the approved
Ed25519 recipient key and exact digest; timestamps, persistent nonce history,
workspace ownership, local Hub identity, expiry, credential revocation and
recipient consent are checked. Acknowledgement is a one-time transition.
Repeated authorized source approvals cannot extend the source's freshness.

Consent can be withdrawn on the Hub even after acknowledgement. While its
two-minute report is active, Jacob checks the same local exchange every five
seconds with a ten-second timeout; failures clear the current view. Revocation
is therefore not instantaneous on the desktop. Expiry is also evaluated locally
each second. No background collection occurs. After expiry the visible snapshot
is explicitly historical, never a live network-status claim.

Native disconnect rotates the recipient key and clears current state.
Editing an active endpoint/scope/mode clears state and invalidates pending UI
responses. Changing the Hub account remounts its handoff controls and discards
late replies from the old bearer. Jacob is not signed into that browser account:
its explicit recipient approval remains bound to the displayed workspace until
withdrawn, disconnected or expired, never transferred to another workspace.
When changing workspaces in Jacob, disconnect and approve a fresh scoped handoff.
Neither native restart nor reload restores metadata files as current reports.
Hub restart preserves revocation/nonce/acknowledgement history.

Pi 1 Sovereign and Pi 2 Pen Testing remain separate existing inventory rows,
with their original enrollment/receipt checks, source contract and freshness.
This network report establishes neither Pi identity nor physical Pi presence.

## Verification and remaining target acceptance

Automated tests use a real temporary HTTP exchange, retained encrypted evidence,
generated recipient keys, synthetic platform accounts and isolated state.
They cover scope/recipient mismatch, consent, replay, stale records, modified
source bytes, recomputed tampered handoffs, revocation and Hub/recipient restart.
DOM and opt-in Chromium tests exercise the actual desktop renderer with a
fixture preload, not Electron or real equipment:

```sh
pnpm --filter @workspace/lsoa-agent run build
cd desktop/lsoa-agent
node --test test/jacob-network-renderer.test.mjs
JACOB_CHROMIUM_TEST=1 node --test test/jacob-network-browser.test.mjs
```

No installed Mac, Pi 1, Pi 2 or signed desktop release was witnessed or upgraded
in this environment. Before native acceptance, use an approved source-built
evaluation session alongside—not over—the working installation. Witness the
entire flow against the actual local Hub and its owner-bound retained bytes;
verify source digest/readback, revoke during display, stop/restart the Hub,
restart Jacob, switch accounts/scopes, and check both named Pi inventory roles
independently. Record target identities, versions, times and actual results.
Do not substitute fixtures, a source build, a checksum or these instructions for
hardware acceptance or signed native distribution.
