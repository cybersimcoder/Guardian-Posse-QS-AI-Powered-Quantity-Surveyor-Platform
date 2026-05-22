// Public surface for the parallel verification layer.
// Phase 1.1: loadOntology + stats only.
// Subsequent phases will add scheduleToRdf, verifySchedule, exportTurtle.
export { loadOntology, parseTurtle, storeStats } from "./store";
export { scheduleToRdf, storeToTurtle } from "./transform";
export type { RdfSnapshotMeta, RdfTransformResult } from "./transform";
export { verifySchedule } from "./validate";
export type { ShaclReport, ShaclFinding, ShaclShapeBucket, ShaclSeverity } from "./validate";
export * from "./namespaces";
