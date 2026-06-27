---
name: robots.txt named-group override
description: Per-spec, a named user-agent group fully overrides the wildcard * group, so disallows must be repeated inside every named bot group.
---

# robots.txt named-group override

When a crawler matches a **named** `User-agent` group, it uses ONLY that group and
ignores the `User-agent: *` group entirely. There is no rule inheritance/merging.

**Why:** The kojie.works artifacts list 9 named bots (Googlebot, Bingbot,
OAI-SearchBot, ChatGPT-User, PerplexityBot, ClaudeBot, Applebot, Google-Extended,
GoogleOther). If `Disallow:` lines live only under `*`, a named bot like Googlebot
would crawl the private routes anyway.

**How to apply:** Any private/auth path must have its `Disallow:` repeated inside
EVERY named-bot group, not just under `*`. Current scoped disallows:
- guardian-qs: `/project/`, `/projects/`
- talent-scout (kojie-talent-scout): `/app/`
- verified-legal-ai: `/demo`, `/corpus`, `/replay`, `/sign-in`, `/sign-up`
The other three artifacts (autospec, kojie-tools, atombeam-grid) are fully public.
Also: building these Vite artifacts from CLI requires `PORT` and `BASE_PATH` env
vars set (scaffold throws otherwise); use plain `vite build` (no `tsc -b`).
