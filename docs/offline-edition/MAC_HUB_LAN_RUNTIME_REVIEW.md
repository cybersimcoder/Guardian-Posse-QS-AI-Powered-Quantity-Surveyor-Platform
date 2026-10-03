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

## Validation

Focused source regressions and Linux API/Guardian UI builds passed with isolated
workspace-package links and reused installed third-party dependencies.
Shared TypeScript references and Nucleus were built from the isolated source.
Guardian UI typecheck passed. A subsequent isolated correction cleared all
27 inherited API diagnostics in three recruiting/installation-receipt files.
The API typecheck and build now pass; 17 recruiting evidence regressions and
4 full-app authentication regressions passed.

The installation-receipt regression suite remains **blocked before collection**:
it requires manifest-declared compiled release assets absent from this source-only
snapshot. Its canonical-root/package integrity checks were not bypassed.

**Installation is blocked.** Passing builds and typechecks are not a passing
fresh frozen-lock dependency installation, signed/notarized Apple Silicon
release, or physical acceptance. See the manifest for the additional test limit.

## Read-only review

Use the independently supplied immutable commit, verified private clone URL,
and checksum for the source manifest. A fresh checkout must be outside protected
folders and must not replace an existing destination.

From that fresh checkout, use an existing trusted Node executable:

```sh
node scripts/offline/verify-mac-hub-review-source.cjs
```

The verification command reads source bytes only. It does not install packages,
run migrations, rewrite `.env.offline`, change nginx or Ethernet, enroll nodes,
change keys, launch applications, stop services, or invoke an installer.
Its integrity result is explicitly not production readiness.

## Before any later cutover

- Preserve the working Hub, GUI and both startup recovery directories.
- Clear the packaged installation-receipt regression gate using exact qualified
  release assets, not a substituted workspace or forged manifest.
- Verify actual native UI/API routes; a listener or HTTP redirect is insufficient.
- Confirm backup and recovery of the database and operational custody.
- Preserve independent Pi roles, enrolled credentials, Nucleus, models, relay,
  static Ethernet and Wi-Fi internet.
- Resolve the appropriate native release signature and signing/notarization gates.
- Authorize a maintenance window separately; stage-only approval is not cutover
  approval. Do not run the generic installer against the working runtime.
- Qualify sign-in startup, manual GUI attachment/quit, LAN discovery and signed
  fleet/evidence continuity on the target hardware.