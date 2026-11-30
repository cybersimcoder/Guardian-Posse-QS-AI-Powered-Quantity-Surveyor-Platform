# Jacob Talent Scout web workspace

## Scope and compatibility

This is the existing Talent Scout web application with the approved Jacob
branding and warm sage/teal workspace navigation. It is not a new native
application, a database migration, or a change of account identity.

The original operational pages remain inside the workspace. Their dark
surfaces and semantic colors are deliberately retained so this navigation
change does not make existing recruiting controls or status indicators
unreadable. The public home page keeps its existing recruiting content and
approved customer/partner artwork.

The navigation groups real routes, supports tool search, and preserves
admin-only navigation. Draft Reviews remains the single review/email-workflow
entry; the legacy Inbox redirect and the existing direct Sources route are
retained without adding duplicate sidebar entries. Server authorization is
unchanged and remains authoritative.

No candidate, resume, job, outreach, or staffing records are created or changed
by the guide. Existing history, recruiting logic, approval requirements, legal
publisher identity, canonical URLs, and internal package names are preserved.

## What the guide means

- The full getting-started guide appears above the original Morning Brief.
- Other workspace pages show a short, route-specific next-tool suggestion.
- Guidance is deterministic navigation help, not a live AI conversation.
- Checkboxes are manual operator notes. Visiting a route does not mark work
  complete, verify a recruiting action, or authorize outreach.
- Guide marks and collapse preferences stay in this browser, separated by the
  signed-in account. They are not synchronized server records or evidence.
- If browser storage cannot be saved, the guide explicitly reports that marks
  only last for the current visit.

## Count failures and data scope

The existing public `/api/recruiting/nav-stats` endpoint returns platform-wide
aggregate counts, not a recruiter's personal KPIs. The funnel now labels that
scope. Changing accounts cancels the prior request lifecycle; it does not turn
these global aggregates into owner-scoped data.

Only a successful, validated response can display a fresh zero. Loading,
unavailable, and last-known counts have distinct states. Failed refreshes label
retained readings as stale; authorization failures clear them. Retry, bounded
requests, and non-overlapping polling preserve recovery without fabricated
counts.

## Verification

Run from the repository root:

```sh
pnpm --filter @workspace/kojie-talent-scout run typecheck
pnpm --filter @workspace/kojie-talent-scout run test:ci --maxWorkers=2 --testTimeout=30000
PORT=22649 BASE_PATH=/talent-scout/ pnpm --filter @workspace/kojie-talent-scout run build
```

Component tests cover guide persistence and account separation, storage
failures, real navigation and role visibility, mobile-menu keyboard behavior,
invalid count responses, failed refreshes, and late responses after account
changes. Existing recruiting tests remain part of the full suite.

Public desktop and phone rendering was checked. The signed-in rendered
workspace was not visually verified; component tests use synthetic sessions.
Keep authentication in place for any later signed-in visual testing.
