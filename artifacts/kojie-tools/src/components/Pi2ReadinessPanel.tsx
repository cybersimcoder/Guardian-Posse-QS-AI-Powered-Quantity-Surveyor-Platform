import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@clerk/react";
import {
  Shield, CheckCircle2, AlertTriangle,
  Download, RefreshCw, Activity, Terminal, Server, FileBox, XCircle,
} from "lucide-react";
import { getApiBase, Badge, Card, SectionTitle, Btn } from "./EnclaveShared";

export interface ReadinessResponse {
  schema: string;
  generatedAt: string;
  evidencePolicy: { onlineWindowSeconds: number; identityRule: string; executionRule: string };
  summary: { observedNodes: number; verifiedOnlineNodes: number; reachableUnverifiedNodes: number; activePi2Sessions: number; packageExactMatch: boolean };
  nodes: Array<{
    nodeId: string;
    role: string;
    label: string;
    reportedStatus: string;
    ipAddress: string | null;
    lastSeen: string | null;
    registeredAt: string;
    lastVerifiedSequence: number | null;
    lastVerifiedReceiptHash: string | null;
    lastVerifiedAt: string | null;
    activeKeyCount: number;
    assessment: { state: "verified_online"|"reachable_unverified"|"stale"|"unknown"; identity: "verified"|"unverified"; heartbeatAgeSeconds: number | null; reason: string };
  }>;
  telemetryReceipts: { verifiedCount: number; rejectedCount: number; legacyCount: number; lastVerifiedAt: string | null };
  pi2Sessions: Array<{ sessionId: string; sourceIp: string; hostname: string; piSerial: string; piTier: string; status: string; lastHeartbeatAt: string | null; heartbeatAgeSeconds: number | null; createdAt: string }>;
  bundle: { state: "not_configured" | "exact_match" | "not_session_matched"; configured: boolean; sessionId: string | null; declaredAt: string | null; declaredSha256: string | null; declaredSizeBytes: number | null; actualSha256: string | null; actualSizeBytes: number | null; exactMatch: boolean; executionVerified: boolean };
  recentAudit: Array<{ sessionId: string; event: string; detail: Record<string, unknown>; recordedAt: string; evidenceClass: "hub_recorded_event" }>;
}

