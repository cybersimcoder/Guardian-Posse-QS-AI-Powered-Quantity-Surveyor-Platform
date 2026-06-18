---
name: Kojie.Works ↔ Guardian Posse brand-display boundary
description: What to change vs preserve when rebranding the LEAD/visible wordmark across artifacts.
---

When asked to make "Guardian Posse" the lead brand (vs "Kojie.Works"), change ONLY
the **visible brand wordmarks/lockups/mastheads** — the first thing a visitor sees:
site headers, hero badges, sidebar/app-shell logos, hero <h1> wordmarks, footer
brand-identity lines ("A X system"), and the "X × Energration [× AtomBeam]" partner
lockup. Use "Guardian Posse™" (™ = unregistered TM claim; never ® unless registered).

**Preserve (these are "logic/branding the user keeps"):**
- the `kojie.works` domain in URLs, canonical, SEO meta, and real links
- emails (`kojie@kojie.works`), env vars (`KOJIE_*`), localStorage keys (`kojie_*`),
  package names (`@workspace/kojie-*`), the founder's nickname ("Kojie" Collins)
- the Kojie *product* names: Kojie Tools, Kojie Talent Scout, Kojie AI / "Ask Kojie",
  Kojie Field Toolkit, "Kojie command center"
- legal-PDF factual entity statements ("Kojie is operated by Guardian Posse LLC")
- generated-PDF letterheads unless explicitly asked

**Why:** the user owns both marks but wants Guardian Posse seen first; domains/keys/
product names are infrastructure or distinct products and breaking them would change
links, SEO, or stored data.

**Gotcha — wordmarks are split across spans**, e.g.
`Kojie<span className="text-primary">.Works</span>` and
`<span>KOJIE</span><span>.WORKS</span>`. A plain `rg "Kojie\.Works"` MISSES these
(the atombeam-grid Header wordmark didn't appear in a literal search). After editing,
scan header/hero/footer/nav components/pages for `Kojie\.[Ww]orks|KOJIE\.WORKS`, and
screenshot the actual headers — don't trust a literal-string grep alone.
