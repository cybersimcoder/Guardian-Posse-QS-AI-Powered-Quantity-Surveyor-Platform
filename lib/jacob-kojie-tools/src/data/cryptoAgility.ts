// Crypto-Agility Scorecard data model.
//
// Dimensions and indicators are drawn from:
//   - NIST IR 8547 IPD ("Transition to Post-Quantum Cryptography Standards",
//     Nov 2024) §3 — properties of a crypto-agile system.
//   - NCCoE NIST SP 1800-38B ("Migration to PQC", final 2024 vol B)
//     §4 (cryptographic inventory) and §5 (interoperability & performance).
//   - CISA "Quantum-Readiness: Migration to Post-Quantum Cryptography"
//     joint guidance (Aug 2023) §3 (preparation).
//   - ENISA "Post-Quantum Cryptography: Current state and quantum
//     mitigation" (May 2021) §6 (operational considerations).
//
// We use 5 maturity levels (0 = Initial → 4 = Optimizing), modelled on
// CMMI maturity. Every level has a concrete, observable indicator the
// organization can self-attest against. Scores are averaged across
// dimensions with NO HIDDEN WEIGHTING — the user sees the per-dimension
// breakdown.

export type MaturityLevel = 0 | 1 | 2 | 3 | 4;

export interface MaturityIndicator {
  level: MaturityLevel;
  /** Short label, e.g. "Initial", "Optimizing". */
  label: string;
  /** Concrete, observable evidence for this level. */
  indicator: string;
}

export interface AgilityDimension {
  id: string;
  /** Display name. */
  name: string;
  /** Why this dimension matters in plain English. */
  why: string;
  /** Source(s) the dimension is drawn from. */
  cite: string[];
  /** 5 maturity rungs, level 0..4. */
  ladder: MaturityIndicator[];
}

const COMMON: { level: MaturityLevel; label: string }[] = [
  { level: 0, label: "Initial" },
  { level: 1, label: "Repeatable" },
  { level: 2, label: "Defined" },
  { level: 3, label: "Managed" },
  { level: 4, label: "Optimizing" },
];

function rung(level: MaturityLevel, indicator: string): MaturityIndicator {
  return { level, label: COMMON[level].label, indicator };
}

