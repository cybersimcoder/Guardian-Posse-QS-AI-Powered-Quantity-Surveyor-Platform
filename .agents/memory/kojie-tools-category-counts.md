---
name: kojie-tools category counts
description: kojie-tools CATEGORY_META desc "N tools" leads are hand-typed and silently drift from the *_TOOLS arrays
---

# kojie-tools category counts drift

Each entry in `CATEGORY_META` (artifacts/kojie-tools/src/pages/Home.tsx) has a
`desc` string that often **opens with a hand-typed count** ("48 free tools…",
"32 tools…", "51 tools spanning…") and, for some categories, an internal
breakdown that enumerates sub-groups ("Mechanical (11): …, Machine shop (13):
…"). The live `TOOL_COUNT` (and the per-category tool list rendered on the page)
is computed from the unioned `*_TOOLS` arrays (`NUCLEAR_TOOLS`,
`DATACENTER_TOOLS`, `MECH_TOOLS`, …, many defined in sibling data files with
`: ToolEntry[] =` type annotations). The prose counts are NOT derived from those
arrays, so when tools are added the prose silently goes stale (seen: nuclear
28→48, datacenter 24→32, mechanical 50→51 with an unlisted "limits & fits"
entry).

**Why:** strict-honesty brand posture — a category claiming "28 free tools"
while listing 48 is sloppy/inaccurate even though undercounting isn't an
overclaim. The enumerated breakdowns are meant to be exhaustive per sub-group,
so a count bump also needs the missing tool name added.

**How to apply:** when touching kojie-tools tool catalogs or these descs,
recompute each category's unique-slug count by resolving the `tools:` spread
refs back to the `*_TOOLS` arrays (a `slug:"…"` union over balanced `[...]`
blocks), compare against the leading number AND any "(N)" sub-group counts, and
reconcile both — don't eyeball it. Total unique slugs across all categories must
stay equal to the hardcoded "263" used in index.html meta and the i18n hero
subtext (those are static and must be updated in lockstep if the real count
ever changes).
