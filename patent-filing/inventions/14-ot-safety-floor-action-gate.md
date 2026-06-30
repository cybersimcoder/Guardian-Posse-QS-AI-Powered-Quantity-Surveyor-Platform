# Invention Disclosure #14 — Safety-Floor Action Gate for Active Security Testing of OT/ICS Networks

> Source-of-truth disclosure. The filing packet in `applications/14-ot-safety-floor-action-gate.md`
> is derived from this. Honesty rules per `applications/_TEMPLATE.md`: claim only the specific
> applied combination, never the classical primitives; preserve every disclaimer (fail-closed
> default is a design choice; passive inference is heuristic; thresholds/floors are configurable);
> never fabricate eval data, dates, or numbers.
>
> **Deliberate exclusion.** A separate internal subsystem ("Sovereign 144") relies on proprietary
> numeric constants and equations that are trade secrets. They are NOT part of this invention, are
> intentionally omitted, and must never be transcribed into this disclosure or any filing.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC (Guardian Posse Cybersecurity)
- Conception: TODO (confirm before handing to counsel — do not invent)
- Status: pre-filing draft; provisional to be filed (see `../STATUS.md`)

## Field
Cybersecurity for operational-technology / industrial-control-system (OT/ICS) networks;
specifically, programmatic enforcement of physical-safety constraints on active
security-testing actions (scanning, probing, credential testing, exploitation) directed at
networked industrial assets.

## The problem
Conventional IT security tools (TCP/SYN port scanners, vulnerability scanners, credential
brute-forcers, exploit frameworks) routinely send active traffic to their targets. In an OT
environment this is dangerous: process-level devices — PLCs, RTUs, IEDs — can fault, corrupt
ladder logic, or enter unsafe physical states when actively probed. In safety-critical
verticals (nuclear, energy, water) such a fault is not a data-availability event; it can be a
physical-safety event.

Existing mitigations are out-of-band and advisory, not enforced at the moment of action:
- Manually maintained "do-not-scan" lists (drift; not consulted by the tool).
- Network segmentation / separate VLANs (prevents reachability, not unsafe actions by an
  authorized operator already inside a zone).
- Operator judgment / runbooks (human-in-the-loop, error-prone, unauditable).

None of these force every tool and automated agent to obtain an affirmative, safety-aware,
machine-checked decision immediately before each action, and none define a principled,
fail-closed behavior for assets the system cannot classify.

## The construction (the policy gate)
A computer-implemented policy gate that every security tool or autonomous agent must consult
before performing any action against a network asset. For a requested (asset, action) pair,
the gate:

1. Obtains the asset's inferred safety level on an industrial layering model
   (Purdue / IEC 62443 zones).
2. Looks up a per-action minimum safe level ("safety floor") from a policy map.
3. Returns an explicit allow/deny decision with a machine- and human-readable reason,
   governed by these rules, evaluated **in order**:
   - Unknown action → default-deny.
   - Passive actions (those that do not transmit to the target) → always allowed,
     independent of level.
   - Unclassified asset (a reserved sentinel level) → deny every active action, and this
     denial **cannot be overridden**. The operator must first classify the asset.
   - Asset level ≥ action floor → allow.
   - Asset level < action floor → deny, **unless** a separately verified, cryptographically
     signed, time-bound operator override is present, in which case allow and flag as a
     high-risk audited override.

**Separation of duties (defining structural feature).** The engine computes the safety
decision but never accepts a raw override token itself. Override authority is verified by a
distinct authorization layer (admin-only route) using an HMAC-signed, time-bound token; the
engine is only told the boolean result. A compromised or misconfigured tool therefore cannot
mint its own permission to probe a process-level device.

### Asset classification (passive)
The asset's level is inferred without sending packets to the asset — from passively observed
evidence:
- (transport, port) protocol fingerprints (e.g., Modbus, S7, DNP3, IEC-104, EtherNet/IP,
  PROFINET, OPC-UA, BACnet, HART-IP, FINS, GE-SRTP), each contributing candidate level(s)
  with a base weight.
- Vendor identity from MAC OUI (ICS vendors such as Siemens, Rockwell), contributing
  candidate level(s) at a lower weight (vendor alone is weaker than an observed protocol).
- The highest-aggregate-weight level wins; confidence is that level's share of total weight.
  With no matching evidence the asset is treated conservatively (IT-side default) and, where
  evidence is truly absent, the reserved "unknown/unclassified" sentinel level is used, which
  the gate treats as fail-closed for all active actions.