export const DIMENSIONS: AgilityDimension[] = [
  {
    id: "inventory",
    name: "Cryptographic Inventory completeness",
    why: "You cannot migrate what you cannot see. OMB M-23-02 and CISA both require a documented inventory before PQC planning starts.",
    cite: ["NIST IR 8547 §3.1", "NCCoE SP 1800-38B §4", "OMB M-23-02 §III"],
    ladder: [
      rung(0, "No inventory exists; algorithm usage is tribal knowledge."),
      rung(1, "Spreadsheet-based inventory exists for crown-jewel systems only."),
      rung(2, "CBOM (CycloneDX 1.6 or equivalent) maintained for all in-scope systems; updated on-demand."),
      rung(3, "CBOM auto-generated from SBOM/source scans; refreshed quarterly per OMB M-23-02 cadence."),
      rung(4, "CBOM continuously regenerated in CI/CD; drift triggers a security incident."),
    ],
  },
  {
    id: "algo-abstraction",
    name: "Algorithm abstraction in code",
    why: "Hard-coded RSA constants ('2048') or static OIDs cannot be swapped without recompile. Crypto-agility starts in the source.",
    cite: ["NIST IR 8547 §3.2", "ENISA 2021 §6.3"],
    ladder: [
      rung(0, "Algorithms hard-coded in source (e.g. RSA-2048 keys generated inline)."),
      rung(1, "Some libraries abstract the algorithm, others don't; mixed pattern."),
      rung(2, "All cryptographic calls go through a single facade interface; algorithm chosen by config."),
      rung(3, "Facade supports runtime negotiation; algorithm change requires only config push."),
      rung(4, "Facade supports A/B rollout per-tenant; canary algorithm deployments routine."),
    ],
  },
  {
    id: "protocol-nego",
    name: "Protocol negotiation flexibility",
    why: "Hybrid PQC suites only work if both peers can negotiate them. Static cipher-suite lists or pinned algorithms block migration.",
    cite: ["NIST IR 8547 §3.3", "draft-ietf-tls-hybrid-design"],
    ladder: [
      rung(0, "Cipher suite hard-coded; one algorithm only; no negotiation."),
      rung(1, "Multiple suites configured but order is fixed; hybrid not supported."),
      rung(2, "TLS 1.3 / IKEv2 with negotiated suites; PQC named groups can be added."),
      rung(3, "Hybrid PQC suite available behind feature flag; both peers tested interop."),
      rung(4, "Hybrid PQC enabled in production; classical-only is now opt-in legacy."),
    ],
  },
  {
    id: "cert-lifecycle",
    name: "Certificate / key lifecycle automation",
    why: "Manual cert renewal is a multi-day outage risk during a PQC swap. ACME / EST automate the hot path.",
    cite: ["NIST IR 8547 §3.4", "RFC 8555 (ACME)", "RFC 7030 (EST)"],
    ladder: [
      rung(0, "Manual cert generation; renewals tracked in a calendar."),
      rung(1, "Some certs auto-renewed (e.g. Let's Encrypt); OT certs still manual."),
      rung(2, "ACME / EST deployed for >50 % of certs; renewal automation tested."),
      rung(3, "All certs auto-renewed; algorithm change is a CA policy update, not an asset-by-asset rebuild."),
      rung(4, "Rolling key/algorithm rotation tested quarterly in production with zero downtime."),
    ],
  },
  {
    id: "hsm-keystore",
    name: "HSM / key-store agility",
    why: "FIPS 140-3 modules embedded in old PLCs may never receive an ML-KEM firmware update — that limits your wave plan.",
    cite: ["NIST IR 8547 §3.5", "FIPS 140-3", "NSA CNSA 2.0 §3"],
    ladder: [
      rung(0, "HSMs / TPMs in use are RSA-only; no vendor PQC roadmap."),
      rung(1, "Inventoried HSM models; PQC roadmap requested from vendors."),
      rung(2, "Vendor has confirmed PQC firmware path with date; LTS contract in place."),
      rung(3, "PQC firmware available; tested in lab; rollout schedule signed off."),
      rung(4, "PQC firmware in production; legacy slots fenced off and monitored."),
    ],
  },
  {
    id: "supplier-cbom",
    name: "Supplier CBOM ingestion",
    why: "Most OT crypto is in vendor firmware. If suppliers don't ship a CBOM, you're guessing.",
    cite: ["NCCoE SP 1800-38B §4.4", "CISA QR §3.2"],
    ladder: [
      rung(0, "No CBOM clauses in supplier contracts; vendors reply 'AES-256, that's all you need'."),
      rung(1, "CBOM requested in next-RFP only; existing contracts unchanged."),
      rung(2, "All new RFPs require CBOM at delivery; ≥30 % of installed base has supplier CBOMs."),
      rung(3, "Standing supplier portal accepts CBOM updates; ingestion automated into your inventory."),
      rung(4, "Supplier CBOMs version-controlled & diffed continuously; algorithm drift opens a ticket."),
    ],
  },
  {
    id: "test-swap",
    name: "Algorithm-swap test coverage",
    why: "If the only test is 'production', you'll find out about a broken handshake at 02:00 on a Sunday.",
    cite: ["NCCoE SP 1800-38B §5", "NIST IR 8547 §3.6"],
    ladder: [
      rung(0, "No automated tests cover algorithm change."),
      rung(1, "Unit tests exist but cover only the configured algorithm."),
      rung(2, "Integration tests parametrise over ≥2 algorithms; CI gate."),
      rung(3, "End-to-end interop matrix (classical × hybrid × PQC) run nightly with regression alerting."),
      rung(4, "Chaos/fault injection exercises algorithm swap under load; SLO maintained."),
    ],
  },
  {
    id: "deploy-automation",
    name: "Deployment automation (rollout / rollback)",
    why: "Crypto-agility = the ability to undo. Without rolling deployment, a bad cipher suite is a bricked plant.",
    cite: ["NIST IR 8547 §3.7"],
    ladder: [
      rung(0, "Manual SSH; long change windows; no rollback plan."),
      rung(1, "Configuration management (Ansible/Puppet) covers most assets; rollback by re-pushing previous config."),
      rung(2, "Canary rollout for ≥1 segment; rollback tested."),
      rung(3, "Per-tenant / per-zone canary with automated rollback on SLO regression."),
      rung(4, "Algorithm A/B in production with progressive cutover; rollback in <5 min, tested monthly."),
    ],
  },
  {
    id: "telemetry",
    name: "Algorithm telemetry & monitoring",
    why: "You can't migrate off TLS 1.0 if you don't know how many flows still use it. Same logic for RSA-2048.",
    cite: ["NIST IR 8547 §3.8", "NCCoE SP 1800-38B §4.6"],
    ladder: [
      rung(0, "No visibility into which algorithm is used in any given session."),
      rung(1, "Logs capture algorithm in TLS handshakes for some load balancers."),
      rung(2, "Centralized dashboard shows algorithm distribution per system, refreshed daily."),
      rung(3, "Alerts fire on use of deprecated algorithms (NIST IR 8547 disallow list)."),
      rung(4, "Algorithm telemetry feeds the migration roadmap automatically; deprecated use blocks deployments."),
    ],
  },
  {
    id: "governance",
    name: "Crypto governance & ownership",
    why: "Without a named owner, the migration stalls at the first procurement signature.",
    cite: ["CISA QR §3.1", "NIST IR 8547 §3.9", "OMB M-23-02 §IV"],
    ladder: [
      rung(0, "Crypto policy doesn't exist; algorithm choices made per-project."),
      rung(1, "Crypto policy drafted; ownership unclear."),
      rung(2, "Named cryptographic-agility owner (CISO-delegated); approved policy with exception process."),
      rung(3, "Cross-functional crypto board (security, OT, vendor mgmt, audit) meets quarterly."),
      rung(4, "Policy iterates against telemetry; exception process measured (count, MTTR, root cause)."),
    ],
  },
  {
    id: "incident-response",
    name: "Algorithm-break incident response",
    why: "Shor day-one is the obvious case. The realistic case is an unexpected break (e.g. new attack on a lattice problem) — the playbook decides whether you have hours or weeks of exposure.",
    cite: ["NIST IR 8547 §3.10", "ENISA 2021 §6.4"],
    ladder: [
      rung(0, "No playbook; algorithm-break treated as an unprecedented event."),
      rung(1, "Generic incident-response plan exists; doesn't mention algorithm break."),
      rung(2, "Algorithm-break playbook drafted with named decision-makers and a fall-back algorithm."),
      rung(3, "Playbook tabletop-exercised annually; rollback to fall-back tested in non-prod."),
      rung(4, "Tabletop quarterly; production fallback drill at least once; MTTR target documented."),
    ],
  },
  {
    id: "supply-chain",
    name: "Supply-chain PQC contract clauses",
    why: "If your vendors aren't contractually obligated to ship PQC by 2030, your roadmap is fiction.",
    cite: ["OMB M-23-02 §V", "NSA CNSA 2.0 (2024 update)", "CISA QR §3.3"],
    ladder: [
      rung(0, "No PQC clauses in contracts; vendors carry no obligation."),
      rung(1, "PQC discussed informally with strategic vendors."),
      rung(2, "PQC roadmap and CBOM clauses in all new RFPs; existing strategic contracts amended."),
      rung(3, "Penalty / SLA clauses for missed PQC milestones; renewal gated on CNSA-2.0 readiness."),
      rung(4, "Supplier PQC posture is an audited KPI; non-compliant vendors are off the approved list."),
    ],
  },
];

