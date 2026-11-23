# Hub and Grid readability verification basis

Reviewed 2026-11-22 (America/Chicago). This is an engineering acceptance
basis, not a legal opinion or a declaration of whole-product WCAG conformance.

## Authoritative guidance

- [W3C WCAG 2.2 Understanding 1.4.3: Contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html):
  normal text at least 4.5:1; qualifying large text at least 3:1. Thresholds
  must not be rounded up. Test actual foreground/background combinations.
- [W3C WCAG 2.2 Understanding 1.4.4: Resize Text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html):
  text enlarged to 200% without losing content or functionality.
- [W3C WCAG 2.2 Understanding 1.4.10: Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html):
  ordinary vertically scrolling content reflows at 320 CSS pixels without
  requiring two-dimensional scrolling. Data tables and other inherently
  two-dimensional content have bounded exceptions, not a whole-page exemption.

The 16px body-text minimum is the project's product requirement, not a WCAG
rule prescribing a universal minimum font size.

## Scope and responsibility

The implementation owner maintains the opt-in Hub/Grid visual baseline,
keyboard-visible focus and responsive content. Customer-specific white-label
themes retain their own identities and require separate review; shared defaults
must not silently overwrite tenant configuration.

The verification owner checks representative public routes at phone, tablet
and desktop sizes, narrow reflow and enlarged text. Authentication remains in
place. Component tests of a signed-in route do not establish visual acceptance
of the signed-in experience.

Any narrower automated test or screenshot evidence must be described as such:
palette contrast is not an exhaustive rendered-page audit; CSS enlargement or a
zoom-equivalent viewport is not a witnessed browser-toolbar zoom interaction.

## Evidence and safety boundaries

- Preserve the existing logo and Jacob/LSOA identity.
- Green/yellow brand decoration is not a verified operational status.
- A radiation trefoil used for nuclear subject identification is not a
  certification mark, DOE endorsement or an actual site hazard determination.
- MARSSIM/MARSAME software support is distinct from calibration, approved
  site criteria, analytical correctness and radiological release authority.
- Restyling must not alter authorization, transport behavior, evidence admission
  or the meaning of measured versus proposed capabilities.

## Observed checks — 2026-11-22 evening

- Public QS Hub and office-governance landing: no page-level horizontal
  overflow at 320, 768, 1280 and 640 CSS-pixel widths. Visible paragraph
  minimums were 16.15px and 16px respectively. No page errors appeared in
  those checks.
- Grid signed-out welcome: no horizontal overflow at those same widths;
  visible paragraphs measured 17px. The logo and sign-in boundary remained.
- 640 CSS pixels is the layout-equivalent viewport for a 1280px window at
  200% zoom. This was not a browser-toolbar zoom test. Signed-in Grid and
  KojieHub were not visually verified; authentication was not bypassed.
- Keyboard Tab produced a visible solid outline on the first focused control
  in QS Hub and Grid welcome. This is a focused check, not a full keyboard audit.
- Clicking the shared project-intake link reached `/dashboard?start=project`;
  session storage retained the start intent.
- Token-pair contrast tests passed for normal text and reject yellow-on-white.
  The QS public screenshot and Grid mobile welcome screenshot were inspected.
- Initial focused suites passed 48 QS tests and 13 Grid tests. After the final
  welcome/heading refinement, the affected baseline/contrast suites passed
  18 tests and the Grid welcome/auth/brand suites passed 10 tests. These runs
  overlap and must not be added into one unique-test total.
- Shared-library build and both application typechecks passed.
- The existing `evidenceBranding.test.ts` has three pre-existing stale-source
  assertion failures, observed by the implementation worker before and after
  this change. They were not weakened. This is not a claim of an all-green
  project-wide test suite.

Detailed public browser measurements are retained locally at
`generated-artifacts/branding-verification/browser-checks.json`.

## Completion-review correction

The Grid hero previously used a same-origin `/dashboard` link. It now uses
the shared intent-preserving destination in cloud mode and the existing
configured sibling-workspace bridge in local mode. Rendered-link tests cover
both modes, the initially disabled local destination, and configuration of a
separate QS host/port while preserving `?start=project`. The four affected Grid
navigation/branding suites passed all 25 tests; Grid typecheck passed.

Project-wide completion validation is separate from these focused results.
Its first attempt disconnected; a subsequent attempt found a locked PostgreSQL
fixture build, stale source SBOM, and stale Pi frontend builds. Source SBOM
regeneration restored the enclave-monitor check; production-build and API
validation recovery were still pending when this note was written. No failed
check or skipped hardware qualification is being represented as passed.

## Subsequent corrections and observations

- QS captures the recognized incoming project intent on its own origin before
  mounting the authentication flow. Regression tests model sign-in dropping the
  query and verify one-time dashboard consumption; unrelated paths/flags are
  rejected. A fresh signed-out browser arriving at `/dashboard?start=project`
  retained the intent on QS. No actual account sign-in was performed.
- Removed the shared icon control's unconditional display declaration.
  In the browser, the navigation toggle computed to `display:none` at 1440px
  and `display:block` at 390px on Grid's public installer page.
- The reported RTOS Execute overlay was reproduced: Vite requested the public
  verifier with `?import` and aborted it. Using an absolute same-origin module
  URL fixed that rewrite. A new browser execution displayed all three receipts
  verified against the run key, with zero page errors, failed verifier requests
  or Vite overlays. This proves per-run integrity only, not target qualification.
- The combined API/frontend validation command passed on the preceding
  completion attempt. The Grid suite passed 737 tests but hit the native-login
  lazy-load DOM timeout; its default one-second wait was extended to 15 seconds
  without changing the expected login UI or access control. Its isolated rerun
  passed. Final whole-request validation must still pass.

Portal-rendered modals, unrelated product pages, customer-configured palettes,
and inline legacy text sizes outside the opted-in baseline need separate
acceptance. No production publish was performed as part of this branding work.
