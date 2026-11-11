import type { LandingTelemetry, LandingTelemetryEvent } from "@workspace/api-client-react";
export const EXPORT_SCHEMA: "gp.public-cybersecurity-observation-export.v1";
export interface CybersecuritySnapshotExport {
  schema: typeof EXPORT_SCHEMA;
  selectedEventId: string;
  snapshot: LandingTelemetry;
}
export function canonicalPublicSnapshot(value: unknown): string;
export function validateSnapshotExport(value: unknown): CybersecuritySnapshotExport;
export function verifySnapshotExport(
  value: unknown, sha256: (text: string) => string | Promise<string>,
): Promise<{ snapshot: LandingTelemetry; event: LandingTelemetryEvent; digest: string }>;
