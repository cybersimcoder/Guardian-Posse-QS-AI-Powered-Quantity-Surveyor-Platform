// Public surface for the parallel verification layer.
// Phase 1.1: loadOntology + stats only.
// Subsequent phases will add scheduleToRdf, verifySchedule, exportTurtle.
export { loadOntology, parseTurtle, storeStats } from "./store";
export * from "./namespaces";
