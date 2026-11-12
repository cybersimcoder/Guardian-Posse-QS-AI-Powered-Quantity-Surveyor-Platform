---
name: Protected subrouter mounting
description: Prevent unscoped child-router middleware from shadowing later, unrelated API routes.
---

Any child router that applies authentication with an unscoped `router.use(...)` must be mounted only inside the API's protected router. Do not mount it directly on the root API router before public endpoints.

**Why:** A root-mounted child router continues into its own unscoped authentication middleware when none of its named routes match. That middleware can return 401 for unrelated routes declared later, making valid public pages appear blank.

**How to apply:** When adding or moving a child router, inspect its middleware as well as its route paths. Keep separately exported public handlers on the root router, put the authenticated router behind the shared protected wall, and retain a route-order regression test for critical public endpoints.

The same boundary applies to fail-closed setup/readiness guards, not only authentication. A child router mounted at the API root must scope its own guard to its own path prefix.

**Why:** If one product's table bootstrap fails, an unscoped middleware gate in that product's root-mounted router can return 503 for every later product, even though the API health route is green.

**How to apply:** Exercise a later unrelated route while deliberately failing the child router's bootstrap. Its own routes may return 503; the unrelated route must still reach its handler.

Route-order checks must distinguish exact-path routers from routers with
catch-all middleware; "first mounted router" is not the security boundary.

**Why:** Independent public-route assertions can demand contradictory orders
even though neither exact-path router can intercept the other. Reordering to
satisfy one assertion can then break another without changing runtime safety.

**How to apply:** Allow only explicitly reviewed exact-path routers before a
public catalog, verify they contain no unscoped middleware, and keep every
unrelated catch-all guard after the public routes.