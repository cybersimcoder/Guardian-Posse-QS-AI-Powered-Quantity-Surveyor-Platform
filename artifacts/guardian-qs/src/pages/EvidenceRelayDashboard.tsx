/**
 * FAM-ERB Evidence Relay Bridge Dashboard
 * GP-#1463–#1472  ·  FAM-EPS Posture Stream GP-#1483–#1492
 *
 * Relay status · push bundles · inventory · delivery log · posture certs
 */

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiHeaders, getApiBase } from "@/lib/api";
import { flushBridgeQueue, getBridgeQueueCount } from "@/lib/evcBridge";

const API = getApiBase();

// ── helpers ───────────────────────────────────────────────────────────────────

async function relayFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...options,
    credentials: "include",
    headers: apiHeaders(options.headers as Record<string, string> | undefined),
  });
  const payload = await response.json().catch(() => null) as ({ error?: string } & T) | null;
  if (!response.ok) {
    throw new Error(payload?.error || `Evidence Relay returned HTTP ${response.status}`);
  }
  if (!payload) {
    throw new Error("Evidence Relay returned an empty response");
  }
  return payload;
}

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60)   return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function StatusDot({ ok }: { ok: boolean }) {
  return <span className={`inline-block w-2 h-2 rounded-full ${ok ? "bg-green-400" : "bg-red-400"}`} />;
}

