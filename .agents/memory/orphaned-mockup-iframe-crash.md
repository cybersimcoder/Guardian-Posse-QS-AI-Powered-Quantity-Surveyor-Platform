---
name: Orphaned mockup iframe crashes preview
description: Dead /__mockup/preview/... canvas iframes crash the WebKit preview renderer and masquerade as "app reloads and kicks me to the root login"
---

# Orphaned mockup-sandbox iframes crash the whole preview

A canvas iframe whose URL is `/__mockup/preview/{folder}/{Component}` is served by the
`mockup-sandbox` artifact's vite dev server. If that artifact no longer exists (no
`artifacts/mockup-sandbox/` dir, no workflow) — e.g. it was removed/cleaned up after a
brand/design-exploration session but the iframe shapes were left on the board — the
iframe can never load, error-loops, and the browser eventually shows the WebKit page
crash dialog: **"A problem repeatedly occurred with <url>"**. That crash takes down the
entire preview tab, not just the one frame.

**Why it masquerades as a cross-artifact auth bug:** when the crashed preview tab
auto-reloads, it lands on the default/root artifact view. Guardian QS / Kojie.works owns
the root path `/`, which renders its login. So the user reports "the Talent Scout preview
keeps refreshing and dumps me on the Guardian QS login and kicks me out" — but no app
code is doing any redirect. The real culprit is the dead canvas iframe crashing the
renderer; the root-login landing is just where the tab reopens.

**How to diagnose:** the crash dialog shows the exact failing URL — if it contains
`/__mockup/preview/...`, look at the canvas, not the app code. `getCanvasState()` and grep
the shape `url`s for `__mockup`. Cross-check that `artifacts/mockup-sandbox/` and its
workflow actually exist.

**How to fix:** delete the orphaned iframe shapes via `applyCanvasActions` (`type:
"delete"`). Keep the real `artifact:v3:...` frames. The original mockup component files are
usually gone too, so the iframes cannot be revived without recreating the mockup sandbox +
components from scratch — confirm with the user before rebuilding rather than assuming.