export const MAX_LEVEL: MaturityLevel = 4;

export interface ScorecardSummary {
  /** Sum of selected levels. */
  totalScore: number;
  /** Maximum possible score = dimensions × MAX_LEVEL. */
  maxScore: number;
  /** Percentage 0..100. */
  pct: number;
  /** Average level across dimensions (0..4). */
  avgLevel: number;
  /** Implementation tier 1..4 derived from avgLevel: <1=Tier1, <2=Tier2, <3=Tier3, ≥3=Tier4. */
  tier: 1 | 2 | 3 | 4;
  /** Tier name aligned with NIST CSF 2.0 tier vocabulary for familiarity. */
  tierName: string;
  /** Dimensions ranked by (max - selected) desc — biggest gaps first. */
  weakest: { id: string; name: string; level: MaturityLevel; gap: number }[];
  /** Honest disclosures triggered by the data. */
  flags: string[];
  /** IDs of dimensions the caller failed to provide a level for. Empty when complete. */
  missing: string[];
}

/**
 * Score the selections. Per the HONESTY rule: any dimension WITHOUT an
 * explicit selection is reported in `missing`, NOT silently defaulted to
 * level 0. Callers (UI, tests) decide whether to render the score or
 * gate on completeness — but the missing set is always surfaced.
 */
