# Non-Provisional Utility Application Packet — #26 Environmental Context-Weighted AI Outdoor Trip-Planning

> Source disclosure: `inventions/26-environmental-context-weighted-trip-planning.md`. Honesty rules
> per `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Scope note.** AI itinerary generation, weighted multi-criteria scoring, retrieval-augmented
> generation, and weather-API integration are prior art and are not claimed. Recommendations are
> advisory and depend on the accuracy of the input streams and the regulation corpus.
>
> **Filing-vehicle note.** Per the originating disclosure, #23–#26 may be filed as four provisionals
> or consolidated as one platform specification. This packet stands alone; counsel may consolidate.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted (descriptions provided; generated line art in `26-environmental-context-weighted-trip-planning-drawings.pdf`)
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
COMPUTER-IMPLEMENTED METHOD AND SYSTEM FOR ENVIRONMENTAL CONTEXT-WEIGHTED AI OUTDOOR TRIP PLANNING THAT FUSES A PLURALITY OF CONTEXT STREAMS UNDER A DEFINED WEIGHTING SCHEMA, COMPUTES EQUIPMENT-SPECIFIC ENVIRONMENTAL PERFORMANCE DERATING, AND SELECTS A REGULATION-DOCUMENT SET BY ACTIVITY TYPE FOR MANDATORY PROMPT INJECTION

### Cross-Reference to Related Applications
Not applicable. *(If a provisional is filed first, replace with the § 119(e) benefit claim. May
cross-reference related platform applications #23–#25.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to AI trip planning for outdoor recreation, and more
particularly to fusing several environmental-context streams under a defined weighting schema,
computing equipment-specific performance derating, and selecting a regulation-document set by
activity type before producing recommendations.

**The problem.** Generic AI trip planners accept preferences and return itineraries; they do not
account for the **compound** effects of environmental conditions on equipment performance, user
safety margins, and regulatory windows — factors that interact simultaneously. A solo beginner on a
stock vehicle in season faces a different situation than an expert group on a modified rig off-season.

### Brief Summary of the Invention

The system assembles a context object from five independent streams — temporal (time and date
relative to species-specific season records), spatial (GPS, proximity to named trails, a regional
busyness score), social (group size, skill level, riding style), equipment (vehicle capabilities such
as ground clearance, water-crossing depth, climb angle, and approach/departure/breakover angles; an
equipment checklist; fuel range and level), and environmental (real-time weather, temperature,
humidity). A weighting function combines the streams under a defined schema and adjusts the AI
recommendation set before delivery. For the equipment stream, the system computes the actual
performance degradation of specific equipment under specific conditions and adjusts trip
distance/difficulty accordingly. Activity tags are mapped to regulation domains, and the retrieved
regulatory context is injected as a **mandatory** section of the planning prompt. The technical
effect is a recommendation set conditioned on the simultaneous interaction of environment, equipment,
safety, and regulation.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — Five context streams (temporal, spatial, social, equipment, environmental) assembled into
  one environmental-context object.
- FIG. 2 — Context-weighting engine applying the defined weighting schema to adjust the AI
  recommendation set before delivery.
- FIG. 3 — Equipment environmental derating: condition inputs → computed performance degradation →
  adjusted trip distance/difficulty.
- FIG. 4 — Activity-to-regulation-domain tag mapping → retrieval of the mapped document set →
  mandatory prompt-section injection.

### Detailed Description of the Invention

*Five context streams.* The system assembles a context object from temporal, spatial, social,
equipment, and environmental streams as described in the summary, drawing temporal flags from
species-specific season records and equipment capabilities from a vehicle profile.

*Context-weighting engine.* A weighting function combines the streams under a defined schema — in one
implementation, safety factors 30%, temporal 25%, social 20%, equipment capability 15%, and
geographic proximity 10% — and the combined score adjusts the AI recommendation set before delivery.

*Equipment environmental derating.* For the equipment stream, the system computes the actual
performance degradation of specific equipment under specific conditions (for example, heat and
humidity reducing usable battery range by a computed percentage) and adjusts trip distance/difficulty
recommendations **before** they are presented.

*Activity-to-regulation-domain mapping.* Activity tags are mapped to regulation domains — e.g., a
duck-hunting trip maps to the waterfowl/management-area document set; a UTV-trail trip maps to the
OHV-trails/permit/national-forest document set — and the retrieved regulatory context is injected as
a mandatory section of the planning prompt, so one interface serves hunters, riders, paddlers, and
campers with activity-appropriate regulatory context.

*Scope.* The weighting percentages and derating calculations are design parameters of one
implementation; recommendations remain advisory.

### Claims

1. A computer-implemented method for AI outdoor trip planning, comprising: assembling an
   environmental-context object from a plurality of independent context streams comprising a temporal
   stream, a spatial stream, a social stream, an equipment stream, and an environmental stream;
   applying a weighting function that combines the context streams under a defined weighting schema to
   produce a combined score; adjusting, by the combined score, a set of AI-generated recommendations
   before delivery; and outputting the adjusted set of recommendations.
2. The method of claim 1, wherein the equipment stream comprises a vehicle capability profile
   including at least one of a ground clearance, a water-crossing depth, a climb angle, and an
   approach, departure, or breakover angle.
3. The method of claim 1, further comprising computing, from the environmental stream and the
   equipment stream, a performance-degradation value representing a reduction in a capability of a
   specific item of equipment under a specific environmental condition, and adjusting a recommended
   trip distance or difficulty by the performance-degradation value.
4. The method of claim 3, wherein the performance-degradation value comprises a reduction in usable
   range computed from a temperature and a humidity.
5. The method of claim 1, wherein the defined weighting schema assigns distinct weights to a safety
   factor, the temporal stream, the social stream, the equipment stream, and a geographic-proximity
   factor.
6. The method of claim 1, further comprising mapping an activity tag of the trip to a regulation
   domain, retrieving a document set associated with the regulation domain, and injecting the
   retrieved document set as a mandatory section of a prompt provided to an AI model that generates
   the recommendations.
7. The method of claim 6, wherein a first activity tag maps to a first regulation-domain document set
   and a second, different activity tag maps to a second, different regulation-domain document set,
   such that a single planning interface serves a plurality of activity types.
8. The method of claim 1, wherein the temporal stream comprises an active-season flag derived from a
   species-specific season record, and the spatial stream comprises a proximity of a user location to
   a named trail.
9. The method of claim 1, wherein the social stream comprises a group size, a skill-level
   classification, and a riding-style classification.
10. A system comprising one or more processors and memory storing instructions that, when executed,
    cause the system to perform the method of claim 1.
11. The system of claim 10, configured to perform the equipment environmental derating of claim 3 and
    the activity-to-regulation-domain mapping of claim 6.
12. A non-transitory computer-readable medium storing instructions that, when executed by one or
    more processors, cause performance of the method of claim 1.

---

## PART B — DRAWINGS (descriptions; generated line art accompanies this packet)
FIG. 1 five context streams → context object; FIG. 2 context-weighting engine; FIG. 3 equipment
environmental derating; FIG. 4 activity-to-regulation-domain mapping and mandatory prompt injection.
Total sheets: 4. Suggested publication figure: FIG. 1. *(Black-and-white line art generated to
`26-environmental-context-weighted-trip-planning-drawings.pdf` via `gen:patent-drawings`.)*

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins ("Kojie"), residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-26`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** anchor to the concrete acts — five-stream context fusion under a defined
  weighting schema, equipment **environmental derating** converting conditions into a computed
  performance degradation that adjusts distance/difficulty, and activity-to-regulation-domain mapping
  with mandatory prompt injection — a specific improvement to a planning system, not the abstract idea
  of "planning a trip."
- **§103 Graham analysis:** (1) scope/content — AI itinerary generators; weighted multi-criteria
  decision systems; RAG; weather integration; (2) differences — the five-stream outdoor fusion under
  the defined schema, equipment-specific environmental derating, and activity-to-regulation-domain
  document selection injected as mandatory context; (3) ordinary skill — an ML application engineer;
  (4) secondary considerations — none established to date.
- **Why non-obvious (KSR-proof):** generic planners accept preferences and return itineraries; none
  computes equipment-specific environmental derating and selects the regulation document set by
  activity type as mandatory planning context.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- AI trip-planning / itinerary-generation patents and products — patents/prior art.
- Multi-criteria weighted decision-support literature — NPL.
- Retrieval-augmented generation (RAG) literature — NPL.
- Equipment performance derating / environmental-effects engineering references — NPL.
- Applicant's own public disclosures of the platform (mark § 102(b) date; copy attached).
