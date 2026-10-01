import { CMMC_L2_REV2_CANONICAL_IDENTIFIERS } from "./cmmcL2SourceCustody.js";
import type { PiComplianceIntelligenceCampaign, PiComplianceIntelligenceEvent, PiComplianceIntelligenceGap, PiLifecycleDraftControlReference, PiLifecycleDraftMapping } from "./piComplianceIntelligenceTypes.js";

export const MAPPING_SET_VERSION = "gp.pi-lifecycle-draft-mappings.v1";
const NIST_FAMILY_BY_PREFIX: Record<string, string> = { "3.1": "AC", "3.3": "AU" };

const DRAFT_MAPPING_RULES = [
  {
    mappingId: "pi1-remote-command-authorization-v1",
    sourceClass: "pi1_governed_command",
    nistControlIds: ["3.1.15"],
    basis: "The persisted Pi1 command carries an approval reference, operation, and authenticated node acknowledgement; reviewers must determine whether this project evidence demonstrates the documented-need and authorization boundaries of remote privileged execution.",
  },
  {
    mappingId: "pi2-campaign-remote-authorization-v1",
    sourceClass: "pi2_campaign_authorization",
    nistControlIds: ["3.1.15"],
    basis: "The persisted owner-bound campaign authorization records scope, approval, window, and approved techniques; reviewers must determine whether that authorization is sufficient for the specific remote-execution requirement.",
  },
  {
    mappingId: "pi2-lifecycle-audit-records-v1",
    sourceClass: "pi2_command_lifecycle",
    nistControlIds: ["3.3.1", "3.3.2"],
    basis: "Persisted lifecycle records include event hashes, event times, command/node identifiers, and verification metadata; reviewers must assess audit-log retention and traceability sufficiency.",
  },
  {
    mappingId: "pi2-signed-evidence-audit-records-v1",
    sourceClass: "pi2_signed_passive_evidence",
    nistControlIds: ["3.3.1"],
    basis: "Persisted owner-bound signed evidence receipts have content/receipt hashes and issue/acceptance times; reviewers must determine whether these passive artifacts qualify as relevant audit records.",
  },
  {
    mappingId: "spiderclaw-governed-action-gap-v1",
    sourceClass: "spiderclaw_governed_actions",
    nistControlIds: ["3.1.15", "3.3.1"],
    basis: "Candidate references describe the authorization and audit-record evidence expected from a governed SpiderClaw action; this adapter currently observes no owner-bound SpiderClaw receipt and makes no evidence claim.",
  },
] as const;


function mappingControls(nistControlIds: readonly string[]): PiLifecycleDraftControlReference[] {
  return nistControlIds.flatMap(nistControlId => {
    if (!CMMC_L2_REV2_CANONICAL_IDENTIFIERS.has(nistControlId)) return [];
    const family = NIST_FAMILY_BY_PREFIX[nistControlId.split(".").slice(0, 2).join(".")];
    if (!family) return [];
    return [
      {
        framework: "CMMC-L2" as const,
        controlId: `${family}.L2-${nistControlId}`,
        nistControlId,
        registryVersion: "NIST-SP-800-171-REV2-CMMC-L2" as const,
        registryBinding: "CMMC_L2_REV2_CANONICAL_IDENTIFIERS" as const,
      },
      {
        framework: "NIST-800-171" as const,
        controlId: nistControlId,
        nistControlId,
        registryVersion: "NIST-SP-800-171-REV2-CMMC-L2" as const,
        registryBinding: "CMMC_L2_REV2_CANONICAL_IDENTIFIERS" as const,
      },
    ];
  });
}

export function candidateMappingIds(sourceClass: string): string[] {
  return DRAFT_MAPPING_RULES
    .filter(rule => rule.sourceClass === sourceClass)
    .map(rule => rule.mappingId);
}



export function buildPiComplianceIntelligenceDraftMappings(
  events: PiComplianceIntelligenceEvent[],
  campaigns: PiComplianceIntelligenceCampaign[],
): { mappings: PiLifecycleDraftMapping[]; gaps: PiComplianceIntelligenceGap[] } {
  const gaps: PiComplianceIntelligenceGap[] = [];
  const mappings: PiLifecycleDraftMapping[] = DRAFT_MAPPING_RULES.map((rule): PiLifecycleDraftMapping => {
    const observedRecords = events.filter(event => event.sourceClass === rule.sourceClass).length +
      campaigns.filter(campaign => campaign.sourceClass === rule.sourceClass).length;
    const controls = mappingControls(rule.nistControlIds);
    if (!controls.length) {
      gaps.push({ sourceClass: rule.sourceClass, code: "draft_mapping_registry_reference_unavailable", mappingId: rule.mappingId, detail: "At least one draft control reference was not found in the canonical 110-identifier registry and is not emitted." });
    }
    return {
      mappingId: rule.mappingId, version: "1.0.0", sourceClass: rule.sourceClass,
      status: "provisional_not_approved",
      coverageStatus: observedRecords > 0 ? "observed_candidate_records" : "source_gap_no_observed_records",
      observedRecords, basis: rule.basis, controls,
      humanReview: { required: true, status: "not_reviewed", reviewerId: null, reviewedAt: null, decision: null },
      satisfactionStatus: "not_assessed", certificationStatus: "not_claimed",
    };
  });
  gaps.push({ sourceClass: "control_mappings", code: "draft_mappings_require_human_review", detail: "All returned lifecycle/control references are bounded draft candidates. No human review receipt is bound to this projection; none is approved, satisfied, or certified." });
  gaps.push({ sourceClass: "control_catalog", code: "upstream_catalog_freshness_not_reverified", detail: "Control identifiers bind to the repository's canonical 110-identifier CMMC L2/NIST Rev. 2 registry, but this read projection does not re-fetch or re-verify the publisher sources." });
  return { mappings, gaps };
}
