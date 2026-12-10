# Guardian Posse: Google Search readiness

**Review date: 2026-11-26. Status: corrections prepared in this branch, not published.**
This is a bounded technical/content review, not certification of every Google standard,
proof of indexing, or a promise of ranking or rich results.

## Summary

The public site is reachable over HTTPS and Google can render its React content.
Confirmed defects were stale free-product/patent claims, conflicting source/rendered
canonicals, inappropriate structured data, a misleading social image, and private
route templates in the sitemap. These are corrected locally. Search Console evidence,
field performance, and a separately authorized publish/live recheck remain outstanding.

## Scope and domain decision

Deployment metadata returned a successful public autoscale deployment with
`https://kojieai.com` as its configured primary URL and additional URLs
`https://kojie.works`, `https://guardianposse.com`, `https://aigoverner.com`, and
`https://guardian-posse-quantity-surveyor-platform.replit.app`.

Existing operator direction identifies **guardianposse.com as the intended public
identity**, and the current rendered home page already uses it. The scoped home and
company-page SEO now follow that decision. No authentication configuration, hosting
primary-domain setting, legacy ingestion, integration, or domain redirect was changed.
In particular, the existing browser redirect from kojieai.com to kojie.works remains.
The deployment-primary and alias-policy mismatch is reported, not silently migrated.
Google ultimately chooses its own canonical; this review cannot confirm that choice.

## Confirmed before / corrected in branch

| Surface | Live observation | Branch correction |
|---|---|---|
| Description and social metadata | “263 free calculators,” “504 patents pending,” and older positioning | Truthful nuclear/engineering software description, without replacement counts, unverified statuses, or invented prices |
| No-JavaScript content | Stronger claims than the visible offering, including automatic compliance and hardware/no-latency assertions | Short human-readable fallback reflecting the current hero, deployment limits, paid offerings, and real company links |
| Structured data | Zero-price offers, unverified credentials/status/counts, hidden FAQ and a product-menu list presented as breadcrumbs | Retained bounded Organization and WebSite identity only; removed unsupported offer, FAQ, application and breadcrumb markup |
| Canonicals | Home source points to kojie.works; rendered home points to guardianposse.com. About also uses kojie.works; Products/Legal inherit generic metadata | Shared metadata for nine public company routes, dedicated built HTML documents, exact-path document selection before the SPA fallback, and consistent source/rendered canonical/title/description/social metadata |
| Sitemap | Actual XML, 26 locations, including 20 literal `:id` project templates, old `/guardian-qs` aliases and non-page entries | Nine canonical public company URLs, with no private/project, preview/sandbox, machine-reference, sitemap-self or fabricated last-modified entries |
| Robots | Legacy host and unreviewed sibling sitemaps; project exclusions miss prefixed variants | One wildcard group, root/prefixed project exclusions and preview/sandbox exclusions; advertise only the reviewed sitemap |
| Unknown route | Invented URL responds HTTP 200, then renders/redirects to sign-in | Real route table matched before the workspace authentication gate; unknown page renders a clear not-found heading, home link, and `noindex, follow`; canonical removed while error is mounted |
| Social image | HTTPS 200 JPEG, 1200×630, but claims “We Eliminate Hallucinations” and free calculators | Replaced with 1200×630 Guardian Posse project/evidence artwork matching the visible offering; reproducible SVG source retained |
| Image dimensions | Two home logos and two About logos lack explicit dimensions | Explicit dimensions added; existing responsive CSS preserved |

The static SPA fallback still returns HTTP 200 for unknown paths. The correction uses
Google's documented **JavaScript noindex error-page strategy**, not a claim that the
server now returns 404. The deployed Google soft-404 classification was **not** observed.
Do not replace the global SPA rewrite with a blanket 404: real nested project and
authentication routes depend on it.

## Evidence and passed checks

- Direct HTTPS GETs to guardianposse.com, kojieai.com, and kojie.works returned successful
  HTML with indexing permitted and no X-Robots-Tag restriction observed. Plain HTTP
  requests returned 301 redirects to the corresponding HTTPS hostname.
- Unauthenticated Chromium observations, approximately 06:01–06:03 UTC, verified all
  nine company destinations return HTTP 200 and render one H1 each:
  `/`, `/about`, `/products`, `/services`, `/trust`, `/audit-trail`, `/nucleus`,
  `/white-label`, `/legal`. All nine fit a 390px mobile viewport without horizontal
  overflow. The root includes 58 `a[href]` links; no unnamed root buttons were detected.
  This is not a complete WCAG or full-site broken-link audit.
- Preview observations verified all nine source/rendered canonicals agree with the
  corresponding guardianposse.com URL; titles/descriptions also match their shared
  metadata. Home navigation and company links remain crawlable anchors.
- Desktop (1440×1000) and mobile (390×844) preview screenshots inspected. One H1 and
  H2/H3 sections are present. The CMMC card precedes the H1 in mobile DOM/visual order,
  as in the existing layout; no redesign was performed.
