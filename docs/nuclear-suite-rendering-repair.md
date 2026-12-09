# Nuclear Suite public-rendering boundary

## Reproduced failure and repair

The published `/kojie-tools/nuclear-suite` route rendered a blank body even
though its JavaScript and stylesheet loaded. The old component unconditionally
called `useUser` and `useNuclearBilling`; the calculator application deliberately
omits Clerk in its public/no-key and local-operator trees. A regression using a
missing-provider mock fails against the original component. Local browser
navigation also reproduced the real Clerk exception in the shared DownloadGate
when following the suite's DCGL Calculator link.

Keep the catalogue independent of hosted identity. Nuclear Suite mounts its
hosted account component only when the application has configured Clerk and
is not running the local-operator tree. DownloadGate uses an application-owned
context set only inside ClerkProvider. Without that context it renders using
inactive, signed-out nuclear entitlement: this does not grant exports, open
checkout, create an account, or connect a billing service. The explicit installed
offline mode keeps its existing separate behavior without calling hosted hooks.
Hosted Nuclear Suite redirects retain the calculator application's base path.

## Verification

Run the focused tests from `artifacts/kojie-tools`:

```sh
pnpm exec vitest run \
  src/pages/__tests__/NuclearSuite.smoke.test.tsx \
  src/components/DownloadGate.account.test.tsx \
  src/pages/__tests__/DcglCalculator.smoke.test.tsx
```

The focused cases cover public rendering, all catalogue links, hosted signed-out
and active/inactive views, unavailable-plan checkout controls, provider-free
nuclear export denial, and preservation of explicit installed-offline behavior.
They use synthetic account/billing data; they do not qualify a live provider,
payment, native installation, or production account.

Local real-browser acceptance followed landing → Nuclear Suite → DCGL Calculator
without entering values or using account/export/payment controls. The repaired
suite and calculator rendered without the missing-provider overlay. Mobile
document width fit the viewport. This is local source evidence, not proof that
the repair has been deployed.

## Separate white-label finding and follow-up opportunities

The published Products link `/sovereign-wl-composer/launch` returns 200 with
loaded first-party assets and a visible signed-out workspace-creation gate.
It is not a missing navigation target. The gate warns that its identity provider
may be unavailable or unconfigured. Guardian QS's working sign-in does not
establish the Composer's provider configuration or workspace backend readiness.
Do not silently share credentials, grant access, enable provisioning, or change
production configuration as part of this calculator repair.

A separate approved task should qualify the Composer identity and workspace
backend together before offering hosted workspace creation. The public gate
could also distinguish unconfigured identity from ordinary signed-out state
more clearly. Local browser acceptance found a separate stale document title
after Back from DCGL and a nested horizontally scrolling PCM status strip.
Neither is changed here: review those UX improvements independently rather than
expanding this rendering repair.
