// Public surface for the parallel verification layer.
// Phase 1.1: loadOntology + stats only.
// Subsequent phases will add scheduleToRdf, verifySchedule, exportTurtle.
export { loadOntology, parseTurtle, storeStats } from "./store";
export { scheduleToRdf, storeToTurtle } from "./transform";
export type { RdfSnapshotMeta, RdfTransformResult } from "./transform";
export { verifySchedule } from "./validate";
export type { ShaclReport, ShaclFinding, ShaclShapeBucket, ShaclSeverity } from "./validate";
export * from "./namespaces";
export { canonicalHash } from "./canonical";
export {
  saveSnapshot, listSnapshots, getSnapshot, deleteSnapshot, clearHistory,
} from "./history";
export type { SnapshotRecord } from "./history";
export { diffSnapshots } from "./snapshot-diff";
export type { CheckDrift, SnapshotDrift } from "./snapshot-diff";
export { computeEngineDelta, shaclLabelsForCheck } from "./delta";
export type { CheckDelta, CheckId, EngineDelta, DeltaStatus } from "./delta";
export { buildAuditData } from "./pdf/audit-data";
export type { AuditData, AuditDataInput, AuditCheckRow } from "./pdf/audit-data";