- Image alternatives were present on all observed company-page images. The navigation
  logo has an intentional empty alternative beside its visible text. Root character
  images already have dimensions and lazy loading; below-fold lazy images may have
  zero natural dimensions until scrolled into view, which alone is not a broken image.
- The deployed social image response was HTTP 200, `image/jpeg`, 85,398 bytes,
  1200×630. The corrected local image was HTTP 200, `image/jpeg`, 90,925 bytes,
  1200×630. The old image remains live until publishing.
- Preview unknown-route checks rendered “404 Page Not Found,” retained the requested
  address, and applied noindex. `/dashboard` and `/projects/17/marssim` still led
  unauthenticated visitors to sign-in. No project content was accessed or auth bypassed.
- JSON-LD was parsed locally and restricted to Organization/WebSite. These are semantic
  identity signals, not a claim of SoftwareApplication, review, FAQ or pricing-rich-result
  eligibility. Google's Rich Results Test and URL Inspection must be run against the
  published revision; no Google validation result is claimed here.

## Performance: measured, but not field Core Web Vitals

One Chromium mobile-sized, **unthrottled** live navigation observed LCP/FCP **1.720 s**,
CLS **0.00189**, TTFB **267 ms**, and total observed long-task duration **584 ms**.
The same preview procedure observed LCP/FCP 3.548 s, CLS 0.00189 and TTFB 326 ms.
Preview uses a development server; these are **not comparable before/after scores**.
The 15-second post-load observation did not measure interaction-based INP.

A deliberately throttled attempt (4× CPU, 1.6 Mbps download, 150ms latency) did not
reach DOMContentLoaded within 60 seconds. This is a bounded lab timeout, not an
assigned field metric or evidence of a Google indexing failure. The production build
warns about a roughly **18.45 MB main JavaScript chunk (4.72 MB gzip)**. Separating
public marketing code from workspace tools is worthwhile performance work, but a
broad application loading refactor is outside these SEO corrections.

No CrUX/Search Console 75th-percentile field data was available. Good field thresholds
are LCP ≤2.5s, INP ≤200ms and CLS ≤0.1, evaluated at the 75th percentile, separately
for mobile and desktop. A single lab visit cannot establish a field pass.

## Automated checks and reproduction

- `pnpm --filter @workspace/guardian-qs run test:seo`: shell claims/JSON-LD, sitemap
  allowlist/exclusions/dates, generated public documents, source/rendered metadata,
  actual route-pattern recognition, and noindex cleanup.
- Hub smoke/simplified tests, TypeScript no-emit check, and production build.
- Read-only browser audit: `CHROMIUM_PATH=/path/to/chromium node scripts/search-readiness-audit.mjs https://guardianposse.com`.
  An explicit target is required. Output is kept under ignored `generated-artifacts/`;
  use a preview origin to test branch changes. Optional `SEO_THROTTLE=1` enables the
  documented throttled experiment. No credentials or signed-in browsing are used.
- Production output contains separate public company HTML documents. A production
  preview exposed clean paths incorrectly receiving the root fallback; exact-path
  rewrites and corresponding preview handling correct that selection without changing
  workspace or sign-in routes. Deployed hosting and legacy aliases still require a
  live recheck after publication. This is not native-release qualification.

## Remaining work / operator-only evidence

1. **After an independently authorized publish**, recheck live HTML, clean-route
   document selection, robots, sitemap, metadata and social-image cache refresh.
   Prepared source is not a production fix.
2. In verified Search Console properties, submit the canonical sitemap, inspect home,
   one company page and an invented URL, and review selected canonicals, indexing,
   crawl errors, manual actions and security issues. No property access was used here.
3. Obtain mobile/desktop field Core Web Vitals and run a repeatable production lab
   benchmark before prioritizing bundle splitting. Do not equate the current single
   lab observation with a field pass.
4. Separately decide whether deployment-primary and legacy alias destinations should
   change. Do not combine that decision with authentication or ownership migration.
   Sibling artifacts' independent metadata/sitemaps are not certified by this review.

## Official guidance consulted

- [JavaScript SEO: rendering, canonicals, meaningful status codes and SPA noindex errors](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)
- [Canonical URL signals](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)
- [Sitemap URLs and verifiable lastmod values](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
- [Structured data: visibility, truthfulness and eligibility](https://developers.google.com/search/docs/appearance/structured-data/sd-policies)
- [Software application rich-result requirements](https://developers.google.com/search/docs/appearance/structured-data/software-app)
- [Core Web Vitals and Search](https://developers.google.com/search/docs/appearance/core-web-vitals)
- [Field Web Vitals measurement](https://web.dev/articles/vitals-field-measurement-best-practices)

Robots rules control crawling, not authorization or guaranteed removal from search.
Google can render JavaScript; an initially empty React root does not make the site
invisible. Eligibility, observed behavior, measured performance and Google-selected
indexing/ranking are separate findings throughout this report.
