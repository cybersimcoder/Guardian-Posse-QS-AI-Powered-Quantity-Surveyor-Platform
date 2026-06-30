# Non-Provisional Utility Application Packet — #25 Offline-First Outdoor Regulation-Intelligence System

> Source disclosure: `inventions/25-offline-first-regulation-intelligence.md`. Honesty rules per
> `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Scope note.** Progressive Web App service workers, the standard network-first / cache-first
> caching strategies, IndexedDB / localStorage, and map-tile pre-caching are prior art and are not
> claimed. The "on-device reasoning" layer answers from cached rules and previously-cached
> predictions; it does not perform new server-grade model inference offline.
>
> **Filing-vehicle note.** Per the originating disclosure, #23–#26 may be filed as four provisionals
> or consolidated as one platform specification. This packet stands alone; counsel may consolidate.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted (descriptions provided; generated line art in `25-offline-first-regulation-intelligence-drawings.pdf`)
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small — see filing-kit/micro-entity-and-fees.md)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated
- [ ] **§102(b) note:** confirm first public-disclosure date of the platform and file within
      12 months; foreign filings may already be barred by prior public disclosure.

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED METHOD AND SYSTEM FOR OFFLINE-FIRST OUTDOOR REGULATION INTELLIGENCE THAT PROACTIVELY PRE-CACHES PER-AREA REGULATION PACKAGES AS HIGH-PRIORITY CACHE CONTENT BUNDLED WITH PER-TRAIL MULTI-PROVIDER TILE PACKAGES, CACHES PRIOR-SESSION AI PREDICTIONS, AND ANSWERS NATURAL-LANGUAGE COMPLIANCE QUERIES FROM CACHED REGULATORY CONTEXT WITHOUT CONNECTIVITY

### Cross-Reference to Related Applications
Not applicable. *(If a provisional is filed first, replace with the § 119(e) benefit claim. May
cross-reference related platform applications #23–#24, #26.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to mobile software for outdoor recreation, and more
particularly to a Progressive Web Application architecture that pre-caches a complete,
offline-accessible outdoor regulation-intelligence package — not merely map tiles.

**The problem.** Recreationists most need accurate regulatory and safety information exactly where
they are farthest from cellular coverage. Existing outdoor apps fail to a blank screen or, at best,
to cached map tiles; they cannot deliver intelligent regulation guidance offline.

### Brief Summary of the Invention

A service worker manages three cache layers: a static cache (application shell), a data cache (trail
data, management-area boundary polygons, regulation-data packages), and a per-trail package cache
(downloadable packages identified in a stable form that bundle multi-zoom map tiles across multiple
tile-provider types). API calls use a network-first strategy, but **regulation data is treated as
high-priority cache content and is proactively pre-fetched** ahead of need. A client-side hook
maintains a cached-data structure in both localStorage and IndexedDB containing trail regulation and
boundary data, **cached AI-prediction results from prior online sessions**, and pre-defined
voice-command patterns. When connectivity is unavailable, the system serves the cached regulatory
context to an on-device reasoning layer so a user can ask a natural question and receive an answer
derived from cached management-area rules, permits, and seasonal data with no network call. The
technical effect is that compliance-aware decisions survive a trip into a connectivity-degraded
environment.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — Tiered cache architecture: a service worker managing a static cache, a data cache, and a
  per-trail package cache of multi-zoom, multi-provider tiles.
- FIG. 2 — Network-first with regulation fallback and proactive regulation pre-fetch (regulation as
  high-priority cache content fetched ahead of a cache miss).
- FIG. 3 — Offline intelligence hook: cached-data structure mirrored in localStorage and IndexedDB
  (regulation/boundary data, prior-session AI predictions, voice-command patterns).
- FIG. 4 — Offline regulation-reasoning flow: an offline natural-language query resolved from cached
  regulatory context with no network call.

### Detailed Description of the Invention

*Tiered cache architecture.* A service worker manages a static cache (UI/navigation shell), a data
cache (trail data, management-area boundary polygons, regulation-data packages from API endpoints),
and a per-trail package cache. Each per-trail package is identified in a stable form and bundles map
tiles at multiple zoom levels — computed for that trail's bounds — across multiple tile-provider
types (street, satellite, terrain).

*Network-first with regulation fallback and proactive pre-fetch.* API calls attempt a live fetch,
clone successful responses into the data cache, and serve the cached copy on failure. Regulation
data is **prioritized**: rather than waiting for a cache miss, the system proactively pre-fetches
regulation packages so guidance is available offline.

*Offline intelligence hook.* A client-side hook maintains a cached-data structure in both
localStorage and IndexedDB holding trail regulation and boundary data, **cached AI-prediction
results from prior online sessions**, and pre-defined voice-command patterns enabling natural-language
queries without connectivity.

*On-device regulation reasoning.* When offline, the system serves cached regulatory context to an
on-device reasoning layer (cached-rule evaluation and cached-prediction retrieval) so a user can ask,
e.g., "Can I drive my ATV here?" and receive an answer from cached management-area rules, permit
requirements, and seasonal data with no network call.

*Scope.* Offline answers are only as current as the last successful pre-fetch; the specification
states this and that the offline layer does not run new server-grade inference.

### Claims

1. A computer-implemented method for delivering outdoor regulation intelligence in a
   connectivity-degraded environment, comprising: maintaining, by a service worker, a plurality of
   cache layers comprising a static cache for an application shell, a data cache for trail data and
   management-area boundary data, and a per-trail package cache; proactively pre-fetching, into the
   data cache, a regulation-data package for an area as high-priority cache content prior to a cache
   miss for the regulation-data package; and, responsive to absence of network connectivity, serving
   the cached regulation-data package to an on-device reasoning layer to answer a query regarding
   permitted activity in the area.
2. The method of claim 1, wherein each per-trail package in the per-trail package cache bundles map
   tiles at a plurality of zoom levels computed for a bound of the trail across a plurality of
   tile-provider types.
3. The method of claim 1, further comprising maintaining a cached-data structure in both a
   localStorage store and an IndexedDB store, the cached-data structure comprising trail regulation
   data, trail boundary data, and a cached artificial-intelligence prediction result obtained during
   a prior online session.
4. The method of claim 3, further comprising, while offline, retrieving the cached
   artificial-intelligence prediction result for reuse in responding to the query.
5. The method of claim 1, further comprising maintaining a set of pre-defined voice-command patterns
   enabling a natural-language query while offline.
6. The method of claim 1, wherein the query is a natural-language question regarding whether a
   specified vehicle type is permitted in the area, and the answer is derived from a cached
   management-area rule, a cached permit requirement, and cached seasonal data.
7. The method of claim 1, wherein an API call follows a network-first strategy that attempts a live
   fetch, clones a successful response into the data cache, and serves a cached copy on failure.
8. The method of claim 1, wherein the regulation-data package is bundled with a per-trail package so
   that downloading the per-trail package in advance of a trip provisions both map tiles and
   regulation data for offline use.
9. The method of claim 1, further comprising presenting, with an offline answer, an indication of the
   recency of the cached regulation-data package.
10. A system comprising one or more processors and memory storing instructions that, when executed,
    cause the system to perform the method of claim 1.
11. The system of claim 10, wherein the per-trail package cache stores each package under a stable
    per-trail identifier.
12. A non-transitory computer-readable medium storing instructions that, when executed by one or
    more processors, cause performance of the method of claim 1.

---

## PART B — DRAWINGS (descriptions; generated line art accompanies this packet)
FIG. 1 tiered cache architecture; FIG. 2 network-first with regulation fallback and proactive
pre-fetch; FIG. 3 offline intelligence hook (localStorage + IndexedDB); FIG. 4 offline
regulation-reasoning flow. Total sheets: 4. Suggested publication figure: FIG. 1.
*(Black-and-white line art generated to `25-offline-first-regulation-intelligence-drawings.pdf` via
`gen:patent-drawings`.)*

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins ("Kojie"), residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-25`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** anchor to the concrete architecture — proactive high-priority pre-fetch of
  per-area **regulation** packages, dual localStorage/IndexedDB caching of prior-session predictions,
  and an offline regulation-reasoning path — a specific improvement to mobile operation in a
  connectivity-degraded environment, not the abstract idea of "saving data for later."
- **§103 Graham analysis:** (1) scope/content — PWA service-worker caching; offline map-tile caching
  (Gaia GPS); cache strategies; (2) differences — treating regulation packages as first-class,
  proactively pre-fetched cache content bundled with tiles, caching prior-session AI predictions for
  offline reuse, and an offline regulation-reasoning path; (3) ordinary skill — a mobile/PWA
  engineer; (4) secondary considerations — none established to date.
- **Why non-obvious (KSR-proof):** prior offline apps cache *tiles*; none elevates per-area
  regulation to high-priority proactively-pre-fetched content and answers compliance questions from
  it offline.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- W3C Service Workers / Progressive Web App caching specifications — NPL.
- Offline map / tile-caching apps (Gaia GPS, Google Maps offline) — prior art.
- IndexedDB / Web Storage specifications — NPL.
- Offline AI / on-device inference and prediction-caching patents (USPTO classes 706, 707) — patents.
- Applicant's own public disclosures of the platform (mark § 102(b) date; copy attached).
