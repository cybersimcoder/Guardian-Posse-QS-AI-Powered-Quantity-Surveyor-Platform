# Mac Hub LAN/runtime source — review only

This snapshot combines the preceding private Sovereign review source with
selected Mac startup, port, local-account, fleet and LAN changes. It is not the
entire current cloud workspace. Unrelated newer CRM, compliance and recruiting
changes have not been carried into shared files.

The complete source remains in the private repository. The accompanying
manifest hashes the isolated runtime source inputs and records the verification
limits. It does not include dependencies, generated build outputs, credentials,
local operational state, or a native release signature.

## Configuration already applied on the physical Mac

The operator confirmed automatic Hub/manual Electron next-login configuration.
That standalone policy transaction left the running GUI alive and did not
restart the Hub. This source snapshot additionally includes the managed GUI
lifecycle and LAN-discovery code; those have not yet been installed on the Mac.

## Historical snapshot boundary

This document records the earlier Mac/LAN review snapshot, not acceptance of
the current default branch. Its snapshot-specific manifest is intentionally
not regenerated for newer source: doing so would replace a historical
attestation. The typecheck results below apply only to that earlier snapshot.

For current source, obtain the immutable commit from an independently verified
GitHub default-branch/review record and check a fresh, clean checkout with:

```sh
bash scripts/offline/verify-mac-hub-source-pin.sh /absolute/path/to/fresh/checkout VERIFIED_COMMIT
```

Replace `VERIFIED_COMMIT` with that independently verified full commit ID.
Do not substitute an older snapshot's commit or infer native readiness from
source checks. This read-only check does not update the running Mac.

## Historical validation

Focused source regressions and Linux API/Guardian UI builds passed with isolated
workspace-package links and reused installed third-party dependencies.
Shared TypeScript references and Nucleus were built from the isolated source.
Guardian UI typecheck passed. The API typecheck failed in inherited recruiting
and installation-receipt modules; see the manifest for details.

**Installation is blocked.** Passing builds are not a passing full typecheck,
fresh frozen-lock dependency installation, signed/notarized Apple Silicon
release, or physical acceptance.

## Read-only review of the historical snapshot only

Use the independently supplied immutable commit, verified private clone URL,
and checksum for the source manifest. A fresh checkout must be outside protected
folders and must not replace an existing destination.

Only from the exact historical checkout containing its original manifest,
use an existing trusted Node executable:

```sh
node scripts/offline/verify-mac-hub-review-source.cjs
```

The verification command reads source bytes only. It does not install packages,
run migrations, rewrite `.env.offline`, change nginx or Ethernet, enroll nodes,
change keys, launch applications, stop services, or invoke an installer.
Its integrity result is explicitly not production readiness.

## Before any later cutover

- Preserve the working Hub, GUI and both startup recovery directories.
- Resolve the recorded typecheck failures and produce a separately reviewed pin.
- Verify actual native UI/API routes; a listener or HTTP redirect is insufficient.
- Confirm backup and recovery of the database and operational custody.
- Preserve independent Pi roles, enrolled credentials, Nucleus, models, relay,
  static Ethernet and Wi-Fi internet.
- Resolve the appropriate native release signature and signing/notarization gates.
- Authorize a maintenance window separately; stage-only approval is not cutover
  approval. Do not run the generic installer against the working runtime.
- Qualify sign-in startup, manual GUI attachment/quit, LAN discovery and signed
  fleet/evidence continuity on the target hardware.