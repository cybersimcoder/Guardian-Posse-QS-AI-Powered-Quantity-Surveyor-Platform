---
name: Enterprise AI activity observability
description: Trust boundary for provider-neutral enterprise AI action logging and claims about external vendor behavior.
---

The platform's purpose is governance and compliance. Prioritize usable cloud models across Jacob and calculators, especially missing-model surfaces, with detailed inference execution tracking.

**Why:** The user explicitly emphasized that inference must be tracked “to every detail.”

**How to apply:** Capture observable authorization, model/configuration identity, provider identifiers, attempts, timing, usage, fingerprints and outcomes. Preserve the existing sensitive-content custody boundary below.

Enterprise AI governance records only actions observed through a controlled gateway/internal adapter or explicitly reported through signed vendor webhooks and audit exports. Closed-vendor internal reasoning, hidden retrieval, and undisclosed downstream tools remain not observable.

**Why:** A complete-looking timeline can overstate control when an external SaaS does not expose every internal action. Exact UTC timestamps and cryptographic commitments prove recorded events, not omitted vendor activity.

**How to apply:** Keep raw prompts, documents, and outputs outside the ledger; store bounded identifiers, typed references, hashes, byte counts, observability codes, policy/approval codes, and chained receipts. Derive tenant scope server-side, accept only pinned public signing keys, and include coverage/omission statements in every export.

Treat every actual execution attempt as a distinct run. A validated client operation UUID may correlate retries, but it must not suppress or merge executions that really occurred.

Coverage health separates all-time invocation/fault/integrity facts from selected-range event metrics. Preserve scope-required and not-observed as different states, and latch recorder faults until explicitly acknowledged.

## Project and file governance scope

The product goal is evidence-backed AI governance for any authorized project
or individual file, not only projects eligible for a pilot-specific CMMC
self-assessment.

**Why:** On 2026-11-03 the operator requested evidence collection scoped to
"any project or file created" as a step toward true AI governance.

**How to apply:** Keep generic project/file governance separate from optional
framework assessments. External folders, repositories and applications still
require explicit source enrollment and access authorization; this goal does
not authorize broad filesystem observation or imply visibility into prior
creation events or hidden vendor activity.

The operator selected **Guardian Posse projects and files first**, not external
folders or repositories.

**Why:** This was the explicit source-scope choice on 2026-11-03.

**How to apply:** Keep initial evidence collection within authorized GP
sources. Treat external-source enrollment and unattended creation/change
observation as separately scoped extensions, not implied consent.