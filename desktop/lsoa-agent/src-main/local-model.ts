export type InstalledModel = { name: string; digest: string };
export type ModelScope = { provider: "ollama"; endpoint: string; model: InstalledModel };
export type Catalog = Awaited<ReturnType<typeof listLocalModels>>;
type JsonRequest = (url: string, init: RequestInit) => Promise<{ response: Response; data: unknown }>;

export function normalizeDigest(value: unknown): string | undefined {
  return typeof value === "string" && /^(?:sha256:)?[a-f0-9]{64}$/i.test(value)
    ? value.toLowerCase().replace(/^sha256:/, "") : undefined;
}

export function isLocalTag(value: unknown): value is string {
  return typeof value === "string" && /^[\w][\w./:-]{0,199}$/.test(value)
    && !/(?:^|[-:/])cloud(?:$|[-:/])/i.test(value);
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export async function listLocalModels(endpoint: string, request: JsonRequest) {
  const { response, data } = await request(`${endpoint}/api/tags`, {
    headers: { Accept: "application/json" }, redirect: "error",
  });
  const rows = object(data).models;
  if (!response.ok || !Array.isArray(rows)) throw new Error(`Ollama catalog unavailable (HTTP ${response.status}).`);
  const seen = new Map<string, InstalledModel | null>();
  for (const raw of rows) {
    const row = object(raw);
    if (!isLocalTag(row.name)) continue;
    const digest = normalizeDigest(row.digest);
    seen.set(row.name, digest && !seen.has(row.name) && !row.remote_host && !row.remote_model
      ? { name: row.name, digest } : null);
  }
  return {
    names: [...seen.keys()],
    candidates: [...seen.values()].filter((row): row is InstalledModel => row !== null),
  };
}

export async function checkLocalManifest(scope: ModelScope, request: JsonRequest) {
  const { response, data } = await request(`${scope.endpoint}/api/show`, {
    method: "POST", redirect: "error", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: scope.model.name }),
  });
  const manifest = object(data);
  if (!response.ok || manifest.remote_host || manifest.remote_model || !Object.keys(object(manifest.model_info)).length) {
    throw new Error("Ollama did not report a local model manifest. Install a local model (not a cloud proxy), then refresh.");
  }
}
