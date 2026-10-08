---
name: X-326 public sample boundary
description: Owner authorization and public-versus-live scope for the historical X-326 case.
---

The owner authorized making the generated X-326 report downloadable on the site
with a sample project. This authorization covers the report, forward-plan
document, supporting evidence package and the curated historical sample view.
It does not authorize publishing the original backup or private normalized
database dump.

**Why:** The user's request was to publish a demonstration from the analyzed
backup, not to convert historical records into a live operational project or
grant authority to source-derived forecasts.

**How to apply:** Keep the sample explicitly historical and read-only, separate
from live project portfolio metrics and tenant CRUD. Preserve the source's
actual-cost grain and missing-network limitations. New live imports, operational
actions or broader raw-data publication need separate scope and authority.

For the previous-project backup, the user's wording “.bak” refers to the Cobra
`.bkcp` format, not a requested SQL Server database restore.

**Why:** The user explicitly confirmed Cobra when asked to distinguish the
backup formats on 2026-10-08.

**How to apply:** Identify backup content rather than trusting an extension.
Support Cobra intake without expanding it into arbitrary database restoration.
Adding an importer does not authorize automatically copying the retained private
source into a live project or publishing it.
