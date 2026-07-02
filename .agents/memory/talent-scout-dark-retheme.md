---
name: Talent Scout Guardian Posse re-theme
description: How kojie-talent-scout's standalone muted-teal/gold dark theme was converted to brand-tokens (Neon Cyan/Amber Gold), and the dual-purpose brand+semantic token decision.
---

Talent Scout was already dark-themed but used a standalone palette (teal #2e9d83, gold #d4a843) defined locally in `src/index.css` and `src/lib/jobsShared.ts`, not the shared `@workspace/brand-tokens` system. Re-themed to Guardian Posse neon (Neon Cyan #00E5FF primary, Amber Gold #F2A900 secondary, Deep Shadow Blue #06182b background) while keeping the app's own fonts and radius.

**Key decision — dual-purpose tokens kept unified, not split.** Unlike Legal AI (brand identity and semantic status were cleanly separate systems there), in Talent Scout the *same* teal/gold constants in `jobsShared.ts` are explicitly used for both brand chrome (logo, CTAs, headers) AND semantic status (Jobs.tsx status dots, Calls.tsx sentiment, Pipeline.tsx "Hired" stage) — the code comments say "keep all four aligned." Converted the shared token globally rather than forking a separate semantic color, since that's more faithful to a "full re-theme, same tone" instruction than a partial split would be. True independent semantics (destructive red, warning amber-yellow) were left untouched.

**Why:** avoids introducing a second undocumented brand-adjacent color system; matches original code's own stated intent to keep chrome and status visually aligned.

**How to apply:** when re-theming an app whose accent color already does double duty as both brand and status, check for comments/naming that reveal intentional coupling before deciding to split it — splitting only when the semantic meaning is truly independent of brand (e.g., destructive/error red, generic warning amber that isn't the brand's own gold).

Also found and fixed light-theme leftover Tailwind classes (`bg-emerald-100 text-emerald-800`, `bg-slate-100 text-slate-700`, `bg-rose-100 text-rose-800`) in `Inbox.tsx` and `ScoutDetail.tsx` — these were unreadable/washed-out against the new dark background and were swapped for translucent dark-mode-safe variants (`bg-emerald-500/15 text-emerald-300`, etc.) while preserving the semantic meaning (valid/unknown/invalid, matched/missing skill tags).
