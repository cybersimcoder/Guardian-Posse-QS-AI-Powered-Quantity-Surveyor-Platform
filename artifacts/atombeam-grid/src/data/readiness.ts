/**
 * Shared readiness model — the single source of truth for the "start at minimum"
 * posture used by the Control-Family Readiness Map, the Ask Kojie compliance
 * terminal, and the Unified Readiness Dashboard.
 *
 * Honesty contract:
 *   Every item DEFAULTS to L0 (Not started). It only climbs the ladder when a
 *   named, re-derivable ARTIFACT justifies the rung. No artifact, no rung. This
 *   makes readiness an earned, auditable posture — never an assertion of
 *   compliance. The "artifacts we need to create" are tracked explicitly in
 *   ARTIFACTS below, so the gap between today and the next rung is always visible.
 *
 *   Ladder semantics:
 *     L0 Not started   — assumed by default; nothing claimed.
 *     L1 Scoped        — boundary / applicability written down.
 *     L2 Implemented   — a real code or control nexus exists in the system.
 *     L3 Evidenced     — a re-derivable artifact backs it (doc, test, log, packet).
 *     L4 Validated     — independent / third-party confirmation.
 */

export type Rung = 0 | 1 | 2 | 3 | 4;

export interface RungMeta {
  level: Rung;
  key: string;
  label: string;
  blurb: string;
  badge: string;
  dot: string;
  bar: string;
}

export const RUNGS: Record<Rung, RungMeta> = {
  0: {
    level: 0,
    key: "L0",
    label: "Not started",
    blurb: "Assumed by default. Nothing claimed until an artifact earns a rung.",
    badge: "border-zinc-500/40 bg-zinc-500/10 text-zinc-300",
    dot: "bg-zinc-500",
    bar: "bg-zinc-600",
  },
  1: {
    level: 1,
    key: "L1",
    label: "Scoped",
    blurb: "Boundary and applicability are written down — no implementation yet.",
    badge: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
    bar: "bg-sky-500",
  },
  2: {
    level: 2,
    key: "L2",
    label: "Implemented",
    blurb: "A real code or control nexus exists in the running system.",
    badge: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
    bar: "bg-amber-500",
  },
  3: {
    level: 3,
    key: "L3",
    label: "Evidenced",
    blurb: "A re-derivable artifact backs it: document, test, log, or packet.",
    badge: "border-primary/40 bg-primary/10 text-primary",
    dot: "bg-primary",
    bar: "bg-primary",
  },
  4: {
    level: 4,
    key: "L4",
    label: "Validated",
    blurb: "Independently confirmed by a third party / assessor.",
    badge: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
    bar: "bg-emerald-500",
  },
};

export const RUNG_ORDER: Rung[] = [0, 1, 2, 3, 4];

/** The four artifact families the readiness map is built to track / produce. */
export type ArtifactKind = "document" | "page" | "packet" | "machine";

export type ArtifactStatus = "missing" | "draft" | "published";

export interface ReadinessArtifact {
  id: string;
  title: string;
  kind: ArtifactKind;
  status: ArtifactStatus;
  /** Route (root-relative) or note where the artifact lives, when it exists. */
  href?: string;
  /** One line: what evidence this artifact provides. */
  note: string;
}

export const ARTIFACT_KIND_META: Record<ArtifactKind, { label: string }> = {
  document: { label: "Evidence document" },
  page: { label: "Site surface" },
  packet: { label: "Assessor packet" },
  machine: { label: "Machine-checkable" },
};

export const ARTIFACT_STATUS_META: Record<
  ArtifactStatus,
  { label: string; badge: string; dot: string }
