import { useState, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, CheckCircle2, AlertTriangle, Radio, Activity, Code, Server,
  Lock, Key, RefreshCw, KeyRound, Copy, CopyCheck, Plus, X, Globe,
  Network, ShieldAlert, Info
} from "lucide-react";
import { useAuth } from "@clerk/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { API_BASE } from "@/lib/api";

const BridgeStatusSchema = z.object({
  nodes: z.array(z.object({
    nodeId: z.string(),
    registered: z.boolean(),
    configured: z.boolean(),
    fresh: z.boolean(),
    signatureVerified: z.boolean(),
    ledgerSourceActive: z.boolean(),
    ledgerReporting: z.boolean(),
    lastLedgerEventAt: z.string().nullable().optional(),
    delegated: z.boolean(),
    keyFingerprint: z.string(),
    enrolledAt: z.string(),
    lastSeenAt: z.string().nullable().optional(),
    lastVerifiedHeartbeatAt: z.string().nullable().optional(),
    capabilities: z.array(z.string()).optional(),
    bindings: z.object({
      pi: z.object({ 
        eligible: z.boolean(), 
        receiptObserved: z.boolean(), 
        active: z.boolean(), 
        inactiveReason: z.string().nullable().optional() 
      }),
      wireguard: z.object({ 
        declared: z.boolean(), 
        receiptObserved: z.boolean(), 
        active: z.boolean(), 
        inactiveReason: z.string().nullable().optional(), 
        transportVerified: z.boolean() 
      }),
      fabric: z.object({ 
        declared: z.boolean(), 
        receiptObserved: z.boolean(), 
        active: z.boolean(), 
        inactiveReason: z.string().nullable().optional() 
      }),
      nucleusLocalInference: z.object({ 
        declared: z.boolean(), 
        receiptObserved: z.boolean(), 
        active: z.boolean(), 
        inactiveReason: z.string().nullable().optional() 
      })
    })
  }))
});

type BridgeStatus = z.infer<typeof BridgeStatusSchema>;

