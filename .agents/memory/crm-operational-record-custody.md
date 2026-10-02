---
name: CRM operational record custody
description: Preserve operational CRM records when simplifying navigation and repairing meeting or audit views.
---

Treat entered CRM data as durable operational records, not demo data. Removing navigation items does not authorize deleting their stored history.

**Why:** On 2026-10-01, the user said, “I will start using this soon so please keep persistance in mind with data entered into our crm.”

**How to apply:** Preserve existing records during repairs. Test save, update, reload, and audit-failure rollback against disposable storage rather than inserting fixtures into the real CRM. Failed reads must show an error, not an authoritative empty list. Do not imply that a local persistence check verifies production backups or recovery.