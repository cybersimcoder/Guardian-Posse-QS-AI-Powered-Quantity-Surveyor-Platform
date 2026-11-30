export * from "./generated/api";
export * from "./generated/types";
// orval emits these names twice: as zod schemas (values) in ./generated/api and
// as TS types in ./generated/types. Under `export *` that is an ambiguous
// re-export (TS2308). Re-export the zod schemas explicitly so the value wins and
// the ambiguity is resolved; the inferred type stays available via z.infer.
export {
  AskEvidenceJacobBody,
  ListAirUploadsParams,
  CreateMacHubNetworkDraftBody,
  ObserveMacHubNetworkBody,
  CheckOTComplyReadObservationBody,
  CreateGovernanceReportPostureImportBody,
  CreateGovernanceReportRevisionBody,
  CreateGovernanceReportReviewBody,
  CreateGovernanceReportWorkspaceBody,
  GetGovernanceReportWorkspaceParams,
  GetScoutVaultCandidatesParams,
  GetWhiteLabelWorkspaceTelemetryParams,
  ImportFpeFileBody,
  ListFpeActivitiesParams,
  ListMeasurementsParams,
  ListPhotosParams,
  UpdateGovernanceReportWorkspaceBody,
  UploadRecruitingCandidateResumeBody,
  LinkRecruitingResumeCandidateBody,
  LinkRecruitingHistoricalPipelineResumeBody,
  IntakeRecruitingReceivedApplicationBody,
  GetCrmCandidateRelationshipParams,
} from "./generated/api";