export function summarize(selections: Record<string, MaturityLevel>): ScorecardSummary {
  const missing: string[] = [];
  let total = 0;
  let counted = 0;
  const gaps: { id: string; name: string; level: MaturityLevel; gap: number }[] = [];
  for (const d of DIMENSIONS) {
    const raw = selections[d.id];
    if (raw === undefined) {
      missing.push(d.id);
      continue;
    }
    total += raw;
    counted += 1;
    gaps.push({ id: d.id, name: d.name, level: raw, gap: MAX_LEVEL - raw });
  }
  const max = DIMENSIONS.length * MAX_LEVEL;
  const pct = (total / max) * 100;
  // Average is computed over the dimensions actually scored, so it does not
  // collapse toward zero just because the user has not yet rated everything.
  const avg = counted === 0 ? 0 : total / counted;
  const tier: 1 | 2 | 3 | 4 = avg < 1 ? 1 : avg < 2 ? 2 : avg < 3 ? 3 : 4;
  const tierName = ["", "Partial", "Risk-Informed", "Repeatable", "Adaptive"][tier];

  const flags: string[] = [];
  if (missing.length > 0) {
    flags.push(`Scorecard incomplete: ${missing.length} of ${DIMENSIONS.length} dimensions have no explicit selection (${missing.join(", ")}). Score, percentage, and tier are calculated only from rated dimensions; do NOT publish until every dimension is rated.`);
  }
  // HONESTY: structural risks are only meaningful for dimensions the user has
  // actually rated. Read selections explicitly so an unset dimension does not
  // silently look like an L0.
  const inv = selections["inventory"];
  if (inv !== undefined && inv < 2) flags.push("Inventory completeness <2: any other dimension's score is hypothetical until you can see what you actually run.");
  const supplier = selections["supplier-cbom"];
  if (supplier !== undefined && inv !== undefined && supplier < 2 && inv >= 3) flags.push("Inventory ≥3 but supplier CBOM <2: your visibility ends at your vendor's source code — flag in audit.");
  const ir = selections["incident-response"];
  if (ir !== undefined && missing.length === 0 && avg >= 3 && ir < 2) flags.push("High overall maturity but no algorithm-break playbook: a single CRYSTALS-Kyber attack disclosure would expose this.");
  const cert = selections["cert-lifecycle"];
  const proto = selections["protocol-nego"];
  if (cert !== undefined && proto !== undefined && proto >= 3 && cert < 2) flags.push("Protocol negotiation ≥3 but cert lifecycle <2: you can negotiate hybrid suites but cannot rotate the certs that carry them.");

  return {
    totalScore: total,
    maxScore: max,
    pct,
    avgLevel: avg,
    tier,
    tierName,
    weakest: gaps.sort((a, b) => b.gap - a.gap),
    flags,
    missing,
  };
}
