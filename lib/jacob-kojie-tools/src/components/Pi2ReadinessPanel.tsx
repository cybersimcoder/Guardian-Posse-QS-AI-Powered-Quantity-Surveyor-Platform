import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@clerk/react";
import {
  Shield, CheckCircle2, AlertTriangle,
  Download, RefreshCw, Activity, Terminal, Server, FileBox, XCircle,
  Unlock, Lock, Gavel, Search, Send, Info, ShieldAlert, AlertOctagon, BookOpen, Key, HelpCircle, Cpu, Network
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

export interface DecisionRoomResponse {
  schema: string;
  generatedAt: string;
  authorization: {
    productionTarget: string;
    state: string;
    actionAllowed: boolean;
    rule: string;
    campaigns: Array<{
      campaignId: string;
      campaignName: string;
      mode: string;
      status: string;
      authorizationActor: string;
      allowedHostnames: string[];
      exclusions: string[];
      windowStart: string | null;
      windowEnd: string | null;
      stopConditions: string[];
      approvedTechniques: string[];
      authorizationHash: string;
      assessment: {
        state: string;
        actionAllowed: boolean;
        reason: string;
      };
    }>;
  };
  drift: {
    status: string;
    comparisonState: string;
    comparisonNotice: string;
    counts: {
      verifiedReceipts: number;
      rejectedReceipts: number;
      legacyReceipts: number;
      staleNodes: number;
      unverifiedNodes: number;
    };
    lastVerifiedAt: string;
    conditions: Array<{
      id: string;
      severity: string;
      evidenceClass: string;
      count: number;
      summary: string;
      subjects?: string[];
    }>;
    recentAudit: Array<{
      sessionId: string;
      event: string;
      recordedAt: string;
      evidenceClass: string;
    }>;
  };
}

export interface AskResponse {
  schema: string;
  runId: string;
  generatedAt: string;
  answer: string;
  provider: string;
  model: string;
  local: boolean;
  citationStatus: string;
  citations: Array<{ ref: string; label: string; digest: string }>;
  evidence: { requestDigest: string; sourceDigest: string; responseDigest: string; proofStatus: string };
  warnings: string[];
}

export function Pi2ReadinessPanel() {
  const { getToken, isLoaded: authLoaded, isSignedIn } = useAuth();
  const [data, setData] = useState<ReadinessResponse | null>(null);
  const [decisionData, setDecisionData] = useState<DecisionRoomResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiJwt, setApiJwt] = useState("");
  const [issuingInstaller, setIssuingInstaller] = useState(false);

  // Ask Enclave state
  const [askInput, setAskInput] = useState("");
  const [askLoading, setAskLoading] = useState(false);
  const [askResult, setAskResult] = useState<AskResponse | null>(null);
  const [askError, setAskError] = useState<string | null>(null);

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
      const [res1, res2] = await Promise.all([
        fetch(`${getApiBase()}/api/pi2-enclave/operational-readiness`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch(`${getApiBase()}/api/pi2-enclave/decision-room`, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);

      if (!res1.ok) throw new Error(`Readiness HTTP ${res1.status}`);
      const json1 = await res1.json();
      setData(json1);
      if (res2.ok) {
        const json2 = await res2.json();
        setDecisionData(json2);
        setError(null);
      } else {
        setDecisionData(null);
        setError(`Decision Room HTTP ${res2.status}; readiness evidence remains available.`);
      }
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

  const handleAsk = async (question: string) => {
    if (!question.trim()) return;
    setAskLoading(true);
    setAskError(null);
    setAskResult(null);
    try {
      const token = await ensureApiJwt();
      const res = await fetch(`${getApiBase()}/api/pi2-enclave/ask`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ question })
      });
      if (!res.ok) {
        const errorText = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${errorText || "Unknown error"}`);
      }
      const json = await res.json();
      setAskResult(json);
    } catch(err) {
      setAskError(err instanceof Error ? err.message : "Failed to get an answer from the Enclave.");
    } finally {
      setAskLoading(false);
    }
  };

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

          {decisionData ? (
          <>
          {/* Action Authorization */}
          <Card className="border-orange-500/20 bg-black/20">
             <SectionTitle icon={<Gavel className="w-4 h-4 text-orange-400" />}>Action Authorization</SectionTitle>
             <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                   <div className="col-span-1 md:col-span-3 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                        <span className="text-[10px] text-muted-foreground uppercase tracking-wider w-32">Production Target</span>
                        <span className="font-mono text-sm text-orange-200">{decisionData.authorization?.productionTarget || "N/A"}</span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                        <span className="text-[10px] text-muted-foreground uppercase tracking-wider w-32">Auth Rule</span>
                        <span className="font-mono text-xs text-orange-200/80">{decisionData.authorization?.rule || "N/A"}</span>
                      </div>
                   </div>
                   <div className="col-span-1 flex flex-col justify-center md:items-end border-t md:border-t-0 md:border-l border-border/30 pt-4 md:pt-0 md:pl-4">
                      <div className="text-[10px] text-muted-foreground uppercase tracking-widest mb-2">Overall State</div>
                      <div className="flex items-center gap-2">
                        {decisionData.authorization?.actionAllowed ? (
                          <Badge color="green" className="px-3 py-1.5 text-sm"><Unlock className="w-4 h-4 mr-1.5"/> ALLOWED</Badge>
                        ) : (
                          <Badge color="red" className="px-3 py-1.5 text-sm"><Lock className="w-4 h-4 mr-1.5"/> BLOCKED</Badge>
                        )}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono mt-2">
                         {decisionData.authorization?.state?.toUpperCase() || "UNKNOWN"}
                      </div>
                   </div>
                </div>

                {decisionData.authorization?.campaigns?.length > 0 ? (
                  <div className="space-y-4 mt-2 border-t border-border/30 pt-4">
                    <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">Active Campaigns</h4>
                    {decisionData.authorization.campaigns.map((camp, i) => (
                      <div key={i} className="bg-black/30 border border-border/40 rounded p-4 space-y-4">
                         <div className="flex flex-col sm:flex-row justify-between items-start gap-3">
                           <div>
                             <div className="font-mono text-orange-300 text-sm font-bold flex items-center gap-2">
                               {camp.campaignId}
                                <Badge color={camp.status === "approved" ? "green" : "slate"}>{camp.status?.toUpperCase()}</Badge>
                             </div>
                             <div className="text-xs text-muted-foreground mt-1">{camp.campaignName} &middot; Mode: <span className="text-orange-200">{camp.mode}</span></div>
                           </div>
                           <div className="sm:text-right">
                             <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Assessment</div>
                             <div>
                               {camp.assessment?.actionAllowed ?
                                 <Badge color="green">Authorized</Badge> :
                                 <Badge color="red">Restricted</Badge>
                               }
                             </div>
                           </div>
                         </div>

                         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           <div className="space-y-1.5">
                             <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">Constraints</div>
                             <div className="text-xs flex items-start gap-2"><span className="w-16 text-muted-foreground shrink-0">Actor:</span><span className="font-mono text-orange-100 break-all">{camp.authorizationActor}</span></div>
                             <div className="text-xs flex items-start gap-2"><span className="w-16 text-muted-foreground shrink-0">Window:</span><span className="font-mono text-orange-100">{camp.windowStart ? new Date(camp.windowStart).toLocaleString() : "N/A"} &mdash; {camp.windowEnd ? new Date(camp.windowEnd).toLocaleString() : "N/A"}</span></div>
                           </div>
                           <div>
                             <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">Assessment Reason</div>
                             <div className="text-xs font-mono text-orange-200/80 bg-orange-950/20 p-2 border border-orange-500/20 rounded min-h-[44px]">
                               {camp.assessment?.reason || "No reason provided."}
                             </div>
                           </div>
                         </div>

                         <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-border/20 pt-4">
                           <div>
                             <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">Allowed Hosts</div>
                             <ul className="list-none space-y-1">
                               {camp.allowedHostnames?.map((h, j) => <li key={j} className="text-xs font-mono text-emerald-300 truncate" title={h}>{h}</li>)}
                               {(!camp.allowedHostnames || camp.allowedHostnames.length === 0) && <li className="text-xs text-muted-foreground font-mono">None</li>}
                             </ul>
                           </div>
                           <div>
                             <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">Exclusions</div>
                             <ul className="list-none space-y-1">
                               {camp.exclusions?.map((e, j) => <li key={j} className="text-xs font-mono text-red-300 truncate" title={e}>{e}</li>)}
                               {(!camp.exclusions || camp.exclusions.length === 0) && <li className="text-xs text-muted-foreground font-mono">None</li>}
                             </ul>
                           </div>
                           <div>
                             <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">Stop Conditions</div>
                             <ul className="list-none space-y-1">
                               {camp.stopConditions?.map((s, j) => <li key={j} className="text-xs font-mono text-amber-300 truncate" title={s}>{s}</li>)}
                               {(!camp.stopConditions || camp.stopConditions.length === 0) && <li className="text-xs text-muted-foreground font-mono">None</li>}
                             </ul>
                           </div>
                         </div>

                         <div className="text-[10px] text-muted-foreground font-mono flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-t border-border/20 pt-3">
                           <div className="truncate">Techniques: <span className="text-orange-200/80">{(camp.approvedTechniques || []).join(", ") || "None"}</span></div>
                           <div title={camp.authorizationHash} className="shrink-0 bg-black/40 px-2 py-1 rounded border border-border/40">Hash: <span className="text-orange-200">{camp.authorizationHash?.substring(0, 16) || "N/A"}...</span></div>
                         </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-6 text-center border border-border/20 bg-black/20 rounded mt-4">
                    <span className="text-xs text-muted-foreground font-mono">No active campaigns configured.</span>
                  </div>
                )}
             </div>
          </Card>

          {/* Evidence and Drift Analysis */}
          <Card className="border-orange-500/20 bg-black/20">
            <SectionTitle icon={<Activity className="w-4 h-4 text-orange-400" />}>Evidence and Drift Analysis</SectionTitle>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-4">
              <div className="col-span-1 space-y-4">
                <div className="bg-black/40 p-4 rounded border border-border/30">
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-3">Overall Status</div>
                  <div className="flex items-center gap-3 mb-3">
                    {decisionData.drift?.status === "no_current_exceptions" ? (
                      <Badge color="green" className="text-sm px-2.5 py-1"><CheckCircle2 className="w-4 h-4 mr-1.5"/> No Current Exceptions</Badge>
                    ) : decisionData.drift?.status === "critical" ? (
                      <Badge color="red" className="text-sm px-2.5 py-1"><AlertOctagon className="w-4 h-4 mr-1.5"/> Critical Conditions</Badge>
                    ) : decisionData.drift?.status === "attention" ? (
                      <Badge color="amber" className="text-sm px-2.5 py-1"><AlertTriangle className="w-4 h-4 mr-1.5"/> Attention Required</Badge>
                    ) : (
                      <Badge color="slate" className="text-sm px-2.5 py-1"><HelpCircle className="w-4 h-4 mr-1.5"/> {decisionData.drift?.status?.toUpperCase() || "UNKNOWN"}</Badge>
                    )}
                  </div>
                  <div className="text-xs text-orange-200/80 font-mono mb-2">
                    State: {decisionData.drift?.comparisonState || "N/A"}
                  </div>
                  <div className="text-[10px] text-muted-foreground leading-relaxed border-t border-border/30 pt-2">
                    {decisionData.drift?.comparisonNotice || "No additional status information available."}
                  </div>
                </div>

                <div className="bg-black/40 p-4 rounded border border-border/30">
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-3">Drift Counts</div>
                  <div className="space-y-2 text-xs font-mono">
                    <div className="flex justify-between items-center bg-black/20 p-1.5 rounded"><span className="text-muted-foreground">Unverified Nodes</span><span className="text-amber-400 font-bold">{decisionData.drift?.counts?.unverifiedNodes ?? 0}</span></div>
                    <div className="flex justify-between items-center bg-black/20 p-1.5 rounded"><span className="text-muted-foreground">Stale Nodes</span><span className="text-slate-400 font-bold">{decisionData.drift?.counts?.staleNodes ?? 0}</span></div>
                    <div className="flex justify-between items-center bg-black/20 p-1.5 rounded"><span className="text-muted-foreground">Rejected Receipts</span><span className="text-red-400 font-bold">{decisionData.drift?.counts?.rejectedReceipts ?? 0}</span></div>
                    <div className="flex justify-between items-center bg-black/20 p-1.5 rounded"><span className="text-muted-foreground">Legacy Receipts</span><span className="text-slate-400 font-bold">{decisionData.drift?.counts?.legacyReceipts ?? 0}</span></div>
                  </div>
                </div>
              </div>

              <div className="col-span-1 lg:col-span-2">
                <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-3">Drift Conditions</div>
                {decisionData.drift?.status === "insufficient_evidence" ? (
                  <div className="bg-slate-950/30 border border-slate-500/30 rounded-lg p-8 text-center text-slate-300 text-xs flex flex-col items-center justify-center h-full min-h-[200px]">
                    <HelpCircle className="w-8 h-8 mb-3 text-slate-400" />
                    <div className="font-semibold mb-1">Insufficient evidence</div>
                    <div className="text-slate-400 max-w-md">No node or receipt evidence is available for a current exception assessment.</div>
                  </div>
                ) : decisionData.drift?.conditions?.length > 0 ? (
                  <div className="space-y-3">
                    {decisionData.drift.conditions.map((cond, idx) => (
                      <div key={idx} className="bg-black/30 border border-border/40 rounded p-4 flex gap-4 items-start">
                         <div className="mt-0.5 shrink-0">
                            {cond.severity === "critical" ? <ShieldAlert className="w-5 h-5 text-red-500" /> :
                             cond.severity === "warning" ? <AlertTriangle className="w-5 h-5 text-amber-500" /> :
                            <Info className="w-5 h-5 text-sky-500" />}
                         </div>
                         <div className="flex-1 min-w-0">
                           <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                             <div className="font-mono text-sm text-orange-200">{cond.id}</div>
                              <Badge color={cond.severity === "critical" ? "red" : cond.severity === "warning" ? "amber" : "sky"}>{cond.severity.toUpperCase()}</Badge>
                           </div>
                           <div className="text-xs text-muted-foreground mb-3 leading-relaxed">{cond.summary}</div>
                           <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[10px] font-mono text-muted-foreground bg-black/40 p-2 rounded border border-border/20">
                             <div>Evidence Class: <span className="text-orange-300/80">{cond.evidenceClass}</span></div>
                             <div>Count: <span className="text-orange-300/80">{cond.count}</span></div>
                           </div>
                           {cond.subjects && cond.subjects.length > 0 && (
                             <div className="mt-3 text-[10px] font-mono bg-black/40 p-2 rounded border border-border/20">
                               <span className="text-muted-foreground">Subjects: </span>
                               <span className="text-orange-200/60 break-all">{cond.subjects.join(", ")}</span>
                             </div>
                           )}
                         </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-emerald-950/10 border border-emerald-500/20 rounded-lg p-8 text-center text-emerald-400/80 text-xs flex flex-col items-center justify-center h-full min-h-[200px]">
                    <CheckCircle2 className="w-8 h-8 mb-3 text-emerald-500/50" />
                    <div className="font-semibold text-emerald-400 mb-1">No current evidence exceptions</div>
                    <div className="text-emerald-400/60 max-w-md">No exception is visible in the current records. Historical change remains unknown until a signed baseline exists.</div>
                  </div>
                )}
              </div>
            </div>
          </Card>

          </>
          ) : (
            <Card className="border-amber-500/30 bg-amber-950/10">
              <SectionTitle icon={<AlertTriangle className="w-4 h-4 text-amber-400" />}>Decision Room Unavailable</SectionTitle>
              <p className="text-xs text-amber-200/70">Authorization, evidence-condition, and Ask the Enclave data are unavailable. No action authority is shown or implied. Operational-readiness evidence remains visible below.</p>
            </Card>
          )}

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
                          <div className="text-[10px] text-muted-foreground mt-0.5">{n.label || "Unnamed"} &middot; {n.role}</div>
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

          {/* Ask the Enclave */}
          <Card className="border-sky-500/20 bg-gradient-to-br from-black/40 to-sky-950/10">
            <SectionTitle icon={<Search className="w-4 h-4 text-sky-400" />}>Ask the Enclave (Beta)</SectionTitle>
            <div className="text-xs text-sky-200/60 mb-6 flex items-start gap-3 bg-sky-950/30 p-3.5 rounded border border-sky-500/20">
               <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
               <div className="leading-relaxed">
                  <span className="font-semibold text-sky-300">AI-generated synthesis of current enclave telemetry and authorizations.</span> Explanations provided here are explicit summaries and are <strong className="text-sky-300 font-bold uppercase tracking-wide">NOT approval controls</strong>. They do not authorize operations. The Action Authorization matrix is a server-evaluated policy projection, not a cryptographic signature.
               </div>
            </div>

            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  className="flex-1 bg-black/50 border border-sky-500/30 rounded-lg px-4 py-2.5 text-sm text-sky-50 focus:outline-none focus:border-sky-400 transition-colors placeholder:text-sky-200/30 font-mono"
                  placeholder="Query the operational bounds..."
                  value={askInput}
                  onChange={(e) => setAskInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleAsk(askInput); }}
                />
                <Btn variant="primary" onClick={() => handleAsk(askInput)} loading={askLoading} className="bg-sky-600 hover:bg-sky-700 text-white min-w-[120px] py-2.5">
                  <Send className="w-4 h-4" /> Ask Enclave
                </Btn>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  "What is the current authorization boundary for pentesting?",
                  "Are there any drift conditions violating policy?",
                  "Summarize the evidence for the latest registered nodes.",
                  "What stop conditions apply to the active campaign?"
                ].map((q, i) => (
                  <button
                    key={i}
                    onClick={() => { setAskInput(q); handleAsk(q); }}
                    className="text-[10px] px-3 py-1.5 rounded-full border border-sky-500/30 text-sky-300 hover:bg-sky-900/30 hover:border-sky-400/50 transition-colors bg-black/30 font-mono"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {askError && (
                <div className="mt-4 p-4 bg-red-950/30 border border-red-500/30 rounded text-xs text-red-300 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="font-mono leading-relaxed">{askError}</div>
                </div>
              )}

              {askResult && (
                <div className="mt-6 bg-black/60 border border-sky-500/30 rounded-lg overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-300 shadow-xl shadow-sky-900/10">
                   <div className="p-3 bg-sky-950/40 border-b border-sky-500/30 flex flex-wrap items-center justify-between gap-3 text-[10px] font-mono text-sky-300/70">
                     <div className="flex flex-wrap items-center gap-4">
                       <span className="flex items-center gap-1.5"><Cpu className="w-3.5 h-3.5"/> Model: {askResult.model}</span>
                       <span className="flex items-center gap-1.5"><Network className="w-3.5 h-3.5"/> Provider: {askResult.provider}</span>
                       {askResult.local && <Badge color="sky" className="px-1.5">Local Execution</Badge>}
                     </div>
                     <div className="flex items-center gap-2">
                       <span className="text-sky-400/50">Run ID:</span> {askResult.runId?.substring(0, 12)}
                     </div>
                   </div>

                   <div className="p-5 md:p-8 text-sm text-sky-50 font-mono leading-relaxed whitespace-pre-wrap">
                     {askResult.answer ? (
                       askResult.answer
                     ) : (
                       <div className="text-sky-300/50 italic flex items-center justify-center py-8">
                         The Enclave returned an empty response for this query.
                       </div>
                     )}
                   </div>

                   {(askResult.warnings?.length > 0 || askResult.citations?.length > 0 || askResult.evidence) && (
                     <div className="p-5 bg-sky-950/20 border-t border-sky-500/30 space-y-6">
                       {askResult.warnings?.length > 0 && (
                         <div className="space-y-2">
                           <div className="text-[10px] font-bold text-amber-500 uppercase tracking-widest flex items-center gap-1.5"><AlertOctagon className="w-3.5 h-3.5"/> Safety &amp; Context Warnings</div>
                           <ul className="list-none space-y-2">
                             {askResult.warnings.map((w, j) => (
                               <li key={j} className="text-xs font-mono text-amber-200/90 flex items-start gap-2 bg-amber-950/20 p-2.5 rounded border border-amber-500/20">
                                 <AlertTriangle className="w-3.5 h-3.5 text-amber-500/50 shrink-0 mt-0.5" />
                                 <span className="leading-relaxed">{w}</span>
                               </li>
                             ))}
                           </ul>
                         </div>
                       )}

                       {askResult.citations?.length > 0 && (
                         <div>
                           <div className="text-[10px] font-bold text-sky-400 uppercase tracking-widest mb-3 flex items-center gap-1.5"><BookOpen className="w-3.5 h-3.5"/> Telemetry Citations</div>
                           <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                             {askResult.citations.map((c, j) => (
                               <div key={j} className="bg-black/40 border border-sky-500/30 rounded p-3 text-[10px] font-mono">
                                 <div className="text-sky-300 font-bold mb-1 truncate" title={c.ref}>{c.ref}</div>
                                 <div className="text-sky-200/70 truncate mb-2" title={c.label}>{c.label}</div>
                                 <div className="text-sky-400/40 truncate pt-2 border-t border-sky-500/20" title={c.digest}>Digest: {c.digest}</div>
                               </div>
                             ))}
                           </div>
                         </div>
                       )}

                       {askResult.evidence && (
                         <div>
                            <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest mb-3 flex items-center gap-1.5"><Key className="w-3.5 h-3.5"/> Evidence Hashes</div>
                           <div className="bg-black/50 border border-emerald-500/30 rounded p-4 text-[10px] font-mono grid grid-cols-1 sm:grid-cols-3 gap-4">
                             <div>
                               <div className="text-emerald-400/60 mb-1.5 uppercase tracking-wider">Request Digest</div>
                               <div className="text-emerald-200 truncate" title={askResult.evidence.requestDigest}>{askResult.evidence.requestDigest || "N/A"}</div>
                             </div>
                             <div>
                               <div className="text-emerald-400/60 mb-1.5 uppercase tracking-wider">Response Digest</div>
                               <div className="text-emerald-200 truncate" title={askResult.evidence.responseDigest}>{askResult.evidence.responseDigest || "N/A"}</div>
                             </div>
                             <div>
                               <div className="text-emerald-400/60 mb-1.5 uppercase tracking-wider">Verification Status</div>
                               <div className="flex items-center gap-2 mt-0.5">
                                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                                  <span className="font-bold uppercase tracking-wider text-amber-400">{askResult.evidence.proofStatus}</span>
                               </div>
                             </div>
                           </div>
                         </div>
                       )}
                     </div>
                   )}
                </div>
              )}
            </div>
          </Card>

        </div>
      )}
    </div>
  );
}
