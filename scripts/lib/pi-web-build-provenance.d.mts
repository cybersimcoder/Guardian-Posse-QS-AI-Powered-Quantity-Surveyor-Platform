export type FrontendBuildRecord = {
  schema: string; app: string; basePath: string; inputSha256: string;
};
export function frontendInputDigest(root: string, app: string): string;
export function beginFrontendBuild(root: string, app: string, basePath: string): FrontendBuildRecord;
export function finishFrontendBuild(root: string, initial: FrontendBuildRecord): void;
export function verifiedFrontendIdentity(root: string, app: string): string;
