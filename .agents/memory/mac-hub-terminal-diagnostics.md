---
name: Mac Hub terminal diagnostics
description: Copy-paste diagnostics must tolerate interactive zsh and preserve its special command-search variables.
---

Do not use `path` as a shell-loop variable in Mac terminal instructions.
Use a neutral name such as `probe_url`, omit standalone comment lines, and
use absolute system-command paths for recovery diagnostics.

**Why:** The operator's interactive zsh treats `path` as the array tied to
`PATH`; a health-check loop using it made subsequent `curl` lookups fail.
The same shell rejected pasted `#` comments as commands.

**How to apply:** Keep Mac diagnostic snippets compatible with interactive
zsh rather than assuming Bash. After accidental search-path mutation, use
`/usr/bin/curl` directly and recommend a fresh terminal tab for the normal
login environment, rather than overwriting a customized PATH.
