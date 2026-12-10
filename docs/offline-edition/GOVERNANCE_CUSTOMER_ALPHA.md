# Governance customer-alpha gates

This supplements Part I of the operations manual. It does not replace that
manual, approve a customer deployment, or authorize changes to a working Hub.
Scope: the approved local Hub and its explicitly selected customer workflows.
Hosted/HSM signing qualification, private-archive monitoring and release signing
remain separate; this is not an Azure, cloud migration or certification procedure.

## 1. Configuration is not acceptance

As the assigned installation administrator, run on the approved local source:

```sh
node --env-file=.env.offline scripts/offline/check-governance-alpha-config.mjs
```

Require `CONFIGURATION_PRESENT_NOT_ALPHA_ACCEPTANCE`. The report must retain
`alphaReady: false`: it observes configuration, not a witnessed signed action.
Missing keys, an unknown/network signer in the local-only profile, unsupported
MAC settings, invalid historical key rings, shared key families and session-key
reuse are blockers. No key is generated, rotated, printed or transmitted.
Family separation includes current and retired verify-only keys: a different
key ID does not make reused material independent. Historical aliases within
one family are retained; detected cross-family reuse requires custodian review,
not automatic rotation or removal of historical verification material.

The API event-chain key, AUR receipt key, Nucleus Hub-chain key and existing
Pi Ed25519 identities have different responsibilities. Preserve original keys,
retired verify-only material, explicit key IDs and receipt sequences. New keys
cannot authenticate an old unsigned interval. A key-history change needs its
own custodian-approved procedure; never repair history by deleting it.

## 2. Establish a complete retained snapshot

The local installation administrator must have explicit authority to read the
installation-wide audit history, including account identities and source
preimages. This is **not** a customer-scoped or public download. Use an existing
owner-private directory, not a shared Downloads folder. Do not put exported
history or key files in Git, customer media, chat or support attachments.

After approved source installation, shared-package builds and schema review,
run from the verified repository root:

```sh
pnpm --filter @workspace/api-server exec tsx --env-file=../../.env.offline \
  ../../scripts/offline/export-aur-snapshot.mjs \
  --installation-admin-confirmed --output "${GP_PRIVATE_AUR_BUNDLE:?New absolute private output path required}"
```

The parent directory must already exist, be operator-owned and owner-only.
Existing output files are refused. Remote database hosts and transport
overrides are refused; direct loopback and local Unix-socket databases are
supported. First-use schema preparation is additive and needs the approved
database change procedure; it does not rewrite historical receipt evidence.

Capture uses a consistent repeatable-read snapshot and bounded complete-history
reads. Limits/timeouts are failures, never a successful first page. Retain the
bundle and its snapshot digest under independently controlled custody.
A digest printed by the same host or stored beside the bundle is not by itself
an independent anchor.

## 3. Verify the exact retained bundle

Using the approved owner-private verifier key file and separately retained pin:

```sh
node scripts/offline/verify-aur.mjs \
  --bundle "${GP_PRIVATE_AUR_BUNDLE:?Retained bundle required}" \
  --keys "${GP_PRIVATE_AUR_KEYS:?Approved private verifier key file required}" \
  --expected-snapshot "${GP_INDEPENDENT_AUR_PIN:?Independently retained snapshot digest required}"
```

The key file follows the portable verifier contract: `currentKey`,
`currentKeyId`, `legacyKeyId` and optional `retired` key-ID/key pairs. Its values
stay private. Do not improvise key copies or expose symmetric keys to customers.

Require complete verification for the pinned snapshot. An explicitly approved
`--scope authenticated-suffix` result applies only to that suffix; it must not
be relabeled whole-history authentication. The verifier preserves v1 bytes and
checks v2 serial/key/predecessor/history bindings. It rejects tampering,
reordering, missing boundaries, unknown keys and pinned-tail removal.

## 4. Customer alpha release decision

Before involving customers, retain and independently review:

- Source approval, required hosted checks, signed release/recovery evidence and
  all first-install critical-stack requirements.
- Real action/correlation/terminal receipts for each selected workflow.
  A declared audit event is not proof that a tool action actually happened.
- Current and historical signer qualification, unsigned-history dispositions,
  protected pins, and controlled tamper tests on copies.
- Customer/workspace isolation and wrong-owner denial for every exposed surface.
  The installation-wide administrator export is not a tenant API.
- Restart/reboot and isolated backup/restore continuity without key or counter
  resets. Source tests do not witness the installed machine.
- Real Pi/Nucleus source signatures and receiver-bound acknowledgement for
  relay-dependent workflows. Verified local proof may remain valid while a relay
  is honestly queued; queue state is not receiver acceptance.

Keep the release **NOT_READY** for any unverified required gate. Do not enable a
global gate that disables unrelated tools or fabricate customer test data to
make a readiness badge pass.
