---
name: Talent Scout AppLayout remounts per route
description: Why framer-motion cross-page animations (layoutId sliding, AnimatePresence exit) don't work in kojie-talent-scout's after-login shell
---

In `artifacts/kojie-talent-scout`, every `/app/*` page renders its own
`<AppLayout>{content}</AppLayout>` (the layout is NOT a persistent shell mounted
once above the router). So on navigation the WHOLE AppLayout tree unmounts and a
fresh one mounts.

**Consequence for motion:**
- Mount/entrance animations (`initial` → `animate`) DO play on every navigation —
  use these for the per-page "movement" (e.g. content fade + slide-up keyed by
  `location`).
- `layoutId` shared-element transitions (e.g. a sliding active-nav pill) and
  `AnimatePresence` exit animations DO NOT animate across route changes, because
  the previous instance is already gone. The pill just appears at the new active
  item; it won't slide.

**How to apply:** for after-login motion, rely on mount entrance + per-interaction
hover/tap (whileHover). To get true cross-item sliding nav, AppLayout would have to
be hoisted to a single persistent instance above the wouter routes (larger
refactor) — don't assume `layoutId` alone will slide.