function Tag({ text, color = "cyan" }: { text: string; color?: "cyan" | "amber" | "green" | "red" | "purple" }) {
  const cls: Record<string, string> = {
    cyan:   "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    amber:  "bg-amber-500/10 text-amber-400 border-amber-500/20",
    green:  "bg-green-500/10 text-green-400 border-green-500/20",
    red:    "bg-red-500/10 text-red-400 border-red-500/20",
    purple: "bg-purple-500/10 text-purple-400 border-purple-500/20",
  };
  return (
    <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono border ${cls[color]}`}>
      {text}
    </span>
  );
}

// ── types ─────────────────────────────────────────────────────────────────────

interface RelayPush {
  pushId:       string;
  bundleId:     string;
  bundleHash:   string;
  captureCount: number;
  postureScore: number;
  ts:           string;
  relayId:      string | null;
  ok:           boolean;
  deliveryState?: "LOCAL_ONLY";
  error?:       string;
  erbpTag:      string;
  ttlExpiry:    string;
  revoked?:     boolean;
  deliveries:   { deliveryId: string; recipient: string; ts: string }[];
}

interface PostureCert {
  certId:      string;
  score:       number;
  certifiedAt: string;
  certifier:   string;
  epscTag:     string;
}

interface PostureSubscriber {
  subId:    string;
  endpoint: string;
  orgName?: string;
  addedAt:  string;
}

// ── sub-components ────────────────────────────────────────────────────────────

function RelayStatusBar() {
  const { data, isError } = useQuery({
    queryKey: ["relay-status"],
    queryFn:  () => relayFetch<{
        online: boolean; registered: boolean; relayId: string | null;
        evidencePushed: number; evidenceFailed: number; lastEvidenceAt: string | null;
      }>("/api/relay/status"),
    refetchInterval: 30_000,
  });

  return (
    <div className="flex flex-wrap items-center gap-4 px-4 py-3 bg-white/[0.03] border border-white/10 rounded-lg text-xs">
      <div className="flex items-center gap-2">
        <StatusDot ok={!!data?.online} />
        <span className="text-white/60">Relay</span>
        <span className="font-medium text-white/80">{isError ? "status unavailable" : data?.online ? "online" : "offline"}</span>
      </div>
      <div className="flex items-center gap-2">
        <StatusDot ok={!!data?.registered} />
        <span className="text-white/60">Registered</span>
        <span className="font-mono text-white/50 text-[10px]">
          {data?.relayId ? data.relayId.slice(0, 16) + "…" : "—"}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-white/50">Pushed:</span>
        <span className="text-green-400 font-mono">{data?.evidencePushed ?? 0}</span>
        <span className="text-white/30">·</span>
        <span className="text-white/50">Failed:</span>
        <span className="text-red-400 font-mono">{data?.evidenceFailed ?? 0}</span>
      </div>
      {data?.lastEvidenceAt && (
        <div className="text-white/40 font-mono">Last push: {timeAgo(data.lastEvidenceAt)}</div>
      )}
    </div>
  );
}

function PushBundlePanel({ postureScore, captureCount }: { postureScore: number; captureCount: number }) {
  const qc = useQueryClient();
  const [pushResult, setPushResult] = useState<RelayPush | null>(null);

  const { mutate: doPush, isPending, error: pushError } = useMutation({
    mutationFn: async () => {
      return relayFetch<{ push: RelayPush }>("/api/otcomply/intelligence/evidence/relay/push", {
        method: "POST",
        body: JSON.stringify({ captureCount, postureScore }),
      });
    },
    onSuccess: (d) => {
      setPushResult(d.push);
      void qc.invalidateQueries({ queryKey: ["relay-inventory"] });
    },
  });

  return (
    <div className="p-4 bg-white/[0.03] border border-white/10 rounded-lg space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-white/80">Retain Evidence Bundle Reference</span>
        <Tag text="ERBS-CR GP-#1463" />
        <Tag text="ERBP-CR GP-#1464" />
      </div>
      <p className="text-xs text-white/40">
        Retain a local hash reference for {captureCount} captures. Legacy bundle transmission is blocked
        until the receiver contract and protected custody are qualified. No snapshot leaves this server.
      </p>
      <div className="flex items-center gap-3 text-xs text-white/50">
        <span>Captures: <span className="text-white/80 font-mono">{captureCount}</span></span>
        <span>Posture: <span className="text-green-400 font-mono">{postureScore}%</span></span>
        <span>TTL: <span className="text-white/60">30 days</span></span>
      </div>
      <button
        onClick={() => doPush()}
        disabled={isPending || captureCount === 0}
        className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-medium rounded transition-colors"
      >
        {isPending ? "Retaining reference…" : "Retain Local Reference"}
      </button>
      {pushError && <p role="alert" className="text-xs text-red-400">{pushError instanceof Error ? pushError.message : "Reference retention failed."}</p>}
      {pushResult && (
        <div className={`p-3 rounded text-xs font-mono space-y-1 ${pushResult.ok ? "bg-green-500/10 text-green-400" : "bg-amber-500/10 text-amber-400"}`}>
          <div className="flex items-center gap-2">
            <StatusDot ok={pushResult.ok} />
            <span>{pushResult.deliveryState === "LOCAL_ONLY"
              ? "Retained locally — receiver contract not qualified; nothing transmitted"
              : "Historical sender status — receiver custody not established here"}</span>
          </div>
          <div className="text-white/40">Bundle: {pushResult.bundleId.slice(0, 20)}…</div>
          <div className="text-white/40">Hash: {pushResult.bundleHash.slice(0, 24)}…</div>
          <div className="text-white/40">ERBP-CR: {pushResult.erbpTag.slice(0, 24)}…</div>
          <div className="text-white/40">Expires: {new Date(pushResult.ttlExpiry).toLocaleDateString()}</div>
        </div>
      )}
    </div>
  );
}

function RelayInventory() {
  const { data, isLoading } = useQuery({
    queryKey: ["relay-inventory"],
    queryFn:  () => relayFetch<{ pushes: RelayPush[]; total: number }>("/api/otcomply/intelligence/evidence/relay/inventory"),
    refetchInterval: 20_000,
  });

  if (isLoading) return <div className="text-xs text-white/30 p-4">Loading inventory…</div>;
  const pushes = data?.pushes ?? [];

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 px-1">
        <span className="text-sm font-medium text-white/70">Relay Inventory</span>
        <Tag text={`ERBI-CR GP-#1470`} color="purple" />
        <span className="ml-auto text-xs text-white/40">{data?.total ?? 0} bundles</span>
      </div>
      {pushes.length === 0 && (
        <div className="text-xs text-white/30 py-4 text-center border border-dashed border-white/10 rounded-lg">
          No local bundle references yet. Retain a reference above.
        </div>
      )}
      {pushes.map(p => (
        <div key={p.pushId} className={`p-3 rounded-lg border text-xs space-y-1 ${p.revoked ? "border-red-500/20 bg-red-500/5" : "border-white/10 bg-white/[0.02]"}`}>
          <div className="flex items-center gap-2 flex-wrap">
            <StatusDot ok={p.ok} />
            <span className="font-mono text-white/60">{p.bundleId.slice(0, 18)}…</span>
            {p.revoked && <Tag text="REVOKED" color="red" />}
            <span className="ml-auto text-white/30">{timeAgo(p.ts)}</span>
          </div>
          <div className="flex gap-3 text-white/40 flex-wrap">
            <span>Captures: <span className="text-white/60">{p.captureCount}</span></span>
            <span>Posture: <span className="text-green-400">{p.postureScore}%</span></span>
            <span>Deliveries: <span className="text-white/60">{p.deliveries?.length ?? 0}</span></span>
            <span>Expires: <span className="text-white/50">{new Date(p.ttlExpiry).toLocaleDateString()}</span></span>
          </div>
          <div className="font-mono text-[10px] text-white/20 truncate">ERBP-CR: {p.erbpTag.slice(0, 32)}…</div>
        </div>
      ))}
    </div>
  );
}

