# Nucleus session recovery, compact approvals and consistent navigation

Status: implemented in the workspace with focused regression qualification.
Canonical source promotion and native-Mac acceptance are separate gates.
No authentication or approval requirements have been removed. The original
operator-browser failure has not been reproduced on the physical Mac.

## Priority and intended outcome

Fix dependable Nucleus session recovery first. Make human approval easy without
turning a signed-in account into blanket execution authority. Then align the Hub
and calculator navigation and apply the requested customer-facing wording.

## Findings from the current source

- `NucleusCodecPanel.tsx` checks the verified auth context and obtains an API
  session before encode/decode. `authContext.tsx` exchanges the hosted identity
  at `/api/auth/clerk-exchange`; it currently returns null on unsuccessful
  responses or exceptions. Distinct failures can become the same generic
  signed-in-session message. This is a candidate failure point, not a confirmed
  diagnosis of the operator's browser.
- The Stop handler inspected cancels the current browser operation and sampling.
  It does not call sign-out or clear authentication. Cancelling browser work
  also does not establish that a dispatched server operation was stopped.
- `network-nucleus.ts` deliberately requires a verified local platform identity
  and eligible native Mac loopback host. A hosted cloud login is not a substitute.
- Retained observations are already accessed through an owner-scoped evidence
  API. The current panel offers a generic Retry rather than a guided identity,
  host-eligibility and run-recovery flow.
- Evidence Collection Center already exists at `/evidence-collection-center`.
  The existing Hub SIEM Receipt Bridge is `/siem-bridge`; restore discoverability
  rather than inventing a replacement dashboard.
- Guardian QS and Kojie-Tools currently have separate navigation implementations:
  `components/layout/GlobalNav.tsx` and `components/Nav.tsx`, respectively.

## Phase 1 — Separate login, API access and Nucleus run state

1. Reproduce the failing action and inspect sanitized request outcomes:
   selected identity authority, auth loading state, exchange HTTP/error code,
   API authorization result, host eligibility and codec availability.
   Never collect tokens, cookies, raw payloads or private keys in diagnostic logs.
2. Identify and fix the actual failure; do not assume stopping Nucleus expires
   every account session. Preserve the existing cloud/local ownership separation.
3. Give different states their own recovery action:
   - Signing in/loading: wait for the selected provider to finish.
   - Sign-in expired: sign in again and return to the same workflow.
   - API session unavailable: reconnect/retry the verified API session exchange.
   - Local-only capture opened in cloud: explain the local requirement and offer
     a verified installed-Hub destination, not a misleading sign-in loop.
   - Codec unavailable/stopped: offer an authorized start/reconnect path.
   - Operation outcome unknown: reconcile its server status/receipt before retrying.
4. Keep account authentication, API session, encoder/decoder run and codebook
   approval as separate states. Stop/restart must not silently change the user,
   erase retained evidence, approve a codebook or broaden device authority.
5. Add clear run controls. Label browser sampling as sampling; only label a
   control “Turn Nucleus on/off” if an actual authorized service controller exists
   and confirms that state. Do not stop a shared service for every user.

Acceptance: authorized encode/decode after sign-in, session refresh and a stopped
run; clear recovery after expiry; no silent anonymous/admin fallback; unchanged
owner restrictions; accurate timeout and stop outcomes.

## Phase 2 — Compact human-in-the-middle approval

Provide a persistent **Needs your approval** attention indicator and a compact
dialog showing:

- Exact proposed action and affected project, data/codebook, host and resource scope.
- Why approval is needed, expected effect and a concise risk statement.
- Verified approver identity and approval expiry.
- **Allow once**, **Deny** and expandable **Details**.

Prefill verified identity, project and available evidence. Move technical details
behind disclosure controls. Collect reusable setup once under versioned policy
where appropriate, rather than repeatedly asking the person to type it.

