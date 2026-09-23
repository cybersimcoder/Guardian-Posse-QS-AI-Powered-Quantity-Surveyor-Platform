---
name: GitHub baseline sync safety
description: How to avoid misreading Git divergence and overwriting a private remote from stale local tracking data.
---

When synchronizing this large workspace to GitHub, parse the two numbers from `git rev-list --left-right --count local...remote` separately; compact tool output can visually collapse a tab and turn `95	0` into a misleading `950`. The local remote-tracking ref may be stale, so a fast-forward claim requires checking the live remote tip before pushing. Never use force push to resolve uncertainty.

**Why:** A prior read mistook ahead-only history for divergence because the displayed counts had no visible separator. The private GitHub endpoint can also refuse anonymous smart-HTTP access even while the local tracking ref is available.

**How to apply:** Compare a verified live remote SHA against the local commit ancestry, then push only if it is a fast-forward. Use an authorized connection, not a raw credential pasted into commands or a guessed URL. Preserve the remote if authentication or live verification is unavailable.

The user confirmed the fast-forward GitHub sync followed by a normal Mac fetch/pull worked. Continue to prefer this non-destructive route for baseline updates.