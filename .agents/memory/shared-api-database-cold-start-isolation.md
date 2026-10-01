---
name: Shared API database cold-start isolation
description: How shared production APIs should handle route-level table bootstrap failures during Autoscale cold starts.
---

Route modules that create tables during import must fail only their own routes when the database is temporarily unavailable. They must not terminate the shared API process after HTTP readiness.

**Why:** Multiple independently served products rely on one API artifact. A brief cold-start database connection failure caused module-level promises and one explicit process exit to take down every product even though their static bundles were healthy.

**How to apply:** Catch module-level bootstrap promises, return 503 from the affected router until its invariants are ready, and keep a production-launcher stability soak that proves health remains available after initial readiness. Process-level handling may suppress only recognized transient database connection codes and explicitly recognized pg-pool timeout messages; unknown messages and programming errors remain fatal. Database wrappers can hide a recognized transport failure in their cause rather than their outer code. Inspect only recognized database wrappers, never generic application-error causes, and never put wrapped SQL text in classification details.

Production validation must run from an isolated package tree, not the development workspace. A declared dependency is insufficient when publishing omits pnpm workspace symlinks; stage a self-contained production tree and launch from it before publishing.

Database-wrapper tests must instantiate the installed library's real error
class, not an ordinary Error with a fabricated name.

**Why:** Drizzle's query error leaves `Error.name` as `"Error"` and has no entity
brand. A name-based fake passed regression tests while the actual wrapped
timeout remained unrecognized; constructor names are also unsafe under
production minification.

**How to apply:** Use actual class identity through the lightweight errors
leaf, avoiding the ORM root in the listen-first bootstrap. Keep ordinary
application causes and forged name-only wrappers fatal.