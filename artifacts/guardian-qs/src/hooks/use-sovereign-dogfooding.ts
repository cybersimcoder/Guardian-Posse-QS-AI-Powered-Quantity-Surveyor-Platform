import { useQuery } from "@tanstack/react-query";
import { apiHeaders, getApiBase } from "@/lib/api";

export type DogfoodRelease = { release_id: string; package_id: string; state: string; status: string; artifact_digest: string; manifest_digest: string; drift_reason?: string };
const endpoint = (path: string) => `${getApiBase()}/api/sovereign-dogfooding${path}`;
async function request(path: string) {
  const response = await fetch(endpoint(path), { headers: apiHeaders() });
  const contentType = response.headers.get("content-type") ?? "";
  const body = await response.text();
  let payload: any;
  if (contentType.includes("application/json")) {
    try {
      payload = body ? JSON.parse(body) : null;
    } catch {
      throw new Error(`Dogfooding ledger returned malformed JSON (HTTP ${response.status}).`);
    }
  } else {
    throw new Error(`Dogfooding ledger returned ${contentType || "a non-JSON response"} (HTTP ${response.status}).`);
  }
  if (!response.ok) throw new Error(payload?.error ?? response.statusText ?? `HTTP ${response.status}`);
  return payload;
}
export const useDogfoodReleases = () => useQuery<DogfoodRelease[]>({ queryKey: ["sovereign-dogfood-releases"], queryFn: () => request("/releases") });
export const useDogfoodRelease = (id?: string) => useQuery<any>({ queryKey: ["sovereign-dogfood-release", id], enabled: !!id, queryFn: () => request(`/releases/${id}`) });
export async function downloadDogfoodEvidence(id: string) {
  const bundle = await request(`/releases/${id}/evidence`);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" }));
  a.download = `sovereign-evidence-${id}.json`; a.click(); URL.revokeObjectURL(a.href);
}