function PostureCertPanel() {
  const qc = useQueryClient();
  const [certifier, setCertifier] = useState("");
  const [result, setResult] = useState<PostureCert | null>(null);

  const { data: certs } = useQuery({
    queryKey: ["posture-certs"],
    queryFn:  () => relayFetch<{ certs: PostureCert[] }>("/api/otcomply/intelligence/evidence/posture/certs"),
  });

  const { mutate: doCert, isPending } = useMutation({
    mutationFn: async () => {
      return relayFetch<{ cert: PostureCert }>("/api/otcomply/intelligence/evidence/posture/certify", {
        method: "POST",
        body: JSON.stringify({ certifier: certifier || "System Operator" }),
      });
    },
    onSuccess: (d) => {
      setResult(d.cert);
      void qc.invalidateQueries({ queryKey: ["posture-certs"] });
    },
  });

  return (
    <div className="p-4 bg-white/[0.03] border border-white/10 rounded-lg space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm font-medium text-white/80">Posture Certification</span>
        <Tag text="EPSC-CR GP-#1488" color="purple" />
      </div>
      <p className="text-xs text-white/40">
        Issue a formal cryptographic attestation of the current posture state.
        The certification receipt can be relayed to auditors as a point-in-time assertion.
      </p>
      <div className="flex gap-2">
        <input
          value={certifier}
          onChange={e => setCertifier(e.target.value)}
          placeholder="Certifier name / role"
          className="flex-1 bg-white/[0.05] border border-white/10 rounded px-3 py-1.5 text-xs text-white/80 placeholder-white/25 focus:outline-none focus:border-cyan-500/50"
        />
        <button
          onClick={() => doCert()}
          disabled={isPending}
          className="px-3 py-1.5 bg-purple-700 hover:bg-purple-600 text-white text-xs rounded transition-colors"
        >
          {isPending ? "Certifying…" : "Certify"}
        </button>
      </div>
      {result && (
        <div className="p-2 rounded bg-purple-500/10 text-purple-300 text-[11px] font-mono space-y-0.5">
          <div>Cert ID: {result.certId.slice(0, 20)}…</div>
          <div>Score: {result.score}%  ·  Certifier: {result.certifier}</div>
          <div className="text-white/30">EPSC-CR: {result.epscTag.slice(0, 28)}…</div>
        </div>
      )}
      {(certs?.certs ?? []).length > 0 && (
        <div className="space-y-1 max-h-32 overflow-y-auto">
          {(certs?.certs ?? []).slice().reverse().slice(0, 5).map(c => (
            <div key={c.certId} className="flex items-center gap-2 text-[11px] text-white/40 px-1">
              <span className="text-green-400">✓</span>
              <span className="font-mono">{c.score}%</span>
              <span>{c.certifier}</span>
              <span className="ml-auto">{timeAgo(c.certifiedAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SubscriberPanel() {
  const qc  = useQueryClient();
  const [endpoint, setEndpoint]   = useState("");
  const [orgName,  setOrgName]    = useState("");

  const { data } = useQuery({
    queryKey: ["posture-subscribers"],
    queryFn:  () => relayFetch<{ subscribers: PostureSubscriber[] }>("/api/otcomply/intelligence/evidence/posture/subscribers"),
  });

  const { mutate: addSub, isPending } = useMutation({
    mutationFn: async () => {
      return relayFetch("/api/otcomply/intelligence/evidence/posture/subscribe", {
        method: "POST",
        body: JSON.stringify({ endpoint, orgName }),
      });
    },
    onSuccess: () => {
      setEndpoint(""); setOrgName("");
      void qc.invalidateQueries({ queryKey: ["posture-subscribers"] });
    },
  });

  const subs = data?.subscribers ?? [];

  return (
    <div className="p-4 bg-white/[0.03] border border-white/10 rounded-lg space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm font-medium text-white/80">Posture Subscribers</span>
        <Tag text="EPSS-CR GP-#1485" color="amber" />
        <Tag text="EPSR-CR GP-#1489" color="amber" />
        <span className="ml-auto text-xs text-white/40">{subs.length} active</span>
      </div>
      <p className="text-xs text-white/40">
        Subscribers receive posture delta events via the relay SSE feed.
        The relay verifies each subscriber's identity before routing (EPSR-CR).
      </p>
      <div className="flex gap-2 flex-wrap">
        <input
          value={endpoint}
          onChange={e => setEndpoint(e.target.value)}
          placeholder="Webhook endpoint URL"
          className="flex-1 min-w-[200px] bg-white/[0.05] border border-white/10 rounded px-3 py-1.5 text-xs text-white/80 placeholder-white/25 focus:outline-none focus:border-amber-500/50"
        />
        <input
          value={orgName}
          onChange={e => setOrgName(e.target.value)}
          placeholder="Org name (optional)"
          className="w-40 bg-white/[0.05] border border-white/10 rounded px-3 py-1.5 text-xs text-white/80 placeholder-white/25 focus:outline-none focus:border-amber-500/50"
        />
        <button
          onClick={() => addSub()}
          disabled={isPending || !endpoint.trim()}
          className="px-3 py-1.5 bg-amber-700 hover:bg-amber-600 disabled:opacity-40 text-white text-xs rounded"
        >
          Add
        </button>
      </div>
      {subs.map(s => (
        <div key={s.subId} className="flex items-center gap-2 text-xs border-b border-white/5 pb-1">
          <span className="text-amber-400 font-mono text-[10px] truncate flex-1">{s.endpoint}</span>
          {s.orgName && <span className="text-white/40">{s.orgName}</span>}
          <span className="text-white/25">{timeAgo(s.addedAt)}</span>
        </div>
      ))}
    </div>
  );
}

// ── page ──────────────────────────────────────────────────────────────────────

export default function EvidenceRelayDashboard() {
  const [queueCount, setQueueCount] = useState(0);

  // Flush offline queue + update badge
  useEffect(() => {
    setQueueCount(getBridgeQueueCount());
    void flushBridgeQueue().then(() => setQueueCount(getBridgeQueueCount()));
  }, []);

  // Fetch posture + capture count for push panel
  const { data: posture, isError: postureUnavailable } = useQuery({
    queryKey: ["relay-posture"],
    queryFn:  () => relayFetch<{ overallScore: number }>("/api/otcomply/intelligence/posture"),
  });
  const { data: feed, isError: feedUnavailable } = useQuery({
    queryKey: ["relay-feed"],
    queryFn:  () => relayFetch<{ feed: unknown[]; total: number }>("/api/otcomply/intelligence/evidence/feed"),
  });

  const captureCount = feed?.total ?? 0;
  const postureScore = posture?.overallScore ?? 0;

  // Velocity
  const { data: velocity, isError: velocityUnavailable } = useQuery({
    queryKey: ["posture-velocity"],
    queryFn:  () => relayFetch<{ capturesLast24h: number; capturesLast7d: number; velocityPerDay: number }>("/api/otcomply/intelligence/evidence/posture/velocity"),
    refetchInterval: 60_000,
  });

  const inventionStrip = [
    { id: "ERBS-CR", gp: "#1463" }, { id: "ERBP-CR", gp: "#1464" },
    { id: "ERBA-CR", gp: "#1465" }, { id: "ERBR-CR", gp: "#1466" },
    { id: "ERBT-CR", gp: "#1467" }, { id: "ERBX-CR", gp: "#1468" },
    { id: "ERBV-CR", gp: "#1469" }, { id: "ERBI-CR", gp: "#1470" },
    { id: "ERBD-CR", gp: "#1471" }, { id: "ERBSD-CR", gp: "#1472" },
    { id: "EPSF-CR", gp: "#1483" }, { id: "EPSD-CR", gp: "#1484" },
    { id: "EPSS-CR", gp: "#1485" }, { id: "EPSA-CR", gp: "#1486" },
    { id: "EPSV-CR", gp: "#1487" }, { id: "EPSC-CR", gp: "#1488" },
    { id: "EPSR-CR", gp: "#1489" }, { id: "EPSH-CR", gp: "#1491" },
    { id: "EPSM-CR", gp: "#1490" }, { id: "EPSSD-CR", gp: "#1492" },
  ];

  return (
    <div className="min-h-screen bg-[#0a0f1a] text-white p-6 space-y-6 max-w-6xl mx-auto">
      {/* header */}
      <div className="space-y-1">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-xl font-bold text-white/90">Evidence Relay Bridge</h1>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            FAM-ERB · GP-#1463–#1472
          </span>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-purple-500/10 text-purple-400 border border-purple-500/20">
            FAM-EPS · GP-#1483–#1492
          </span>
          {queueCount > 0 && (
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/10 text-amber-400 border border-amber-500/20">
              {queueCount} queued offline
            </span>
          )}
        </div>
        <p className="text-sm text-white/40">
          Retain local references for future protected exchange with gpcybersecurity.com. Historical sender marks are not verified receiver custody.
          Auditors verify provenance via relay co-signature — never against this server.
        </p>
      </div>

      {/* relay status */}
      <RelayStatusBar />

      {(postureUnavailable || feedUnavailable || velocityUnavailable) && (
        <div role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          Some Evidence Relay data is temporarily unavailable. The dashboard remains usable; unavailable operations will retry automatically.
        </div>
      )}

      {/* velocity strip */}
      {velocity && (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Last 24h",    value: velocity.capturesLast24h,         tag: "EPSV-CR GP-#1487", color: "text-cyan-400" },
            { label: "Last 7 days", value: velocity.capturesLast7d,          tag: "Evidence velocity",  color: "text-blue-400" },
            { label: "Per day avg", value: Number.isFinite(velocity.velocityPerDay) ? velocity.velocityPerDay.toFixed(1) : "—", tag: "Evidence rate", color: "text-purple-400" },
          ].map(m => (
            <div key={m.label} className="p-3 bg-white/[0.03] border border-white/10 rounded-lg text-center">
              <div className={`text-2xl font-bold font-mono ${m.color}`}>{m.value}</div>
              <div className="text-[11px] text-white/50 mt-0.5">{m.label}</div>
              <div className="text-[9px] text-white/20 font-mono mt-1">{m.tag}</div>
            </div>
          ))}
        </div>
      )}

      {/* main grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <PushBundlePanel postureScore={postureScore} captureCount={captureCount} />
        <PostureCertPanel />
        <RelayInventory />
        <SubscriberPanel />
      </div>

      {/* invention strip */}
      <div className="border-t border-white/5 pt-4">
        <p className="text-[10px] text-white/20 font-mono mb-2">
          FAM-ERB · FAM-EPS — Guardian Posse Inventions
        </p>
        <div className="flex flex-wrap gap-1.5">
          {inventionStrip.map(i => (
            <span key={i.id} className="px-2 py-0.5 rounded text-[9px] font-mono bg-white/[0.03] text-white/30 border border-white/5">
              {i.id} GP-{i.gp}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
