import { pool } from "@workspace/db";
import { CMMC_L2_REV2_CANONICAL_IDENTIFIERS, CMMC_L2_REV2_SOURCES } from "./cmmcL2SourceCustody.js";
import { listAndVerifyPiLifecycle, PI_LIFECYCLE_VERIFICATION_LIMIT } from "./pentestPiLifecycle.js";
import { buildPiComplianceIntelligenceDraftMappings, candidateMappingIds, MAPPING_SET_VERSION } from "./piComplianceIntelligenceMappings.js";
import type { PiComplianceIntelligenceCampaign, PiComplianceIntelligenceEvent, PiComplianceIntelligenceGap, PiComplianceIntelligenceResponse, PiComplianceIntelligenceSource } from "./piComplianceIntelligenceTypes.js";

const MAX_CAMPAIGNS = 20;
const FRESHNESS_MAX_AGE_SECONDS = 24 * 60 * 60;
const HEX_256 = /^[a-f0-9]{64}$/i;
const TERMINAL_PI1_STATUSES = new Set(["succeeded", "failed", "rejected", "indeterminate"]);

type Pi1CommandRow = {
  command_id: string;
  project_id: number | string;
  node_id: string;
  sequence: number | string;
  operation: string;
  status: string;
  requested_by: string;
  approval_reference: string;
  proposal_hash: string | null;
  command_hash: string;
  issued_at: Date | string;
  expires_at: Date | string;
  delivered_at: Date | string | null;
  acknowledged_at: Date | string | null;
  result_hash: string | null;
  created_at: Date | string;
  total_count: number | string;
};

type Pi2CampaignRow = {
  campaign_id: string;
  campaign_name: string;
  allowed_hostnames: unknown;
  mode: string;
  authorization_confirmed: boolean;
  authorization_actor: string;
  exclusions: unknown;
  window_start: Date | string | null;
  window_end: Date | string | null;
  stop_conditions: unknown;
  approved_techniques: unknown;
  status: string;
  stopped_reason: string | null;
  authorization_hash: string;
  operator_approved: boolean;
  created_at: Date | string;
  updated_at: Date | string;
  total_count: number | string;
};

type Pi2EvidenceRow = {
  evidence_id: string;
  node_id: string;
  campaign_id: string;
  evidence_type: string;
  filename: string | null;
  sha256: string;
  size_bytes: number | string;
  receipt_hash: string;
  capture_id: string | null;
  metadata: unknown;
  issued_at: Date | string;
  created_at: Date | string;
  total_count: number | string;
};


function iso(value: unknown): string | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function strings(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
    } catch {
      return [];
    }
  }
  return [];
}

function jsonObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed as Record<string, unknown>
        : null;
    } catch {
      return null;
    }
  }
  return null;
}

function freshness(at: string | null, capturedAt: string) {
  if (!at) return { status: "unknown" as const, ageSeconds: null, latestAt: null };
  const ageSeconds = Math.max(0, Math.floor((Date.parse(capturedAt) - Date.parse(at)) / 1000));
  return {
    status: ageSeconds <= FRESHNESS_MAX_AGE_SECONDS ? "fresh" as const : "stale" as const,
    ageSeconds,
    latestAt: at,
  };
}



export interface PiComplianceIntelligenceProjectionInput {
  ownerId: string;
  ownerEmail: string | null;
  ownerReference: string;
  limit: number;
  capturedAt: string;
}

