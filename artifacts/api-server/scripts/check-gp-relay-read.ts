import { GP_LEGACY_SERVICES, readGpService } from "../src/services/gpRelayReadClient.js";

type AuthReason =
  | "timestamp_rejected"
  | "signature_rejected"
  | "scope_rejected"
  | "credential_rejected"
  | "unspecified_auth_rejection";

function classifyAuthError(body: string): AuthReason {
  if (/signature|hmac/i.test(body)) return "signature_rejected";
  if (/timestamp|clock|expired/i.test(body)) return "timestamp_rejected";
  if (/relay|tenant|scope/i.test(body)) return "scope_rejected";
  if (/key|credential/i.test(body)) return "credential_rejected";
  return "unspecified_auth_rejection";
}

async function readBoundedAuthDetail(response: Response): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (length < 2048) {
      const { done, value } = await reader.read();
      if (done) break;
      const remaining = 2048 - length;
      const chunk = value.subarray(0, remaining);
      chunks.push(chunk);
      length += chunk.byteLength;
      if (chunk.byteLength < value.byteLength) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function main(): Promise<void> {
  process.env.GP_RELAY_READ_PROTOCOL = "legacy-hmac";
  for (const endpoint of GP_LEGACY_SERVICES) {
    const startedAt = performance.now();
    let authReason: AuthReason | undefined;
    const diagnosticFetch: typeof fetch = async (input, init) => {
      const response = await fetch(input, init);
      if (response.status === 401 || response.status === 403) {
        try {
          authReason = classifyAuthError(await readBoundedAuthDetail(response.clone()));
        } catch {
          authReason = "unspecified_auth_rejection";
        }
      }
      return response;
    };
    const result = await readGpService(endpoint, diagnosticFetch);
    const latencyMs = Math.round(performance.now() - startedAt);
    const body = result.body;
    const responseTopLevelKeys =
      result.ok && body !== null && typeof body === "object" && !Array.isArray(body)
        ? Object.keys(body as Record<string, unknown>)
        : [];
    console.log(JSON.stringify({
      endpoint,
      status: result.status,
      errorcode: result.ok ? null : result.body.error,
      latencyMs,
      responseTopLevelKeys,
      ...(authReason ? { authReason } : {}),
    }));
  }
}

main().catch(() => {
  console.error("GP relay diagnostic failed");
  process.exitCode = 1;
});