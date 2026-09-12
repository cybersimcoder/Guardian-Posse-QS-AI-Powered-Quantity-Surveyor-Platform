---
name: Protected subrouter mounting
description: Prevent broad authentication middleware inside a child router from shadowing later public API routes.
---

Any child router that applies authentication with an unscoped `router.use(...)` must be mounted only inside the API's protected router. Do not mount it directly on the root API router before public endpoints.

**Why:** A root-mounted child router continues into its own unscoped authentication middleware when none of its named routes match. That middleware can return 401 for unrelated routes declared later, making valid public pages appear blank.

**How to apply:** When adding or moving a child router, inspect its middleware as well as its route paths. Keep separately exported public handlers on the root router, put the authenticated router behind the shared protected wall, and retain a route-order regression test for critical public endpoints.