export async function projectPiComplianceIntelligence(input: PiComplianceIntelligenceProjectionInput): Promise<PiComplianceIntelligenceResponse> {
  const { ownerId, ownerEmail, ownerReference, limit, capturedAt } = input;
    const events: PiComplianceIntelligenceEvent[] = [];
    const campaigns: PiComplianceIntelligenceCampaign[] = [];
    const gaps: PiComplianceIntelligenceGap[] = [];
    const sources: PiComplianceIntelligenceSource[] = [];
    let pi1Total = 0;
    let pi1LatestAt: string | null = null;
    let pi2CampaignTotal = 0;
    let pi2EventTotal = 0;
    let pi2HistoricalSignatureVerifiedTerminalCount = 0;
    let pi2UnverifiedTerminalCount = 0;
    let pi2EvidenceTotal = 0;
    let pi2EvidenceLatestAt: string | null = null;
    let pi2LifecycleLatestAt: string | null = null;
    let pi2LifecycleAvailable = true;
    let pi2LedgerInvalid = false;

    if (!ownerEmail) {
      sources.push({
        sourceClass: "pi1_governed_commands",
        status: "identity_unavailable",
        observedRecords: 0,
        freshness: freshness(null, capturedAt),
      });
      gaps.push({
        sourceClass: "pi1_governed_commands",
        code: "verified_project_owner_email_unavailable",
        detail: "Pi1 node ownership is joined through qs_projects.owner_email; no verified primary email was available, so this adapter was not queried.",
      });
    } else {
      try {
        const result = await pool.query<Pi1CommandRow>(
          `SELECT c.command_id,c.sequence,c.operation,c.status,c.requested_by,c.approval_reference,
                  c.proposal_hash,c.command_hash,c.issued_at,c.expires_at,c.delivered_at,
                  c.acknowledged_at,c.result_hash,c.created_at,n.node_id,n.project_id,
                  COUNT(*) OVER() AS total_count
             FROM fpe_pi_commands c
             JOIN fpe_pi_nodes n ON n.node_id=c.node_id
             JOIN qs_projects p ON p.id=n.project_id
            WHERE lower(p.owner_email)=lower($1)
              AND n.project_scoped_at IS NOT NULL
              AND n.project_scoped_by IS NOT NULL
            ORDER BY COALESCE(c.acknowledged_at,c.created_at) DESC,c.sequence DESC
            LIMIT $2`,
          [ownerEmail, limit],
        );
        pi1Total = Number(result.rows[0]?.total_count ?? 0);
        for (const row of result.rows) {
          const observedAt = iso(row.acknowledged_at ?? row.created_at);
          if (!pi1LatestAt || (observedAt && observedAt > pi1LatestAt)) pi1LatestAt = observedAt;
          const hashShapeValid = HEX_256.test(row.command_hash) && (!row.result_hash || HEX_256.test(row.result_hash));
          const terminal = TERMINAL_PI1_STATUSES.has(row.status) && !!iso(row.acknowledged_at);
          events.push({
            sourceClass: "pi1_governed_command",
            recordId: row.command_id,
            projectId: String(row.project_id),
            nodeId: row.node_id,
            sequence: Number(row.sequence),
            operation: row.operation,
            status: row.status,
            requestedBy: row.requested_by,
            approvalReference: row.approval_reference,
            proposalHash: row.proposal_hash,
            commandHash: row.command_hash,
            issuedAt: iso(row.issued_at),
            expiresAt: iso(row.expires_at),
            deliveredAt: iso(row.delivered_at),
            acknowledgedAt: iso(row.acknowledged_at),
            resultHash: row.result_hash,
            observedAt,
            storedHashShape: hashShapeValid
              ? "valid_sha256_shape_not_cryptographically_reverified"
              : "missing_or_invalid_sha256_shape",
            terminalEvidence: terminal
              ? "credential_authenticated_node_acknowledgement_not_node_signed"
              : row.status === "accepted" ? "accepted_nonterminal" : "terminal_acknowledgement_not_observed",
            evidenceBoundary: "Hub-signed command envelope metadata and credential-authenticated node acknowledgement; no node-signed terminal receipt is stored by this adapter. SHA-256 field shape is checked, but hashes are not recomputed or cryptographically reverified here.",
            candidateMappingIds: candidateMappingIds("pi1_governed_command"),
            candidateMappingStatus: "provisional_not_approved",
          });
          if (!terminal) {
            gaps.push({
              sourceClass: "pi1_governed_command",
              recordId: row.command_id,
              code: "terminal_acknowledgement_not_observed",
              detail: "No persisted terminal status with acknowledged_at is present for this command row; an accepted acknowledgement is nonterminal.",
            });
          }
          if (!hashShapeValid) {
            gaps.push({
              sourceClass: "pi1_governed_command",
              recordId: row.command_id,
              code: "command_hash_shape_missing_or_invalid",
              detail: "The persisted command/result hash fields do not match the expected SHA-256 shape; this check is not content-integrity verification.",
            });
          }
        }
        sources.push({
          sourceClass: "pi1_governed_commands",
          status: "available",
          observedRecords: result.rows.length,
          totalRecords: pi1Total,
          truncated: pi1Total > result.rows.length,
          freshness: freshness(pi1LatestAt, capturedAt),
        });
        if (pi1Total > result.rows.length) {
          gaps.push({
            sourceClass: "pi1_governed_commands",
            code: "result_limit_reached",
            detail: `Only the newest ${result.rows.length} of ${pi1Total} owner-bound command records are returned.`,
          });
        }
      } catch {
        sources.push({
          sourceClass: "pi1_governed_commands",
          status: "unavailable",
          observedRecords: 0,
          freshness: freshness(null, capturedAt),
        });
        gaps.push({
          sourceClass: "pi1_governed_commands",
          code: "source_unavailable",
          detail: "The owner-bound Pi1 project/node/command adapter could not be read; other sources are reported independently.",
        });
      }
    }

    let campaignRows: Pi2CampaignRow[] = [];
    try {
      const result = await pool.query<Pi2CampaignRow>(
        `SELECT c.campaign_id,c.campaign_name,c.allowed_hostnames,c.mode,
                c.authorization_confirmed,c.authorization_actor,c.exclusions,c.window_start,c.window_end,
                c.stop_conditions,c.approved_techniques,c.status,c.stopped_reason,c.authorization_hash,
                c.operator_approved,c.created_at,c.updated_at,COUNT(*) OVER() AS total_count
           FROM pi2_campaign_owner_bindings b
           JOIN pentest_campaign_authorizations c ON c.campaign_id=b.campaign_id
          WHERE b.owner_id=$1
          ORDER BY c.updated_at DESC,c.campaign_id
          LIMIT $2`,
        [ownerId, MAX_CAMPAIGNS],
      );
      campaignRows = result.rows;
      pi2CampaignTotal = Number(result.rows[0]?.total_count ?? 0);
      for (const row of result.rows) {
        const updatedAt = iso(row.updated_at);
        campaigns.push({
          sourceClass: "pi2_campaign_authorization",
          campaignId: row.campaign_id,
          campaignName: row.campaign_name,
          mode: row.mode,
          status: row.status,
          authorizationConfirmed: row.authorization_confirmed,
          authorizationActor: row.authorization_actor,
          operatorApproved: row.operator_approved,
          authorizationHash: row.authorization_hash,
          allowedHostnames: strings(row.allowed_hostnames),
          exclusions: strings(row.exclusions),
          stopConditions: strings(row.stop_conditions),
          approvedTechniques: strings(row.approved_techniques),
          windowStart: iso(row.window_start),
          windowEnd: iso(row.window_end),
          stoppedReason: row.stopped_reason,
          createdAt: iso(row.created_at),
          updatedAt,
          candidateMappingIds: candidateMappingIds("pi2_campaign_authorization"),
          candidateMappingStatus: "provisional_not_approved",
        });
      }
      sources.push({
        sourceClass: "pi2_campaign_authorizations",
        status: "available",
        observedRecords: result.rows.length,
        totalRecords: pi2CampaignTotal,
        truncated: pi2CampaignTotal > result.rows.length,
        freshness: freshness(
          result.rows.map(row => iso(row.updated_at)).filter((at): at is string => !!at).sort().at(-1) ?? null,
          capturedAt,
        ),
      });
      if (pi2CampaignTotal > result.rows.length) {
        gaps.push({
          sourceClass: "pi2_campaign_authorizations",
          code: "campaign_limit_reached",
          detail: `Only the newest ${result.rows.length} of ${pi2CampaignTotal} owner-bound campaigns are returned.`,
        });
      }
    } catch {
      pi2LifecycleAvailable = false;
      sources.push({
        sourceClass: "pi2_campaign_authorizations",
        status: "unavailable",
        observedRecords: 0,
        freshness: freshness(null, capturedAt),
      });
      gaps.push({
        sourceClass: "pi2_campaign_authorizations",
        code: "source_unavailable",
        detail: "Owner-bound campaign authorization records could not be read; Pi1 and other optional sources remain independently reported.",
      });
    }

    if (pi2LifecycleAvailable) {
      const lifecycleResults = await Promise.all(campaignRows.map(async campaign => {
        try {
          return {
            campaignId: campaign.campaign_id,
            result: await listAndVerifyPiLifecycle(campaign.campaign_id, PI_LIFECYCLE_VERIFICATION_LIMIT),
            error: null,
          };
        } catch {
          return { campaignId: campaign.campaign_id, result: null, error: true };
        }
      }));
      for (const item of lifecycleResults) {
        if (!item.result) {
          pi2LifecycleAvailable = false;
          gaps.push({
            sourceClass: "pi2_command_lifecycle",
            campaignId: item.campaignId,
            code: "campaign_lifecycle_unavailable",
            detail: "Lifecycle events for this owner-bound campaign could not be read or verified.",
          });
          continue;
        }
        const ledger = item.result;
        if (!ledger.valid) pi2LedgerInvalid = true;
        const campaignProjection = campaigns.find(campaign =>
          campaign.campaignId === item.campaignId,
        );
        if (campaignProjection) {
          campaignProjection.lifecycleVerification = {
            valid: ledger.valid,
            verificationScope: ledger.verificationScope,
            verifiedThrough: ledger.verifiedThrough,
            hasMore: ledger.hasMore,
            returnedCount: ledger.events.length,
          };
        }
        if (ledger.hasMore || ledger.verificationScope === "bounded_tail") {
          gaps.push({
            sourceClass: "pi2_command_lifecycle",
            campaignId: item.campaignId,
            code: ledger.hasMore ? "bounded_window_has_older_campaign_events" : "bounded_ledger_verification",
            detail: ledger.hasMore
              ? "Older events for this campaign precede the verified global-ledger tail and are not included."
              : "This campaign view is drawn from a bounded global-ledger tail; its first returned predecessor is an unverified anchor.",
          });
        }
        for (const event of ledger.events) {
          const observedAt = iso(event.createdAt);
          if (!pi2LifecycleLatestAt || (observedAt && observedAt > pi2LifecycleLatestAt)) pi2LifecycleLatestAt = observedAt;
          const terminalStatus = event.eventType === "result" || event.eventType === "failure";
          const historicalSignatureVerifiedTerminal = ledger.valid &&
            (event.eventType === "result" || event.eventType === "failure") &&
            (event.status === "done" || event.status === "error") &&
            event.reasonCode === "enrolled_device_signature_verified";
          if (historicalSignatureVerifiedTerminal) pi2HistoricalSignatureVerifiedTerminalCount++;
          else if (terminalStatus) pi2UnverifiedTerminalCount++;
          pi2EventTotal++;
          events.push({
            sourceClass: "pi2_command_lifecycle",
            recordId: `${event.campaignId}:${event.sequence}`,
            sequence: event.sequence,
            eventType: event.eventType,
            campaignId: event.campaignId,
            policyHash: event.policyHash,
            requestHash: event.requestHash,
            commandId: event.cmdId,
            nodeId: event.nodeId,
            status: event.status,
            reasonCode: event.reasonCode,
            resultHash: event.resultHash,
            previousHash: event.previousHash,
            eventHash: event.eventHash,
            observedAt,
            ledgerIntegrity: ledger.valid ? "verified_event_hash_chain_window" : "invalid_event_hash_chain",
            ledgerVerificationScope: ledger.verificationScope,
            ledgerVerificationBoundary: "global bounded hash chain checked; only owner-bound campaign events are projected",
            terminalEvent: terminalStatus,
            historicallySignatureVerifiedTerminalResult: historicalSignatureVerifiedTerminal,
            signatureVerification: historicalSignatureVerifiedTerminal
              ? "verified_at_ingress_not_reverified_here"
              : "not_observed",
            signatureReverifiedByProjection: false,
            candidateMappingIds: candidateMappingIds("pi2_command_lifecycle"),
            candidateMappingStatus: "provisional_not_approved",
            verificationStrength: historicalSignatureVerifiedTerminal
              ? "ed25519_result_signature_verified_at_ingress_not_reverified_by_projection"
              : event.reasonCode === "bearer_reported_unverified"
                ? "bearer_reported_unverified"
                : event.reasonCode === "enrolled_device_signature_verified"
                  ? "ed25519_signature_verified_at_ingress_nonterminal_not_reverified_by_projection"
                  : "hub_recorded_lifecycle_event",
          });
        }
      }
      sources.push({
        sourceClass: "pi2_command_lifecycle",
        status: pi2LifecycleAvailable ? "available" : "partially_available",
        observedRecords: pi2EventTotal,
        campaignsRead: campaignRows.length,
        ledgerIntegrity: pi2LedgerInvalid ? "invalid" : "verified_or_no_events",
        freshness: freshness(pi2LifecycleLatestAt, capturedAt),
      });
      if (pi2LedgerInvalid) {
        gaps.push({
          sourceClass: "pi2_command_lifecycle",
          code: "lifecycle_hash_chain_invalid",
          detail: "At least one returned lifecycle verification window failed event-hash or predecessor-link validation.",
        });
      }
      if (pi2HistoricalSignatureVerifiedTerminalCount > 0) {
        gaps.push({
          sourceClass: "pi2_command_lifecycle",
          code: "terminal_signature_verification_historical_only",
          detail: "The lifecycle reasonCode records that Ed25519 verification succeeded at ingestion. This projection verifies the event hash chain but does not reverify the node signature because the signed receipt/key material is not retained here.",
        });
      }
      if (pi2HistoricalSignatureVerifiedTerminalCount === 0) {
        gaps.push({
          sourceClass: "pi2_command_lifecycle",
          code: pi2UnverifiedTerminalCount > 0
            ? "no_ingress_signature_verified_terminal_result_observed"
            : "no_terminal_result_receipt_observed",
          detail: pi2UnverifiedTerminalCount > 0
            ? "Terminal/failure events exist, but no returned event has the enrolled-device signature-verification-at-ingress marker."
            : "No terminal command result/failure event was observed in the returned lifecycle windows; no command graph or missing terminal state is inferred.",
        });
      }
    } else {
      sources.push({
        sourceClass: "pi2_command_lifecycle",
        status: "not_read",
        observedRecords: 0,
        freshness: freshness(null, capturedAt),
      });
    }

    try {
      const result = await pool.query<Pi2EvidenceRow>(
        `SELECT e.evidence_id,e.node_id,e.campaign_id,e.evidence_type,e.filename,e.sha256,
                e.size_bytes,e.receipt_hash,e.capture_id,e.metadata,e.issued_at,e.created_at,
                COUNT(*) OVER() AS total_count
           FROM pi2_signed_evidence_receipts e
           JOIN pi2_campaign_owner_bindings b
             ON b.campaign_id=e.campaign_id AND b.owner_id=e.owner_id
          WHERE e.owner_id=$1
            AND (e.evidence_type='finding' OR e.capture_id IS NOT NULL)
          ORDER BY e.created_at DESC
          LIMIT $2`,
        [ownerId, limit],
      );
      pi2EvidenceTotal = Number(result.rows[0]?.total_count ?? 0);
      for (const row of result.rows) {
        const metadata = jsonObject(row.metadata);
        const acceptedAt = iso(row.created_at);
        if (!pi2EvidenceLatestAt || (acceptedAt && acceptedAt > pi2EvidenceLatestAt)) pi2EvidenceLatestAt = acceptedAt;
        events.push({
          sourceClass: "pi2_signed_passive_evidence",
          recordId: row.evidence_id,
          campaignId: row.campaign_id,
          nodeId: row.node_id,
          evidenceType: row.evidence_type,
          filename: row.filename,
          sha256: row.sha256.trim(),
          sizeBytes: Number(row.size_bytes),
          receiptHash: row.receipt_hash.trim(),
          captureId: row.capture_id,
          finding: row.evidence_type === "finding" && metadata ? {
            kind: metadata.kind,
            severity: metadata.severity,
            summary: metadata.summary,
            observedAt: metadata.observedAt,
            evidenceSha256: metadata.evidenceSha256,
          } : null,
          issuedAt: iso(row.issued_at),
          acceptedAt,
          trust: "owner_bound_ed25519_signature_verified_at_ingress_not_reverified_here",
          physicalCaptureOriginVerified: false,
          analysis: "not_performed",
          executionEvidence: false,
          candidateMappingIds: candidateMappingIds("pi2_signed_passive_evidence"),
          candidateMappingStatus: "provisional_not_approved",
        });
      }
      sources.push({
        sourceClass: "pi2_signed_passive_evidence",
        status: "available",
        observedRecords: result.rows.length,
        totalRecords: pi2EvidenceTotal,
        truncated: pi2EvidenceTotal > result.rows.length,
        freshness: freshness(pi2EvidenceLatestAt, capturedAt),
      });
      if (pi2EvidenceTotal > result.rows.length) {
        gaps.push({
          sourceClass: "pi2_signed_passive_evidence",
          code: "result_limit_reached",
          detail: `Only the newest ${result.rows.length} of ${pi2EvidenceTotal} owner-bound passive evidence receipts are returned.`,
        });
      }
    } catch {
      sources.push({
        sourceClass: "pi2_signed_passive_evidence",
        status: "unavailable",
        observedRecords: 0,
        freshness: freshness(null, capturedAt),
      });
      gaps.push({
        sourceClass: "pi2_signed_passive_evidence",
        code: "source_unavailable",
        detail: "Owner-bound signed passive evidence receipts could not be read; lifecycle and Pi1 evidence are reported independently.",
      });
    }

    sources.push({
      sourceClass: "spiderclaw_governed_actions",
      status: "unsupported_owner_binding",
      observedRecords: 0,
      freshness: freshness(null, capturedAt),
    });
    gaps.push({
      sourceClass: "spiderclaw_governed_actions",
      code: "owner_binding_and_approval_receipt_unavailable",
      detail: "SpiderClaw intake receipts are keyed by configured source ID, not authenticated owner, and scheduled jobs have no persisted owner/approval binding in this adapter. No global SpiderClaw records are queried or projected.",
    });

    const terminalPi1 = events.filter(event =>
      event.sourceClass === "pi1_governed_command" &&
      event.terminalEvidence === "credential_authenticated_node_acknowledgement_not_node_signed",
    ).length;
    const { mappings: draftMappings, gaps: mappingGaps } = buildPiComplianceIntelligenceDraftMappings(events, campaigns);
    gaps.push(...mappingGaps);
    if (sources.some(source => {
      const value = source as Record<string, any>;
      return ["available", "partially_available"].includes(String(value.status)) &&
        ["unknown", "stale"].includes(String(value.freshness?.status));
    })) {
      gaps.push({
        sourceClass: "freshness",
        code: "stale_or_unknown_source_freshness",
        detail: "At least one adapter has no observed record timestamp or its latest observed record is older than the disclosed 24-hour freshness window.",
      });
    }

    const response: PiComplianceIntelligenceResponse = {
      contract: "gp.compliance-intelligence.pi-lifecycle.v1",
      ok: true,
      capturedAt,
      scope: {
        type: "signed_in_owner",
        reference: ownerReference,
        aggregate: false,
      },
      freshnessPolicy: {
        maxAgeSeconds: FRESHNESS_MAX_AGE_SECONDS,
        basedOn: "latest persisted source record timestamp; not a device heartbeat or inferred execution time",
      },
      catalogBinding: {
        framework: "CMMC-L2 / NIST-800-171",
        version: "NIST-SP-800-171-REV2-CMMC-L2",
        controlCount: CMMC_L2_REV2_CANONICAL_IDENTIFIERS.size,
        sourceUris: CMMC_L2_REV2_SOURCES.map(source => source.uri),
        localRegistry: "CMMC_L2_REV2_CANONICAL_IDENTIFIERS",
        upstreamFreshness: "not_reverified_by_this_projection",
        lastReverifiedAt: null,
      },
      sources,
      coverage: {
        pi1CommandRecords: { observed: Math.min(pi1Total, limit), totalKnown: pi1Total, terminalAcknowledgements: terminalPi1 },
        pi2OwnerBoundCampaigns: { observed: campaignRows.length, totalKnown: pi2CampaignTotal },
        pi2LifecycleEvents: {
          observed: pi2EventTotal,
          historicallySignatureVerifiedTerminalResults: pi2HistoricalSignatureVerifiedTerminalCount,
          otherTerminalEvents: pi2UnverifiedTerminalCount,
        },
        pi2SignedPassiveEvidence: { observed: Math.min(pi2EvidenceTotal, limit), totalKnown: pi2EvidenceTotal },
        spiderclawGovernedActions: { observed: 0, status: "unsupported_owner_binding" },
        controlMappings: {
          candidateMappings: draftMappings.length,
          approvedMappings: 0,
          status: "provisional_not_approved",
          satisfactionStatus: "not_assessed",
        },
      },
      campaigns,
      events,
      controlMappings: draftMappings,
      mappingStatus: {
        status: "provisional_not_approved",
        mappingSetVersion: MAPPING_SET_VERSION,
        humanReviewRequired: true,
        approvedMappingCount: 0,
        satisfactionStatus: "not_assessed",
        certificationStatus: "not_claimed",
        note: "Mappings are versioned draft references bound to the canonical CMMC L2/NIST SP 800-171 Rev. 2 110-identifier registry. Human review is required; draft association is not control satisfaction or certification.",
      },
      gaps,
      integrityBoundary: {
        pi1: "Hub-signed command envelope metadata and credential-authenticated acknowledgements; acknowledgements are not node-signed terminal receipts.",
        pi2: "Lifecycle events are returned only for owner-bound campaigns. Integrity verification checks the existing global bounded hash-chain window before filtering. Terminal Ed25519 verification is a historical ingress marker, not a direct signature verification by this projection; the hash chain is verified at read time.",
        passiveEvidence: "Receipt signature and owner binding were verified at ingestion but are not reverified by this projection; physical capture origin and analysis are not independently verified here.",
        mappings: "Draft mappings use canonical control identifiers and disclose their basis; they are not independently reviewed, accepted, or evaluated as satisfying any requirement.",
        graph: "Events are projected as persisted records; no terminal graph, success state, control satisfaction, or absent receipt is inferred.",
      },
      limits: {
        recordsPerAdapter: limit,
        pi2Campaigns: MAX_CAMPAIGNS,
        pi2LifecycleEventsPerCampaign: PI_LIFECYCLE_VERIFICATION_LIMIT,
      },
    };
    return response;
}
