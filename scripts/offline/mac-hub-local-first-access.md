# Mac Hub local-first access

Workspace source changes only. No Mac installation, restart, database mutation,
GitHub push or identity/ownership migration is authorized by this document.
Earlier sealed source-review archives remain historical and unchanged.

## What is automated

- The Mac installer provisions a unique signing secret if absent. An existing
  file or inherited signing secret is preserved, never silently rotated.
- Provisioning is serialized, atomic, owner-only and rejects ambiguous settings.
  It does not create an account, choose a password or grant cloud authority.
- The native launcher explicitly selects local Guardian QS identity even when
  optional Clerk configuration is retained. It refuses startup without signing
  configuration and rebuilds stale browser output when local mode/source changes.
- Guardian QS exposes `/local-account` and local `/sign-in`. The existing account
  form selects first-administrator setup only after the server confirms that no
  account exists, then verifies the issued token through `/platform/me`.
- Local requests omit browser cookies. Cloud-token fallback is forbidden in
  local mode; failed verification never counts as signed in. Requests are bounded
  by a timeout and the operator can retry without recreating accounts.
- Legal AI and Talent Scout render actionable configuration screens when Clerk
  is absent. They do not silently become anonymous or local evidence applications.

## Installed application audit

The read-only `audit-mac-hub-app-access.cjs` inventories the native launcher's
Guardian QS and sibling applications and hashes their entrypoint source.
Its JSON output is **source evidence only**, not a live login receipt.

| Application | Access boundary |
| --- | --- |
| Guardian QS | Verified local account and separately authorized local features; cloud projects stay separate |
| GP PCM/RTOS grid | Native local account/fleet paths; per-operation authorization remains |
| Sovereign WL Composer | Customer platform accounts; cloud superusers still require verified Clerk |
| Verified Legal AI | Clerk-owned protected evidence; missing-key screen, not offline access |
| Talent Scout | Clerk-owned recruiting; missing-key screen, not offline access |
| Guardian CRM | Clerk/legacy GP paths; local-platform adapter not claimed |
| AI Governance Evidence | Evidence identity remains separate; no automatic local ownership transfer |
| Kojie Tools | Public calculations; gated reports/private operations require their existing authority |
| Forward Plan Engine | Available UI does not qualify protected backend access |
| Desktop Agent page | Public page; native enrollment is separate |
| AutoSpec launcher entry | Delivered source/identity path requires independent qualification |

## Clerk configuration and recovery

Hosted Replit applications retain managed Clerk configuration. Native local
identity does not depend on it. Optional hosted apps still need valid Clerk
configuration, connectivity and their own authorized accounts. A publishable
key is not a login, entitlement or ownership transfer; never bundle a shared
Clerk secret or automatically link accounts by matching email.

Existing credentials remain necessary. First setup cannot overwrite existing
accounts. There is no unauthenticated password reset, universal administrator
bypass or implicit promotion. If all local administrators lose access, preserve
the database, keys and account state and use a separately approved, authenticated
recovery procedure; that procedure is not added by this change.

## Native acceptance still required

Before any approved delivery, test the actual staged Mac build and actual
account setup/login, existing-account preservation, browser reload, sign-out,
expiry, revocation, loss of internet and every intended application operation.
Use approved disposable records. Require a separate authenticated recovery test.
HTTP 200, key provisioning and a passing source audit never prove application
access or production readiness. Do not apply these workspace changes over the
working Mac checkout without source/state reconciliation and recovery approval.