export function C2EdgeBridgePanel() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState<string>("1");
  const [isIssuing, setIsIssuing] = useState(false);
  const [newNodeId, setNewNodeId] = useState("");
  const [ttlSeconds, setTtlSeconds] = useState("600");
  const [issuedTicket, setIssuedTicket] = useState<{ nodeId: string, enrollmentTicket: string, expiresAt: string } | null>(null);

  const fetchStatus = async (pid: string) => {
    const token = await getToken();
    const res = await fetch(`${API_BASE}/c2edge/bridge/v1/projects/${pid}/status`, {
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });
    if (!res.ok) throw new Error("Failed to fetch bridge status");
    return BridgeStatusSchema.parse(await res.json());
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["c2edge-bridge-status", projectId],
    queryFn: () => fetchStatus(projectId),
    refetchInterval: 10000,
  });

  const issueTicket = async () => {
    if (!newNodeId.trim()) return;
    setIsIssuing(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_BASE}/c2edge/bridge/v1/projects/${projectId}/enrollment-tickets`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ nodeId: newNodeId.trim(), ttlSeconds: parseInt(ttlSeconds, 10) })
      });
      if (!res.ok) throw new Error("Failed to issue ticket");
      const result = await res.json();
      setIssuedTicket(result);
      setNewNodeId("");
    } catch (e) {
      console.error(e);
      alert("Error issuing ticket");
    } finally {
      setIsIssuing(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500" data-testid="c2edge-bridge-panel">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-900/40 p-6 rounded-xl border border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-white mb-1 flex items-center gap-2">
            <Network className="w-5 h-5 text-cyan-400" />
            C2 Edge Innovation Bridge
          </h2>
          <p className="text-sm text-slate-400">Strict-honesty control panel for project-scoped Edge Nodes</p>
        </div>
        <div className="flex items-center gap-3 bg-black/40 p-2 rounded-lg border border-slate-800">
          <span className="text-xs font-mono text-slate-500 uppercase tracking-wider pl-2">Project ID</span>
          <input
            type="number"
            min="1"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="bg-slate-800 text-white text-sm font-mono px-3 py-1.5 rounded border border-slate-700 w-20 focus:outline-none focus:border-cyan-500 transition-colors"
            data-testid="input-project-id"
            aria-label="Project ID"
          />
        </div>
      </div>

      {/* Advisory Notice */}
      <div className="bg-amber-950/20 border border-amber-900/50 rounded-lg p-4 flex items-start gap-3" data-testid="advisory-evidence-boundary">
        <ShieldAlert className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
        <div>
          <h4 className="text-sm font-bold text-amber-400">Evidence Boundary Notice</h4>
          <p className="text-xs text-amber-200/70 mt-1">
            SpiderClaw/POA&amp;M findings are observations only and cannot issue commands or activate bindings until corroborated by signed fresh node evidence.
          </p>
        </div>
      </div>

      {/* Ticket Issuance */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex items-center gap-2 bg-slate-800/20">
          <KeyRound className="w-4 h-4 text-violet-400" />
          <h3 className="text-sm font-semibold text-white">Issue Enrollment Ticket</h3>
        </div>
        <div className="p-6">
          <AnimatePresence mode="wait">
            {!issuedTicket ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-wrap items-end gap-4" data-testid="container-issue-ticket">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-mono text-slate-500 mb-2 uppercase tracking-wider" htmlFor="input-node-id">Node ID</label>
                  <input
                    id="input-node-id"
                    type="text"
                    placeholder="e.g. edge-beta-01"
                    value={newNodeId}
                    onChange={(e) => setNewNodeId(e.target.value)}
                    className="w-full bg-black/50 border border-slate-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500 font-mono transition-colors"
                    data-testid="input-node-id"
                  />
                </div>
                <div className="w-32">
                  <label className="block text-xs font-mono text-slate-500 mb-2 uppercase tracking-wider" htmlFor="input-ttl-seconds">Expiry (sec)</label>
                  <input
                    id="input-ttl-seconds"
                    type="number"
                    value={ttlSeconds}
                    onChange={(e) => setTtlSeconds(e.target.value)}
                    className="w-full bg-black/50 border border-slate-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500 font-mono transition-colors"
                    data-testid="input-ttl-seconds"
                  />
                </div>
                <button
                  onClick={issueTicket}
                  disabled={isIssuing || !newNodeId.trim()}
                  className="bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:hover:bg-violet-600 text-white font-semibold text-sm px-6 py-2.5 rounded-lg flex items-center gap-2 transition-colors"
                  data-testid="button-issue-ticket"
                >
                  {isIssuing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Issue Ticket
                </button>
              </motion.div>
            ) : (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-violet-950/20 border border-violet-500/30 rounded-lg p-5" data-testid="container-ticket-issued">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h4 className="text-violet-400 font-bold text-sm flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" />
                      One-Time Enrollment Ticket Generated
                    </h4>
                    <p className="text-xs text-slate-400 mt-1">
                      This ticket cannot be retrieved again. Do not store in logs. Expires at {new Date(issuedTicket.expiresAt).toLocaleString()}.
                    </p>
                  </div>
                  <button onClick={() => setIssuedTicket(null)} className="text-slate-500 hover:text-white transition-colors" data-testid="button-close-ticket">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="bg-black/50 border border-violet-500/20 rounded-md p-4 font-mono text-sm text-violet-300 break-all select-all flex justify-between items-center group">
                  <span data-testid="text-ticket-token">{issuedTicket.enrollmentTicket}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Nodes List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">Active Bridge Nodes</h3>
          <button onClick={() => refetch()} className="text-slate-400 hover:text-white transition-colors flex items-center gap-1 text-sm" data-testid="button-refetch">
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {isLoading ? (
          <div className="text-center py-12 bg-slate-900/30 rounded-xl border border-slate-800" data-testid="loading-state">
            <RefreshCw className="w-8 h-8 text-cyan-500 animate-spin mx-auto mb-4" />
            <p className="text-slate-400 font-mono text-sm uppercase tracking-widest">Polling Status...</p>
          </div>
        ) : error ? (
          <div className="text-center py-12 bg-red-950/20 rounded-xl border border-red-900/50" data-testid="error-state">
            <AlertTriangle className="w-8 h-8 text-red-500 mx-auto mb-4" />
            <p className="text-red-400 text-sm">Failed to load bridge nodes.</p>
          </div>
        ) : data?.nodes.length === 0 ? (
          <div className="text-center py-12 bg-slate-900/30 rounded-xl border border-slate-800" data-testid="empty-state">
            <Server className="w-8 h-8 text-slate-600 mx-auto mb-4" />
            <p className="text-slate-400 text-sm">No bridge nodes enrolled for Project {projectId}.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6" data-testid="container-nodes-list">
            {data?.nodes.map(node => (
              <div key={node.nodeId} className="bg-slate-900 border border-slate-700 rounded-xl overflow-hidden" data-testid={`card-node-${node.nodeId}`}>
                {/* Header */}
                <div className="p-4 border-b border-slate-800 bg-slate-800/40 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Server className="w-5 h-5 text-cyan-400" />
                    <div>
                      <h4 className="text-white font-bold font-mono">{node.nodeId}</h4>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">FP: {node.keyFingerprint}</p>
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap justify-end">
                    <Badge active={node.registered} label="Registered" />
                    <Badge active={node.configured} label="Configured" />
                    <Badge active={node.fresh} label="Heartbeat Fresh" color="emerald" />
                    <Badge active={node.signatureVerified} label="Sig Verified" color="emerald" />
                    <Badge active={node.ledgerSourceActive} label="Ledger Source" color="violet" />
                    <Badge active={node.ledgerReporting} label="Reporting" color="violet" />
                    <Badge active={node.delegated} label="Delegated" />
                  </div>
                </div>

                {/* Body */}
                <div className="p-5 grid md:grid-cols-2 gap-6">
                  {/* Capabilities & Bindings */}
                  <div className="space-y-4">
                    <div>
                      <div className="text-xs font-mono text-slate-500 uppercase tracking-widest mb-3">Operational Bindings</div>
                      <div className="space-y-3">
                        <BindingRow 
                          label="Guardian Fabric" 
                          eligible={node.bindings.fabric.declared} 
                          receiptObserved={node.bindings.fabric.receiptObserved}
                          active={node.bindings.fabric.active} 
                          inactiveReason={node.bindings.fabric.inactiveReason}
                          eligibleLabel="Declared" 
                        />
                        <BindingRow 
                          label="Nucleus Local Inference" 
                          eligible={node.bindings.nucleusLocalInference.declared} 
                          receiptObserved={node.bindings.nucleusLocalInference.receiptObserved}
                          active={node.bindings.nucleusLocalInference.active} 
                          inactiveReason={node.bindings.nucleusLocalInference.inactiveReason} 
                          eligibleLabel="Declared"
                        />
                        <BindingRow 
                          label="Pi Command Lifecycle" 
                          eligible={node.bindings.pi.eligible} 
                          receiptObserved={node.bindings.pi.receiptObserved}
                          active={node.bindings.pi.active} 
                          inactiveReason={node.bindings.pi.inactiveReason} 
                        />
                        <BindingRow 
                          label="WireGuard Session" 
                          eligible={node.bindings.wireguard.declared} 
                          receiptObserved={node.bindings.wireguard.receiptObserved}
                          active={node.bindings.wireguard.active} 
                          inactiveReason={node.bindings.wireguard.inactiveReason} 
                          eligibleLabel="Declared"
                          transportVerified={node.bindings.wireguard.transportVerified}
                          showTransport={true}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Telemetry & Missing Evidence */}
                  <div className="space-y-4">
                    <div>
                      <div className="text-xs font-mono text-slate-500 uppercase tracking-widest mb-3">Telemetry & Commitments</div>
                      <div className="grid grid-cols-2 gap-3">
                        <TelemetryBox label="Enrolled" value={new Date(node.enrolledAt).toLocaleDateString()} />
                        <TelemetryBox label="Last Seen" value={node.lastSeenAt ? new Date(node.lastSeenAt).toLocaleTimeString() : 'Never'} />
                        <TelemetryBox label="Last Verified HB" value={node.lastVerifiedHeartbeatAt ? new Date(node.lastVerifiedHeartbeatAt).toLocaleTimeString() : 'None'} />
                        <TelemetryBox label="Freshness Threshold" value="30s (Strict)" />
                        <TelemetryBox label="Build Commitment" value={node.capabilities?.includes("BUILD_SHA256") ? "Verified" : "Unattested"} />
                        <TelemetryBox label="Last Ledger Event" value={node.ledgerReporting && node.lastLedgerEventAt ? new Date(node.lastLedgerEventAt).toLocaleTimeString() : "No Records"} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Badge({ active, label, color = "cyan" }: { active: boolean, label: string, color?: "cyan" | "emerald" | "violet" | "red" }) {
  const colors = {
    cyan: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30",
    emerald: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
    violet: "bg-violet-500/10 text-violet-400 border-violet-500/30",
    red: "bg-red-500/10 text-red-400 border-red-500/30",
  };
  
  if (!active) return (
    <div className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-800 text-slate-500 border border-slate-700">
      {label}
    </div>
  );

  return (
    <div className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border ${colors[color]}`}>
      {label}
    </div>
  );
}

