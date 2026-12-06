---
name: Mac App Store client boundary
description: What the App Store Mac product may contain versus the direct-download Hub app.
---

The Mac App Store product is a sandboxed client only (separate app ID). It connects to a Hub the customer already runs, or the hosted service, after explicit user confirmation. It never installs or runs Hub services, embeds the repository, or self-updates. The direct-download signed DMG keeps the full Hub installer.

**Why:** Apple's sandbox forbids installing PostgreSQL/Ollama/launch agents; the owner chose a client-only App Store product while keeping the full installer outside the store.

**How to apply:** Keep App Store entitlements to sandbox, network client and user-selected files. Any new client file must pass the source gate. Apple enrollment, certificates, profiles, uploads, TestFlight and review are owner-only and stay labelled NOT DONE until evidence exists.

**White label (decided 2026-12-06):** the user wants the Hub-to-TestFlight path to move toward one codebase with white label. App Store clients share one code folder; each customer differs only by a brand file (names, bundle ID, hosted address, accent). Never fork client code per customer. White-label brands must be submitted from the customer's own Apple account (Guideline 4.2.6). The "official test" the user means is Apple TestFlight and App Review.

**How to apply:** Extend the guided release flow rather than adding separate per-customer steps; it may never mark an Apple step done.
