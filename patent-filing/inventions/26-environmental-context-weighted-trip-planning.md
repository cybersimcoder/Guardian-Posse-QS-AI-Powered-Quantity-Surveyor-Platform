# Invention Disclosure #26 — Environmental Context-Weighted AI Outdoor Trip-Planning System

> Source-of-truth disclosure. The filing packet in
> `applications/26-environmental-context-weighted-trip-planning.md` is derived from this. Honesty
> rules per `applications/_TEMPLATE.md`: claim only the specific applied combination, never the
> classical primitives (AI itinerary generation, weighted multi-criteria scoring, retrieval-augmented
> generation, or weather-API integration — all prior art); never fabricate dates or numbers beyond
> the originating disclosure.

## Inventor / assignee
- Inventor: James "Kojie" Collins (kojie@kojie.works) — same inventor of record as the rest of this
  portfolio, not a separate party.
- Assignee: Guardian Posse, LLC. *(Implemented on "Arkansas Ducks and Trails", arkansastrails.org,
  "Powered by Guardian Posse AI".)*
- Conception / reduction-to-practice: TODO — corroborate from repository history (do not invent).
- Status: pre-filing draft; `preparing`, not "Patent Pending".

## Field
AI trip planning for outdoor recreation, and more particularly a planner that fuses several
independent environmental-context streams under a defined weighting schema, computes
equipment-specific performance **derating**, and selects a regulation-document set by activity type
before producing recommendations.

## The problem
Generic AI trip planners accept preferences and return itineraries; they do not account for the
**compound** effects of environmental conditions on equipment performance, user safety margins, and
regulatory windows — factors that interact simultaneously in outdoor planning. A solo beginner on a
stock vehicle in deer season faces a fundamentally different situation than an expert group on a
modified rig off-season.

## The construction

### Five context streams → one environmental-context object
The system assembles a context object from five independent streams: **Temporal** (time of day,
date relative to season calendars, active-season flags from species-specific season records);
**Spatial** (GPS, proximity to named trails, a regional busyness score); **Social** (group size,
skill-level classification, riding-style classification); **Equipment** (vehicle capabilities such
as ground clearance, water-crossing depth, climb angle, and approach/departure/breakover angles; an
equipment checklist; fuel range and current fuel level); and **Environmental** (real-time weather,
temperature and humidity).

### Context-weighting engine (defined schema)
A weighting function combines the streams under a defined schema — safety factors 30%, temporal
25%, social 20%, equipment capability 15%, and geographic proximity 10% — and the combined score
**adjusts the AI recommendation set before delivery**.

### Equipment environmental derating
For the equipment stream, the system computes the **actual performance degradation** of specific
equipment under specific conditions (e.g., heat and humidity reducing usable battery range by a
computed percentage) and adjusts trip distance/difficulty recommendations accordingly **before** they
are presented.

### Activity-to-regulation-domain tag mapping (domain RAG)
Activity tags are mapped to regulation domains — e.g., a "duck hunting" trip pulls the
waterfowl/WMA document set; a "UTV trail" trip pulls the OHV-trails/permit/national-forest document
set — and the retrieved regulatory context is injected as a **mandatory** section of the planning
prompt, not an optional enhancement.

## What is claimed (vs. prior art)
The specific applied combination: **five-stream outdoor-recreation context fusion under the defined
weighting schema** applied to AI output; **equipment environmental derating** that converts specific
conditions into a computed performance degradation and adjusts distance/difficulty; and
**activity-to-regulation-domain tag mapping** that selects the retrieval document set and injects it
as a mandatory prompt section so one interface serves hunters, riders, paddlers, and campers with
activity-appropriate regulatory context. **Not** claimed: AI itinerary generation, weighted scoring,
RAG, or weather integration as such.

## Honesty / scope note
The weighting percentages and derating calculations are design parameters of one implementation;
recommendations remain advisory and depend on the accuracy of the input streams and the regulation
corpus.