export function Pi2ReadinessPanel() {
  const { getToken, isLoaded: authLoaded, isSignedIn } = useAuth();
  const [data, setData] = useState<ReadinessResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiJwt, setApiJwt] = useState("");
  const [issuingInstaller, setIssuingInstaller] = useState(false);

  const ensureApiJwt = useCallback(async (): Promise<string> => {
    if (apiJwt) return apiJwt;
    const clerkToken = await getToken();
    if (!clerkToken) throw new Error("Sign in with the super-admin account to continue.");
    const response = await fetch(`${getApiBase()}/api/auth/clerk-exchange`, {
      method: "POST",
      headers: { Authorization: `Bearer ${clerkToken}` },
    });
    const result = await response.json().catch(() => ({})) as { token?: string; error?: string };
    if (!response.ok || !result.token) throw new Error(result.error ?? "Could not verify the signed-in session.");
    setApiJwt(result.token);
    return result.token;
  }, [apiJwt, getToken]);

  const fetchData = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const token = await ensureApiJwt();
      const res = await fetch(`${getApiBase()}/api/pi2-enclave/operational-readiness`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setData(json);
      setError(null);
    } catch (err) {
      if (err instanceof Error) setError(err.message);
      else setError("Failed to load readiness data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [ensureApiJwt]);

  useEffect(() => {
    if (!authLoaded || !isSignedIn) {
      setLoading(false);
      return;
    }
    fetchData();
    const t = setInterval(fetchData, 20_000);
    return () => clearInterval(t);
  }, [authLoaded, isSignedIn, fetchData]);

  const issueInstaller = useCallback(async () => {
    setIssuingInstaller(true);
    try {
      const operatorToken = await ensureApiJwt();
      const response = await fetch(`${getApiBase()}/api/kojie/pi/script/signed-url?target=pentest-pi`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      const resData = await response.json().catch(() => ({})) as { scriptUrl?: string; error?: string };
      if (!response.ok || !resData.scriptUrl) throw new Error(resData.error ?? "Installer issuance failed.");
      window.open(resData.scriptUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      alert(error instanceof Error ? error.message : "Installer issuance failed");
    } finally {
      setIssuingInstaller(false);
    }
  }, [ensureApiJwt]);

  if (!authLoaded) {
    return <div className="p-8 text-center text-sm text-muted-foreground animate-pulse">Initializing enclave...</div>;
  }

  if (!isSignedIn) {
    return (
      <Card className="text-center py-12 border-orange-500/20 bg-orange-950/10">
        <Shield className="w-12 h-12 text-orange-400/50 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-foreground mb-2">Operator Identity Required</h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto mb-6">
          Access to the Pi 2 Operational Readiness surface requires an authenticated operator session.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-br from-orange-950/50 to-neutral-900 border-orange-500/30 shadow-lg">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-orange-500/10 rounded-lg border border-orange-500/20">
                <Activity className="w-5 h-5 text-orange-400" />
              </div>
              <h2 className="text-lg font-bold text-orange-50 tracking-wide">Pi 2 Operational Readiness</h2>
              <Badge color="orange" className="font-mono uppercase tracking-wider">GP-NP-133</Badge>
            </div>
            <p className="text-xs text-orange-200/60 leading-relaxed max-w-2xl">
              Independent audit surface for Sovereign Edge devices. Assesses node identity, cryptographic evidence chains, and execution state against defined operational policy.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Btn variant="outline" size="sm" onClick={() => fetchData(true)} loading={refreshing || loading} data-testid="btn-refresh-readiness">
              <RefreshCw className="w-3.5 h-3.5" /> Sync
            </Btn>
            <Btn variant="primary" size="sm" onClick={issueInstaller} loading={issuingInstaller} className="bg-orange-600 hover:bg-orange-700 text-white" data-testid="btn-issue-installer">
              <Download className="w-3.5 h-3.5" /> Issue Provisioner
            </Btn>
          </div>
        </div>
      </Card>

      {error && (
        <Card className="border-red-500/30 bg-red-950/20">
          <div className="flex items-center gap-2 text-red-400 mb-2">
            <AlertTriangle className="w-4 h-4" />
            <span className="font-semibold text-sm">Readiness Assessment Unavailable</span>
          </div>
          <p className="text-xs text-red-300/80 font-mono">{error}</p>
          {data && <p className="mt-2 text-[10px] text-red-200/60">Showing the last successfully retrieved snapshot from {new Date(data.generatedAt).toLocaleString()}.</p>}
        </Card>
      )}
      {loading && !data ? (
        <Card className="flex flex-col items-center justify-center py-16">
           <RefreshCw className="w-6 h-6 text-orange-500/50 animate-spin mb-4" />
           <p className="text-xs text-muted-foreground uppercase tracking-widest">Polling Evidence State...</p>
        </Card>
      ) : !data ? (
        <Card className="py-12 text-center text-muted-foreground text-sm">No evidence payload available.</Card>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          
          {/* Policy & Summary Matrix */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="border-orange-500/20 bg-black/20 flex flex-col justify-center">
               <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5"><Shield className="w-3.5 h-3.5 text-orange-500/70" /> Evidence Policy</div>
               <div className="space-y-2">
                 <div className="flex justify-between items-center text-xs">
                   <span className="text-muted-foreground">Identity Rule</span>
                   <span className="font-mono text-orange-200">{data.evidencePolicy.identityRule}</span>
                 </div>
                 <div className="flex justify-between items-center text-xs">
                   <span className="text-muted-foreground">Execution</span>
                   <span className="font-mono text-orange-200">{data.evidencePolicy.executionRule}</span>
                 </div>
                 <div className="flex justify-between items-center text-xs">
                   <span className="text-muted-foreground">Liveness Window</span>
                   <span className="font-mono text-orange-200">{data.evidencePolicy.onlineWindowSeconds}s</span>
                 </div>
               </div>
            </Card>

            <Card className="border-orange-500/20 bg-black/20 md:col-span-2">
               <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-4 flex items-center gap-1.5"><Activity className="w-3.5 h-3.5 text-orange-500/70" /> Fleet Assessment Matrix</div>
               <div className="grid grid-cols-4 gap-4 divide-x divide-border/40">
                  <div className="px-2">
                     <div className="text-3xl font-light text-orange-50 mb-1" data-testid="metric-observed">{data.summary.observedNodes}</div>
                     <div className="text-[10px] text-muted-foreground leading-tight">Total Observed<br/>Nodes</div>
                  </div>
                  <div className="px-4">
                     <div className="text-3xl font-light text-emerald-400 mb-1" data-testid="metric-verified">{data.summary.verifiedOnlineNodes}</div>
                     <div className="text-[10px] text-emerald-400/70 leading-tight">Verified &amp; Online<br/>Within Policy</div>
                  </div>
                  <div className="px-4">
                     <div className="text-3xl font-light text-amber-400 mb-1" data-testid="metric-unverified">{data.summary.reachableUnverifiedNodes}</div>
                     <div className="text-[10px] text-amber-400/70 leading-tight">Reachable but<br/>Unverified Identity</div>
                  </div>
                  <div className="px-4">
                     <div className="text-3xl font-light text-sky-400 mb-1" data-testid="metric-sessions">{data.summary.activePi2Sessions}</div>
                     <div className="text-[10px] text-sky-400/70 leading-tight">Active Provisioning<br/>Sessions</div>
                  </div>
               </div>
            </Card>
          </div>

          {/* Node Ledger */}
          <Card className="border-border/40 bg-card overflow-hidden p-0">
            <div className="p-4 border-b border-border/40 bg-muted/10 flex justify-between items-center">
              <SectionTitle icon={<Server className="w-4 h-4 text-orange-400" />} className="mb-0">Node Ledger</SectionTitle>
            </div>
            {data.nodes.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground bg-black/10">No nodes currently registered or reporting.</div>
            ) : (
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-xs border-collapse text-left whitespace-nowrap">
                  <thead className="bg-muted/30 border-b border-border/50">
                    <tr>
                      <th className="py-2.5 px-4 font-medium text-muted-foreground uppercase tracking-wider text-[10px]">Node / Role</th>
                      <th className="py-2.5 px-4 font-medium text-muted-foreground uppercase tracking-wider text-[10px]">State Assessment</th>
                      <th className="py-2.5 px-4 font-medium text-muted-foreground uppercase tracking-wider text-[10px]">Identity</th>
                      <th className="py-2.5 px-4 font-medium text-muted-foreground uppercase tracking-wider text-[10px]">Address</th>
                      <th className="py-2.5 px-4 font-medium text-muted-foreground uppercase tracking-wider text-[10px]">Last Evidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/20 bg-black/20">
                    {data.nodes.map((n, i) => (
                      <tr key={i} className="hover:bg-muted/10 transition-colors" data-testid={`node-row-${n.nodeId}`}>
                        <td className="py-2.5 px-4">
                          <div className="font-mono text-orange-200">{n.nodeId}</div>
                          <div className="text-[10px] text-muted-foreground mt-0.5">{n.label || "Unnamed"} · {n.role}</div>
                        </td>
                        <td className="py-2.5 px-4">
                           {n.assessment.state === "verified_online" ? <Badge color="green" data-testid={`node-state-${n.nodeId}`}>Verified Online</Badge> :
                            n.assessment.state === "reachable_unverified" ? <Badge color="amber" data-testid={`node-state-${n.nodeId}`}>Reachable (Unverified)</Badge> :
                            n.assessment.state === "stale" ? <Badge color="slate" data-testid={`node-state-${n.nodeId}`}>Stale Evidence</Badge> :
                            <Badge color="red" data-testid={`node-state-${n.nodeId}`}>Unknown</Badge>}
                            <div className="text-[9px] text-muted-foreground mt-1 font-mono">
                              {n.assessment.heartbeatAgeSeconds == null ? "No heartbeat observed" : `${n.assessment.heartbeatAgeSeconds}s ago`}
                            </div>
                        </td>
                        <td className="py-2.5 px-4">
                           <div className="flex items-center gap-1.5">
                              {n.assessment.identity === "verified" ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />}
                              <span className={n.assessment.identity === "verified" ? "text-emerald-400" : "text-amber-400"}>{n.assessment.identity === "verified" ? "Verified" : "Unverified"}</span>
                           </div>
                           <div className="text-[9px] text-muted-foreground mt-1">Keys: {n.activeKeyCount}</div>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-muted-foreground">{n.ipAddress || "—"}</td>
                        <td className="py-2.5 px-4">
                           <div className="font-mono text-muted-foreground truncate w-32" title={n.lastVerifiedReceiptHash ?? undefined}>{n.lastVerifiedReceiptHash || "—"}</div>
                           <div className="text-[9px] text-muted-foreground mt-1">Seq: {n.lastVerifiedSequence}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Bundle State */}
          <Card className="border-border/40 bg-black/20">
             <SectionTitle icon={<FileBox className="w-4 h-4 text-sky-400" />}>Package and Execution Evidence</SectionTitle>
             <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-3">
                   <div className="text-xs text-muted-foreground leading-relaxed">
                      The Hub can prove that its configured package bytes match declared metadata. That does not prove the package was installed or executed on the Pi.
                   </div>
                   <div className="flex items-center gap-3 bg-muted/20 p-2.5 rounded border border-border/30">
                     <span className="text-xs font-medium w-24 text-muted-foreground">Declared Hash</span>
                     <span className="text-xs font-mono text-orange-200 truncate flex-1">{data.bundle.declaredSha256 || "—"}</span>
                   </div>
                   <div className="flex items-center gap-3 bg-muted/20 p-2.5 rounded border border-border/30">
                     <span className="text-xs font-medium w-24 text-muted-foreground">Actual Hash</span>
                     <span className="text-xs font-mono text-orange-200 truncate flex-1">{data.bundle.actualSha256 || "—"}</span>
                   </div>
                </div>
                <div className="flex flex-col gap-3 justify-center">
                    <div className={`p-3 rounded-lg border flex items-start gap-3 ${data.bundle.exactMatch ? "bg-emerald-950/20 border-emerald-500/30" : data.bundle.configured ? "bg-red-950/20 border-red-500/30" : "bg-slate-950/30 border-slate-500/30"}`}>
                       {data.bundle.exactMatch ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${data.bundle.configured ? "text-red-400" : "text-slate-400"}`} />}
                      <div>
                          <div className={`text-xs font-semibold ${data.bundle.exactMatch ? "text-emerald-400" : data.bundle.configured ? "text-red-400" : "text-slate-300"}`} data-testid="status-bundle-match">
                            {data.bundle.exactMatch ? "Configured Hub Package Matches Declaration" : data.bundle.configured ? "Configured Package Does Not Match Declaration" : "Hub Package Not Configured"}
                         </div>
                         <div className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
                            {data.bundle.exactMatch
                              ? "The exact bytes currently configured on this Hub match the latest declared SHA-256 and size."
                              : data.bundle.configured
                                ? "The Hub's configured bytes do not match the latest session declaration. Do not distribute this package."
                                : "No package file is available for an exact-byte comparison on this Hub."}
                         </div>
                      </div>
                   </div>
                   
                   <div className={`p-3 rounded-lg border flex items-start gap-3 ${data.bundle.executionVerified ? "bg-emerald-950/20 border-emerald-500/30" : "bg-amber-950/20 border-amber-500/30"}`}>
                      {data.bundle.executionVerified ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
                      <div>
                         <div className={`text-xs font-semibold ${data.bundle.executionVerified ? "text-emerald-400" : "text-amber-400"}`} data-testid="status-execution-verified">
                           {data.bundle.executionVerified ? "Execution Cryptographically Verified" : "Execution Unverified"}
                         </div>
                         <div className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
                            {data.bundle.executionVerified ? "Independent host-side execution evidence has been accepted." : "No independent host-side execution evidence is available. Run-step records and PT2Q-CR session seals do not satisfy this requirement."}
                         </div>
                      </div>
                   </div>
                </div>
             </div>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
             {/* Telemetry Stats */}
             <Card className="border-border/40">
                <SectionTitle icon={<Activity className="w-4 h-4 text-emerald-400" />}>Telemetry Receipts</SectionTitle>
                <div className="space-y-3">
                   <div className="flex justify-between items-center bg-black/20 p-2 rounded">
                     <span className="text-xs text-muted-foreground">Verified Receipts</span>
                     <Badge color="green" className="font-mono text-xs px-2">{data.telemetryReceipts.verifiedCount}</Badge>
                   </div>
                   <div className="flex justify-between items-center bg-black/20 p-2 rounded">
                     <span className="text-xs text-muted-foreground">Rejected Receipts</span>
                     <Badge color="red" className="font-mono text-xs px-2">{data.telemetryReceipts.rejectedCount}</Badge>
                   </div>
                   <div className="flex justify-between items-center bg-black/20 p-2 rounded">
                     <span className="text-xs text-muted-foreground">Legacy (Unsigned)</span>
                     <Badge color="slate" className="font-mono text-xs px-2">{data.telemetryReceipts.legacyCount}</Badge>
                   </div>
                </div>
             </Card>

             {/* Recent Audit Log */}
             <Card className="border-border/40 overflow-hidden flex flex-col h-[200px] p-0">
                <div className="p-3 border-b border-border/40 bg-muted/10">
                   <SectionTitle icon={<Terminal className="w-4 h-4 text-orange-400" />} className="mb-0">Recent Evidence Log</SectionTitle>
                </div>
                <div className="flex-1 overflow-y-auto bg-black p-3 space-y-2 custom-scrollbar">
                   {data.recentAudit.length === 0 ? (
                     <div className="text-[10px] text-muted-foreground font-mono">No recent audit events.</div>
                   ) : (
                     data.recentAudit.map((audit, i) => (
                       <div key={i} className="font-mono text-[10px] leading-relaxed break-all flex gap-3">
                          <span className="text-muted-foreground shrink-0 w-16">{new Date(audit.recordedAt).toLocaleTimeString([], {hour12: false})}</span>
                          <span className="text-orange-400 w-12 shrink-0">{audit.evidenceClass}</span>
                          <span className="text-emerald-300/80">{audit.event}</span>
                       </div>
                     ))
                   )}
                </div>
             </Card>
          </div>

        </div>
      )}
    </div>
  );
}
