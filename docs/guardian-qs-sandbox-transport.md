# Guardian QS private sandbox transport

Private preview ingress can require a browser transport cookie before a request
reaches the application. In this sandbox, `credentials: "omit"` fails while the
same setup-status request with `credentials: "same-origin"` succeeds.

For an isolated sandbox only, build Guardian QS with:

```sh
VITE_GP_AUTH_MODE=local VITE_GP_SANDBOX_TRANSPORT=true \
  PORT=5180 BASE_PATH=/ pnpm --filter @workspace/guardian-qs build
```

This is a build-time setting; restart/rebuild an existing preview after changing
it. The flag alone is insufficient: the browser must use HTTPS on a
`.picard.replit.dev` sandbox host and the request must target that exact origin.
Production domains, loopback, LAN, file URLs, other origins and builds without
the explicit flag continue using `credentials: "omit"`. The transport never
uses `credentials: "include"`.

Route the frontend endpoint's `/api` path to the sandbox API port (8080).
Keep database data and session-signing configuration sandbox-only. Do not put
secrets in this flag, Vite variables, logs, or source control.

The cookie provides preview transport, not local Hub identity. Setup, login and
session restoration still use the existing API; new sessions must pass `/me`
verification before the UI accepts them. API bearer validation, role checks,
first-administrator rules and installation-local operator restrictions are
unchanged. This does not enable Clerk, create accounts, bypass sign-in, certify
native hardware, authorize a release, merge a PR, or deploy anything.
