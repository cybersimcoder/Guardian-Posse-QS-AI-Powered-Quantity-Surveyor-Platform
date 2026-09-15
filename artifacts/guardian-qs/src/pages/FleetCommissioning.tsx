import React, { useState } from "react";
import {
  Download,
  RefreshCw,
  Server,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Terminal,
  FileCheck2,
  Clock,
  Radio,
  FileText
} from "lucide-react";
import {
  usePiCommissioningData,
  usePiCommissioningAlerts,
  useIssueInstaller,
  useRunHealthSweep,
  CommissioningState,
} from "@/hooks/use-pi-commissioning";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAuth } from "@/lib/authContext";

const STATE_COLORS: Record<CommissioningState, { bg: string; text: string; border: string; icon: React.ReactNode }> = {
  NOT_COMMISSIONED: { bg: "bg-slate-500/10", text: "text-slate-400", border: "border-slate-500/30", icon: <Server size={14} /> },
  INSTALLER_ISSUED: { bg: "bg-indigo-500/10", text: "text-indigo-400", border: "border-indigo-500/30", icon: <Terminal size={14} /> },
  TELEMETRY_ACCEPTED: { bg: "bg-sky-500/10", text: "text-sky-400", border: "border-sky-500/30", icon: <Radio size={14} /> },
  LIVE: { bg: "bg-emerald-500/10", text: "text-emerald-400", border: "border-emerald-500/30", icon: <CheckCircle2 size={14} /> },
  STALE: { bg: "bg-amber-500/10", text: "text-amber-400", border: "border-amber-500/30", icon: <Clock size={14} /> },
  ACTION_REQUIRED: { bg: "bg-red-500/10", text: "text-red-400", border: "border-red-500/30", icon: <AlertTriangle size={14} /> },
};

