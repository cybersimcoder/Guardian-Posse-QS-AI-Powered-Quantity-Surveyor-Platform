---
name: Recruiting location whitelist matching
description: Honesty rules for the public careers board's location→region/vertical bucketing (cross-state false-positive trap).
---

The public careers board buckets each job into a curated region by substring-
matching the job's free-text `location` against per-region tokens; each region
carries a `vertical` (nuclear vs logistics) that drives section grouping and the
PARTNER vs first-party badge.

**Rule:** a job may only appear under a region it genuinely belongs to.
Mis-bucketing an out-of-state job (e.g. "Richmond, KY" or "Charleston, West
Virginia" under a VA nuclear heading) is a strict-honesty violation.

**Token traps that produced real false positives — avoid them when adding a region:**
- Short state-abbrev tokens (`", ar"`, `", va"`) plain-substring-match longer
  words (`", arizona"`, `", arapahoe"`). Mitigated by a letter-boundary matcher.
- Bare city tokens collide across states (Richmond KY/CA/VA, Fayetteville NC/AR,
  Conway SC/AR). **Do not add bare city tokens** — the state-qualified token
  already catches genuine in-region listings. Only add a bare token if the name
  is globally distinctive (e.g. "newport news", "dardanelle").
- A bare spelled-out state name collides with a multi-word state that contains
  it: `"virginia"` matches `"West Virginia"`. **Comma-qualify** it (`", virginia"`)
  so it only matches "City, Virginia", not the neighboring state.

**Why:** these are observable on the public board from free-text feeds; each was
caught by architect review, not by the happy path. The matcher + whitelist live
in a dependency-free module so the rules are unit-tested; its companion test is
the honesty regression guard — add adversarial cross-state cases there whenever
you add a region or token.

**Partner hosting:** a nullable company-name column lets the platform host a
partner's roles under the partner's real name (e.g. VirtuoCFO driver jobs) while
NULL falls back to the platform brand; requirements are carried verbatim from the
partner brief (no fabricated pay/certs/endorsements).
