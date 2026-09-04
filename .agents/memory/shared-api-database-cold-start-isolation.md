---
name: Shared API database cold-start isolation
description: How shared production APIs should handle route-level table bootstrap failures during Autoscale cold starts.
---

Route modules that create tables during import must fail only their own routes when the database is temporarily unavailable. They must not terminate the shared API process after HTTP readiness.

**Why:** Multiple independently served products rely on one API artifact. A brief cold-start database connection failure caused module-level promises and one explicit process exit to take down every product even though their static bundles were healthy.

**How to apply:** Catch module-level bootstrap promises, return 503 from the affected router until its invariants are ready, and keep a production-launcher stability soak that proves health remains available after initial readiness. Process-level handling may suppress only recognized transient database connection codes and the exact pg-pool message `timeout exceeded when trying to connect`; unknown messages and programming errors remain fatal.

Production validation must run from an isolated package tree, not the development workspace. A declared dependency is insufficient when publishing omits pnpm workspace symlinks; stage a self-contained production tree and launch from it before publishing.