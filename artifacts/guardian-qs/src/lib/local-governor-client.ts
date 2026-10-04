import { z } from "zod";
const project = z.object({ id: z.number().int().positive(), name: z.string(), createdAt: z.string().datetime() });
const ownership = { identityDomain: z.literal("platform"), ownerUserId: z.string().uuid() };
export function parseLocalProjects(input: unknown, expectedOwner: string) {
  const result = z.object({ ...ownership, projects: z.array(project).max(1000), truncated: z.boolean().optional() }).parse(input);
  if (result.ownerUserId !== expectedOwner) throw Error("Local project list belongs to another account");
  if (result.truncated) throw Error("Local project list exceeds the bounded view; use an owned project ID");
  return result.projects;
}
export async function registerLocalGovernorProject(
  apiBase: string, expectedOwner: string, getToken: (() => Promise<string | null>) | undefined,
  name: string, requestId: string,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const token = await Promise.race([
      getToken?.(),
      new Promise<never>((_, reject) => controller.signal.addEventListener("abort",
        () => reject(Error("Local project registration timed out; retry uses the same request ID")), { once: true })),
    ]);
    if (!token) throw Error("Verified local session required");
    const response = await fetch(`${apiBase}/api/platform/hub-governor/projects`, {
      method: "POST", credentials: "omit", cache: "no-store", signal: controller.signal,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name, requestId }),
    });
    if (!response.ok) throw Error(response.status === 403 ? "Your current local role cannot register projects" :
      response.status === 409 ? "Request ID already belongs to different inputs" : "Local registration unavailable; no success is confirmed");
    if (!(response.headers.get("content-type") ?? "").includes("application/json"))
      throw Error("Local registration returned a page instead of data");
    if (!response.body) throw Error("Local registration response is empty");
    const reader = response.body.getReader(), decoder = new TextDecoder();
    let bytes = 0, text = "";
    try {
      while (true) {
        const chunk = await reader.read(); if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > 65536) { await reader.cancel(); throw Error("Local registration response is too large"); }
        text += decoder.decode(chunk.value, { stream: true });
      }
      text += decoder.decode();
    } finally { reader.releaseLock(); }
    const result = z.object({ ...ownership, project, replayed: z.boolean() }).parse(JSON.parse(text));
    if (result.ownerUserId !== expectedOwner) throw Error("Local registration belongs to another account");
    return result.project;
  } finally { clearTimeout(timer); }
}