function formatInactiveReason(reason: string) {
  const map: Record<string, string> = {
    fresh_verified_bridge_heartbeat_required: "Stale Heartbeat",
    active_ledger_source_required: "Ledger Source Inactive",
    no_active_pi_binding: "No Active Binding",
    enrolled_wireguard_fingerprint_mismatch: "Fingerprint Mismatch",
    guardian_connection_pin_or_verified_ack_missing: "Valid ACK Missing",
    current_verified_nucleus_chain_receipt_missing: "Chain Receipt Missing",
    receipt_revoked: "Receipt Revoked",
    receipt_expired: "Receipt Expired",
    no_current_component_receipt: "Receipt Missing",
    unsupported_component: "Unsupported",
  };
  return map[reason] || reason;
}

function BindingRow({ 
  label, 
  eligible, 
  active, 
  receiptObserved,
  transportVerified,
  inactiveReason, 
  eligibleLabel = "Eligible",
  showTransport = false
}: { 
  label: string, 
  eligible: boolean, 
  active: boolean,
  receiptObserved: boolean,
  transportVerified?: boolean,
  inactiveReason?: string | null, 
  eligibleLabel?: string,
  showTransport?: boolean
}) {
  return (
    <div className="flex flex-col gap-1 pb-3 border-b border-slate-800/50 last:border-0 last:pb-0">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-200 flex items-center gap-1.5">
          {label}
          {showTransport && (
            <span className={`ml-2 text-[9px] uppercase font-bold px-1.5 py-0.5 rounded border ${transportVerified ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' : 'text-slate-500 bg-slate-800 border-slate-700'}`}>
              Transport {transportVerified ? "Verified" : "Unverified"}
            </span>
          )}
        </span>
        <div className="flex gap-2 items-center">
          {eligible ? (
            <span className="text-[10px] uppercase font-bold text-slate-400 bg-slate-800 border border-slate-700 px-1.5 py-0.5 rounded">{eligibleLabel}</span>
          ) : null}
          {receiptObserved ? (
            <span className="text-[10px] uppercase font-bold text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-1.5 py-0.5 rounded flex items-center gap-1"><CopyCheck className="w-3 h-3" /> Receipted</span>
          ) : null}
          {active ? (
            <span className="text-[10px] uppercase font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Active Proof</span>
          ) : (
            <span className="text-[10px] uppercase font-bold text-red-400 bg-red-500/10 border border-red-500/20 px-1.5 py-0.5 rounded flex items-center gap-1"><X className="w-3 h-3" /> Inactive</span>
          )}
        </div>
      </div>
      {!active && inactiveReason && (
        <div className="text-xs text-slate-500 font-mono pl-1 border-l-2 border-red-500/30 ml-1 flex items-center gap-1" title={inactiveReason} data-inactive-reason={inactiveReason}>
          <Info className="w-3 h-3" />
          {formatInactiveReason(inactiveReason)}
        </div>
      )}
    </div>
  );
}

function TelemetryBox({ label, value }: { label: string, value: string }) {
  return (
    <div className="bg-black/30 border border-slate-800 rounded p-2">
      <div className="text-[10px] text-slate-500 uppercase font-mono mb-1">{label}</div>
      <div className="text-xs font-mono text-cyan-300 truncate">{value}</div>
    </div>
  );
}
