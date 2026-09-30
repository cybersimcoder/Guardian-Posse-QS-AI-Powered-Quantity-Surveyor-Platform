---
name: GHN script embedding pitfall
description: Lessons from embedding the FAM-GHN dashboard-server.js inside a TypeScript template literal; applies to any bash heredoc with embedded JS or bash parameter expansions.
---

## The rule
When bash installer scripts are embedded inside TypeScript template literals (`domainScript = \`...\``), two categories of content break the outer TS template literal:

1. **Backtick template literals in embedded JavaScript** (e.g. `const STYLE = \`...\``) — the backtick immediately closes the outer TS template literal; esbuild reports "Expected '}' but found '-'" or similar at the first CSS selector.
2. **Unescaped `${...}` in bash heredoc content** — TypeScript tries to parse these as template expressions; `${NODE_ID:-GHN-node}` produces "Expected '}' but found ':'" because `:-` is not valid TS.

## How to apply
- **Embedded JS dashboard code**: use array-join strings (`const STYLE = [...].join("\n")`) and `+` concatenation for HTML generation instead of backtick template literals.
- **Bash parameter expansions in heredocs**: escape as `\${VAR:-default}` in the TypeScript source. Single-quoted heredocs (`<<'EOF'`) prevent bash expansion but TypeScript still processes `${...}`.
- **Detection**: esbuild succeeds (it's tolerant) but `tsc --noEmit` reports thousands of cascade errors all starting at the same line — the line where the first unescaped backtick or `${` appears.
- **Fix tool**: use Python to do the replacement, not the Edit tool, because the surrounding bash script lines contain Unicode box-drawing characters that prevent verbatim matching.

For the separate runtime-variable case, see [unquoted heredoc triple-escaping](ghn-looteof-escape-rule.md); quoting that heredoc prevents the generated script from expanding its variables.

**Why:** This was triggered when the FAM-GHN zero-npm `dashboard-server.js` used JavaScript template literals for CSS and HTML generation inside the TS template literal for `domainScript`. The Fix required two Python replacement passes: one for the `STYLE` + `html()` functions (convert to string concatenation), one for the `ghn-agent.sh` heredoc (add `\` before all `${`).
