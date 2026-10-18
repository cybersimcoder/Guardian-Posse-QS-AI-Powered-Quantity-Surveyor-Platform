---
name: Mac Hub repair probe boundary
description: Native UI repair observations and the limits of inferring outages from pooled post-build HTTP checks.
---

Use fresh loopback connections for web-binding checks separated by a blocking native build. Preserve exact served-page hash checks and fail-closed rollback; do not bypass them because the compiler succeeded.

**Why:** Two operator-provided Mac repair logs showed successful browser builds followed by generic `fetch failed` and rollback, while a separate Node check returned HTTP 200 from the expected listener. A subsequent fresh-connection repair reported successful application and served-page verification on the Mac. This supports retaining the fresh-connection approach, but does not prove connection reuse caused the earlier failures or establish signed-in navigation acceptance.

**How to apply:** Report the failing verification stage and sanitized network code. Do not repeatedly ask the operator to run an unchanged failing repair, restart a healthy service, or replace the selected runtime based on a generic fetch error. Fresh-connection source tests remain distinct from target-Mac repair acceptance.

The required user outcome is a working Command menu, administrative destinations, Pi installation access from Guardian QS's MARSSIM entry, and responsive in-page controls—not merely a banner or successful browser build.

**Why:** The operator reported these workflows still unavailable after the Mac reported successful UI repair application.

**How to apply:** Verify delivered navigation variants, native account authority, destination authentication and actual control responsiveness separately. A telemetry view is not an installation wizard; do not infer administrative or installation acceptance from its rendering. When all buttons are unresponsive, gather native browser event/hit-test evidence rather than assuming every failure is an account-role issue.
