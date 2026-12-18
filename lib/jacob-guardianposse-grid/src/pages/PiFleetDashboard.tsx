/**
 * Pi Fleet Dashboard — "Just Works" experience.
 *
 * Design goals:
 *  • Hub online + Pis online = everything sealed automatically. No commands shown upfront.
 *  • Big, clear status: green = good, amber = check on it, red = offline.
 *  • "Add a Pi" wizard reveals the install command only at step 2 (not plastered everywhere).
 *  • Expert detail (CRTA receipt, pack IDs, first boot) is accessible but collapsed by default.
 */

import { useCallback, useEffect, useRef, useState, useContext } from "react";
import { GridClerkContext } from "../lib/GridClerkContext";
import { Link }                        from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth }                     from "@clerk/react";
import { motion, AnimatePresence }     from "framer-motion";
import {
  Server, Wifi, WifiOff, ShieldCheck, Activity, Lock,
  Plus, RefreshCw, AlertTriangle, ChevronDown, ChevronRight,
  X, CheckCircle2, Circle, Home, Network, Cpu, ArrowUpRight,
} from "lucide-react";
import { cn } from "../lib/utils";
import { API_BASE, LOCAL_HUB_API_PORT, LOCAL_HUB_MODE } from "../lib/api";
import { effectiveSignedStatus, fetchSignedFleet, hasSignedEvidence } from "./signedFleet";
import { SignedFleetView } from "./SignedFleetView";
import { FleetCapabilityBoard } from "./FleetCapabilityBoard";
import { Pi1GovernancePanel, type Pi1GovernanceTrail } from "./Pi1GovernancePanel";
import { GovernanceBaselinePanel } from "./GovernanceBaselinePanel";
import { ObserverBindingPreflightPanel } from "./ObserverBindingPreflightPanel";
import { ObserverBindingRequestsPanel } from "./ObserverBindingRequestsPanel";
import { ZoConnectionPanel } from "./ZoConnectionPanel";
import { NearbyPisPanel, type NearbyPi } from "./NearbyPisPanel";
import VerigateOperationalEvidenceCard from "./VerigateOperationalEvidenceCard";
import { HubEdgePresence } from "./HubEdgePresence";
import { PiOperationsBridge } from "@/components/PiOperationsBridge";
import { OfficeFleetTelemetry } from "./OfficeFleetTelemetry";
import { preferredCloudReportingBase } from "@workspace/brand-tokens/cloud-reporting";

// ── Types ─────────────────────────────────────────────────────────────────────

interface FleetNode {
  id: string; label: string; online: boolean;
  lastSeen: string | null; uptime: number; tier: string;
  crtaReceipt: string; installedPackIds: string[];
  source: string;
}

interface DbNode {
  nodeId: string; tier: string; hostname?: string;
  crtaReceipt: string; installedPackIds: string[];
  firstBootAt: string; arcsId?: string;
  lastSeenAt?: string | null;
}

// ── Node type catalogue ────────────────────────────────────────────────────────

const NODE_TYPES: Record<string, { label: string; color: string; desc: string }> = {
  "hub-pi":          { label: "GP-HUB-Pi",          color: "#6366F1", desc: "Command hub — runs the fleet coordinator and relay" },
  "harvest-pi":      { label: "Harvest Pi",          color: "#10B981", desc: "Energy harvesting and renewable monitoring" },
  "mint-pi":         { label: "MINT Networking Pi",  color: "#3B82F6", desc: "Mesh networking and relay bridge" },
  "pentest-pi":      { label: "PenTest Pi",          color: "#EF4444", desc: "Penetration testing and vulnerability scanning" },
  "pcm-signal-pi":   { label: "PCM-Signal Pi",       color: "#F59E0B", desc: "Codec-native governance and signal processing" },
  "pq-pi":           { label: "PostQuantum Pi",      color: "#8B5CF6", desc: "ML-KEM-768 post-quantum encryption node" },
  "cmmc-pi":         { label: "CMMC Pi",             color: "#00E5FF", desc: "CMMC Level 2 evidence chain node" },
  "sovereign-pi":    { label: "SovereignPi Node",    color: "#F97316", desc: "Standalone sovereign computing node" },
  "mac-mini-edge":   { label: "Mac Mini Edge",       color: "#94A3B8", desc: "Edge compute node" },
  "macbook-hub":     { label: "MacBook Hub",         color: "#38BDF8", desc: "Hub node" },
};

function nodeTypeFor(id: string) {
  const key = Object.keys(NODE_TYPES).find(k => id.toLowerCase().includes(k.replace("-pi", "")));
  return NODE_TYPES[key ?? "hub-pi"] ?? NODE_TYPES["hub-pi"];
}

// ── API helpers ───────────────────────────────────────────────────────────────

type GetToken = () => Promise<string | null>;

