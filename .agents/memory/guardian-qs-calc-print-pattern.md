---
name: Guardian-qs calculator print pattern
description: How "make X printable" requests were implemented for MARSSIM/MARSAME calculators; reuse for future calc panels.
---

When asked to make a calculator/report panel "printable" (e.g. for admins like jubal.collins@yahoo.com):

1. **Admin gating**: check `lib/admin-emails/src/index.ts` ADMIN_EMAILS first — if the person is already listed, no gating code is needed. Print buttons themselves are left visible to all users (these are planning-tool outputs, not restricted data); "printable to admins" just means admins can print, not that non-admins are blocked.

2. **Print mechanism**: use `artifacts/guardian-qs/src/lib/print-report.ts` → `openPrintReport(title, bodyHtml)`. It opens a new window, writes a self-contained styled HTML doc (no app CSS dependency), and calls `window.print()`. This mirrors the older ad-hoc pattern in `rwp.tsx`'s `handlePrint()` but is now a shared helper — reuse it instead of copy-pasting the window.open/document.write boilerplate.

3. **Per-panel handler**: for each calc panel, write a small `handlePrintX()` function that re-derives a plain-text/HTML summary from the same state/computed values already driving the on-screen UI (don't add a ref-based DOM clone — recompute from data so the print layout can be clean and independent of screen CSS). Place a small `<Printer>` icon `Button` next to that panel's header.

4. Provided helper CSS classes in the print template: `.grid`/`.stat`/`.label`/`.value` for stat cards, `.pass`/`.fail`/`.warn` for status coloring, plain `<table>` for data rows.

Applied to: MarsameEquipmentPlanner.tsx (inventory cart, core sample log + lab request summary) and marssim.tsx (Regulation Map matrix, inline Sign Test, Hot Zone log) — i.e. "all new and updated calculations" from a given session should get one `handlePrintX` + button each, not one giant combined report.