function relativeTime(iso: string | null): string {
  if (!iso) return "never";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function FleetCommissioning() {
  const { data, isLoading, error, refetch } = usePiCommissioningData();
  const { data: alertsData } = usePiCommissioningAlerts();
  const issueInstaller = useIssueInstaller();
  const runHealthSweep = useRunHealthSweep();
  const { userEmail } = useAuth();
  
  const [issuedScripts, setIssuedScripts] = useState<Record<string, string>>({});
  const [copiedRole, setCopiedRole] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const handleIssueInstaller = (role: string, reissue: boolean) => {
    issueInstaller.mutate(
      { role, reissue },
      {
        onSuccess: (res) => {
          setIssuedScripts((prev) => ({
            ...prev,
            [role]: res.installer.scriptUrl,
          }));
          setActionMessage(`${role} installer issued; the signed link expires at ${new Date(res.installer.expiresAt).toLocaleTimeString()}.`);
        },
        onError: (mutationError) => setActionMessage(mutationError.message),
      }
    );
  };

  const copyInstallCommand = async (role: string, scriptUrl: string) => {
    await navigator.clipboard.writeText(`curl -fsSL '${scriptUrl}' | sudo bash`);
    setCopiedRole(role);
    window.setTimeout(() => setCopiedRole((current) => current === role ? null : current), 2_000);
  };

  const downloadReport = async (format: "json" | "csv") => {
    try {
      const res = await fetch(`${getApiBase()}/api/pi-commissioning/report?format=${format}`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Report download failed");
      const blob = await (format === "json" ? res.blob() : res.text().then(t => new Blob([t], { type: "text/csv" })));
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `fleet-commissioning-report.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#06192D] text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-primary" />
          <div className="text-sm font-mono text-slate-400">Loading Fleet State...</div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#06192D] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900/50 border border-red-500/30 rounded-xl p-6 text-center">
          <AlertTriangle className="w-10 h-10 text-red-400 mx-auto mb-4" />
          <h2 className="text-lg font-bold text-red-400 mb-2">Commissioning Unavailable</h2>
          <p className="text-sm text-slate-400 mb-6">
            Unable to reach the provisioning endpoints. Verify you have cluster admin permissions.
          </p>
          <button
            onClick={() => refetch()}
            className="px-4 py-2 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30 transition-colors text-sm font-semibold inline-flex items-center gap-2"
          >
            <RefreshCw size={16} /> Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const { fleet, events } = data;
  const alerts = alertsData?.alerts ?? [];
  const openAlerts = alerts.filter((a) => !a.resolvedAt);

  const stats = {
    total: fleet.length,
    live: fleet.filter(f => f.state === "LIVE").length,
    stale: fleet.filter(f => f.state === "STALE").length,
    action: fleet.filter(f => f.state === "ACTION_REQUIRED").length,
    uncommissioned: fleet.filter(f => f.state === "NOT_COMMISSIONED").length,
  };

  return (
    <div className="min-h-screen bg-[#06192D] text-slate-200 font-sans pb-24">
      <ClusterAdminReport
        pageTitle="Fleet Commissioning"
        adminEmail={userEmail ?? undefined}
        getData={() => [
          {
            title: "Fleet Overview",
            rows: [
              { label: "Total Nodes", value: stats.total },
              { label: "Live", value: stats.live },
              { label: "Stale", value: stats.stale },
              { label: "Action Required", value: stats.action },
              { label: "Not Commissioned", value: stats.uncommissioned },
            ],
          },
          {
            title: "Fleet Statuses",
            rows: fleet.map(f => ({
              label: f.name,
              value: `${f.state} (Node: ${f.reportedNodeId ?? "None"})`,
            })),
          },
        ]}
      />

      <div className="border-b border-slate-800 bg-slate-900/60 sticky top-0 z-20 backdrop-blur">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded border border-primary/40 bg-primary/10 flex items-center justify-center text-primary">
                <FileCheck2 size={18} />
              </div>
              <h1 className="text-xl font-bold text-white tracking-tight">Fleet Commissioning</h1>
              <span className="text-[10px] uppercase font-mono tracking-widest px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                Guardian QS
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1.5 ml-11">
              Administer the complete physical fleet provisioning process with undeniable evidence.
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <button
              data-testid="button-health-sweep"
              onClick={() => runHealthSweep.mutate()}
              disabled={runHealthSweep.isPending}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-primary/40 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-all disabled:opacity-50"
            >
              <RefreshCw size={14} className={runHealthSweep.isPending ? "animate-spin" : ""} />
              {runHealthSweep.isPending ? "Running Sweep..." : "Run Health Sweep"}
            </button>
            <div className="h-6 w-px bg-slate-800 mx-1" />
            <button
              onClick={() => downloadReport("csv")}
              data-testid="button-download-csv"
              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white px-2 py-1 transition-colors"
            >
              <Download size={14} /> CSV
            </button>
            <button
              onClick={() => downloadReport("json")}
              data-testid="button-download-json"
              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white px-2 py-1 transition-colors"
            >
              <Download size={14} /> JSON
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {actionMessage && (
            <div
              data-testid="status-commissioning-action"
              className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs text-sky-200"
            >
              {actionMessage}
            </div>
          )}
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Physical Node Roles</h2>
            <div className="flex items-center gap-4 text-xs font-mono text-slate-500">
              <span data-testid="text-stats-live" className="text-emerald-400">{stats.live} LIVE</span>
              <span data-testid="text-stats-stale" className="text-amber-400">{stats.stale} STALE</span>
              <span data-testid="text-stats-action" className="text-red-400">{stats.action} ACT REQ</span>
            </div>
          </div>

          <div className="grid gap-4">
            {fleet.map((node) => {
              const stateColor = STATE_COLORS[node.state] || STATE_COLORS.NOT_COMMISSIONED;
              const isProvisioned = node.state !== "NOT_COMMISSIONED";
              const isActioning = issueInstaller.isPending && issueInstaller.variables?.role === node.role;
              const scriptPath = issuedScripts[node.role];
              
              return (
                <div 
                  key={node.role}
                  data-testid={`card-node-${node.role}`}
                  className="bg-slate-900/40 border border-slate-800 rounded-xl overflow-hidden"
                >
                  <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-1.5">
                        <h3 data-testid={`text-name-${node.role}`} className="text-sm font-bold text-white tracking-tight">{node.name}</h3>
                        <span data-testid={`badge-state-${node.role}`} className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${stateColor.bg} ${stateColor.text} ${stateColor.border}`}>
                          {stateColor.icon} {node.state.replace(/_/g, ' ')}
                        </span>
                      </div>
                      
                      <div className="text-xs font-mono text-slate-500 mb-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                        <div><span className="text-slate-600">Role:</span> <span data-testid={`text-role-${node.role}`}>{node.role}</span></div>
                        <div><span className="text-slate-600">Target:</span> {node.installerTarget}</div>
                        <div><span className="text-slate-600">Receipt:</span> {node.receiptType}</div>
                        {node.reportedNodeId && (
                          <div className="text-primary truncate">
                            <span className="text-slate-600">ID:</span> <span data-testid={`text-nodeId-${node.role}`}>{node.reportedNodeId}</span>
                          </div>
                        )}
                      </div>

                      {scriptPath && (
                        <div className="mt-3 bg-slate-950 border border-indigo-500/20 rounded p-3 text-xs font-mono break-all">
                           <div className="text-indigo-400 mb-1 font-bold">Signed installer URL · expires in 30 minutes</div>
                           <span data-testid={`text-installer-url-${node.role}`} className="text-slate-300">{scriptPath}</span>
                           <div className="mt-3 flex flex-wrap gap-2">
                             <button
                               type="button"
                               data-testid={`button-copy-installer-${node.role}`}
                               onClick={() => void copyInstallCommand(node.role, scriptPath)}
                               className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-[10px] font-bold text-indigo-300 hover:bg-indigo-500/20"
                             >
                               {copiedRole === node.role ? "Copied" : "Copy install command"}
                             </button>
                             <a
                               data-testid={`link-download-installer-${node.role}`}
                               href={scriptPath}
                               download={`install-${node.installerTarget}.sh`}
                               className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[10px] font-bold text-slate-300 hover:border-slate-500 hover:text-white"
                             >
                               Download script
                             </a>
                           </div>
                        </div>
                      )}
                    </div>
                    
                    <div className="flex flex-col gap-2 min-w-[140px]">
                      <button
                        data-testid={`button-installer-${node.role}`}
                        onClick={() => handleIssueInstaller(node.role, isProvisioned)}
                        disabled={isActioning}
                        className="w-full px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700 hover:border-slate-500 transition-colors disabled:opacity-50 text-center"
                      >
                        {isActioning ? "Issuing..." : (isProvisioned ? "Reissue Installer" : "Issue Installer")}
                      </button>
                      {node.lastTelemetryAt && (
                        <div className="text-[10px] text-slate-500 text-center font-mono">
                          Last seen: {relativeTime(node.lastTelemetryAt)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-6">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-4 flex items-center justify-between">
              <span>Active Alerts</span>
              {openAlerts.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 text-[10px] border border-red-500/30">
                  {openAlerts.length} OPEN
                </span>
              )}
            </h2>
            
            <div className="space-y-3">
              {openAlerts.length === 0 ? (
                <div className="bg-slate-900/30 border border-slate-800 rounded-lg p-6 text-center text-slate-500 text-xs">
                  No active alerts.
                </div>
              ) : (
                openAlerts.slice(0, 5).map((alert, i) => (
                  <div key={i} data-testid={`alert-commissioning-${alert.role}-${i}`} className={`p-3 rounded-lg border bg-slate-900/60 ${alert.severity === 'critical' ? 'border-red-500/30' : 'border-amber-500/30'}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className={`text-[10px] font-bold uppercase tracking-wider ${alert.severity === 'critical' ? 'text-red-400' : 'text-amber-400'}`}>
                        {alert.alertType.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[10px] text-slate-500">{relativeTime(alert.observedAt)}</span>
                    </div>
                    <div className="text-xs text-slate-300 leading-relaxed mb-1.5">{alert.message}</div>
                    <div className="text-[10px] font-mono text-slate-500">Role: {alert.role} {alert.reportedNodeId ? `· Node: ${alert.reportedNodeId}` : ''}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-4">Event Log</h2>
            <div className="bg-slate-900/40 border border-slate-800 rounded-xl overflow-hidden">
              {events.length === 0 ? (
                <div className="p-6 text-center text-slate-500 text-xs">No commissioning events recorded.</div>
              ) : (
                <div className="max-h-[400px] overflow-y-auto">
                  {events.slice(0, 50).map((evt, i) => (
                    <div key={i} data-testid={`event-commissioning-${evt.role}-${i}`} className="p-3 border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors last:border-0">
                      <div className="flex justify-between items-start gap-2 mb-1">
                        <span className="text-xs font-semibold text-slate-300 capitalize">{evt.eventType.replace(/_/g, ' ')}</span>
                        <span className="text-[10px] text-slate-500 whitespace-nowrap">{relativeTime(evt.occurredAt)}</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-indigo-400">{evt.role}</span>
                        {evt.fromState && evt.toState && (
                          <span className="text-slate-500">
                            {evt.fromState} <span className="text-slate-600">→</span> <span className="text-sky-400">{evt.toState}</span>
                          </span>
                        )}
                        {!evt.fromState && evt.toState && (
                          <span className="text-sky-400">→ {evt.toState}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
