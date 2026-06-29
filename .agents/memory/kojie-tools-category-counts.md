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
reconcile both — don't eyeball it. Total unique slugs across all referenced
categories must stay equal to the hardcoded count used in marketing copy across
~10 files (kojie-tools App.tsx comment, About.tsx, ConstructionManagement.tsx,
lib/i18n.ts en+es, components/GlobalSearch.tsx, DownloadGate.tsx, public/
llms.txt, public/llms-full.txt; api-server emailService.ts, routes/reg-assist.ts)
— update all in lockstep. As of 2026-06-29 the live `TOOL_COUNT` is **267**
(was 263 before the Uranium Conversion & Fuel Cycle section added 4 tools).

**Gotcha — grep overcounts:** a naive `rg 'slug:"…"' Home.tsx | sort -u` counts
MORE than the live `TOOL_COUNT` because the live count = `new Set(CATEGORY_META
.flatMap(c=>c.tools.map(t=>t.slug))).size`, and some slugs are defined in
`*_TOOLS` arrays (or have routes) but are NOT referenced by any CATEGORY_META
entry. As of 2026-06-29 there are 3 such orphans (`nrc-fss-report-rai-prevention`,
`minimum-detectable-concentration-nuclear`, `marssim-survey-unit-classification`)
→ raw grep says 270, real union is 267. Resolve only the arrays actually spread
into CATEGORY_META `tools:` to get the true number. Also beware the `1263`
MgF₂ melting point literal in Uf4MetallothermicReduction.tsx — a `sed s/263/267/`
false-positive; exclude that file.
