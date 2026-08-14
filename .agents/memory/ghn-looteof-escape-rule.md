---
name: GHN LOOTEOF heredoc escape rule
description: Why \\\$ triple-escape is required for runtime bash vars inside TS template literal heredocs, and why <<'QUOTED' heredocs cannot be used there.
---

## The Rule

Any bash heredoc content embedded inside a **TypeScript template literal** that needs **runtime variable expansion** in the generated script MUST:
1. Use an **unquoted** heredoc delimiter (e.g. `<<LOOTEOF`, NOT `<<'LOOTEOF'`)
2. Prefix every `$VAR` with `\\\$` (three backslash + dollar) in the TypeScript source

## Why

The chain of transformations is:

| Layer | Input | Output |
|---|---|---|
| TypeScript template literal | `\\\$VAR` | `\$VAR` (TS: `\\`→`\`, `\$`→`$`) |
| Bash unquoted heredoc | `\$VAR` | `$VAR` written to file (`\$` → literal `$`) |
| Generated bash script at runtime | `$VAR` | value of VAR expanded ✓ |

For braced vars `${VAR}`:
- TS source: `\\\${VAR}` → bash script: `\${VAR}` → heredoc writes: `${VAR}` → runtime expands ✓
- TypeScript does NOT parse `\\\${VAR}` as a template expression because `\$` prevents `${` from being recognized as a template start

## Why <<'QUOTED'> heredocs CANNOT be used here

With `<<'LOOTEOF'` (quoted heredoc):
- Bash does NOT expand anything — writes content verbatim
- So `\${VAR}` in TS → bash script has `\${VAR}` → quoted heredoc writes `\${VAR}` literally to file
- At runtime in generated file: `\$` escapes the dollar → `${VAR}` is NOT expanded ✗

And bare `$VAR` in TS template literal (without `\\\$`):
- TypeScript does NOT interpolate `$VAR` (only `${...}` with braces triggers interpolation)
- BUT with quoted heredoc: bash writes `$VAR` as literal to file → runtime expands ✓
- However, any `${VAR}` (with braces) in TS source IS parsed as a TS template expression → compile errors ✗

## Consequence

Attempting to "clean up" `\\\$` by switching to `<<'LOOTEOF'` BREAKS the typecheck (bare `${VAR}` becomes a TS template expression). This was confirmed by breaking the build and reverting.

**The `\\\$` pattern in GHN/Pi2 scripts is intentional and must be preserved.**

## What IS safe to quote

`<<'SERVICE'` for systemd unit files and similar blocks that contain NO `$VAR` references at all. Purely static content — no shell variables anywhere in the content — is safe to use a quoted delimiter.