export async function authHeaders(getToken: GetToken): Promise<Record<string, string>> {
  const token = await getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fetchDbNodes(getToken: GetToken): Promise<{ nodes: DbNode[] }> {
  const r = await fetch(`${API_BASE}pi/nodes`, { credentials: "include", headers: await authHeaders(getToken) });
  if (!r.ok) throw new Error("Registry unavailable");
  return r.json() as Promise<{ nodes: DbNode[] }>;
}

interface SovereignFleetNode {
  receiptType: string; label: string; gpRef: string; nodeId: string | null;
  crtaHash?: string | null; lastSeen: string | null; stale: boolean; neverSeen: boolean;
}
interface SovereignFleetResponse {
  ok: boolean; fleet: SovereignFleetNode[];
}

async function fetchSovereignFleet(getToken: GetToken): Promise<SovereignFleetResponse> {
  const r = await fetch(`${API_BASE}pi-telemetry/sovereignpi-fleet`, {
    credentials: "include", headers: await authHeaders(getToken),
  });
  if (!r.ok) throw new Error("Authenticated telemetry unavailable");
  return r.json() as Promise<SovereignFleetResponse>;
}

export interface SignedNodeIdentity {
  nodeId: string;
  role: "sovereign" | "pentest" | null;
  lastVerifiedAt: string | null;
}

export async function fetchSignedNodeIdentities(getToken: GetToken): Promise<SignedNodeIdentity[]> {
  const r = await fetch(`${API_BASE}telemetry/node-identities/mine`, {
    credentials: "include", headers: await authHeaders(getToken),
  });
  if (!r.ok) throw new Error("Signed node identity registry unavailable");
  const body = await r.json() as { identities?: unknown };
  if (!Array.isArray(body.identities) || !body.identities.every(identity =>
    typeof identity === "object" && identity !== null
      && typeof (identity as SignedNodeIdentity).nodeId === "string"
      && /^[A-Za-z0-9._:-]{2,128}$/.test((identity as SignedNodeIdentity).nodeId)
      && ["sovereign", "pentest", null].includes((identity as SignedNodeIdentity).role)
      && ((identity as SignedNodeIdentity).lastVerifiedAt === null
        || (typeof (identity as SignedNodeIdentity).lastVerifiedAt === "string"
          && Number.isFinite(Date.parse((identity as SignedNodeIdentity).lastVerifiedAt as string))))
  )) throw new Error("Invalid signed node identity response");
  return body.identities as SignedNodeIdentity[];
}

export function signedNodeIdentitiesForRole(
  identities: SignedNodeIdentity[],
  role: "sovereign" | "pentest",
): SignedNodeIdentity[] {
  return identities
    .filter(identity => identity.role === role && /^[A-Za-z0-9._:-]{2,128}$/.test(identity.nodeId))
    .sort((a, b) => (b.lastVerifiedAt ?? "").localeCompare(a.lastVerifiedAt ?? ""));
}

export function signedNodeIdentityForRole(
  identities: SignedNodeIdentity[],
  role: "sovereign" | "pentest",
): SignedNodeIdentity | undefined {
  const matches = signedNodeIdentitiesForRole(identities, role);
  return matches.length === 1 ? matches[0] : undefined;
}

export interface BootstrapTokenResponse {
  ticketId: string; nodeId: string; enrollmentToken: string; issuedAt: string; expiresAt: string; oneTime: true;
}

export interface BootstrapTokenStatus {
  ticketId: string;
  nodeId: string;
  issuedAt: string;
  expiresAt: string;
  consumedAt: string | null;
  enrolledKeyId: string | null;
}

export async function fetchBootstrapTokenStatus(
  ticketId: string,
  getToken: GetToken,
): Promise<BootstrapTokenStatus> {
  const r = await fetch(`${API_BASE}telemetry/pi2/bootstrap-tokens/${encodeURIComponent(ticketId)}/status`, {
    credentials: "include", headers: await authHeaders(getToken),
  });
  if (!r.ok) throw new Error(`Enrollment ticket status unavailable (HTTP ${r.status})`);
  const body = await r.json() as Record<string, unknown>;
  if (body.ticketId !== ticketId || typeof body.nodeId !== "string"
    || typeof body.issuedAt !== "string" || !Number.isFinite(Date.parse(body.issuedAt))
    || typeof body.expiresAt !== "string" || !Number.isFinite(Date.parse(body.expiresAt))
    || (body.consumedAt !== null && (typeof body.consumedAt !== "string" || !Number.isFinite(Date.parse(body.consumedAt))))
    || (body.enrolledKeyId !== null && typeof body.enrolledKeyId !== "string")) {
    throw new Error("Invalid enrollment ticket status response");
  }
  return body as unknown as BootstrapTokenStatus;
}

export async function requestBootstrapToken(
  nodeId: string,
  getToken: GetToken,
): Promise<BootstrapTokenResponse> {
  const r = await fetch(`${API_BASE}telemetry/pi2/bootstrap-tokens`, {
    method: "POST", credentials: "include",
    headers: { "Content-Type": "application/json", ...(await authHeaders(getToken)) },
    body: JSON.stringify({ nodeId }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof body.error === "string" ? body.error : "Unable to create enrollment ticket");
  if (typeof body.ticketId !== "string" || !body.ticketId
    || body.nodeId !== nodeId || typeof body.enrollmentToken !== "string" || !body.enrollmentToken
    || body.oneTime !== true || typeof body.issuedAt !== "string" || !Number.isFinite(Date.parse(body.issuedAt))
    || typeof body.expiresAt !== "string" || !Number.isFinite(Date.parse(body.expiresAt))) {
    throw new Error("Invalid enrollment ticket response");
  }
  return body as BootstrapTokenResponse;
}

export async function downloadEnrollmentKit(getToken: GetToken): Promise<"verified" | "unverified"> {
  const r = await fetch(`${API_BASE}telemetry/pi2/enrollment-kit`, {
    credentials: "include", headers: await authHeaders(getToken),
  });
  if (!r.ok) throw new Error("Authenticated enrollment kit unavailable");
  const blob = await r.blob();
  const expected = r.headers.get("X-Content-SHA256")?.toLowerCase();
  let integrity: "verified" | "unverified" = "unverified";
  if (expected && globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
    const actual = Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
    if (actual !== expected) throw new Error("Enrollment kit integrity check failed");
    integrity = "verified";
  }
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href; anchor.download = "guardian-posse-pi-enrollment-kit.sh";
  anchor.click(); URL.revokeObjectURL(href);
  return integrity;
}

const FRESHNESS_MS = 150_000;
const productLabel = (id: string, fallback: string) => {
  const normalized = id.toLowerCase();
  if (/pi[-_]?1\b/.test(normalized) || normalized.includes("sovereign")) return "Sovereign Pi";
  if (/pi[-_]?2\b/.test(normalized) || normalized.includes("pentest")) return "Pentesting Pi";
  return fallback;
};

/** Merge registry and authenticated telemetry by node identity, never by row/source. */
export function mergeFleetNodes(
  registry: DbNode[],
  telemetry: SovereignFleetNode[],
  now = Date.now(),
): FleetNode[] {
  const merged = new Map<string, FleetNode>();
  for (const node of registry) {
    const id = node.nodeId;
    const lastSeen = node.lastSeenAt ?? null;
    merged.set(id, {
      id, label: productLabel(id, node.hostname ?? id), online: false,
      lastSeen, uptime: 0, tier: node.tier, crtaReceipt: node.crtaReceipt,
      installedPackIds: node.installedPackIds ?? [], source: "registry heartbeat",
    });
  }
  for (const observed of telemetry) {
    if (observed.neverSeen || !observed.nodeId) continue;
    const id = observed.nodeId;
    const existing = merged.get(id);
    // Registry timestamps are registration metadata, not authenticated presence.
    const lastSeen = observed.lastSeen ?? null;
    merged.set(id, {
      id, label: productLabel(id, existing?.label ?? observed.label), online: !!lastSeen && now - new Date(lastSeen).getTime() <= FRESHNESS_MS,
      lastSeen, uptime: existing?.uptime ?? 0, tier: existing?.tier ?? "sovereign",
      crtaReceipt: existing?.crtaReceipt ?? observed.crtaHash ?? "Authenticated telemetry",
      installedPackIds: existing?.installedPackIds ?? [], source: existing ? "registry + authenticated telemetry" : "authenticated telemetry",
    });
  }
  return [...merged.values()];
}

async function registerNode(body: { nodeId: string; hostname?: string; tier: string }, getToken: GetToken) {
  const r = await fetch(`${API_BASE}pi/register`, {
    method: "POST", credentials: "include",
    headers: { "Content-Type": "application/json", ...(await authHeaders(getToken)) }, body: JSON.stringify(body),
  });
  const result = await r.json().catch(() => ({})) as { ok?: boolean; receipt?: string; message?: string };
  if (!r.ok || !result.ok) throw new Error(result.message || `Registration failed (HTTP ${r.status})`);
  return { ...result, ok: true };
}

// ── PHN Posture Panel ─────────────────────────────────────────────────────────

interface PhnPosture {
  hubId: string; activeTunnels: number; firewallRuleHash: string;
  pqSessionCount: number; hwIdentityMatch: boolean; dpiAlerts: number;
  status: "green" | "amber" | "red"; phnxTag: string; receivedAt: string;
}

function PhnPosturePanel() {
  const { data } = useQuery<{ ok: boolean; posture: PhnPosture | null }>({
    queryKey: ["phn-posture"],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}phn/posture`);
      if (!r.ok) return { ok: false, posture: null };
      return r.json() as Promise<{ ok: boolean; posture: PhnPosture | null }>;
    },
    refetchInterval: 5 * 60 * 1000, // every 5 min (matches agent cadence)
    retry: false,
  });

  const posture = data?.posture;
  if (!posture) return null;

  const statusColor = posture.status === "green"
    ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/5"
    : posture.status === "amber"
      ? "text-amber-400 border-amber-500/30 bg-amber-500/5"
      : "text-red-400 border-red-500/30 bg-red-500/5";

  const age = posture.receivedAt
    ? Math.round((Date.now() - new Date(posture.receivedAt).getTime()) / 60000)
    : null;

  return (
    <div className={`rounded-xl border p-4 ${statusColor}`}>
      <div className="flex items-center gap-2 mb-3">
        <Network className="h-4 w-4" />
        <span className="font-bold text-sm">Hub Network Posture (FAM-PHN)</span>
        <span className={`ml-auto text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${statusColor}`}>
          {posture.status}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        {[
          { label: "Active Tunnels", value: posture.activeTunnels },
          { label: "PQ Sessions",    value: posture.pqSessionCount },
          { label: "DPI Alerts",     value: posture.dpiAlerts },
          { label: "HW Identity",    value: posture.hwIdentityMatch ? "✓ Match" : "✗ Mismatch" },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-lg bg-black/20 px-3 py-2">
            <div className="text-muted-foreground/60 text-[10px]">{label}</div>
            <div className="font-mono font-bold mt-0.5">{String(value)}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-3 text-[10px] text-muted-foreground/50">
        <span className="font-mono">PHNX-CR · {posture.phnxTag}</span>
        {age !== null && <span>· {age}m ago</span>}
      </div>
    </div>
  );
}

// ── Copy button ───────────────────────────────────────────────────────────────

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { void navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
      className="shrink-0 rounded px-2 py-1 font-mono text-[10px] text-muted-foreground hover:bg-muted/30 transition-colors"
    >
      {copied ? "✓" : "copy"}
    </button>
  );
}

// ── Status dot ────────────────────────────────────────────────────────────────

function StatusDot({ online }: { online: boolean }) {
  return (
    <span className="relative flex h-3 w-3">
      {online && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-50" />}
      <span className={cn("relative inline-flex rounded-full h-3 w-3", online ? "bg-emerald-400" : "bg-zinc-600")} />
    </span>
  );
}

// ── Pi node card ─────────────────────────────────────────────────────────────

function PiNodeCard({ node }: { node: FleetNode }) {
  const [expanded, setExpanded] = useState(false);
  const type = nodeTypeFor(node.id);
  const minsAgo  = node.lastSeen ? Math.round((Date.now() - new Date(node.lastSeen).getTime()) / 60_000) : null;

  return (
    <div className={cn(
      "rounded-2xl border transition-all duration-200",
      node.online
        ? "border-emerald-500/20 bg-card/40 hover:border-emerald-500/40"
        : "border-border/20 bg-muted/10 opacity-60",
    )}>
      {/* Card header */}
      <div className="flex items-start gap-3 p-4">
        {/* Type icon */}
        <div
          className="flex h-10 w-10 items-center justify-center rounded-xl border text-lg shrink-0"
          style={{ borderColor: type.color + "30", backgroundColor: type.color + "10" }}
        >
           <Cpu className="h-5 w-5" />
        </div>

        {/* Name + status */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <StatusDot online={node.online} />
            <span className="font-semibold text-sm truncate">{node.label}</span>
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground truncate">{type.label}</div>
          <div className="mt-1 font-mono text-[10px] text-cyan-300 break-all">Node ID: {node.id}</div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            {node.online
              ? <span className="text-emerald-400">Online · {Math.round(node.uptime / 60)} min uptime</span>
              : <span>{!node.source.includes("authenticated") || minsAgo === null
                ? "No authenticated heartbeat observed"
                : `Last authenticated heartbeat ${minsAgo < 60 ? `${minsAgo}m ago` : `${Math.round(minsAgo / 60)}h ago`}`}</span>}
          </div>
        </div>

        {/* Tier badge + expand */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="rounded-full border border-border/40 px-2 py-0.5 font-mono text-[9px] uppercase text-muted-foreground">
            {node.tier}
          </span>
          <button
            onClick={() => setExpanded(e => !e)}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted/20 hover:text-foreground transition-colors"
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Expanded detail — governance receipt etc */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-border/20"
          >
            <div className="flex flex-col gap-3 p-4">
              <div>
                <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">Registry / telemetry ID</div>
                <div className="flex items-center gap-2">
                  <code className="font-mono text-[10px] text-cyan-400 break-all">{node.id}</code>
                  <CopyBtn text={node.id} />
                </div>
              </div>
              <div>
                <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">CRTA Receipt</div>
                <div className="flex items-center gap-2">
                  <code className="font-mono text-[10px] text-cyan-400 break-all">{node.crtaReceipt}</code>
                  <CopyBtn text={node.crtaReceipt} />
                </div>
              </div>
              {node.installedPackIds.length > 0 && (
                <div>
                  <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">Installed Packs</div>
                  <div className="flex flex-wrap gap-1">
                    {node.installedPackIds.map(p => (
                      <span key={p} className="rounded bg-muted/30 px-1.5 py-0 font-mono text-[9px] text-muted-foreground">{p}</span>
                    ))}
                  </div>
                </div>
              )}
              <div className="text-[10px] text-muted-foreground">Source: {node.source}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Registered node row ───────────────────────────────────────────────────────

function RegisteredNodeRow({ node }: { node: DbNode }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-xl border border-border/20 bg-card/20">
      <div className="flex items-center gap-3 px-4 py-3">
        <ShieldCheck className="h-4 w-4 text-cyan-400 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="font-mono text-sm text-foreground/90">{node.nodeId}</div>
          {node.hostname && <div className="text-xs text-muted-foreground">{node.hostname}</div>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="rounded-full border border-border/40 px-2 py-0.5 font-mono text-[9px] uppercase text-muted-foreground">{node.tier}</span>
          <span className="text-[10px] text-muted-foreground">Since {new Date(node.firstBootAt).toLocaleDateString()}</span>
          <button onClick={() => setExpanded(e => !e)} className="rounded-lg p-1 text-muted-foreground hover:bg-muted/20 transition-colors">
            {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-border/20">
            <div className="px-4 py-3 flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground w-20 shrink-0">CRTA</div>
                <code className="font-mono text-[10px] text-cyan-400 break-all">{node.crtaReceipt}</code>
                <CopyBtn text={node.crtaReceipt} />
              </div>
              {node.arcsId && (
                <div className="flex items-center gap-2">
                  <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground w-20 shrink-0">ARCS</div>
                  <code className="font-mono text-[10px] text-muted-foreground">{node.arcsId}</code>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── "Add a Pi" wizard ─────────────────────────────────────────────────────────

const WIZARD_NODE_TYPES = [
  { key: "sovereign-pi", label: "Sovereign Pi", nodeId: "pi1-sovereign", role: "sovereign", desc: "Pi 1 — signed telemetry node" },
  { key: "pentest-pi", label: "Pentesting Pi", nodeId: "pi2-pentesting", role: "pentest", desc: "Pi 2 — signed telemetry node" },
] as const;

// The ticket must be redeemed against the API that issued it, not an unrelated
// interface on a Pi or a different Hub database.
export function enrollmentApiOrigin(apiBase = API_BASE, origin = window.location.origin): string {
  // The Pi agent appends /api/telemetry/... itself. Strip ONLY the final /api
  // segment: preview /api-server/api/ -> /api-server, production /api/ -> origin.
  const apiPath = new URL(apiBase, origin);
  if (!apiPath.pathname.endsWith("/api/") && !apiPath.pathname.endsWith("/api")) {
    throw new Error("Unexpected enrollment API mount path");
  }
  apiPath.pathname = apiPath.pathname.replace(/\/api\/?$/, "") || "/";
  return preferredCloudReportingBase(apiPath.toString().replace(/\/$/, ""));
}

export function safeEnrollmentApiUrl(value: string): string | null {
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[a-z0-9.-]+(?::\d{1,5})?(?:\/[a-z0-9/_-]*)?$/i.test(trimmed)) return null;
  let url: URL;
  try { url = new URL(trimmed); } catch { return null; }
  if (url.username || url.password || url.search || url.hash || (url.port && Number(url.port) > 65535)) return null;
  if (!url.hostname || url.hostname.startsWith(".") || url.hostname.endsWith(".") || url.hostname.includes("..")) return null;
  const octets = url.hostname.split(".").map(Number);
  const ipv4 = octets.length === 4 && octets.every(n => Number.isInteger(n) && n >= 0 && n <= 255);
  const privateHost = url.hostname === "localhost" || (ipv4 &&
    (octets[0] === 10 || octets[0] === 127 || (octets[0] === 192 && octets[1] === 168) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)));
  if (url.protocol !== "https:" && !privateHost) return null;
  return url.toString().replace(/\/$/, "");
}

export function validateLocalHubEnrollmentApiUrl(value: string, configuredPort?: string): string | null {
  if (!configuredPort || !/^\d{1,5}$/.test(configuredPort)) return null;
  const portNumber = Number(configuredPort);
  if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) return null;
  const trimmed = value.trim().replace(/\/+$/, "");
  const match = /^http:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{1,5})$/.exec(trimmed);
  if (!match) return null;
  const octets = match.slice(1, 5).map(Number);
  const port = Number(match[5]);
  if (octets.some(octet => octet > 255) || port !== portNumber) return null;
  const [first, second] = octets;
  const privateNonLoopback = first === 10
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168);
  if (!privateNonLoopback) return null;
  return `http://${octets.join(".")}:${port}`;
}

export function localHubEnrollmentApiUrlFromConfig(config: unknown, configuredPort?: string): string | null {
  if (!config || typeof config !== "object" || !("apiUrl" in config)
    || typeof (config as { apiUrl?: unknown }).apiUrl !== "string") return null;
  return validateLocalHubEnrollmentApiUrl((config as { apiUrl: string }).apiUrl, configuredPort);
}

const shellQuote = (value: string) => `'${value.replace(/'/g, "'\\''")}'`;

export function AddPiWizard({
  onClose,
  getToken,
  signedIdentities,
  signedIdentitiesLoading,
  signedIdentityError,
  nearbyContext,
}: {
  onClose: () => void;
  getToken: GetToken;
  signedIdentities: SignedNodeIdentity[];
  signedIdentitiesLoading: boolean;
  signedIdentityError: string | null;
  nearbyContext?: { candidate: NearbyPi; scannedAt: string } | null;
}) {
  const [step, setStep]       = useState<1 | 2 | 3>(1);
  const [chosen, setChosen]   = useState<(typeof WIZARD_NODE_TYPES)[number] | null>(null);
  const [nodeId, setNodeId] = useState("");
  const [ticket, setTicket] = useState<BootstrapTokenResponse | null>(null);
  const [hubUrl, setHubUrl] = useState(LOCAL_HUB_MODE ? "" : enrollmentApiOrigin);
  const [hubConfigStatus, setHubConfigStatus] = useState<"loading" | "ready" | "unavailable">(
    LOCAL_HUB_MODE ? "loading" : "ready",
  );
  const hubUrlManuallyEdited = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [kitDownloaded, setKitDownloaded] = useState(false);
  const [kitIntegrity, setKitIntegrity] = useState<"verified" | "unverified" | null>(null);
  const [customIdentity, setCustomIdentity] = useState(false);
  const [clockNow, setClockNow] = useState(Date.now());
  const wizardRef = useRef<HTMLDivElement>(null);
  const wizardCloseRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    wizardCloseRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCloseRef.current();
      if (event.key === "Tab" && wizardRef.current) {
        const elements = wizardRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]");
        const first = elements[0];
        const last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  const queryClient = useQueryClient();
  const invalidatedReceipt = useRef<string | null>(null);
  useEffect(() => {
    if (!LOCAL_HUB_MODE) return;
    let active = true;
    fetch(`${import.meta.env.BASE_URL}hub-lan.json`, { cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("LAN configuration unavailable");
        return response.json();
      })
      .then(config => {
        if (!active) return;
        const apiUrl = localHubEnrollmentApiUrlFromConfig(config, LOCAL_HUB_API_PORT);
        if (!apiUrl) {
          if (!hubUrlManuallyEdited.current) setHubUrl("");
          setHubConfigStatus("unavailable");
          return;
        }
        if (!hubUrlManuallyEdited.current) setHubUrl(apiUrl);
        setHubConfigStatus("ready");
      })
      .catch(() => {
        if (!active) return;
        if (!hubUrlManuallyEdited.current) setHubUrl("");
        setHubConfigStatus("unavailable");
      });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!ticket) return;
    const timer = window.setInterval(() => setClockNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [ticket]);
  const ticketExpired = !!ticket && clockNow >= Date.parse(ticket.expiresAt);
  const { data: signedFleet, isFetching: fleetPolling, error: fleetPollError, refetch: retryFleet } = useQuery({
    queryKey: ["pi-enrollment-confirmation", ticket?.ticketId, chosen?.role],
    queryFn: () => fetchSignedFleet(getToken),
    enabled: step === 3 && !!ticket && !!chosen,
    refetchInterval: step === 3 ? 5_000 : false,
    retry: false,
  });
  const { data: ticketStatus, isFetching: statusPolling, error: ticketStatusError, refetch: retryTicketStatus } = useQuery({
    queryKey: ["pi-enrollment-ticket-status", ticket?.ticketId],
    queryFn: () => fetchBootstrapTokenStatus(ticket!.ticketId, getToken),
    enabled: step === 3 && !!ticket,
    refetchInterval: step === 3 ? 5_000 : false,
    retry: false,
  });
  const verifiedReceipt = signedFleet?.nodes.find(node =>
    node.nodeId === ticket?.nodeId
    && node.role === chosen?.role
    && !!node.lastVerifiedAt
    && !!node.receiptHash?.trim()
    && ticketStatus?.ticketId === ticket.ticketId
    && ticketStatus.nodeId === ticket.nodeId
    && !!ticketStatus.consumedAt
    && !!ticketStatus.enrolledKeyId
    && node.keyId === ticketStatus.enrolledKeyId
    && Date.parse(node.lastVerifiedAt) >= Date.parse(ticketStatus.consumedAt)
    && hasSignedEvidence(node)
    && effectiveSignedStatus(node, signedFleet.freshnessSeconds, Date.now(), signedFleet.capturedAt) === "online",
  );
  useEffect(() => {
    if (!verifiedReceipt) return;
    const evidenceId = `${verifiedReceipt.nodeId}:${verifiedReceipt.receiptHash}`;
    if (invalidatedReceipt.current === evidenceId) return;
    invalidatedReceipt.current = evidenceId;
    void queryClient.invalidateQueries({ queryKey: ["pi-signed-fleet"] });
    void queryClient.invalidateQueries({ queryKey: ["pi-signed-node-identities"] });
  }, [verifiedReceipt?.nodeId, verifiedReceipt?.receiptHash, queryClient]);
  const matchedIdentities = chosen ? signedNodeIdentitiesForRole(signedIdentities, chosen.role) : [];
  const matchedIdentity = matchedIdentities.length === 1 ? matchedIdentities[0] : undefined;
  const selectedIdentity = matchedIdentities.find(identity => identity.nodeId === nodeId);
  useEffect(() => {
    if (chosen && !nodeId && !signedIdentitiesLoading) {
      const identity = signedNodeIdentityForRole(signedIdentities, chosen.role);
      if (identity) setNodeId(identity.nodeId);
    }
  }, [chosen, nodeId, signedIdentities, signedIdentitiesLoading]);
  async function createTicket() {
    if (chosen && matchedIdentities.length > 1 && !selectedIdentity && !customIdentity) {
      setError("Select the registered signed identity to use, or choose to enter a different configured ID.");
      return;
    }
    if (!chosen || !/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId)) {
      setError("Enter the exact node ID configured on this Pi (2–128 letters, digits, dots, underscores, colons or hyphens).");
      return;
    }
    setError(null); setRequesting(true);
    try { setTicket(await requestBootstrapToken(nodeId, getToken)); setStep(2); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to create ticket"); }
    finally { setRequesting(false); }
  }
  const validHubUrl = LOCAL_HUB_MODE
    ? validateLocalHubEnrollmentApiUrl(hubUrl, LOCAL_HUB_API_PORT)
    : safeEnrollmentApiUrl(hubUrl);
  const installCommand = ticket
    && !ticketExpired && validHubUrl && chosen
    ? `sudo bash ./guardian-posse-pi-enrollment-kit.sh --role ${shellQuote(chosen.role)} --node-id ${shellQuote(ticket.nodeId)} --api-url ${shellQuote(validHubUrl)}`
    : "";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
      <motion.div
        ref={wizardRef}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-pi-wizard-title"
        className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-background shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/40 px-6 py-4">
          <div>
            <h2 id="add-pi-wizard-title" className="font-bold text-base">Add a Pi to your fleet</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Step {step} of 3</p>
          </div>
          <button ref={wizardCloseRef} type="button" aria-label="Close Add Pi wizard" onClick={onClose} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted/20 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step progress */}
        <div className="flex gap-1 px-6 pt-4">
          {[1, 2, 3].map(s => (
            <div key={s} className={cn("h-1 flex-1 rounded-full transition-colors", step >= s ? "bg-primary" : "bg-muted/30")} />
          ))}
        </div>

        <div className="px-6 py-5">
          {nearbyContext && (
            <div data-testid="context-nearby-wizard" className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
              <p className="font-mono text-[10px] uppercase tracking-wider text-amber-300">From Mac-local Bonjour · unverified hint</p>
              <p className="mt-2 break-all text-sm font-semibold">{nearbyContext.candidate.instance}</p>
              <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
                {nearbyContext.candidate.hostname ?? "Hostname not resolved"} · port {nearbyContext.candidate.port ?? "not advertised"} · advertised role {nearbyContext.candidate.roleHint ?? "not advertised"}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">Scanned {new Date(nearbyContext.scannedAt).toLocaleString()}. No role or node ID was chosen from Bonjour. Confirm both on the physical Pi; enrollment requires a separate one-time ticket and fresh signed receipt.</p>
            </div>
          )}

          {/* Step 1 — choose node type */}
          {step === 1 && (
            <div>
              <h3 className="font-semibold text-sm mb-1">What kind of Pi are you setting up?</h3>
                  <p className="text-xs text-muted-foreground mb-4">Pick a role, then match its node ID to the identity configured on the physical Pi. An IP address or ping result is not a node ID.</p>
              <div className="grid gap-2">
                {WIZARD_NODE_TYPES.map(nt => (
                  <button
                    key={nt.key}
                    onClick={() => {
                      setChosen(nt);
                      const identitiesForRole = signedNodeIdentitiesForRole(signedIdentities, nt.role);
                      setNodeId(identitiesForRole.length === 1 ? identitiesForRole[0].nodeId : "");
                      setCustomIdentity(false);
                      setError(null);
                    }}
                    disabled={requesting}
                    className={cn("flex items-center gap-3 rounded-xl border px-4 py-3 text-left hover:border-primary/50 hover:bg-primary/5 transition-all", chosen?.key === nt.key ? "border-primary/60 bg-primary/5" : "border-border/30")}
                  >
                     <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary"><Cpu className="h-4 w-4" /></span>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm">{nt.label}</div>
                      <div className="text-xs text-muted-foreground">{nt.desc}</div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  </button>
                ))}
              </div>
              {chosen && (
                <div className="mt-4">
                  {matchedIdentities.length > 1 && (
                    <div className="mb-3">
                      <label htmlFor="pi-enrollment-signed-identity" className="text-[10px] font-mono uppercase text-muted-foreground">Select registered signed identity</label>
                      <select
                        id="pi-enrollment-signed-identity"
                        value={customIdentity ? "__custom__" : selectedIdentity?.nodeId ?? ""}
                        onChange={e => {
                          if (e.target.value === "__custom__") {
                            setCustomIdentity(true);
                            setNodeId("");
                          } else {
                            setCustomIdentity(false);
                            setNodeId(e.target.value);
                          }
                        }}
                        className="mt-1 w-full rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-xs"
                      >
                        <option value="">Choose a registered identity</option>
                        {matchedIdentities.map(identity => <option key={identity.nodeId} value={identity.nodeId}>{identity.nodeId}</option>)}
                        <option value="__custom__">Enter a different configured ID</option>
                      </select>
                    </div>
                  )}
                  <label htmlFor="pi-enrollment-node-id" className="text-[10px] font-mono uppercase text-muted-foreground">Actual Pi node ID</label>
                  <input id="pi-enrollment-node-id" list="pi-signed-node-identities" value={nodeId}
                    onChange={e => { setNodeId(e.target.value); if (matchedIdentities.length > 1) setCustomIdentity(true); }}
                    readOnly={matchedIdentities.length > 1 && !customIdentity}
                    className="mt-1 w-full rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-xs" />
                  <datalist id="pi-signed-node-identities">
                    {signedIdentities.map(identity => <option key={identity.nodeId} value={identity.nodeId} />)}
                  </datalist>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {selectedIdentity
                      ? <>Auto-filled from the active signing-key registry and its latest verified {chosen.role} receipt. This is the signed node identity; it is not inferred from the network address.</>
                      : matchedIdentities.length > 1
                        ? <>Several registered signed identities match this role. Select the intended Pi above; no identity is chosen automatically. You can instead enter an ID from the local agent configuration.</>
                        : <>For an existing Pi, select an active signed identity above or read its local agent configuration. The default for a new {chosen.label} install is <code>{chosen.nodeId}</code>.</>}
                  </p>
                  {signedIdentityError && (
                    <p role="alert" className="mt-2 text-xs text-amber-300">
                      Could not load the signed identity registry: {signedIdentityError}. For an existing Pi, verify its local agent configuration before issuing a ticket.
                    </p>
                  )}
                  {!matchedIdentity && matchedIdentities.length === 0 && !signedIdentitiesLoading && !signedIdentityError && (
                    <button type="button" onClick={() => setNodeId(chosen.nodeId)}
                      className="mt-2 rounded-lg border border-border/40 px-3 py-1.5 font-mono text-[10px] text-muted-foreground hover:bg-muted/20">
                      Use new-install default · {chosen.nodeId}
                    </button>
                  )}
                  <button onClick={() => { void createTicket(); }} disabled={requesting || !/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId) || (matchedIdentities.length > 1 && !selectedIdentity && !customIdentity)}
                    className="mt-3 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-40">
                    {requesting ? "Issuing ticket…" : "Issue one-time ticket →"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Step 2 — use the local Hub enrollment flow */}
          {step === 2 && chosen && ticket && (
            <div>
                <h3 className="font-semibold text-sm mb-1">Enroll {chosen.label} · {ticket.nodeId}</h3>
              <p className="text-xs text-muted-foreground mb-4">
                  This single-use ticket expires {Number.isFinite(Date.parse(ticket.expiresAt)) ? new Date(ticket.expiresAt).toLocaleString() : "at the server-defined time"} and must be pasted at the hidden prompt on the target Pi.
                  Physically connecting the Pi does not enroll it or make it online.
              </p>
                {ticketExpired && <p role="alert" className="mb-3 text-xs text-red-400">This ticket has expired. Return to step 1 and issue a new single-use ticket before running the kit.</p>}
                <label htmlFor="pi-enrollment-api-url" className="text-[10px] font-mono uppercase text-muted-foreground">Enrollment API base URL (reachable from the Pi)</label>
               <input id="pi-enrollment-api-url" value={hubUrl} onChange={e => {
                 hubUrlManuallyEdited.current = true;
                 setHubUrl(e.target.value);
               }} className="mt-1 mb-3 w-full rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-xs" />
                <p className="mb-3 text-xs text-muted-foreground">
                  {LOCAL_HUB_MODE
                    ? "Use the exact API that issued this ticket: the Mac Hub's private LAN IPv4 address and API port. A localhost address points back to the Pi itself, not the Mac."
                    : "Use the API that issued this ticket. A separate 172.x Turtle or 192.168.x Pi interface is not the enrollment server. HTTP is allowed only for a private LAN host; use HTTPS for a public API."}
                </p>
                {LOCAL_HUB_MODE && hubConfigStatus === "loading" && (
                  <p className="mb-3 text-xs text-cyan-300">Loading the Mac Hub LAN address…</p>
                )}
                {LOCAL_HUB_MODE && hubConfigStatus === "unavailable" && (
                  <p role="alert" className="mb-3 text-xs text-amber-300">
                    No valid Mac LAN API address is configured. Refresh the Hub's network selection and restart after updating hub-info.env, or enter the Mac's private LAN IPv4 address manually. Verify that the Pi can reach that address and API port before continuing.
                  </p>
                )}
                {!validHubUrl && (LOCAL_HUB_MODE
                  ? <p role="alert" className="mb-3 text-xs text-red-400">Enter the Mac's private, non-loopback IPv4 address and the configured Hub API port. Localhost and loopback URLs cannot be used for Pi enrollment.</p>
                  : <p role="alert" className="mb-3 text-xs text-red-400">Enter a valid HTTPS URL or private-LAN HTTP URL before copying the command.</p>)}
               <div className="rounded-xl border border-border/30 p-3 mb-3">
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase text-muted-foreground"><span>Authenticated enrollment kit</span>{installCommand && <CopyBtn text={installCommand} />}</div>
                  <button disabled={ticketExpired} onClick={() => { void downloadEnrollmentKit(getToken).then(integrity => { setKitIntegrity(integrity); setKitDownloaded(true); }).catch(e => setError(e instanceof Error ? e.message : "Download failed")); }} className="mt-2 rounded-lg border border-cyan-500/30 px-3 py-1.5 text-xs text-cyan-300 disabled:opacity-40">
                    {kitDownloaded ? (kitIntegrity === "verified" ? "Kit downloaded · SHA-256 verified" : "Kit downloaded · integrity not independently verified") : "Download authenticated enrollment kit"}
                 </button>
                  <p className="mt-2 text-[10px] text-muted-foreground">Downloaded over the authenticated session. A SHA-256 header is checked when supplied; if the server omits it, the download is not independently integrity-verified.</p>
                  {installCommand && <code className="mt-2 block break-all text-[10px] text-cyan-300">{installCommand}</code>}
               </div>
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 mb-4">
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase text-amber-300"><span>One-time ticket · expires {new Date(ticket.expiresAt).toLocaleTimeString()}</span>{!ticketExpired && <CopyBtn text={ticket.enrollmentToken} />}</div>
                  <div className="mt-2 text-xs text-amber-200">Copy this separately. Never put the ticket in a command, URL, environment variable, or log. Paste it only into the enrollment kit’s hidden prompt on the intended Pi.</div>
               </div>

              <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 mb-4">
                <div className="font-mono text-[10px] text-cyan-400 uppercase tracking-wider">Local Hub enrollment</div>
                  <div className="mt-2 text-sm text-cyan-300">1. Download the kit here. 2. Securely transfer it (for example, with scp) into the intended Pi user's home directory. 3. On that Pi, run <code>cd ~</code>, then run the quoted command above. 4. Paste the ticket separately at the kit's hidden prompt; never add it to the command. The Pi must reach this exact API base. 5. Return here and wait for a fresh signed receipt.</div>
              </div>

              <div className="flex flex-col gap-2 mb-4 text-xs text-muted-foreground">
                 <div className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />Confirm the Pi can reach the issuing API</div>
                 <div className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />Never paste an enrollment secret into a public website</div>
                  <div className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />Return here after the Pi sends a fresh verified signed receipt</div>
              </div>

              <div className="flex gap-2">
                <button onClick={() => { setTicket(null); setStep(1); }} className="flex-1 rounded-xl border border-border/40 py-2.5 text-sm text-muted-foreground hover:bg-muted/20 transition-colors">
                  {ticketExpired ? "← Back to issue new ticket" : "← Change type"}
                </button>
                 <button
                     onClick={() => setStep(3)}
                       disabled={!validHubUrl}
                  className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                   {ticketExpired ? "Check ticket redemption status →" : "I've started Hub enrollment →"}
                </button>
              </div>
            </div>
          )}
          {error && <div className="mt-3 text-xs text-red-400">{error}</div>}

          {/* Step 3 — verify actual signed fleet receipt */}
          {step === 3 && (
            <div className="flex flex-col items-center gap-5 py-4 text-center">
                {verifiedReceipt ? (
                  <>
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20"><CheckCircle2 className="h-8 w-8 text-emerald-400" /></div>
                    <div>
                      <div className="font-semibold text-sm">Fresh signed receipt verified</div>
                       <div className="mt-1 text-xs text-muted-foreground">Ticket {ticket?.ticketId} was redeemed for the exact node ID and role, and its enrolled signing key matches the fresh signed fleet receipt: {ticket?.nodeId} · {chosen?.role}.</div>
                    </div>
                    <div className="w-full rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-left text-xs">
                      <div>Verified at: <time>{verifiedReceipt.lastVerifiedAt}</time></div>
                      <div className="mt-1 break-all">Receipt hash: <code>{verifiedReceipt.receiptHash}</code></div>
                      {verifiedReceipt.keyId && <div className="mt-1 break-all">Signing key: <code>{verifiedReceipt.keyId}</code></div>}
                    </div>
                    <p className="text-[10px] text-muted-foreground">This confirms signed telemetry evidence; it does not assert physical hardware connectivity.</p>
                    <button onClick={onClose} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Done</button>
                  </>
                ) : ticketExpired && ticketStatus && !ticketStatus.consumedAt ? (
                  <>
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/10 border border-amber-500/20"><AlertTriangle className="h-8 w-8 text-amber-400" /></div>
                    <div><div className="font-semibold text-sm">Enrollment ticket expired</div><div className="mt-1 text-xs text-muted-foreground">No matching fresh signed receipt was found before expiry. Issue a new single-use ticket and try again.</div></div>
                    <button onClick={() => { setTicket(null); setStep(1); setError(null); }} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Back and issue a new ticket</button>
                  </>
                ) : (
                <>
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 border border-primary/20">
                    <RefreshCw className="h-8 w-8 text-primary animate-spin" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm">Checking signed fleet for {ticket?.nodeId} · {chosen?.role}…</div>
                    <div className="text-xs text-muted-foreground mt-1 max-w-xs">
                       Success requires this exact ticket to be redeemed for this node, with a matching enrolled signing key and a fresh verified receipt at or after server-recorded consumption. Existing live activity, network reachability, registry entries, and other fleet nodes do not count.
                    </div>
                  </div>
                  <div className="flex gap-2 text-xs text-muted-foreground">
                      <Circle className={cn("h-3 w-3", fleetPolling && "animate-pulse")} />
                      {fleetPolling || statusPolling ? "Refreshing ticket status and signed fleet…" : "Polling ticket status and signed fleet every 5 seconds"}
                  </div>
                  {fleetPollError && <div role="alert" className="text-xs text-red-400">Could not check signed fleet: {fleetPollError instanceof Error ? fleetPollError.message : "Unknown error"}. Enrollment may still be running.</div>}
                  {ticketStatusError && <div role="alert" className="text-xs text-red-400">Could not verify enrollment ticket redemption: {ticketStatusError instanceof Error ? ticketStatusError.message : "Unknown error"}. Completion is blocked until ticket status is available; retry the check.</div>}
                  <div className="flex gap-2">
                    <button onClick={() => { void retryTicketStatus(); void retryFleet(); }} className="rounded-xl border border-border/40 px-4 py-2 text-xs">Retry check</button>
                    <button onClick={() => setStep(2)} className="rounded-xl border border-border/40 px-4 py-2 text-xs">Back to instructions</button>
                    <button onClick={onClose} className="rounded-xl border border-border/40 px-4 py-2 text-xs">Close</button>
                  </div>
                </>
                )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

// ── Manual registration form ──────────────────────────────────────────────────

export function ManualRegisterForm({
  onSuccess,
  getToken,
  signedIdentities,
  signedIdentitiesLoading,
  signedIdentityError,
}: {
  onSuccess: () => void;
  getToken: GetToken;
  signedIdentities: SignedNodeIdentity[];
  signedIdentitiesLoading: boolean;
  signedIdentityError: string | null;
}) {
  const [role, setRole] = useState<"sovereign" | "pentest" | "other" | "">("");
  const [nodeId, setNodeId]     = useState("");
  const [customIdentity, setCustomIdentity] = useState(false);
  const [hostname, setHostname] = useState("");
  const [tier, setTier]         = useState("home");
  const [result, setResult]     = useState<{ ok: boolean; receipt?: string; message?: string } | null>(null);
  const roleIdentities = role === "sovereign" || role === "pentest"
    ? signedNodeIdentitiesForRole(signedIdentities, role)
    : [];
  const selectedIdentity = roleIdentities.find(identity => identity.nodeId === nodeId);

  useEffect(() => {
    if ((role === "sovereign" || role === "pentest") && !nodeId && !signedIdentitiesLoading && roleIdentities.length === 1) {
      setNodeId(roleIdentities[0].nodeId);
    }
  }, [nodeId, role, roleIdentities, signedIdentitiesLoading]);

  function changeRole(nextRole: "sovereign" | "pentest" | "other" | "") {
    setRole(nextRole);
    setCustomIdentity(false);
    setResult(null);
    if (nextRole === "sovereign" || nextRole === "pentest") {
      const identities = signedNodeIdentitiesForRole(signedIdentities, nextRole);
      setNodeId(identities.length === 1 ? identities[0].nodeId : "");
    } else {
      setNodeId("");
    }
  }

  const reg = useMutation({
    mutationFn: () => registerNode({ nodeId: nodeId.trim(), hostname: hostname.trim() || undefined, tier }, getToken),
    onSuccess: (data) => { setResult(data); onSuccess(); setNodeId(""); setHostname(""); },
    onError: (error) => setResult({ ok: false, message: error instanceof Error ? error.message : "Registration failed" }),
  });

  return (
    <div className="rounded-xl border border-border/30 bg-card/30 p-4 text-sm">
      <p className="text-xs text-muted-foreground mb-3">
        This adds an operational registry record only. It does not enroll the Pi's signing key or make it online.
        Select the Pi role to prefill a unique registered signed identity, or enter the exact ID from local configuration.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="manual-register-role" className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Pi role</label>
          <select value={role} onChange={e => changeRole(e.target.value as typeof role)}
            id="manual-register-role"
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 transition-all">
            <option value="">Choose a Pi role…</option>
            <option value="sovereign">Sovereign Pi</option>
            <option value="pentest">Pentesting Pi</option>
            <option value="other">Other / manual node</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="manual-register-node-id" className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Node ID *</label>
          {roleIdentities.length > 1 && !customIdentity && (
            <select
              aria-label="Select registered signed identity"
              value={selectedIdentity?.nodeId ?? ""}
              onChange={e => {
                if (e.target.value === "__manual__") {
                  setCustomIdentity(true);
                  setNodeId("");
                } else {
                  setNodeId(e.target.value);
                }
              }}
              className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 transition-all"
            >
              <option value="">Select the registered signed identity…</option>
              {roleIdentities.map(identity => <option key={identity.nodeId} value={identity.nodeId}>{identity.nodeId}</option>)}
              <option value="__manual__">Enter a different configured ID</option>
            </select>
          )}
          <input id="manual-register-node-id" value={nodeId} onChange={e => setNodeId(e.target.value)} placeholder="e.g. hub-pi-home"
            readOnly={roleIdentities.length > 1 && !customIdentity}
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/40" />
          {(role === "sovereign" || role === "pentest") && roleIdentities.length === 0 && !signedIdentitiesLoading && !signedIdentityError && (
            <button type="button"
              onClick={() => setNodeId(role === "sovereign" ? "pi1-sovereign" : "pi2-pentesting")}
              className="self-start rounded-lg border border-border/40 px-2 py-1 font-mono text-[10px] text-muted-foreground hover:bg-muted/20">
              Use new-install default · {role === "sovereign" ? "pi1-sovereign" : "pi2-pentesting"}
            </button>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Hostname</label>
          <input value={hostname} onChange={e => setHostname(e.target.value)} placeholder="e.g. raspberrypi.local"
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/40" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Tier</label>
          <select value={tier} onChange={e => setTier(e.target.value)}
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 transition-all">
            {["home","standard","turbo","enterprise"].map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
          </select>
        </div>
      </div>
      {signedIdentityError && (
        <p role="alert" className="mb-3 text-xs text-amber-300">
          Could not load registered signed identities: {signedIdentityError}. Verify the Pi's local configuration before choosing an ID.
        </p>
      )}
      {roleIdentities.length > 1 && !customIdentity && !selectedIdentity && (
        <p className="mb-3 text-xs text-amber-300">Several signed identities match this role. Select the correct one before registering.</p>
      )}
      <div className="flex items-center gap-3">
        <button onClick={() => reg.mutate()} disabled={!nodeId.trim() || reg.isPending}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-40">
          {reg.isPending ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Registering…</> : <><Plus className="h-3.5 w-3.5" /> Register</>}
        </button>
        {result && (
          <div className={cn("flex items-center gap-2 text-xs font-mono", result.ok ? "text-emerald-400" : "text-red-400")}>
            {result.ok ? <ShieldCheck className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
            {result.ok ? `Registered — CRTA: ${result.receipt}` : result.message}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

/** Drop owner-scoped fleet snapshots on account change, including legacy owner-agnostic cache entries. */
export function clearOtherFleetDashboardOwners(qc: ReturnType<typeof useQueryClient>, owner: string | null) {
  const roots = new Set(["pi-db-nodes", "pi-signed-fleet", "pi-signed-node-identities"]);
  qc.removeQueries({ predicate: query => roots.has(String(query.queryKey[0])) && (!owner || query.queryKey[1] !== owner) });
}

export function FleetDashboardContent({
  getToken,
  isLoaded,
  isSignedIn,
  ownerSubject,
}: {
  getToken: GetToken;
  isLoaded: boolean;
  isSignedIn: boolean;
  ownerSubject: string | null;
}) {
  const clerkAvailable = useContext(GridClerkContext);
  const qc = useQueryClient();
  const [showWizard,    setShowWizard]    = useState(false);
  const [nearbyContext, setNearbyContext] = useState<{ candidate: NearbyPi; scannedAt: string } | null>(null);
  const activeOwner = isLoaded && isSignedIn ? ownerSubject : null;

  const { data: dbData, isLoading: dbLoading, refetch: refetchDb } = useQuery({
    queryKey: ["pi-db-nodes", activeOwner], queryFn: () => fetchDbNodes(getToken), refetchInterval: 30_000,
    enabled: !!activeOwner,
  });
  const { data: signedFleet, isLoading: telemetryLoading, error: signedFleetError, refetch: refetchTelemetry } = useQuery({
    queryKey: ["pi-signed-fleet", activeOwner], queryFn: () => fetchSignedFleet(getToken), refetchInterval: 30_000,
    retry: false,
    enabled: !!activeOwner,
  });
  const {
    data: signedIdentities = [],
    error: signedIdentityQueryError,
    isLoading: signedIdentitiesLoading,
  } = useQuery({
    queryKey: ["pi-signed-node-identities", activeOwner],
    queryFn: () => fetchSignedNodeIdentities(getToken),
    retry: false,
    enabled: !!activeOwner,
  });
  const { data: pi1Trail } = useQuery<Pi1GovernanceTrail | null>({
    queryKey: ["pi1-governance-trail", activeOwner],
    queryFn: async () => {
      try {
        const headers = await authHeaders(getToken);
        const r = await fetch(`${API_BASE}/telemetry/pi1-governance-trail/mine`, { headers, credentials: "include" });
        if (!r.ok) return null;
        return (await r.json()) as Pi1GovernanceTrail;
      } catch {
        return null;
      }
    },
    refetchInterval: 30_000,
    retry: false,
    enabled: !!activeOwner,
  });

  useEffect(() => {
    clearOtherFleetDashboardOwners(qc, activeOwner);
    if (!activeOwner) {
      qc.removeQueries({ queryKey: ["governance-chain-mine"] });
      qc.removeQueries({ queryKey: ["hub-edge-presence"] });
    } else {
      void qc.invalidateQueries({ queryKey: ["pi-db-nodes"] });
      void qc.invalidateQueries({ queryKey: ["pi-signed-fleet"] });
      void qc.invalidateQueries({ queryKey: ["pi-signed-node-identities"] });
      void qc.invalidateQueries({ queryKey: ["governance-chain-mine"] });
    }
  }, [activeOwner, qc]);
  useEffect(() => { setShowWizard(false); setNearbyContext(null); }, [activeOwner]);

  const dbNodes = activeOwner ? dbData?.nodes ?? [] : [];

  function refresh() { void refetchTelemetry(); void refetchDb(); void qc.invalidateQueries({ queryKey: ["hub-edge-presence"] }); }

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Wizard overlay ── */}
      <AnimatePresence>
        {showWizard && activeOwner && (
            <AddPiWizard
              key={activeOwner}
              onClose={() => setShowWizard(false)}
              getToken={getToken}
              nearbyContext={nearbyContext}
              signedIdentities={signedIdentities}
              signedIdentitiesLoading={signedIdentitiesLoading}
              signedIdentityError={signedIdentityQueryError instanceof Error ? signedIdentityQueryError.message : null}
            />
        )}
      </AnimatePresence>

      {/* ── Hero ── */}
      <section className="border-b border-border/30 bg-gradient-to-b from-muted/20 to-background px-4 pb-10 pt-16">
        <div className="mx-auto max-w-4xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border/30 bg-muted/20 px-3 py-1.5">
            <Server className="h-3.5 w-3.5 text-primary" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">SovereignPi Fleet</span>
          </div>

          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="mb-2 text-3xl font-black tracking-tight sm:text-4xl">
                Pi Fleet <span className="text-primary">Status</span>
              </h1>
                <p className="max-w-lg text-base text-muted-foreground">
                  Verified receipts, enrolled keys, and manual records—clearly separated. No discovery scan, cable, or registry entry can stand in for signed presence.
                </p>
            </div>

            <div className="flex shrink-0 flex-col gap-2">
              <div className="flex gap-2">
                <button
                  data-testid="button-add-pi"
                  onClick={() => { setNearbyContext(null); setShowWizard(true); }}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  <Plus className="h-4 w-4" /> Add a Pi
                </button>
                <button data-testid="button-refresh-fleet" aria-label="Refresh signed fleet and manual registry" onClick={refresh} className="flex items-center gap-2 rounded-xl border border-border/30 px-3 py-2.5 text-xs text-muted-foreground hover:bg-muted/20 transition-colors">
                  <RefreshCw className={cn("h-3.5 w-3.5", (telemetryLoading || dbLoading) && "animate-spin")} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 py-10 flex flex-col gap-10">

        <Link href="/pi-fleet/defense-case" data-testid="link-defense-case" className="group flex items-center justify-between gap-4 rounded-2xl border border-cyan-400/30 bg-cyan-400/[0.045] px-5 py-5 text-foreground transition-colors hover:border-cyan-300/60 hover:bg-cyan-400/10 sm:px-7">
          <span><span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-primary">GP Grid / Verification</span><span className="mt-2 block text-lg font-semibold">Fleet verification and evidence</span><span className="mt-1 block text-xs text-muted-foreground">Recorded checks, source comparison and authorized telemetry · no automatic production qualification</span></span>
          <ArrowUpRight className="h-5 w-5 shrink-0 text-cyan-300 transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" />
        </Link>

        {LOCAL_HUB_MODE && activeOwner && <NearbyPisPanel key={activeOwner} ownerSubject={activeOwner} getToken={getToken}
          onBeginEnrollment={(candidate, scannedAt) => { setNearbyContext({ candidate, scannedAt }); setShowWizard(true); }} />}

        <HubEdgePresence getToken={getToken} enabled={isLoaded && !!isSignedIn} />

        <OfficeFleetTelemetry getToken={getToken} enabled={isLoaded && !!isSignedIn} />

        <GovernanceBaselinePanel getToken={getToken} ownerSubject={ownerSubject} enabled={isLoaded && !!isSignedIn} />

        <ObserverBindingPreflightPanel getToken={getToken} ownerSubject={ownerSubject} enabled={isLoaded && !!isSignedIn} />
        <ObserverBindingRequestsPanel getToken={getToken} ownerSubject={ownerSubject} enabled={isLoaded && !!isSignedIn} />
        <ZoConnectionPanel getToken={getToken} ownerSubject={ownerSubject} enabled={isLoaded && !!isSignedIn} />

        {clerkAvailable ? <VerigateOperationalEvidenceCard /> : (
          <section className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
            The hosted legacy evidence exchange is unavailable in this local view.
            {" "}<Link href="/receipts" className="text-cyan-300 underline">Open the local receipt ledger</Link>
            {" "}for this Hub&apos;s records under existing operator permissions.
          </section>
        )}
        <Pi1GovernancePanel
          fleet={signedFleet}
          identities={signedIdentities}
          loading={!isLoaded || telemetryLoading || signedIdentitiesLoading}
          error={signedFleetError instanceof Error ? signedFleetError : null}
          identityError={signedIdentityQueryError instanceof Error ? signedIdentityQueryError : null}
          trail={pi1Trail ?? null}
        />

        <SignedFleetView fleet={signedFleet} loading={telemetryLoading || !isLoaded} error={signedFleetError instanceof Error ? signedFleetError : null} onRetry={() => { void refetchTelemetry(); }} />

        <FleetCapabilityBoard getToken={getToken} enabled={isLoaded && isSignedIn} ownerSubject={ownerSubject} signedFleet={signedFleetError ? undefined : signedFleet} />

        <section>
          <div className="mb-3"><h2 className="text-base font-bold">Manual operational registry</h2><p className="mt-1 text-xs text-muted-foreground">Unverified records only. A registration receipt is not evidence of an enrolled signing key or a live Pi.</p></div>
          {dbLoading ? <div className="mb-4 h-20 animate-pulse rounded-xl bg-muted/20" /> : dbData ? (
            <div className="mb-4 space-y-2">
              {dbNodes.length ? dbNodes.map(node => <div key={node.nodeId} data-testid={`row-manual-registry-${node.nodeId}`} className="flex flex-wrap items-center gap-2 rounded-xl border border-border/25 bg-card/20 px-4 py-3"><Server className="h-4 w-4 text-muted-foreground" /><span className="break-all font-mono text-xs">{node.nodeId}</span><span className="ml-auto rounded-full border border-amber-500/30 px-2 py-0.5 font-mono text-[10px] text-amber-300">Manual · unverified</span></div>) : <p className="rounded-xl border border-dashed border-border/30 p-4 text-sm text-muted-foreground">No manual registry entries.</p>}
            </div>
          ) : <p role="alert" className="mb-4 rounded-xl border border-amber-500/30 p-4 text-sm text-amber-300">Manual registry unavailable. Its records are unknown.</p>}
          <ManualRegisterForm
            key={activeOwner ?? "no-owner"}
            onSuccess={refresh}
            getToken={getToken}
            signedIdentities={signedIdentities}
            signedIdentitiesLoading={signedIdentitiesLoading}
            signedIdentityError={signedIdentityQueryError instanceof Error ? signedIdentityQueryError.message : null}
          />
        </section>

        {/* Manual records are deliberately separate from the verified roster. */}

        {/* ── How it works ── */}
        <div>
          <h2 className="text-base font-bold mb-4">How it works</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                icon: Activity, color: "#10B981",
                title: "Heartbeat every 30 seconds",
                body: "After key enrollment, the Pi agent sends signed receipts periodically. Online requires a recent verified heartbeat, not a successful ping or a manual registry record.",
              },
              {
                icon: ShieldCheck, color: "#6366F1",
                title: "Every event gets a receipt",
                body: "Signed telemetry receipts can verify the enrolled key and event sequence. A manual registry entry or discovery scan is not signed device identity.",
              },
              {
                icon: Lock, color: "#F59E0B",
                title: "Works fully air-gapped",
                body: "Use an API reachable from the Pi to enroll and send receipts. Private Hub links need the same enrollment and verification service; an offline or disconnected Pi cannot appear online here.",
              },
            ].map(({ icon: Icon, color, title, body }) => (
              <div key={title} className="flex flex-col gap-3 rounded-xl border border-border/30 bg-muted/10 p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border" style={{ borderColor: color + "40", backgroundColor: color + "12" }}>
                  <Icon className="h-4 w-4" style={{ color }} />
                </div>
                <div className="font-semibold text-sm">{title}</div>
                <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ── Nav links ── */}
        <div className="flex flex-wrap gap-3">
          {[
            { label: "ZeroClaw Compliance Hub",    href: "/zeroclaw-compliance",       icon: ShieldCheck },
            { label: "SovereignPi Hardware",       href: "/sovereignpi-series",        icon: Server },
            { label: "Personal Hub Networking →",  href: "/personal-hub-networking",   icon: Network },
          ].map(({ label, href, icon: Icon }) => (
            <Link key={href} href={href}
              className="flex items-center gap-2 rounded-xl border border-border/30 px-4 py-2.5 text-sm text-muted-foreground hover:bg-muted/20 hover:text-foreground transition-all">
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
        </div>

      </div>
    </div>
  );
}

function ClerkPiFleetDashboard() {
  const { getToken, isLoaded, isSignedIn, userId } = useAuth();
  return <FleetDashboardContent getToken={getToken} isLoaded={isLoaded} isSignedIn={!!isSignedIn} ownerSubject={isSignedIn && isLoaded ? userId : null} />;
}

export function hasLocalPlatformAdminCapability(user: unknown): boolean {
  if (!user || typeof user !== "object") return false;
  const role = (user as { role?: unknown }).role;
  return role === "admin" || role === "superAdmin";
}

function LocalPiFleetDashboard() {
  const [session, setSession] = useState<"checking" | "admin" | "unauthenticated" | "forbidden">("checking");
  const [localOwnerSubject, setLocalOwnerSubject] = useState<string | null>(null);
  const getToken = useCallback(async () => localStorage.getItem("platform_token"), []);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("platform_token");
    if (!token) {
      setSession("unauthenticated");
      return () => { active = false; };
    }
    fetch(`${API_BASE}platform/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async response => response.ok ? response.json() : null)
      .then(body => {
        if (!active) return;
        if (!body?.user || typeof body.user !== "object") setSession("unauthenticated");
        else {
          const id = body.user.id ?? body.user.userId;
          setLocalOwnerSubject((typeof id === "string" || typeof id === "number") && String(id).trim() ? `local:${id}` : null);
          setSession(hasLocalPlatformAdminCapability(body.user) ? "admin" : "forbidden");
        }
      })
      .catch(() => { if (active) setSession("unauthenticated"); });
    return () => { active = false; };
  }, []);

  if (session === "checking") {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-muted-foreground">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm">Verifying local Hub administrator access…</p>
      </div>
    );
  }
  if (session !== "admin") {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
        <Lock className="h-8 w-8 text-amber-400" />
        <h1 className="text-xl font-bold">
          {session === "forbidden" ? "Hub administrator role required" : "Local Hub sign-in required"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {session === "forbidden"
            ? "Your verified local session does not have the administrator capability required for Pi Fleet. Contact a Hub administrator or switch to an administrator account."
            : "A valid local Hub session with the administrator role is required. Sign in to continue."}
        </p>
        {session === "forbidden"
          ? <Link href="/user-management" className="rounded-xl border border-border px-5 py-3 text-sm font-bold">Manage local account</Link>
          : <Link href="/platform-login" className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground">Sign in to the local Hub</Link>}
      </div>
    );
  }
  return <FleetDashboardContent getToken={getToken} isLoaded isSignedIn ownerSubject={localOwnerSubject} />;
}

export default function PiFleetDashboard() {
  const clerkAvailable = useContext(GridClerkContext);
  return (
    <>
      {clerkAvailable ? <ClerkPiFleetDashboard /> : <LocalPiFleetDashboard />}
      <PiOperationsBridge current="pi-fleet" />
    </>
  );
}
