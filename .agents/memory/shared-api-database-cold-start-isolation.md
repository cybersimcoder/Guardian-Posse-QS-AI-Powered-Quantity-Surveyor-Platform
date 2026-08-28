---
name: Shared API database cold-start isolation
description: How shared production APIs should handle route-level table bootstrap failures during Autoscale cold starts.
---

Route modules that create tables during import must fail only their own routes when the database is temporarily unavailable. They must not terminate the shared API process after HTTP readiness.

**Why:** Multiple independently served products rely on one API artifact. A brief cold-start database connection failure caused module-level promises and one explicit process exit to take down every product even though their static bundles were healthy.

**How to apply:** Catch module-level bootstrap promises, return 503 from the affected router until its invariants are ready, and keep a production-launcher stability soak that proves health remains available after initial readiness. Process-level handling may suppress only recognized transient database connection codes; unknown rejections remain fatal.

Production-bundle validation must also run with selected external package symlinks hidden. A dependency being correctly declared is insufficient if the deployment footprint omits its pnpm workspace symlink; bundle critical pure-JavaScript packages directly and make post-build dependency installation fail the publish on error.