Pilot the compact interaction on one bounded Nucleus action, demonstrate an
allowed action and a denied/expired action with verifiable receipts, then expand.
Keep the current form available until replacement behavior is qualified; do not
start by deleting the authority and evidence fields it currently collects.

Use the existing Governor/action authorization lifecycle where its adapter
actually applies. Bind approval to the exact action, payload digest, current
policy, intended owner/resource, authorized human and short-lived single-use
execution authority. Changed inputs, revocation or expiry invalidate it.

Preserve required independent reviewers, explicit attestations and stronger
confirmation for destructive, privileged or real host/device actions. Do not
silently convert mandatory engineering/safety fields into inferred answers.
“Approve this action” does not certify regulatory compliance or engineering basis.

Record proposal, approval/denial, dispatch and terminal outcome under the existing
receipt trust model. Keep execution blocked when required authorization/evidence
cannot be committed. A lost response or duplicate click must not dispatch twice.
Native effects require their existing revocable execution protocol, not external
I/O inside a short Governor database transaction.

Acceptance: one authorized decision produces one bounded outcome and a verifiable
receipt; wrong-role, cross-owner, altered, expired and replayed approvals fail.

## Phase 3 — Recovery beside retained evidence

Place a connection/run-status card above retained Network → Nucleus evidence:

- Current identity mode, API access, host eligibility and actual codec/run state.
- A specific recovery button rather than a generic session warning.
- Refresh retained evidence after verified reauthentication without changing owners.
- Where supported, **Start a new run from this context** with the relevant
  retained record/codebook identifiers preselected and checked again server-side.

Closed history remains immutable. A new run gets a new identity linked to its
predecessor/context; never reopen a sealed receipt chain, reuse an expired approval
or persist session secrets in browser storage. Restart/reload must retain evidence
only through the intended durable, owner-scoped store. Test real retention rather
than inferring it from a still-open browser.

Acceptance: reload/restart and expiry recovery preserve authorized history;
switching identities never displays or operates on the previous owner's records.

## Phase 4 — Navigation, brand and headline

1. Add **Evidence Collection Center** and the existing **SIEM Receipt Bridge**
   to Sovereignty in the Hub's desktop and mobile/alternate navigation.
2. Remove the Hub **Products** tab, not the `/products` route or its underlying
   catalogue functionality. The request does not delete the calculators.
3. Set the landing heading to:
   **Start a Nuclear Waste Management project. Bring your data. On Prem or Cloud available.**
4. Use the Kojie-Tools navigation style as the shared visual reference:
   logo treatment, typography, spacing, colors, active states, dropdown behavior,
   keyboard interaction and mobile behavior.
5. Build shared navigation definitions/presentation where appropriate, with
   artifact-aware routing and verified role visibility. Preserve the Hub's
   operational/Sovereignty/administration destinations and calculator categories;
   visual consistency is not a reason to remove functional access.
6. Preserve explicit white-label/customer-brand boundaries. Do not rename GP-owned
   products or turn navigation visibility into permission.

Acceptance: working deep links, consistent active states and mobile/keyboard
navigation; no Products tab in the Hub; existing catalogue URL still works;
exact new heading; appropriate authenticated access remains enforced.

## Verification and release order

- Run focused auth/session, encode/decode, retained-evidence, approval/replay and
  navigation regression tests; cover both cloud and native authority modes.
- Check loading, expiry, sign-out, stop, reconnect, reload, API restart, duplicate
  clicks, changed requests, failed receipts and lost acknowledgements.
- Inspect the relevant desktop and phone screens.
- Port changes semantically into the canonical source checkout; preserve its
  additional contracts. Refresh source inventories and run that checkout's checks.
- Promote to canonical master only after its required qualification succeeds.
  Bind any subsequent Mac build to the actual admitted source commit.
- Source checks are not installed-Mac/Pi, service-start, hardware acceptance,
  codebook-production promotion or signed-package qualification.