### Policy map
A declarative action → minimum-safe-level table. Representative entries (illustrative,
tunable): passive observation / inventory = always safe; read-only management polling
permitted only above site-operations level; TCP connect scan permitted only in the
industrial DMZ and above; SYN scan, vulnerability scan, and credential testing permitted
only on the business/IT side; exploitation permitted only in an enterprise sandbox/lab tier.

### Decision function
`evaluate_action(asset_level, action, authorized_override) → PolicyDecision{allowed, reason,
target_level, action_floor, action}`, implementing the ordered rules above. Passive actions
and the unclassified fail-closed rule take precedence over any override.

### Override path (separation of duties)
A valid override is an HMAC-SHA256 digest over (asset_level | action | timestamp) with a
max-age window (e.g., 300 s), minted by admin tooling and verified at the route/authorization
layer — not by the decision engine. The engine receives only the verified boolean. Override
is recorded as a high-risk event for audit. Override can never unlock an unclassified-asset
active action.

## What we believe is novel / inventive (claim seeds)
- A safety floor expressed **per action** and enforced programmatically **at the instant of
  the action**, which every tool and autonomous agent is required to query and obey before
  touching an asset — in-band, mandatory, machine-checked enforcement, as opposed to
  out-of-band advisory lists or segmentation.
- A **fail-closed sentinel level** for unclassifiable assets whose active-action denial is
  **non-overridable** — a principled default for the hardest case (an unknown host on an OT
  network).
- **Separation of decision from authorization**: the safety-decision engine structurally
  cannot accept a raw override; a distinct layer verifies a signed, time-bound override and
  passes only a boolean — hardening against a compromised tool escalating its own privileges.
- Coupling the per-action floor to a **passively inferred** industrial level (weighted
  protocol + vendor evidence) so that the protective gate operates without itself actively
  probing the safety-critical assets it guards.
- The composite system: passive classification → per-action floor → ordered fail-closed
  decision → audited signed override, returning a structured, explainable decision object.

## Advantages
- Prevents an entire class of physical-safety incidents caused by active testing.
- Works for both human-driven tools and autonomous agents through one choke point.
- Explainable, auditable decisions (every allow/deny carries a reason + the floor and level
  used).
- Degrades safely: unknown protocol, unknown action, and unknown asset all default to deny.

## Why non-obvious (for PART D, not the spec)
Each ingredient (Purdue/IEC 62443 zoning, PDP/PEP policy decision points, HMAC-signed
commands) is individually known. The non-predictable combination is (i) making a per-action
safety floor a **mandatory in-band precondition** that the testing tool itself must obey,
(ii) a **non-overridable** fail-closed sentinel for the unclassifiable asset, and (iii)
structurally severing the decision engine from override authority so a compromised tool
cannot self-authorize — coupled to an asset level inferred **passively**, so the safety gate
never endangers the assets it protects.

## Honest scope limits
- Passive classification is heuristic; weights and the layering taxonomy are configurable
  parameters of the embodiment, not asserted ground truth.
- "Allow" means the action cleared the safety gate, NOT that the action is risk-free; it
  remains the operator's responsibility.
- The HMAC override is tamper-evident and time-bound; it is not a proof of operator intent
  and is non-FIPS unless deployed with a validated module.
- No classical primitive (Purdue model, PDP/PEP, HMAC, OUI lookup) is claimed standing alone.

## Alternative embodiments (for claim breadth)
- Alternative layering taxonomies beyond Purdue/IEC 62443 (custom zone models, NERC CIP
  impact tiers).
- ML-based or hybrid asset classification instead of weighted heuristics.
- Distributed enforcement (gate as a sidecar/microservice consulted over RPC), including
  signed, centrally distributed policy maps.
- Floors that are functions of additional context (time-of-day, plant operating mode,
  maintenance window) rather than a single scalar.
- Override schemes using asymmetric signatures, hardware tokens, or quorum (two-person)
  authorization.

## Prior-art seed (expand for IDS)
- ICS "safe scanning" / passive discovery products (Dragos, Claroty, Nozomi, Tenable.ot,
  Forescout).
- Purdue / IEC 62443 zoning tooling.
- Policy-decision-point (PDP/PEP, XACML) architectures applied to OT.
- Signed-command / two-person-rule patents in industrial control.
- Applicant's own public disclosures of the gate (note the § 102(b) date).
