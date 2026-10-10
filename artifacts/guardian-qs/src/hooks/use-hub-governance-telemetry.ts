import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { operatorAuthSource } from "@/lib/hub-operator-auth-source";
import { parseLocalProjects, registerLocalGovernorProject } from "@/lib/local-governor-client";
import {
  hubHealthSchema,
} from "@/lib/hub-governance-telemetry";
import { checkGovernanceSnapshot } from "@/lib/hub-governance-assurance";

const projectsSchema = z.array(z.object({ id: z.number().int().positive(), name: z.string() }));

export function useHubGovernanceTelemetry(projectId?: number) {
  const auth = useAuth();
  const apiBase = getApiBase();
  const enabled = auth.isLoaded && auth.isSignedIn && !!auth.userId && auth.apiSessionStatus === "ready";
  const local = operatorAuthSource(auth) === "platform";
  const projectEnabled = enabled;
  const identity = [operatorAuthSource(auth), auth.userId ?? "", enabled];
  const healthScope = local ? "hub" : "api-host";
  async function read(path: string, signal: AbortSignal, allowHealth503 = false) {
    // Older supported browser engines do not implement AbortSignal.any().
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) cancel();
    const timer = setTimeout(cancel, 12000);
    try {
    const token = await new Promise<string | null | undefined>((resolve, reject) => {
      const stopped = () => {
        controller.signal.removeEventListener("abort", stopped);
        reject(new DOMException("Telemetry request cancelled or timed out", "AbortError"));
      };
      if (controller.signal.aborted) { stopped(); return; }
      controller.signal.addEventListener("abort", stopped, { once: true });
      Promise.resolve(auth.getApiToken?.()).then(
        (value) => { controller.signal.removeEventListener("abort", stopped); resolve(value); },
        (error) => { controller.signal.removeEventListener("abort", stopped); reject(error); },
      );
    });
    if (local && !token) throw new Error("Verified local session required; cookie fallback is disabled");
    const response = await fetch(`${apiBase}/api${path}`, {
      credentials: operatorAuthSource(auth) === "platform" ? "omit" : "include", signal: controller.signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    });
    if (!response.ok && !(allowHealth503 && response.status === 503)) {
      throw new Error(response.status === 401 ? "HTTP 401: sign in to read telemetry" :
        response.status === 403 ? "HTTP 403: this identity is not authorized for the telemetry source or project" :
        response.status === 404 ? "HTTP 404: telemetry source or owned project was not found; check the API host and published version" :
          `Telemetry source failed (HTTP ${response.status})`);
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) throw new Error("API returned a page instead of telemetry");
    // Do not let an unbounded full export consume the operator GUI's memory.
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Telemetry response body is unavailable");
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > 4 * 1024 * 1024) throw new Error("Telemetry export exceeds the 4 MiB GUI limit");
        chunks.push(part.value);
      }
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    }
  }
  const projects = useQuery({
    queryKey: ["hub-governance", apiBase, ...identity, "projects"],
    enabled: projectEnabled, queryFn: async ({ signal }) => local
      ? parseLocalProjects(await read("/platform/hub-governor/projects", signal), auth.userId!)
      : projectsSchema.parse(await read("/projects", signal)),
    staleTime: 10000, refetchInterval: 30000, retry: false,
  });
  const health = useQuery({
    queryKey: ["hub-governance", apiBase, ...identity, "health", healthScope],
    enabled, queryFn: async ({ signal }) => hubHealthSchema.parse(await read(
      healthScope === "hub" ? "/hub/health" : "/hub/health?scope=api-host", signal, true)),
    staleTime: 5000, refetchInterval: 15000, retry: false,
  });
  const governance = useQuery({
    queryKey: ["hub-governance", apiBase, ...identity, "evidence", projectId],
    enabled: projectEnabled && Number.isSafeInteger(projectId) && (projectId ?? 0) > 0,
    queryFn: async ({ signal }) => {
      const raw = await read(`${local ? "/platform/hub-governor" : "/guardian-governor"}/evidence?projectId=${projectId}`, signal);
      return checkGovernanceSnapshot(raw, { projectId: projectId!, localOwnerId: local ? auth.userId : undefined });
    },
    staleTime: 5000, refetchInterval: 10000, retry: false,
  });
  return {
    projects, health, governance, enabled, apiBase, local,
    registerLocalProject: async (name: string, requestId: string) => {
      if (!local || !enabled || !auth.userId) throw Error("Verified local project namespace required");
      const project = await registerLocalGovernorProject(apiBase, auth.userId, auth.getApiToken, name, requestId);
      await projects.refetch();
      return project;
    },
    authState: !auth.isLoaded || auth.apiSessionStatus === "loading" ? "loading" :
      !auth.isSignedIn ? "signed-out" : auth.apiSessionStatus === "error" || !auth.userId ? "session-error" : "ready",
    refresh: () => {
      if (!enabled) return;
      if (projectEnabled) void projects.refetch();
      void health.refetch();
      if (projectEnabled && projectId && Number.isSafeInteger(projectId)) void governance.refetch();
    },
  };
}