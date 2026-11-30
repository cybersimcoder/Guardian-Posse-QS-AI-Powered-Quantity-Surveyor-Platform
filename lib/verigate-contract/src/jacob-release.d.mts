export interface JacobReleaseContract {
  schema: string;
  releaseId: string;
  protocolVersion: number;
  qualification: string;
  entryPath: string;
  bundleId: string;
  desktopRelease: string;
  frontendDelivery?: { mode: string; id: string; output: string; moduleIds: string[] };
  components: { id: string; kind: string; signing: string; delivery: string }[];
  compatibility: { desktopRelease: string; cloudRelease: string; protocolVersion: number; qualification: string }[];
}
export function validateJacobRelease<T extends JacobReleaseContract>(contract: T): T;
export function jacobCompatibility(contract: JacobReleaseContract, desktopRelease?: string, cloudRelease?: string, protocolVersion?: number): "unknown" | "incompatible" | "candidate";
export function jacobReleaseObservation(contract: JacobReleaseContract, desktopRelease?: string): {
  schema: string; releaseId: string; protocolVersion: number; qualification: string; entryPath: string;
  compatibilityStatus: "unknown" | "incompatible" | "candidate";
  components: JacobReleaseContract["components"];
};
