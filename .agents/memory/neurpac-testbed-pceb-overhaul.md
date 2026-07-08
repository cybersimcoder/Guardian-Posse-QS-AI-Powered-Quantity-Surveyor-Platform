---
name: NeurPac testbed PCEB overhaul
description: Adding a new PCM invention + "What to Expect" onboarding modal pattern across both NeurPac demo pages (NeurPacTelemetry.tsx, NeurPacC2Demo.tsx) in atombeam-grid.
---

## Compliance-mapping inventions are a repeatable gap
"Map existing patented PCM primitives onto a compliance framework (SOC 2 / CMMC / NIST)" is a distinct, low-effort patentable angle separate from the underlying PCM math — it wraps live `classifyClaim`/evidence-chain output, not new crypto. Look here first when asked for "another compliance-adjacent innovation."

## "What to Expect" modal pattern
Both NeurPac demo pages now share one modal shape: shadcn `Dialog` triggered by a `HelpCircle` "What to Expect" button next to Start/Stop, `DialogDescription asChild` wrapping a `<div>` (not raw text) so multi-paragraph/list content renders correctly. When adding a third demo surface, copy this pattern rather than inventing a new one — keeps onboarding tone consistent.

## Cross-artifact-internal anchor links
Same-artifact hash links (e.g. `NeurPacTelemetry.tsx` → `Home.tsx#ip-portfolio`, same artifact) must use wouter's `Link`, not a plain `<a>` — a plain `<a href="/#...">` escapes the artifact's base-path prefix in the proxied preview and takes the user to the wrong origin path. Plain `<a>` is only correct for genuinely different *artifacts* (see cross-artifact-linking.md).
