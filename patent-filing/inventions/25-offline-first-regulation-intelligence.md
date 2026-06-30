# Invention Disclosure #25 — Offline-First Outdoor Regulation-Intelligence System for Connectivity-Degraded Environments

> Source-of-truth disclosure. The filing packet in
> `applications/25-offline-first-regulation-intelligence.md` is derived from this. Honesty rules per
> `applications/_TEMPLATE.md`: claim only the specific applied combination, never the classical
> primitives (Progressive Web App service workers, the network-first / cache-first caching
> strategies themselves, IndexedDB / localStorage, or map-tile pre-caching in general — all prior
> art); never fabricate dates or numbers beyond the originating disclosure.

## Inventor / assignee
- Inventor: James "Kojie" Collins (kojie@kojie.works) — same inventor of record as the rest of this
  portfolio, not a separate party.
- Assignee: Guardian Posse, LLC. *(Implemented on "Arkansas Ducks and Trails", arkansastrails.org,
  "Powered by Guardian Posse AI".)*
- Conception / reduction-to-practice: TODO — corroborate from repository history (do not invent).
- Status: pre-filing draft; `preparing`, not "Patent Pending".

## Field
Mobile software for outdoor recreation, and more particularly a Progressive Web Application (PWA)
architecture that pre-caches a complete, offline-accessible outdoor **regulation-intelligence**
package — not merely map tiles — so that compliance-aware decisions can be made where there is no
connectivity.

## The problem
Recreationists most need accurate regulatory and safety information exactly where they are farthest
from cellular coverage. Existing outdoor apps fail to a blank screen or, at best, to cached map
tiles; they cannot deliver intelligent regulation guidance offline.

## The construction

### Component 1 — Tiered cache architecture
A service worker manages three distinct cache layers: a **STATIC_CACHE** holding the application
shell (UI, navigation); a **DATA_CACHE** holding trail data, management-area boundary polygons, and
regulation-data packages fetched from API endpoints; and a **TRAIL_PACKAGE_CACHE** holding per-trail
downloadable packages (identified in a stable `rdn-trail-{id}` form) that bundle map tiles at
multiple zoom levels — computed for a trail's bounds — across multiple tile-provider types (street,
satellite, terrain).

### Component 2 — Network-first with regulation fallback, and proactive regulation pre-fetch
API calls use a network-first strategy (attempt live fetch; clone successful responses into the
data cache; serve the cached copy on failure). Critically, **regulation data is treated as
high-priority cache content** and is **proactively pre-fetched** ahead of need, rather than waiting
for a cache miss — so regulation guidance survives a trip into a dead zone.

### Component 3 — Offline intelligence hook
A client-side hook maintains a cached-data structure in **both** localStorage and IndexedDB
containing: trail regulation and boundary data; **cached AI-prediction results from prior online
sessions**; and pre-defined voice-command patterns enabling natural-language queries without
connectivity.

### Component 4 — On-device regulation reasoning
When connectivity is unavailable, the system serves the cached regulatory context to an on-device
reasoning layer (cached-rule evaluation and cached-prediction retrieval) so a user can ask a natural
question — e.g., "Can I drive my ATV here?" — and receive an answer derived from cached management-area
rules, permit requirements, and seasonal data **with no network call**.

## What is claimed (vs. prior art)
The specific applied combination: treating per-area **regulation packages as first-class,
high-priority, proactively pre-fetched cache content** bundled with per-trail multi-provider,
multi-zoom tile packages; **caching prior-session AI-prediction results** for offline reuse; and an
**offline regulation-reasoning path** that answers natural-language compliance questions from the
cached regulatory context with zero connectivity. **Not** claimed: service workers, the standard
caching strategies, IndexedDB/localStorage, or tile pre-caching as such.

## Honesty / scope note
The "on-device reasoning" layer answers from cached rules and previously-cached predictions; it does
not perform new server-grade model inference offline. Offline answers are only as current as the
last successful pre-fetch, which the specification states.
