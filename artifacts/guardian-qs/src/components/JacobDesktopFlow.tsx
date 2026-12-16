import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { z } from "zod";
import { getGetNativeHubLogEvidenceQueryKey, useGetNativeHubLogEvidence } from "@workspace/api-client-react";
import { apiHeaders } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { isOfflineHub } from "@/lib/hubUrl";
import { spiderclawRequest } from "@/lib/spiderclaw-request";
import "./JacobDesktopFlow.css";

// Project no raw log content or model output into the entry page.
const logStatus = z.object({
  collectionAvailable: z.boolean(),
  sources: z.array(z.object({ source: z.string(), approved: z.boolean() })).max(64),
  quotaUsed: z.number().int().nonnegative().safe(),
  quotaLimit: z.number().int().nonnegative().safe(),
});
const skillStatus = z.object({
  packs: z.array(z.object({
    id: z.string(), name: z.string(),
    status: z.enum(["current", "stale", "not_ingested"]),
  })).max(200),
});

/** Read-only status. Never approve sources, ingest packs or execute a job on mount. */
export function JacobDesktopFlow() {
  const auth = useAuth();
  const ready = auth.isSignedIn && auth.apiSessionStatus === "ready" && !!auth.userId && !!auth.userEmail;
  const identity = [auth.authSource, auth.userId, auth.userEmail,
    auth.apiSessionIdentity ?? auth.apiSessionEpoch];
  const logs = useGetNativeHubLogEvidence({
    query: {
      queryKey: [...getGetNativeHubLogEvidenceQueryKey(), ...identity],
      enabled: ready, retry: false, staleTime: 0, gcTime: 0,
      refetchInterval: 30_000, refetchOnMount: "always",
      select: value => logStatus.parse(value),
    },
    request: { headers: apiHeaders() },
  });
  // A hosted session or retained collection history cannot establish local execution.
  const local = ready && auth.authSource === "platform" && isOfflineHub();
  const logState = ready && logs.isSuccess && !logs.isError ? logs.data : undefined;
  const skills = useQuery({
    queryKey: ["jacob", "desktop-skill-packs", ...identity],
    queryFn: async ({ signal }) => skillStatus.parse(
      await spiderclawRequest<unknown>("/skill-packs", { signal })),
    enabled: local,
    retry: false, gcTime: 0, staleTime: 0, refetchInterval: 30_000,
  });
  const approved = logState?.sources.filter(source => source.approved).length ?? 0;
  const packs = local && skills.isSuccess && !skills.isError
    ? skills.data.packs : undefined;
  const current = packs?.filter(pack => pack.status === "current") ?? [];

  return <section className="jx-card jdf" aria-labelledby="jacob-desktop-heading" data-testid="jacob-desktop-flow">
    <header>
      <p className="jx-eyebrow">Jacob desktop agent</p>
      <h2 id="jacob-desktop-heading" className="jx-card__title">Connect. Work. Collect. Review.</h2>
      <p className="jx-muted">Engineering tools stay in Jacob. Local execution stays on your authorized desktop.</p>
    </header>
    <div className="jdf-status">
      <section aria-label="Desktop logging">
        <h3>Desktop logging</h3>
        <p>Service logging starts with the normal desktop launcher.</p>
        <Link href="/log-agg?view=native">Open logs and check recent entries</Link>
      </section>
      <section aria-label="Evidence collection status">
        <h3>Evidence collection</h3>
        {!ready ? <p>Sign in to check your collection status.</p>
          : logs.isError ? <p role="status">Status unavailable. Review access in the evidence workspace.</p>
          : !logState ? <p role="status">Checking collection status…</p>
          : !logState.collectionAvailable ? <p>Open the installed desktop to collect local evidence.</p>
          : approved === 0 ? <p>Desktop API available. Approve a source before collecting.</p>
          : <p>{approved} source approval{approved === 1 ? "" : "s"} recorded. Collection remains an explicit action.</p>}
        {logState && <p className="jx-muted">{logState.quotaUsed} retained batches across your installation history; not live activity.</p>}
        <Link href="/audit-evidence">Approve sources and collect evidence</Link>
      </section>
      <section aria-label="Jacob skills status">
        <h3>Jacob skills</h3>
        {!local ? <p>Check local skill readiness on the installed desktop.</p>
          : skills.isError ? <p role="status">Skill status unavailable. Open skills to check the local service.</p>
          : !packs ? <p role="status">Checking local skill packs…</p>
          : current.length === 0 ? <p>No current skill packs reported. Review or ingest an approved pack.</p>
          : <p>{current.length} current pack{current.length === 1 ? "" : "s"}: {current.slice(0, 3).map(pack => pack.name).join(", ")}{current.length > 3 ? `, and ${current.length - 3} more` : ""}.</p>}
        <Link href="/spiderclaw-skill-packs">Review skills and corpus</Link>
      </section>
    </div>
    <p className="jx-muted jdf-boundary">A current pack is available for retrieval, not proof that a model can execute it. The Agent Hub checks runtime and permissions; recorded evidence is not an automatic compliance determination.</p>
    <nav aria-label="Evidence collection intelligence" className="jdf-actions">
      <Link className="jx-btn" href="/spiderclaw-agent-hub">Open Agent Hub</Link>
      <Link className="jx-btn" href="/evidence-collection-center">Map evidence requirements</Link>
      <Link className="jx-btn" href="/log-agg">Review log intelligence</Link>
      <Link className="jx-btn" href="/audit-evidence">Review evidence and history</Link>
    </nav>
  </section>;
}
