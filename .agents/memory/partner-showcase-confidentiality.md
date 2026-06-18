---
name: Partner/customer showcase — confidential-source boundary
description: How to build a partner/capability showcase from an uploaded confidential doc without leaking it.
---

When asked to build a public partner/customer showcase "from a whitepaper/package
the user uploaded," first check the document's classification. Investor packages,
seed decks, and "Business Confidential — For Recipient X only" PDFs routinely
contain things that MUST NOT go on a public page: investor names, raise amounts,
ownership %, labor rates, named third-party customers, and unreleased product names.

**Rule:** never reproduce confidential specifics. Instead, ground public capability
copy in an already-vetted, de-identified source. For the Ark-Tos × Guardian Posse
showcase, that source is the resume-grounded `chrisGrauel` entry in
`artifacts/atombeam-grid/src/data/team.ts` (`basis: "resume"`), which already states
"client names withheld by request" and carries the de-identified version of the same
proof points (e.g. "replacing a competitor at roughly a quarter of its cost" rather
than the confidential dollar figures).

**Why:** publishing the confidential PDF's contents would breach the document's own
confidentiality terms and the project's STRICT-HONESTY posture, and could expose the
user. The vetted team-matrix entry is the safe, honest equivalent.

**Notes:**
- `attached_assets/` is at repo root, NOT inside an artifact's published dir, so
  uploaded PDFs there are not served to the web — but never copy them into a
  `public/` or import them into a page.
- Frame the relationship honestly ("featured partner," capabilities grounded in a
  verifiable record) — do not invent a formal JV scope or joint deliverables.