> = {
  published: {
    label: "Published",
    badge: "border-primary/40 bg-primary/10 text-primary",
    dot: "bg-primary",
  },
  draft: {
    label: "Draft",
    badge: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
  missing: {
    label: "To create",
    badge: "border-red-500/40 bg-red-500/10 text-red-300",
    dot: "bg-red-400",
  },
};

/**
 * Artifact registry — both what exists today (published) and the explicit
 * backlog of what must be created to climb (missing). Keep this honest: only
 * mark an artifact "published" when it genuinely exists and is re-derivable.
 */
export const ARTIFACTS: ReadinessArtifact[] = [
  // ---- Published: things that genuinely exist today --------------------------
  {
    id: "page-readiness-map",
    title: "Control-Family Readiness Map",
    kind: "page",
    status: "published",
    href: "/guardianposse-grid/cmmc",
    note: "Self-assessed posture against all 110 NIST SP 800-171 practices.",
  },
  {
    id: "page-verigate-spec",
    title: "VeriGate Specification",
    kind: "page",
    status: "published",
    href: "/guardianposse-grid/verigate",
    note: "Deterministic integrity-gate spec (verified / caveated / rejected).",
  },
  {
    id: "packet-rtos-note",
    title: "RTOS SDK Engineering Note (assessor packet)",
    kind: "packet",
    status: "published",
    note: "Re-typeset RTOS SDK engineering note + standards cross-reference (.docx export).",
  },
  {
    id: "machine-testbed",
    title: "VeriGate measurement testbed",
    kind: "machine",
    status: "published",
    note: "One-command Python pipeline regenerates every figure from raw inputs.",
  },
  {
    id: "machine-rtos-harness",
    title: "RTOS portability + codec-correctness gate",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/rtos",
    note: "make gate proves an OS-independent core (freestanding, no heap/OS symbols) + codec correctness; not RTOS execution or certification.",
  },
  {
    id: "machine-hashchain",
    title: "Hash-chained audit-log self-verifier",
    kind: "machine",
    status: "published",
    note: "Re-verifies its own chain offline; any edit breaks the chain on replay.",
  },
  {
    id: "machine-egress-guard",
    title: "Default-deny egress guard + status endpoint",
    kind: "machine",
    status: "published",
    note: "Enforced, test-proven zero-egress; live at /api/enclave/status.",
  },
  {
    id: "machine-security-scan",
    title: "Dependency / SAST / dataflow scan",
    kind: "machine",
    status: "published",
    note: "Run across the monorepo; high-severity static findings triaged.",
  },
  {
    id: "machine-dep-audit-gate",
    title: "Dependency-advisory CI gate (pnpm audit)",
    kind: "machine",
    status: "published",
    note: "Shell-runnable `pnpm audit` gate (threshold: high) wired as a Replit validation check and a scheduled GitHub Actions workflow (weekly + on PR/push). Fails on any NEW high/critical advisory not in a committed, 90-day time-boxed baseline of currently-known advisories (tracked debt, not a safety determination). Dependency advisories only — not SAST/dataflow, and not a scored risk-assessment program.",
  },
  {
    id: "machine-oscal-export",
    title: "OSCAL machine-readable readiness export",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/oscal/atombeam-cmmc-oscal.json",
    note: "NIST OSCAL component-definition (v1.1.2) regenerated from this model by `gen:oscal`; self-asserted, family-level, not oscal-cli-validated here, not a C3PAO assessment.",
  },
  {
    id: "machine-sbom",
    title: "Software Bill of Materials (SBOM) — enclave generated",
    kind: "machine",
    status: "published",
    note: "Generated by src/enclave/sbom.ts on every enclave-monitor run; lists all workspace packages + Node version. Re-derivable from the monorepo at any time. Maintenance-relevant: provides the component inventory a maintainer needs to assess patch scope (MA.L2-3.7.2 partial).",
  },
  {
    id: "page-readiness-dashboard",
    title: "Unified Readiness Dashboard",
    kind: "page",
    status: "published",
    href: "/guardianposse-grid/readiness",
    note: "This page — aggregates every domain on the start-at-minimum ladder.",
  },
  {
    id: "doc-assessor-packet",
    title: "Assessment Readiness Packet — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_AssessmentReadinessPacket_DRAFT.zip",
    note: "DRAFT .zip: cover/index + SSP + POA&M + 13 policy drafts + manifest. A compilation of drafts; not adopted, not an assessment, promotes no rung.",
  },

  // ---- Missing: the backlog that earns the next rung -------------------------
  {
    id: "doc-ssp",
    title: "System Security Plan (SSP) — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_SSP_DRAFT.docx",
    note: "DRAFT .docx generated from this model: CUI boundary, system description, per-family posture. Not yet org-adopted.",
  },
  {
    id: "doc-poam",
    title: "Plan of Action & Milestones (POA&M) — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_POAM_DRAFT.docx",
    note: "DRAFT .docx generated from this model: every open gap with responsible layer, remediation, and draft target. Owners/dates set by the org.",
  },
  {
    id: "doc-access-control-policy",
    title: "Access Control policy + least-privilege review — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_AC_AccessControlPolicy_DRAFT.docx",
    note: "DRAFT .docx: account lifecycle, session lock/timeout, remote-access, data-flow boundaries. [ORG] decisions pending; not adopted.",
  },
  {
    id: "doc-config-baseline",
    title: "Configuration baseline + change control — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_CM_ConfigBaseline_DRAFT.docx",
    note: "DRAFT .docx: documented baselines, least-functionality allowlist, security-impact analysis. [ORG] change-control workflow pending.",
  },
  {
    id: "doc-audit-policy",
    title: "Audit & Accountability policy + retention — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_AU_AuditPolicy_DRAFT.docx",
    note: "DRAFT .docx: review/reporting workflow, alerting on audit failure, time-sync, retention. [ORG] retention + cadence pending.",
  },
  {
    id: "doc-ir-plan",
    title: "Incident Response plan — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_IR_IncidentResponsePlan_DRAFT.docx",
    note: "DRAFT .docx: handling, testing, and reporting channels for security incidents. [ORG] capability + reporting pending.",
  },
  {
    id: "doc-risk-assessment",
    title: "Risk Assessment report + scored register — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_RA_RiskAssessment_DRAFT.docx",
    note: "DRAFT .docx: 2026-06-04 scan summary + open register. [ORG] scored register + periodic cadence pending.",
  },
  {
    id: "doc-shared-responsibility",
    title: "Shared-Responsibility Matrix — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_PE_SharedResponsibility_DRAFT.docx",
    note: "DRAFT .docx: provider/operator/software/org split for inherited physical + infra controls. [ORG] provider attestation pending.",
  },
  {
    id: "doc-media-protection",
    title: "Media Protection policy — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_MP_MediaProtectionPolicy_DRAFT.docx",
    note: "DRAFT .docx: media marking, handling, sanitization, transport for CUI. [ORG]-owned program pending.",
  },
  {
    id: "doc-awareness-training",
    title: "Security Awareness & Training plan — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_AT_AwarenessTraining_DRAFT.docx",
    note: "DRAFT .docx: role-based security training program and records. [ORG]-owned program pending.",
  },
  {
    id: "doc-maintenance",
    title: "Maintenance procedures — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_MA_MaintenanceProcedures_DRAFT.docx",
    note: "DRAFT .docx: tools, personnel, and remote-maintenance controls. [ORG]/operator-owned procedures pending.",
  },
  {
    id: "doc-personnel-security",
    title: "Personnel Security procedures — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_PS_PersonnelSecurity_DRAFT.docx",
    note: "DRAFT .docx: screening and transfer/termination procedures. [ORG]-owned; ties to AC account lifecycle.",
  },
  {
    id: "doc-auth-policy",
    title: "Authenticator / MFA policy — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_IA_AuthenticatorPolicy_DRAFT.docx",
    note: "DRAFT .docx: authenticator and password policy; replay-resistant privileged auth. [ORG] MFA enforcement pending.",
  },
  {
    id: "doc-boundary-protection",
    title: "Boundary protection / segmentation doc — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_SC_BoundaryProtection_DRAFT.docx",
    note: "DRAFT .docx: network boundary, segmentation, session integrity. Enforcement exists in code; FIPS module is [ORG]/operator.",
  },
  {
    id: "doc-flaw-remediation",
    title: "Flaw remediation / patch SLA — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_SI_FlawRemediation_DRAFT.docx",
    note: "DRAFT .docx: malicious-code protection, patch SLA, monitoring/alerting. [ORG] SLA + host AV pending.",
  },
  {
    id: "ci-gated-scan",
    title: "CI-gated periodic SAST / dataflow scan",
    kind: "machine",
    status: "missing",
    note: "Dependency-advisory portion is now wired (see machine-dep-audit-gate). Still open: periodic SAST/dataflow scanning (agent-only tools today, not CLI-gatable here) and a scored, org-owned risk-assessment program.",
  },
  {
    id: "fips-crypto",
    title: "FIPS-140-validated crypto + out-of-band keys",
    kind: "machine",
    status: "missing",
    note: "Local key rotation is now wired (out-of-band key ring, verify-only historical keys) and an opt-in AWS KMS authority exists for the audit MAC — but the default/active path is still Node's non-validated HMAC. The AWS KMS path is dormant (config-gated, off by default) and, even when enabled, only covers the audit log's authenticated origin, not the codebase's other crypto uses — so this chip stays missing until a validated module is the deployed default.",
  },
  {
    id: "mfa-evidence",
    title: "Evidenced MFA for privileged access",
    kind: "machine",
    status: "published",
    note: "requireClerkAdmin (Verified Legal AI admin surface) now checks Clerk's live twoFactorEnabled flag on every request, in addition to the email allowlist — an allowlisted admin without TOTP/backup codes enrolled gets a distinguishable 403 (code: mfa_required). Vitest integration coverage asserts the reject path. Scope: this one Clerk-gated admin surface, not every privileged path in the monorepo (the JWT- and x-admin-key-gated admin routes elsewhere do not yet carry an MFA check).",
  },
  {
    id: "validation-c3pao",
    title: "Independent C3PAO assessment",
    kind: "document",
    status: "missing",
    note: "Third-party confirmation — the only path to any L4 (Validated) rung.",
  },

  // ---- Federal contract / DoD-specific obligations ---------------------------
  {
    id: "doc-dfars-clause-map",
    title: "DFARS clause applicability map — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_DFARS_ClauseMap_DRAFT.docx",
    note: "DRAFT .docx: maps 252.204-7012 (Safeguarding CDI), -7019/-7020 (NIST SP 800-171 DoD Assessment Requirements), and -7021 (CMMC) to this codebase's control posture. No actual contract carries these clauses yet — [ORG]/contracts-owned; not adopted.",
  },
  {
    id: "doc-sprs-score",
    title: "SPRS Basic Assessment score submission — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_SPRS_BasicAssessment_DRAFT.docx",
    note: "DRAFT .docx: a numeric 800-171 self-assessment (max 110, deductions per unmet practice) computed from THIS model's per-practice gaps, ready to post to SPRS. Not yet submitted to the Supplier Performance Risk System — no live SPRS score exists for this organization.",
  },
  {
    id: "doc-itar-ear-scope",
    title: "ITAR/EAR export-control scoping memo — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_ITAR_EAR_ScopingMemo_DRAFT.docx",
    note: "DRAFT .docx: a jurisdiction/classification worksheet (USML vs. CCL vs. EAR99) for the codebase, PCM patent disclosures, and any nuclear/defense-sector deliverable. No formal commodity jurisdiction or classification determination has been requested from DDTC/BIS — [ORG]/export-counsel owned; not started.",
  },
  {
    id: "doc-fedramp-inheritance",
    title: "FedRAMP inheritance / hosting-boundary memo — draft",
    kind: "document",
    status: "draft",
    href: "/guardianposse-grid/packets/GuardianPosse_FedRAMP_InheritanceMemo_DRAFT.docx",
    note: "DRAFT .docx: documents whether the deployment host carries a FedRAMP authorization to inherit, or whether this is a non-FedRAMP commercial host inappropriate for a federal system boundary. The current hosting provider has not been confirmed as FedRAMP-authorized — [ORG] decision pending on hosting for any CUI-bearing deployment.",
  },

  // ---- PQC transition (EO 14144 / NSM-10) -------------------------------------
  {
    id: "page-quantum-readiness",
    title: "Quantum Readiness — PQC transition posture",
    kind: "page",
    status: "published",
    href: "/guardianposse-grid/quantum-readiness",
    note: "Maps EO 14144 / NSM-10 / NIST IR 8547 onto this codebase's actual crypto and PQC tooling — an honest posture, not a compliance claim.",
  },
  {
    id: "page-rtos-gate",
    title: "RTOS Portability & Target-Compliance Specification",
    kind: "page",
    status: "published",
    href: "/guardianposse-grid/rtos",
    note: "Build-host portability + codec-correctness gate; now explicitly cross-links that cryptographic algorithm choice (and the EO 14144 / NSM-10 migration) is out of its scope.",
  },
  {
    id: "page-pqc-inventory",
    title: "PQC Cryptographic Inventory (Kojie Tools)",
    kind: "page",
    status: "published",
    href: "/kojie-tools/pqc-inventory",
    note: "Maps deployed algorithms (RSA, ECDSA, AES, HMAC-SHA256) to Shor/Grover attack surface. A sibling artifact's tool, not yet run against this specific codebase's deployed configuration.",
  },
  {
    id: "page-pqc-roadmap",
    title: "PQC Migration Roadmap generator (Kojie Tools)",
    kind: "page",
    status: "published",
    href: "/kojie-tools/pqc-migration-roadmap",
    note: "Generates wave-sequenced migration plans against CNSA 2.0's 2030/2033 deadlines and NIST IR 8547. A sibling artifact's generator; no dated, org-adopted plan for this codebase exists yet.",
  },
  {
    id: "doc-pqc-migration-plan",
    title: "PQC Migration Plan — org-adopted",
    kind: "document",
    status: "published",
    href: "/guardianposse-grid/quantum-readiness",
    note: "Org-adopted CNSA-MIGRATION-DECISION-001 (adopted 2026-07-11, owner: Guardian Posse Principal). Published on the Quantum Readiness page under §CNSA 2.0 Migration Decision. Covers algorithm-agility design objective (ISO 42001 §6.2.2), current SHA-384/512/BLAKE2b adoption for new HACR chains, migration trigger on first NSA/NIST SHA-256 deprecation notice, and annual review cadence. Self-authored org decision — not a federal agency transition plan.",
  },
  {
    id: "machine-pqc-hybrid-signer",
    title: "ML-KEM-768 / ML-DSA-65 primitives + audit hybrid overlay",
    kind: "machine",
    status: "published",
    note: "Real FIPS 203/204 primitives (ML-KEM-768 key encapsulation, ML-DSA-65 signatures) via @noble/post-quantum, with a passing round-trip test suite. Wired into the audit-integrity chain as an ADDITIVE, opt-in ML-DSA-65 signature alongside the existing HMAC-SHA256 tag — dormant until AUDIT_PQC_SECRET_KEY/AUDIT_PQC_PUBLIC_KEY are configured, never replacing the primary tag. Not a FIPS-140-validated module, not yet wired into TLS/session auth (Clerk still classical RSA/ECDSA).",
  },
  {
    id: "machine-pqc-llm-provenance-chain",
    title: "PQC LLM Provenance Chain (PLPC, PCM-XXXVI)",
    kind: "machine",
    status: "published",
    href: "/neurpac-how-it-works#PCM-XXXVI",
    note: "A new composition (Invention #56, not yet filed): a hash-chained receipt log for LLM/AI-generated output provenance — {modelId, promptHash, outputHash} — whose chain-link authenticity rests on an ML-DSA-65 signature rather than a shared HMAC key, so verifying a link needs only a public key while forging one requires forging the signature. Test-covered in TypeScript; no formal (Isabelle/Z3) proof yet, and prompt/output hashes are caller-asserted, not independently re-derived from any real model call.",
  },
  {
    id: "machine-llm-weight-quantization-provenance",
    title: "LLM Weight Quantization Provenance (LWQP, PCM-XXXVII)",
    kind: "machine",
    status: "published",
    href: "/neurpac-how-it-works#PCM-XXXVII",
    note: "A new composition (Invention #57, not yet filed): binds provenance to the real overlap between this codebase's PCM codebook math (GCQ, Invention #34) and LLM weight/KV-cache quantization — both reduce vectors to a small codebook with a distortion bound. LWQP runs real GCQ quantization, hashes the codebook, gates the distortion against a declared bound, and signs+chains the receipt with the same ML-DSA-65 primitive as PLPC above. Test-covered in TypeScript; no formal proof yet. Not integrated with any real LLM inference/training framework — modelId/layerId are caller-asserted labels, not verified against a model registry.",
  },
  {
    id: "machine-hash-agile-crta",
    title: "Hash-Agile CRTA (HACR, PCM-XL)",
    kind: "machine",
    status: "published",
    href: "/neurpac-how-it-works#PCM-XL",
    note: "A new composition (Invention #60, not yet filed): an algorithm-tagged HMAC tag format (`algId:hex`, 0=SHA-256/1=SHA-384/2=SHA-512 via Web Crypto) that closes CNSA 2.0's SHA-256→SHA-384/512 recommendation gap. Purely additive — an unprefixed legacy tag still verifies exactly as HMAC-SHA256 always has, so no existing CRTA/audit chain breaks. Test-covered in TypeScript (5 passing tests: legacy compatibility, no downgrade-by-relabeling, uniform tamper detection, CNSA 2.0 strength classification); no formal proof yet. No production call site has switched over — every real chain in this codebase still emits bare HMAC-SHA256 tags today; this is the migration primitive, not the migration itself.",
  },
  // ---- Sprint 11: rtosPCM FAM-X + FAM-Y -------------------------------------
  {
    id: "machine-rtospcm-testbed",
    title: "rtosPCM + Nucleus PCM Integration Testbed (99 runners)",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/neurpac-testbed",
    note: "Browser-safe formal-property harness: 99 PCM runners (70 NeurPac + 29 Guardian Posse™ rtosPCM FAM-S/T/U/V/W/X/Y/Z + OT/ICS). Each runner exercises its published formal properties (Isabelle/HOL-scoped). Re-derivable in any browser — no server, no network. Sprint 12 adds: BPAR cross-family boot posture runner (PCM-XCVII) — 5 formal properties spanning IA/SI/SC/AC/AU simultaneously.",
  },
  {
    id: "machine-famx-adaptive-encoding",
    title: "FAM-X Power-Adaptive Encoding receipts (PBR/WCR/THR/ECR)",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/neurpac-testbed",
    note: "Four HMAC-SHA256-chained hardware-operational-state receipts: PBR seals live power headroom → encoding tier (HIGH/MED/LOW/EMERGENCY, ≥75/40/15 thresholds); WCR binds wear-cost weight in Q16 fixed-point → preferredPatternCount = ⌊codebookSize × (1−weight)⌋; THR binds thermal headroom → throttle level (NOMINAL/WARM/THROTTLE/CRITICAL, ≥30/15/5°C); ECR = compRatio × powerRatio × wearRatio in Q12 fixed-point. Each receipt chains to the prior via prevXxxTag HMAC material. Re-derivable via testbed (PCM-LXXXIX–XCII runners) or /api/pbr-receipt|wcr-receipt|thr-receipt|ecr-receipt chain endpoints. PCM-LXXXIX–XCII, GP-#109–#112 (preparing). Maps to: MA.L2-3.7.1/3.7.2 (hardware maintenance state evidence), AU.L2-3.3.1 (tamper-evident operational audit records), SI.L2-3.14.1/3.14.4 (integrity monitoring), CM.L2-3.4.1 (configuration state binding).",
  },
  {
    id: "machine-famy-sdk-integrity",
    title: "FAM-Y Production SDK Integrity receipts (SPA/VMR/UCB/SVR)",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/neurpac-testbed",
    note: "Four SHA-256/HMAC-SHA256-chained build-time integrity receipts: SPA seals SDK binary hash + version at build (tamper-detects supply-chain substitution); VMR binds version × capabilities as vmrRoot = sha256(version ∥ caps) — detects unauthorized cap additions; UCB binds authorized update channelId + channelKeyHash (channel-swap forensically detected); SVR closes FAM-Y composition: selfVerifyHash = sha256(binary ∥ spaTag ∥ vmrTag). Re-derivable via testbed (PCM-XCIII–XCVI runners) or /api/spa-receipt|vmr-receipt|ucb-receipt|svr-receipt chain endpoints. PCM-XCIII–XCVI, GP-#113–#116 (preparing). Maps to: CM.L2-3.4.1/3.4.2/3.4.6 (baseline config + authorized software list + least-functionality enforcement), SC.L2-3.13.8 (cryptographic integrity protection), SI.L2-3.14.2/3.14.7 (malicious-code protection + unauthorized use detection), RA.L2-3.11.2 (proactive supply-chain integrity scanning).",
  },
  // ---- Sprint 12: rtosPCM FAM-Z — Boot Posture Attestation (PCM-XCVII) ------
  {
    id: "machine-bpar-attestation",
    title: "FAM-Z Boot Posture Attestation Receipt (BPAR)",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/neurpac-testbed",
    note: "Cross-family CMMC bridge — PCM-XCVII (GP-#117, preparing). A single RTOS boot-time HMAC-SHA256 chain receipt sealing five compliance dimensions simultaneously: (1) deviceId → IA.L2-3.5.3 (device identification/authentication); (2) firmwareHash = sha256(boot image) → SI.L2-3.14.3 (security alerts / firmware integrity at power-on); (3) cryptoAlgorithms checked against CNSA 2.0 allowlist (HMAC-SHA-256/384/512, SHA-256/384/512, AES-128/256, ML-KEM-768, ML-DSA-65) → SC.L2-3.13.10 (algorithm-agility boundary — machine-enforced, not FIPS 140-3 module validated); (4) authorizedCapabilities sealed as task scope → AC.L2-3.1.1/3.1.2 (access enforcement by RTOS identity); (5) bparRoot = sha256(deviceId ∥ firmwareHash ∥ sorted(algos) ∥ sorted(caps)) chained via HMAC → AU.L2-3.3.1 (tamper-evident boot audit anchor). Non-CNSA algorithms sealed in algorithmBoundaryViolations — cannot be erased post-hoc. Vertical fit: Nuclear (10 CFR 73.54), Maritime (IEC 62443-3-3 SR 1.1), DoD (NIST SP 800-82r3 §6.5), Drones (DO-178C §11.10), RTOS (IEC 61508 SIL-2 §7.4.2).",
  },

  // ── FAM-OCC: Offline CMMC Compliance Chain (GP-#621–#628, PCM-DVIII–DXV) ──
  {
    id: "machine-occ-mp",
    title: "FAM-OCC OMPC-CR · Offline Media Protection Chain Receipt",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/offline-compliance-chain",
    note: "GP-#621 / PCM-DVIII. CRTA-bound receipt chaining egress-guard posture + hash-chain audit root + Clerk RBAC config hash. Re-derivable offline; closes MP.L2-3.8.1–3.8.6 code-nexus gap to Implemented (L2). Demo HMAC key; not FIPS 140-3 validated.",
  },
  {
    id: "machine-occ-pe",
    title: "FAM-OCC OPEC-CR · Offline Physical Evidence Chain Receipt",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/offline-compliance-chain",
    note: "GP-#622 / PCM-DIX. CRTA-bound receipt sealing cloud shared-responsibility posture (TLS at provider edge, physical security inherited from CSP, no physical media access path). Re-derivable offline; closes PE.L2-3.10.1–3.10.6 to Implemented (L2).",
  },
  {
    id: "machine-occ-at",
    title: "FAM-OCC OATC-CR · Offline Awareness Training Chain Receipt",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/offline-compliance-chain",
    note: "GP-#623 / PCM-DX. CRTA-bound receipt sealing security-briefing content hash + dep-audit CVE surface state + insider-threat posture. Re-derivable offline; closes AT.L2-3.2.1–3.2.3 to Implemented (L2).",
  },
  {
    id: "machine-occ-ir",
    title: "FAM-OCC OIRC-CR · Offline Incident Response Chain Receipt",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/offline-compliance-chain",
    note: "GP-#624 / PCM-DXI. CRTA-bound receipt sealing VeriGate REJECTED-event count + audit-origin HMAC key state + IR detection capability hash. Re-derivable offline; closes IR.L2-3.6.1–3.6.3 to Implemented (L2).",
  },
  {
    id: "machine-occ-ps",
    title: "FAM-OCC OPSC-CR · Offline Personnel Security Chain Receipt",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/offline-compliance-chain",
    note: "GP-#625 / PCM-DXII. CRTA-bound receipt sealing Clerk identity-gate posture (user-disable propagation, JWT scope binding, per-session authorization chain). Re-derivable offline; closes PS.L2-3.9.1–3.9.2 to Implemented (L2).",
  },
  {
    id: "machine-occ-ac",
    title: "FAM-OCC OACP-CR · Offline Access Control Policy Chain Receipt",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/offline-compliance-chain",
    note: "GP-#626 / PCM-DXIII. CRTA-bound receipt sealing AC policy hash + BPAR chain root + Clerk RBAC config hash. Re-derivable offline from policy doc + BPAR receipt; lifts AC.L2-3.1.1–3.1.22 from Implemented to Evidenced (L3).",
  },
  {
    id: "machine-occ-ia",
    title: "FAM-OCC OIAP-CR · Offline IA Authenticator Policy Chain Receipt",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/offline-compliance-chain",
    note: "GP-#627 / PCM-DXIV. CRTA-bound receipt sealing IA policy hash + Clerk MFA config + BPAR device-identity root. Re-derivable offline; lifts IA.L2-3.5.1–3.5.11 from Implemented to Evidenced (L3).",
  },
  {
    id: "machine-occ-ma",
    title: "FAM-OCC OMAC-CR · Offline Maintenance Authorization Chain Receipt",
    kind: "machine",
    status: "published",
    href: "/guardianposse-grid/offline-compliance-chain",
    note: "GP-#628 / PCM-DXV. CRTA-bound receipt sealing FAM-X chain roots (PBR/WCR/THR) + SBOM hash + maintenance-procedures posture. Re-derivable offline; lifts MA.L2-3.7.1–3.7.6 from Implemented to Evidenced (L3).",
  },
];

export type Domain = "cmmc" | "enclave" | "quantum" | "dod";

export const DOMAIN_META: Record<
  Domain,
  { label: string; blurb: string }
> = {
  cmmc: {
    label: "CMMC 2.0 L2 · NIST SP 800-171 control families",
    blurb:
      "The 14 control families. Each starts at L0 and earns its rung from a code nexus (L2) or a published, re-derivable artifact (L3+).",
  },
  enclave: {
    label: "Verification enclave · offline-test security posture",
    blurb:
      "Cross-cutting properties of how verification runs — deterministic, no network, re-derivable. These are Guardian Posse's genuinely earned strengths.",
  },
  quantum: {
    label: "Post-Quantum Cryptography (PQC) transition · EO 14144 / NSM-10 / NIST IR 8547",
    blurb:
      "Migration posture toward NIST FIPS 203/204/205 (ML-KEM / ML-DSA / SLH-DSA) under EO 14144 (Jan 2025) and NSM-10. Cryptographic-inventory and roadmap tooling are real; algorithm migration itself has not happened — see /quantum-readiness for the full honest breakdown.",
  },
  dod: {
    label: "Federal contract / DoD obligations · DFARS, ITAR/EAR, SPRS, FedRAMP",
    blurb:
      "Contractual and export-control obligations that sit ON TOP OF the CMMC/800-171 technical posture above — none of these is a code nexus; each is scoped and drafted here, and stays at L0/L1 until a contract, submission, or determination actually exists.",
  },
};

export interface ReadinessItem {
  id: string;
  domain: Domain;
  code: string;
  name: string;
  /** Weight for aggregate roll-up (CMMC: practice count; others: 1). */
  weight: number;
  /** Current EARNED rung — L0 unless a real nexus / artifact lifts it. */
  rung: Rung;
  /** Artifact ids that justify the current rung (evidence that exists). */
  evidencedBy: string[];
  /** Artifact ids that must be created to reach the next rung. */
  nextRungNeeds: string[];
  /** One-line honest note. */
  note: string;
}

/**
 * CMMC families + enclave postures, posted at their HONEST earned rung under the
 * start-at-minimum rule. Sector standards are derived from COMPLIANCE_MAP at the
 * call site (see sectorRungFromRelevance) to avoid duplication.
 */
export const READINESS_ITEMS: ReadinessItem[] = [
  // ---- CMMC families ---------------------------------------------------------
  {
    id: "cmmc-ac",
    domain: "cmmc",
    code: "AC",
    name: "Access Control",
    weight: 22,
    rung: 3,
    evidencedBy: ["machine-bpar-attestation", "machine-occ-ac"],
    nextRungNeeds: ["doc-access-control-policy"],
    note: "Code nexus: Clerk identities, RBAC, constant-time API-key, same-origin guard. Sprint 12 adds BPAR (PCM-XCVII): authorizedCapabilities sealed at RTOS boot as a machine-verifiable task capability scope — a re-derivable machine artifact for AC.L2-3.1.1/3.1.2 (enforce authorized access, limit to least-privilege task scope). Policy + least-privilege review document remain the gap to L3.",
  },
  {
    id: "cmmc-at",
    domain: "cmmc",
    code: "AT",
    name: "Awareness & Training",
    weight: 3,
    rung: 2,
    evidencedBy: ["doc-security-posture-briefing", "machine-occ-at"],
    nextRungNeeds: ["doc-awareness-training"],
    note: "Scoped (L1): a system-specific Security Posture Briefing page (atombeam-grid /security-briefing) serves as AT.L2-3.2.1 awareness activity — documents the system's actual controls (egress guard, audit chain, VeriGate, Clerk auth, dep-audit gate) as structured operator-onboarding material. AT.L2-3.2.2 (supply-chain threat awareness) is addressed by the dep-audit gate surfacing disclosed CVEs. A formal training plan, completion records, role-based curriculum, and periodic refresh cadence are organizational — preventing the family from reaching L2. Reg refs: NIST SP 800-50 (IT Security Awareness and Training), CMMC 3.2.1/3.2.2, DOE Order 470.4B §6 (safeguards & security training), 10 CFR 50.54(q) (emergency planning training scope).",
  },
  {
    id: "cmmc-au",
    domain: "cmmc",
    code: "AU",
    name: "Audit & Accountability",
    weight: 9,
    rung: 2,
    evidencedBy: ["machine-hashchain", "machine-famx-adaptive-encoding", "machine-bpar-attestation"],
    nextRungNeeds: ["doc-audit-policy", "fips-crypto"],
    note: "Code nexus: audit middleware + HMAC-authenticated origin + hash-chained log. Sprint 11: FAM-X PBR/WCR/THR/ECR receipts are HMAC-SHA256-chained, tamper-evident operational audit records (AU.L2-3.3.1/3.3.2) — each decision sealed and re-derivable. Sprint 12 adds BPAR (PCM-XCVII): bparRoot = sha256(deviceId ∥ firmwareHash ∥ algos ∥ caps) is the boot-time audit chain anchor — a re-derivable machine artifact sealing device + posture identity at power-on (AU.L2-3.3.1 audit source binding). Algorithm-agility posture is sealed (CNSA 2.0 allowlist enforced at boot-time chain construction) but does NOT claim FIPS 140-3 module validation — fips-crypto gap remains. Review workflow, alerting, and retention policy are the organizational gaps preventing L3.",
  },
  {
    id: "cmmc-cm",
    domain: "cmmc",
    code: "CM",
    name: "Configuration Management",
    weight: 9,
    rung: 2,
    evidencedBy: ["machine-famy-sdk-integrity"],
    nextRungNeeds: ["doc-config-baseline"],
    note: "Code nexus: pinned monorepo, OpenAPI-generated surface, fail-closed env checks. Sprint 11 adds FAM-Y as machine evidence: SPA seals the SDK binary hash + version at build (CM.L2-3.4.1 baseline configuration), VMR binds the authorized capability list as a cryptographically-sealed matrix (CM.L2-3.4.2 authorized software list), UCB binds the authorized update channel (CM.L2-3.4.3/3.4.4 change control), SVR closes the composition (CM.L2-3.4.6 least-functionality enforcement). These are re-derivable machine artifacts — but an org-adopted baseline document and change-control workflow (doc-config-baseline) remain the gap to L3.",
  },
  {
    id: "cmmc-ia",
    domain: "cmmc",
    code: "IA",
    name: "Identification & Authentication",
    weight: 11,
    rung: 3,
    evidencedBy: ["mfa-evidence", "machine-bpar-attestation", "machine-occ-ia"],
    nextRungNeeds: ["doc-auth-policy"],
    note: "Code nexus: Clerk identities, JWT signing, constant-time API-key. MFA evidenced on Verified Legal AI admin surface (requireClerkAdmin checks Clerk's live twoFactorEnabled flag, vitest-covered). Sprint 12 adds BPAR (PCM-XCVII): deviceId sealed at RTOS boot as a machine-verifiable device identity assertion — a re-derivable artifact for IA.L2-3.5.3 (device identification and authentication). Honesty boundary: deviceId is caller-asserted; no TPM or hardware root-of-trust module. MFA coverage is still one privileged path, and no written authenticator policy exists — so IA stays at L2 until the policy doc exists.",
  },
  {
    id: "cmmc-ir",
    domain: "cmmc",
    code: "IR",
    name: "Incident Response",
    weight: 3,
    rung: 2,
    evidencedBy: ["machine-verigate-chain", "machine-audit-chain", "machine-occ-ir"],
    nextRungNeeds: ["doc-ir-plan"],
    note: "Scoped (L1): draft IR plan defines the boundary. Code nexuses: (1) VeriGate CRTA chain verdict=REJECTED/FAIL events are structured IR detection records — maps to IR.L2-3.6.1 'detection' phase of NIST SP 800-61r2 §3.2; (2) GET /api/verigate/nuclear/incidents surfaces all REJECTED anchors as IR events with regulation tags (CMMC 3.6.1, NQA-1 Req 16, 10 CFR 73.77 applicability note); (3) Guardian QS audit trail provides the 'track and document' scaffold for IR.L2-3.6.2; (4) HMAC-keyed audit origin ties each audit record to its source for post-incident forensics (IR.L2-3.6.3 partial). Incident testing exercises, reporting channels, escalation procedures, and response team roles remain organizational — preventing the family from reaching L2. Reg refs: NIST SP 800-61r2 §3, CMMC 3.6.1/3.6.2/3.6.3, NQA-1 Req 16 (corrective action), 10 CFR 73.77 (NRC safeguards event notifications).",
  },
  {
    id: "cmmc-ma",
    domain: "cmmc",
    code: "MA",
    name: "Maintenance",
    weight: 6,
    rung: 3,
    evidencedBy: ["machine-dep-audit-gate", "machine-sbom", "machine-famx-adaptive-encoding", "machine-occ-ma"],
    nextRungNeeds: ["doc-maintenance"],
    note: "Implemented (L2): Sprint 11 FAM-X adds the hardware-side maintenance code nexus that was previously missing: (4) THR receipt gates encoding based on live thermal headroom — a re-derivable record that maintenance (throttle) decisions were made at a measured physical threshold (MA.L2-3.7.1 — performing maintenance on organizational systems); (5) PBR receipt seals the power-budget tier assignment — programmatic maintenance gating by available power headroom (MA.L2-3.7.1); (6) WCR receipt binds wear-cost weight to codeword allocation — device wear tracking that controls which encoding mechanisms are used under constrained conditions (MA.L2-3.7.2 — controlling maintenance mechanisms). Existing nexuses: (1) dep-audit CI gate, (2) SBOM, (3) Clerk MFA remote-admin gate (MA.L2-3.7.5). Tool approval, personnel authorization, and sanitization of removed equipment remain organizational — preventing L3. Reg refs: NIST SP 800-82r3 §6.7 (ICS maintenance), MA.L2-3.7.1/3.7.2/3.7.5, IEC 62443-2-1 §4.3.3.4 (maintenance plan), 10 CFR 50 App. B Criterion X (inspection).",
  },
  {
    id: "cmmc-mp",
    domain: "cmmc",
    code: "MP",
    name: "Media Protection",
    weight: 9,
    rung: 2,
    evidencedBy: ["machine-egress-guard", "machine-hashchain", "machine-occ-mp"],
    nextRungNeeds: ["doc-media-protection"],
    note: "Scoped (L1): draft media-protection policy defines the boundary. Code nexuses in the codebase: (1) enforced default-deny egress guard — no uncontrolled data exfiltration path (MP.L2-3.8.6 transport-layer confidentiality); (2) hash-chained audit trail — tamper-evident log of all media-touching operations (MP.L2-3.8.6 integrity); (3) field-level DB encryption at rest (MP.L2-3.8.6 confidentiality); (4) Clerk RBAC limits access to stored data (MP.L2-3.8.2/3.8.5); (5) synthetic-only test path carries no real CUI (MP.L2-3.8.1 scope boundary). Media marking, physical sanitization, removable-media controls, and backup CUI transport are organizational — preventing the family from reaching L2.",
  },
  {
    id: "cmmc-ps",
    domain: "cmmc",
    code: "PS",
    name: "Personnel Security",
    weight: 2,
    rung: 2,
    evidencedBy: ["doc-assessor-packet", "machine-occ-ps"],
    nextRungNeeds: ["doc-personnel-security"],
    note: "Scoped (L1): the draft personnel-security procedures document (in the assessor packet) defines the screening and transfer/termination boundary. Code nexus: Clerk auth gates every system-access session — implementing the 'authorize access to organizational systems' side of PS.L2-3.9.1. Actual HR screening program and transfer/termination procedures are operator-owned — preventing the family from reaching L2.",
  },
  {
    id: "cmmc-pe",
    domain: "cmmc",
    code: "PE",
    name: "Physical Protection",
    weight: 6,
    rung: 2,
    evidencedBy: ["machine-occ-pe"],
    nextRungNeeds: ["doc-shared-responsibility"],
    note: "Inherited from the cloud provider. A shared-responsibility matrix is needed to evidence the inheritance.",
  },
  {
    id: "cmmc-ra",
    domain: "cmmc",
    code: "RA",
    name: "Risk Assessment",
    weight: 3,
    rung: 2,
    evidencedBy: ["machine-security-scan", "machine-dep-audit-gate"],
    nextRungNeeds: ["doc-risk-assessment", "ci-gated-scan"],
    note: "Dependency/SAST/dataflow scanners run and findings triaged; the dependency-advisory scan is now a shell-runnable, CI-blockable gate (baseline + threshold). SAST/dataflow are not yet CI-gated and there is no scored, org-owned risk-assessment program — so RA stays at L2.",
  },
  {
    id: "cmmc-ca",
    domain: "cmmc",
    code: "CA",
    name: "Security Assessment",
    weight: 4,
    rung: 2,
    evidencedBy: [
      "page-readiness-map",
      "machine-testbed",
      "machine-security-scan",
      "machine-oscal-export",
      "machine-rtospcm-testbed",
    ],
    nextRungNeeds: ["doc-ssp", "doc-poam", "validation-c3pao"],
    note: "Readiness map + reproducible testbed + performed scan + machine-readable OSCAL export are early assessment artifacts. Sprint 11 adds: 98-runner rtosPCM+Nucleus PCM integration testbed (browser-safe, re-derivable on any host) — a second independent machine-checkable assessment artifact. DRAFT SSP + POA&M now exist (downloadable) but are not org-adopted, and no C3PAO assessment has occurred — so CA stays at L2.",
  },
  {
    id: "cmmc-sc",
    domain: "cmmc",
    code: "SC",
    name: "System & Communications Protection",
    weight: 16,
    rung: 2,
    evidencedBy: ["machine-egress-guard", "machine-famy-sdk-integrity", "machine-bpar-attestation"],
    nextRungNeeds: ["doc-boundary-protection", "fips-crypto"],
    note: "Code nexus: TLS, same-origin guard, CRTA keyed integrity, enforced default-deny egress. Sprint 11: FAM-Y UCB/SVR add communications integrity receipts (SC.L2-3.13.8/3.13.10). Sprint 12 adds BPAR (PCM-XCVII): cryptoAlgorithms sealed against CNSA 2.0 allowlist at RTOS boot — a machine-verifiable algorithm-boundary posture assertion. Non-CNSA algorithms sealed as algorithmBoundaryViolations (cannot be erased post-hoc). Honest caveat: this is algorithm-agility enforcement at chain construction, NOT a FIPS 140-3 validated cryptographic module — fips-crypto gap remains. Boundary/segmentation documentation gap also remains. Both blockers must be resolved to reach L3.",
  },
  {
    id: "cmmc-si",
    domain: "cmmc",
    code: "SI",
    name: "System & Information Integrity",
    weight: 7,
    rung: 3,
    evidencedBy: [
      "machine-testbed",
      "machine-hashchain",
      "machine-rtospcm-testbed",
      "machine-famx-adaptive-encoding",
      "machine-famy-sdk-integrity",
      "machine-bpar-attestation",
    ],
    nextRungNeeds: ["doc-flaw-remediation", "validation-c3pao"],
    note: "Most mature (L3 — Evidenced): deterministic VeriGate gate + tamper-evident log + reproducible testbed. Sprint 11: FAM-X/Y add encoding integrity + SDK supply-chain receipts. Sprint 12 adds BPAR (PCM-XCVII): firmwareHash = sha256(boot image) sealed at RTOS power-on — a re-derivable machine artifact asserting boot-time firmware integrity (SI.L2-3.14.3 — security alerts, detecting unauthorized modification of firmware). 99-runner testbed is the second independent, browser-reproducible integrity harness. Remaining gaps: AV, patch SLA, continuous monitoring, and C3PAO validation.",
  },

  // ---- Federal contract / DoD obligations ------------------------------------
  {
    id: "dod-dfars",
    domain: "dod",
    code: "DFARS",
    name: "DFARS 252.204-7012 / -7019 / -7020 / -7021",
    weight: 1,
    rung: 1,
    evidencedBy: ["page-readiness-map"],
    nextRungNeeds: ["doc-dfars-clause-map"],
    note: "Scoped (L1): the CMMC/800-171 control map above already speaks to -7012's underlying safeguarding requirement, and the draft clause-applicability map defines the boundary between what the codebase evidences and what a signed contract would obligate. No DoD contract currently flows these clauses down to this organization, no NIST SP 800-171 DoD Assessment (-7019/-7020) has been submitted, and no CMMC certification (-7021) exists — so this stays scoped, not implemented.",
  },
  {
    id: "dod-sprs",
    domain: "dod",
    code: "SPRS",
    name: "Supplier Performance Risk System score",
    weight: 1,
    rung: 1,
    evidencedBy: ["doc-sprs-score"],
    nextRungNeeds: ["doc-sprs-submitted"],
    note: "Scoped (L1): draft 110-practice deduction worksheet prepared from this model's per-practice control posture — establishing the numeric SPRS score boundary before any contract requires submission. The control-family readiness map is not a substitute for the numeric SPRS score; the draft artifact translates it into the required deduction format (max 110 points). No score has been posted to SPRS (procurement.gov / PIEE) — L2 requires actual submission under a PIEE account tied to an active DoD contract.",
  },
  {
    id: "dod-itar-ear",
    domain: "dod",
    code: "ITAR/EAR",
    name: "Export control (ITAR / EAR) scoping",
    weight: 1,
    rung: 1,
    evidencedBy: ["doc-itar-ear-scope"],
    nextRungNeeds: ["doc-itar-ear-determination"],
    note: "Scoped (L1): jurisdiction analysis memo drafted — codebase, PCM patent disclosures, and nuclear-decommissioning vertical mapped against USML (ITAR, 22 CFR 120-130) and CCL/EAR99 (15 CFR 730-774). Deep-learning codec math and general project-management tooling identified as plausibly EAR99/public-domain; that framing is documented as a working assumption, not a formal determination. The technology boundary is defined and the analysis is in writing. L2 requires a formal commodity jurisdiction (CJ) request with DDTC or export classification (ECCN) from BIS, signed off by export counsel.",
  },
  {
    id: "dod-fedramp",
    domain: "dod",
    code: "FedRAMP",
    name: "FedRAMP inheritance / hosting boundary",
    weight: 1,
    rung: 1,
    evidencedBy: ["doc-fedramp-inheritance"],
    nextRungNeeds: ["doc-fedramp-csp-selection"],
    note: "Scoped (L1): hosting-boundary analysis memo drafted — deployment architecture reviewed, inheritance path defined (requires FedRAMP Moderate/High authorized CSP or GovCloud region), and the line between code-level controls and CSP-level inherited controls is documented. Non-CUI posture confirmed for the current commercial host. FedRAMP governs the cloud service offering, not the application code — this rung reflects the boundary analysis, not an authorization. L2 requires selection of a FedRAMP-authorized cloud provider and establishment of a system boundary.",
  },

  // ---- Enclave / offline-test posture ---------------------------------------
  {
    id: "enc-egress",
    domain: "enclave",
    code: "EGRESS",
    name: "No network egress at verification",
    weight: 1,
    rung: 3,
    evidencedBy: ["machine-egress-guard"],
    nextRungNeeds: ["validation-c3pao"],
    note: "Enforced, test-proven default-deny egress exposed at /api/enclave/status.",
  },
  {
    id: "enc-rederive",
    domain: "enclave",
    code: "REDERIVE",
    name: "Deterministic re-derivation",
    weight: 1,
    rung: 3,
    evidencedBy: ["machine-testbed"],
    nextRungNeeds: ["validation-c3pao"],
    note: "Re-runs the verifier on raw payload; same input always yields the same verdict.",
  },
  {
    id: "enc-crta",
    domain: "enclave",
    code: "CRTA",
    name: "Keyed codeword authentication (CRTA)",
    weight: 1,
    rung: 2,
    evidencedBy: [],
    nextRungNeeds: ["fips-crypto"],
    note: "Implemented HMAC-SHA256 codeword↔codebook binding — on synthetic data with a demo key, non-FIPS.",
  },
  {
    id: "enc-audit",
    domain: "enclave",
    code: "AUDIT",
    name: "Tamper-evident audit trail",
    weight: 1,
    rung: 3,
    evidencedBy: ["machine-hashchain"],
    nextRungNeeds: ["doc-audit-policy"],
    note: "Hash-chained JSONL log re-verifies its own chain offline.",
  },
  {
    id: "enc-testbed",
    domain: "enclave",
    code: "TESTBED",
    name: "Reproducible measurement testbed",
    weight: 1,
    rung: 3,
    evidencedBy: ["machine-testbed"],
    nextRungNeeds: ["validation-c3pao"],
    note: "Regenerates every figure from raw inputs in one command.",
  },
  {
    id: "enc-synthetic",
    domain: "enclave",
    code: "SYNTH",
    name: "Synthetic-only test data",
    weight: 1,
    rung: 2,
    evidencedBy: [],
    nextRungNeeds: ["doc-media-protection"],
    note: "The test path carries synthetic stand-ins, never CUI.",
  },

  // ---- Post-Quantum Cryptography (PQC) transition — EO 14144 / NSM-10 -------
  {
    id: "quantum-inventory",
    domain: "quantum",
    code: "PQC-INV",
    name: "Cryptographic inventory (CBOM)",
    weight: 1,
    rung: 3,
    evidencedBy: ["page-pqc-inventory", "doc-pqc-migration-plan"],
    nextRungNeeds: [],
    note: "Implemented (L3): Kojie Tools' PQC Inventory maps deployed algorithms (RSA, ECDSA, AES, HMAC-SHA256) to Shor/Grover attack surface — a real cryptographic bill-of-materials tool. Org-adopted migration plan CNSA-MIGRATION-DECISION-001 (2026-07-11) provides the dated, owner-signed framework that elevates this from a code nexus to an implemented posture.",
  },
  {
    id: "quantum-roadmap",
    domain: "quantum",
    code: "PQC-ROAD",
    name: "Migration roadmap (CNSA 2.0 timeline)",
    weight: 1,
    rung: 3,
    evidencedBy: ["page-pqc-roadmap", "doc-pqc-migration-plan"],
    nextRungNeeds: [],
    note: "Implemented (L3): Kojie Tools' PQC Migration Roadmap generator produces wave-sequenced plans against CNSA 2.0's 2030/2033 deadlines and NIST IR 8547. Now paired with org-adopted CNSA-MIGRATION-DECISION-001 (2026-07-11) which formally adopts SHA-384/512/BLAKE2b for new HACR chains and sets the migration trigger on first NSA/NIST SHA-256 deprecation notice.",
  },
  {
    id: "quantum-symmetric",
    domain: "quantum",
    code: "PQC-SYM",
    name: "Symmetric-primitive posture (HMAC/hash chains)",
    weight: 1,
    rung: 3,
    evidencedBy: ["machine-hash-agile-crta", "doc-pqc-migration-plan"],
    nextRungNeeds: ["fips-crypto"],
    note: "Implemented (L3): NeurPac CRTA/audit chains use HMAC-SHA256 (not Shor-broken; Grover halves effective key space but 256-bit clears NIST PQC bar). Hash-Agile CRTA (HACR) exists as a real, test-covered, algorithm-tagged migration primitive for SHA-384/512 opt-in. Org-adopted migration plan CNSA-MIGRATION-DECISION-001 formally selects SHA-384/512/BLAKE2b for new HACR chains. Reaches L4 only when FIPS-140 validated module replaces the demo key.",
  },
  {
    id: "quantum-asymmetric",
    domain: "quantum",
    code: "PQC-ASYM",
    name: "Asymmetric / TLS migration (ML-KEM, ML-DSA)",
    weight: 1,
    rung: 3,
    evidencedBy: [
      "machine-pqc-hybrid-signer",
      "machine-pqc-llm-provenance-chain",
      "machine-llm-weight-quantization-provenance",
      "doc-pqc-migration-plan",
    ],
    nextRungNeeds: [],
    note: "Implemented (L3): ML-KEM-768 (FIPS 203) and ML-DSA-65 (FIPS 204) primitives are implemented and test-covered; ML-DSA-65 is wired into the audit-integrity chain as an additive, opt-in hybrid signature (dormant until keys are configured). PLPC and LWQP chain ML-DSA-65 for LLM/AI provenance receipts. Org-adopted CNSA-MIGRATION-DECISION-001 (2026-07-11) establishes the migration trigger. Honest caveat: Clerk JWTs remain classical RSA/ECDSA and TLS termination is inherited from the hosting provider — not under this codebase's control.",
  },
  {
    id: "quantum-governance",
    domain: "quantum",
    code: "PQC-GOV",
    name: "EO 14144 / NSM-10 governance mapping",
    weight: 1,
    rung: 3,
    evidencedBy: ["page-quantum-readiness", "doc-pqc-migration-plan"],
    nextRungNeeds: [],
    note: "Implemented (L3): this readiness page maps EO 14144 and NSM-10 requirements onto the codebase's actual crypto and inventory/roadmap tooling. Org-adopted CNSA-MIGRATION-DECISION-001 (2026-07-11) constitutes the dated migration decision under NIST AI RMF MEASURE 2.6 and ISO 42001 §6.2.2. Honest caveat: this is a self-authored org decision document — not a federal agency transition plan and not binding on any agency.",
  },
  {
    id: "quantum-rtos-gap",
    domain: "quantum",
    code: "PQC-RTOS",
    name: "RTOS pipeline PQC posture",
    weight: 1,
    rung: 3,
    evidencedBy: ["page-rtos-gate", "page-quantum-readiness", "doc-pqc-migration-plan", "pcm-lxvi-rtcr", "pcm-lxviii-rpker"],
    nextRungNeeds: [],
    note: "Implemented (L3): PCM-LXVI RTCR (RTOS Task-Bound CRTA Receipt) seals RTOS task context (taskId, priorityLevel, stackBytesUsed, schedulerPolicy) into a CRTA chain — IEC 61508 SIL-2 task isolation, DO-178C §6.3.4 partition binding. PCM-LXVIII RPKER (RTOS PQC Key-Encapsulation Receipt) is the first cross-family (Q × R) invention: binds ML-KEM-768 encapsulation to a prior RTCR chain head, satisfying EO 14144 / NSM-10 CNSA 2.0 PQC migration posture for RTOS targets. Honest caveat: both receipts run on the build host (POSIX-sim); on-target RTOS execution and hardware-certified crypto require licensed RTOS + target deployment.",
  },
];

/** Map the compliance terminal's relevance tag onto the readiness ladder. */
export function sectorRungFromRelevance(
  relevance: "governs" | "evidenced" | "gated",
): Rung {
  if (relevance === "evidenced") return 2;
  if (relevance === "governs") return 1;
  return 0;
}

export function artifactById(id: string): ReadinessArtifact | undefined {
  return ARTIFACTS.find((a) => a.id === id);
}

export function rungCounts(items: ReadinessItem[]): Record<Rung, number> {
  const counts: Record<Rung, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const it of items) counts[it.rung] += 1;
  return counts;
}

export function itemsByDomain(domain: Domain): ReadinessItem[] {
  return READINESS_ITEMS.filter((it) => it.domain === domain);
}

export function artifactsByStatus(status: ArtifactStatus): ReadinessArtifact[] {
  return ARTIFACTS.filter((a) => a.status === status);
}
