---
name: QS Hub tool-menu ownership
description: Product scope behind the Cybersecurity and Laser & Photonics navigation move.
---

Cybersecurity and Laser & Photonics belong in Guardian QS Hub navigation, not Kojie-Tools' category menus.

**Why:** The user explicitly requested these as Hub-level domains while retaining the remaining Kojie engineering tools. The request moved navigation ownership, not calculator implementations or access authority.

**How to apply:** Keep their desktop and mobile entries consistent. Preserve existing destination routes and explicit overrides when reorganizing menus; do not assume every newer tool has a generated Hub calculator mirror.

The requested move also covers active Pi 1 and Pi 2 links across the codebases, not just the category tabs.

**Why:** The user explicitly followed up that links which pointed into Kojie-Tools must have the correct pointers after the move.

**How to apply:** Audit launch links and their generators across products. Verify that replacement Hub routes actually exist and preserve authorization; retain compatibility for old bookmarks and never rewrite immutable historical evidence as part of link cleanup.

The user clarified that the remaining unwanted entries are top navigation tabs, not the Regulations Library's subject filters.

**Why:** A separate Cybersecurity filter exists inside the Regulations Library and could otherwise be mistaken for a failed top-navigation move.

**How to apply:** Correct the actual served top navigation while leaving reference-library filters and documents unchanged.

Navigation across the Hub and Kojie Tools uses the same Inter UI typeface,
paired with the approved Cormorant Garamond heading face. Do not introduce
additional decorative menu fonts; monospaced technical data is a separate use,
not a menu style.

**Why:** The operator explicitly rejected the mismatched fonts between these
menus and requested a deliberate pairing consistent with the landing heading.

**How to apply:** Cover desktop, mobile, portaled dropdowns and standalone
calculator menus. Keep readability and actual route behavior unchanged.

Keep **Governance & Compression** and **Mac Hub Readiness & Telemetry** out of
the Edge Control Center dropdown, while retaining their underlying pages.
Provide a direct **Edge Control Center** entry beside the QS landing's Pi/Hub
topology graphic.

**Why:** The operator explicitly requested a simpler dropdown and a direct
landing-page entry at the diagram.

**How to apply:** Preserve operational routes, data and authority checks; this
is a navigation change, not removal of governance, compression or readiness
functionality.
