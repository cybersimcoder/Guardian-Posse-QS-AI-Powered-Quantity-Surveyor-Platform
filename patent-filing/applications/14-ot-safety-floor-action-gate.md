# Non-Provisional Utility Application Packet — #14 Safety-Floor Action Gate for Active Security Testing of OT/ICS Networks

> Source disclosure: `inventions/14-ot-safety-floor-action-gate.md`. Honesty rules per
> `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Deliberate exclusion.** "Sovereign 144" constants/equations are trade secrets — not part of
> this invention, never to be transcribed or filed.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted (you draw them; descriptions provided)
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small — see filing-kit/micro-entity-and-fees.md)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated
- [ ] **§102(b) note:** confirm first public-disclosure date of the gate mechanism and file
      within 12 months; foreign filings may already be barred by prior public disclosure.

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SAFETY-FLOOR ACTION GATE THAT REQUIRES EVERY SECURITY TOOL OR AUTONOMOUS AGENT TO OBTAIN A MACHINE-CHECKED ALLOW/DENY DECISION, BASED ON A PER-ACTION MINIMUM SAFE LEVEL AND A PASSIVELY INFERRED INDUSTRIAL-ZONE LEVEL, WITH A NON-OVERRIDABLE FAIL-CLOSED SENTINEL FOR UNCLASSIFIED ASSETS AND SEPARATION OF THE DECISION ENGINE FROM A SIGNED TIME-BOUND OVERRIDE

### Cross-Reference to Related Applications
Not applicable. *(If a provisional is filed for this invention before the non-provisional,
replace with the § 119(e) benefit claim per the template.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to cybersecurity for operational-technology /
industrial-control-system (OT/ICS) networks, and more particularly to programmatic
enforcement of physical-safety constraints on active security-testing actions directed at
networked industrial assets.

**The problem.** Active security-testing traffic — port and vulnerability scanning,
credential testing, and exploitation — that is routine on information-technology networks can
be physically dangerous on an operational-technology network, where process-level devices can
fault, corrupt control logic, or enter unsafe physical states when actively probed. Existing
mitigations operate out of band and advisory rather than at the moment of action: manually
maintained do-not-scan lists drift and are not consulted by the tool; network segmentation
prevents reachability but not unsafe actions by an authorized operator already inside a zone;
and operator runbooks rely on error-prone, unauditable human judgment. None forces every tool
and automated agent to obtain an affirmative, safety-aware, machine-checked decision
immediately before each action, and none defines a principled, fail-closed behavior for assets
the system cannot classify.

### Brief Summary of the Invention

A policy gate receives a requested (asset, action) pair from a security tool or autonomous
agent before the action is performed. The gate obtains the asset's inferred level on an
industrial layering model from passively observed evidence, looks up a per-action minimum safe
level from a policy map, and returns an explicit allow/deny decision with a machine- and
human-readable reason according to ordered rules: an unknown action is denied; a passive
action that transmits nothing to the target is always allowed; an asset at a reserved
unclassified sentinel level has every active action denied and that denial cannot be
overridden; an asset whose level meets or exceeds the action floor is allowed; and an asset
below the floor is denied unless a separately verified, cryptographically signed, time-bound
operator override is present, in which case the action is allowed and recorded as a high-risk
audited override. The safety-decision engine never accepts a raw override token; a distinct
authorization layer verifies a signed, time-bound override and passes only a verified boolean
to the engine, so that a compromised or misconfigured tool cannot mint its own permission. The
technical effect is in-band, mandatory, auditable prevention of a class of physical-safety
incidents caused by active testing of safety-critical assets, achieved without the gate itself
actively probing those assets.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — System overview: tools/agents → gate → policy map + passive classifier; the
  separate authorization layer feeding only a boolean into the engine.
- FIG. 2 — Ordered decision flowchart (unknown-action deny → passive allow → unclassified
  fail-closed deny → level ≥ floor allow → level < floor deny-unless-override).
- FIG. 3 — Passive classification: protocol-fingerprint and OUI evidence aggregated by
  weight to a level and confidence, with the unclassified sentinel path.
- FIG. 4 — Override path: admin tooling mints HMAC-signed time-bound token → authorization
  layer verifies → boolean to engine → high-risk audit record.

### Detailed Description of the Invention

*Industrial layering model.* Assets are placed on a zone model (e.g., Purdue / IEC 62443),
with a reserved sentinel value denoting "unknown/unclassified."

*Passive classification.* The asset level is inferred without transmitting packets to the
asset. Passively observed (transport, port) protocol fingerprints (e.g., Modbus, S7, DNP3,
IEC-104, EtherNet/IP, PROFINET, OPC-UA, BACnet, HART-IP, FINS, GE-SRTP) each contribute
candidate level(s) at a base weight; vendor identity from MAC OUI contributes candidate
level(s) at a lower weight. The highest-aggregate-weight level wins; confidence is that
level's share of total weight. Absent any matching evidence, the asset is treated
conservatively (IT-side default), and where evidence is truly absent the unclassified sentinel
is used.

*Policy map.* A declarative table maps each action to a minimum safe level. Representative
(illustrative, tunable) entries: passive observation/inventory always safe; read-only
management polling only above site-operations level; TCP connect scan only in the industrial
DMZ and above; SYN scan, vulnerability scan, and credential testing only on the business/IT
side; exploitation only in an enterprise sandbox/lab tier.

*Decision function.* `evaluate_action(asset_level, action, authorized_override)` returns a
structured `PolicyDecision{allowed, reason, target_level, action_floor, action}` implementing
the ordered rules of the Summary. Passive actions and the unclassified fail-closed rule take
precedence over any override.

*Override path (separation of duties).* A valid override is an HMAC-SHA256 digest over
(asset_level | action | timestamp) within a max-age window (e.g., 300 s), minted by admin
tooling and verified at the authorization layer; the engine receives only the verified
boolean and never the token. An override is recorded as a high-risk audit event and can never
unlock an active action against an unclassified asset.

*Worked embodiment.* An autonomous testing agent requests a SYN scan against a host that
passively fingerprints as Modbus/TCP from a Siemens OUI. The classifier resolves a
process/control-zone level; the policy map's SYN-scan floor is business/IT side; level < floor
→ deny, with reason naming the level and floor. The same agent's passive inventory request on
the same host → allow. A request against a host with no protocol/OUI evidence → unclassified
sentinel → active action denied and not overridable until the operator classifies it.

*Best mode.* The gate is deployed as the single mandatory choke point that every tool and
agent must call before any action; classification is passive-only; the engine is compiled
without any code path that accepts a raw override token.

*Honest scope limits.* Passive classification is heuristic; weights and taxonomy are
configurable. "Allow" means the action cleared the safety gate, not that it is risk-free. The
HMAC override is tamper-evident and time-bound, not a proof of operator intent, and is
non-FIPS unless deployed with a validated module.

### Claims

1. A computer-implemented method for gating active security-testing actions on an
   operational-technology network, comprising: receiving, from a requesting security tool or
   autonomous agent and before the action is performed, a request identifying an asset and an
   action; determining a level of the asset on an industrial layering model from passively
   observed evidence and without transmitting a packet to the asset; looking up, from a policy
   map, a minimum safe level associated with the action; and returning a structured allow/deny
   decision with a reason by applying, in order: denying an unknown action; allowing an action
   that transmits nothing to the asset; when the determined level is a reserved unclassified
   sentinel, denying every active action with a denial that cannot be overridden; allowing the
   action when the determined level meets or exceeds the minimum safe level; and otherwise
   denying the action unless a verified, cryptographically signed, time-bound override is
   present, in which case allowing the action and recording it as a high-risk audited override.
2. The method of claim 1, wherein a safety-decision engine that returns the allow/deny
   decision does not accept a raw override token, and a separate authorization layer verifies
   the signed, time-bound override and provides only a verified boolean to the engine.
3. The method of claim 1, wherein determining the level comprises aggregating, by weight,
   candidate levels contributed by passively observed transport/port protocol fingerprints and
   by a vendor identity derived from a MAC OUI, selecting the highest-aggregate-weight level,
   and computing a confidence as that level's share of total weight.
4. The method of claim 1, wherein, absent matching passive evidence, the asset is assigned a
   conservative information-technology-side default, and where evidence is absent the
   unclassified sentinel is assigned.
5. The method of claim 1, wherein the signed override comprises an HMAC digest over the asset
   level, the action, and a timestamp, accepted only within a configured maximum age.
6. The method of claim 1, wherein the reason carried by the decision identifies the determined
   level and the minimum safe level used.
7. The method of claim 1, wherein the policy map associates passive observation with
   always-safe, and associates scanning, credential-testing, and exploitation actions with
   progressively higher minimum safe levels.
8. The method of claim 1, wherein the override can never authorize an active action against an
   asset at the unclassified sentinel level.
9. A system comprising one or more processors and memory storing instructions that, when
   executed, cause the system to perform the method of claim 1, the system comprising a
   passive classifier, a policy map, a safety-decision engine, and an authorization layer
   structurally separate from the engine.
10. The system of claim 9, wherein the engine is invoked as a mandatory precondition by every
    security tool and autonomous agent before each action against an asset.
11. The method of claim 1, wherein the industrial layering model is one of a Purdue model, an
    IEC 62443 zone model, and a NERC CIP impact-tier model.
12. The method of claim 1, wherein the minimum safe level for at least one action is a function
    of additional context comprising one or more of time-of-day, plant operating mode, and
    maintenance window.

### Abstract of the Disclosure
A policy gate decides whether to allow an active security-testing action against an asset on
an operational-technology network. Before any action, a tool or autonomous agent must obtain
a machine-checked decision: the gate infers the asset's industrial-zone level from passively
observed protocol and vendor evidence without probing the asset, looks up a per-action minimum
safe level, and applies ordered rules — unknown actions denied, passive actions allowed,
unclassified assets fail-closed and non-overridable for active actions, level-meets-floor
allowed, and otherwise denied unless a signed, time-bound override is verified by a separate
authorization layer that passes only a boolean to the decision engine. Allow/deny decisions
are explainable and audited, preventing a class of physical-safety incidents caused by active
testing without the gate itself probing the protected assets.

---

## PART B — DRAWINGS (you must draft these; black-and-white line art)
FIG. 1 system overview; FIG. 2 ordered decision flowchart; FIG. 3 passive-classification
weighting with sentinel path; FIG. 4 signed-override authorization path. Total sheets: 4.
Suggested publication figure: FIG. 2.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins, residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-14`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 2

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** moderate-favorable. The claims are a practical application — a
  machine-checked safety control that governs physical-device interaction and prevents an
  unsafe physical action — not the bare idea of "checking a policy." The fail-closed sentinel
  and engine/authorization separation are concrete technical constraints.
- **§103 Graham analysis:** (1) scope/content — OT safe-scanning/passive-discovery products,
  Purdue/IEC 62443 zoning, PDP/PEP policy architectures, signed-command/two-person-rule
  patents; (2) differences — per-action floor enforced in-band as a mandatory precondition; a
  non-overridable fail-closed sentinel for unclassified assets; structural separation of
  decision from override authorization; level inferred passively so the gate never probes the
  protected asset; (3) ordinary skill — an OT security engineer; (4) secondary considerations
  — none established to date.
- **Why non-obvious (KSR-proof):** the non-predictable combination makes the per-action floor
  a mandatory in-band precondition the testing tool must obey, denies the unclassifiable asset
  in a way that cannot be overridden, and severs the decision engine from override authority,
  all coupled to passive inference — so a compromised tool cannot self-authorize and the safety
  control never endangers the assets it protects.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- ICS safe-scanning / passive-discovery products (Dragos, Claroty, Nozomi, Tenable.ot,
  Forescout) — vendor documentation as NPL.
- Purdue model and IEC 62443 zoning publications.
- XACML / PDP-PEP architecture references.
- Signed-command and two-person-rule patents in industrial control (expand via search).
- Applicant's own public disclosures of the gate (mark § 102(b) date; copy attached).
