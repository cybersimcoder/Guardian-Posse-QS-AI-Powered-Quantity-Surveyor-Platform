import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  ExternalLink,
  RefreshCw,
  Send,
  Server,
  Shield,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

// ── Types ─────────────────────────────────────────────────────────────────────

interface SiemEvent {
  timestamp: string | null;
  event_type: string;
  severity: string;
  severity_code: number;
  actor: string;
  source_ip: string | null;
  http_method: string | null;
  request_path: string | null;
  status_code: number | null;
  latency_ms: number | null;
  cmmc_domains: string[];
  cef_string: string;
  tags: string[];
}

interface EventsResponse {
  generatedAt: string;
  count: number;
  events: SiemEvent[];
}

interface Target {
  id: string;
  name: string;
  logo_hint: string;
  endpoint_template: string;
  auth_type: string;
  auth_header: string | null;
  docs_url: string | null;
  setup_steps: string[];
}

interface TargetsResponse {
  targets: Target[];
}

interface PreviewResponse {
  note: string;
  json_event: SiemEvent & { cef_string: string };
  cef_string: string;
  target_configs: Record<string, {
    endpoint: string;
    method: string;
    headers: Record<string, string>;
    body_format: string;
    notes: string;
  }>;
}

// ── Target badge colors ───────────────────────────────────────────────────────

const TARGET_COLORS: Record<string, string> = {
  datadog:    "border-orange-500/40 bg-orange-500/10 text-orange-300",
  sumo_logic: "border-blue-500/40   bg-blue-500/10   text-blue-300",
  elastic:    "border-yellow-500/40 bg-yellow-500/10 text-yellow-300",
  generic:    "border-zinc-500/40   bg-zinc-500/10   text-zinc-400",
};

const SEVERITY_COLORS: Record<string, string> = {
  INFO: "text-emerald-400",
  HIGH: "text-red-400",
  MEDIUM: "text-amber-400",
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function tsRelative(iso: string | null) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "Unknown time";
  const ms = Date.now() - new Date(iso).getTime();
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

function copyText(text: string, label: string, toast: ReturnType<typeof useToast>["toast"]) {
  navigator.clipboard.writeText(text).then(() =>
    toast({ title: `Copied ${label}`, description: "Paste into your SIEM configuration." })
  );
}

function authHeaders(): Record<string, string> {
  const headers = apiHeaders();
  if (!headers.Authorization) throw new Error("current_api_session_required");
  return headers;
}

// ── Event row ─────────────────────────────────────────────────────────────────

function EventRow({ ev, expanded, onToggle }: {
  ev: SiemEvent;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { toast } = useToast();
  return (
    <div className="border-b border-white/5 last:border-0">
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/5 transition-colors text-left"
      >
        <span className={`text-[10px] font-bold tabular-nums shrink-0 ${SEVERITY_COLORS[ev.severity] ?? "text-zinc-400"}`}>
          {ev.severity}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums shrink-0 w-16">
          {tsRelative(ev.timestamp)}
        </span>
        <span className="text-xs font-mono text-foreground/80 truncate flex-1">
          {ev.http_method ?? ""} {ev.request_path ?? ev.event_type}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {ev.cmmc_domains.map(d => (
            <Badge key={d} variant="outline" className="text-[9px] border-sky-500/30 bg-sky-500/10 text-sky-300 px-1.5 py-0">
              {d}
            </Badge>
          ))}
        </div>
        <span className="text-xs text-zinc-500 shrink-0 ml-1">
          {ev.status_code ?? "—"}
        </span>
        {expanded
          ? <ChevronDown className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
          : <ChevronRight className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
        }
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-3">
          {/* CEF string */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">CEF String</span>
              <button
                onClick={() => copyText(ev.cef_string, "CEF string", toast)}
                className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80"
              >
                <ClipboardCopy className="h-3 w-3" /> Copy
              </button>
            </div>
            <pre className="text-[10px] font-mono text-emerald-300/80 bg-emerald-500/5 border border-emerald-500/10 rounded p-2 overflow-x-auto whitespace-pre-wrap break-all">
              {ev.cef_string}
            </pre>
          </div>

          {/* JSON event */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">JSON Event</span>
              <button
                onClick={() => copyText(JSON.stringify(ev, null, 2), "JSON event", toast)}
                className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80"
              >
                <ClipboardCopy className="h-3 w-3" /> Copy
              </button>
            </div>
            <pre className="text-[10px] font-mono text-sky-300/80 bg-sky-500/5 border border-sky-500/10 rounded p-2 overflow-x-auto max-h-48 overflow-y-auto">
              {JSON.stringify(ev, null, 2)}
            </pre>
          </div>

          {/* Tags */}
          <div className="flex flex-wrap gap-1">
            {ev.tags.map(t => (
              <span key={t} className="text-[9px] font-mono text-zinc-500 bg-white/5 rounded px-1.5 py-0.5">{t}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Target card ───────────────────────────────────────────────────────────────

function TargetCard({ target, preview }: { target: Target; preview: PreviewResponse | undefined }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const cfg = preview?.target_configs[target.id === "sumo_logic" ? "sumo_logic" : target.id === "elastic" ? "elastic" : target.id === "generic" ? "generic_webhook" : target.id];
  const colorCls = TARGET_COLORS[target.id] ?? TARGET_COLORS.generic;

  return (
    <Card className="border-white/8 bg-card/50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Server className="h-4 w-4 text-muted-foreground" />
            {target.name}
          </CardTitle>
          <Badge variant="outline" className={`text-[10px] ${colorCls}`}>
            {target.auth_type.replace(/_/g, " ").toUpperCase()}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground font-mono mt-1 truncate">{target.endpoint_template}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Setup steps */}
        <div className="space-y-1.5">
          {target.setup_steps.map((step, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
              <span className="shrink-0 font-bold text-primary/60 w-4">{i + 1}.</span>
              <span>{step}</span>
            </div>
          ))}
        </div>

        {/* Config snippet */}
        {cfg && (
          <div>
            <button
              onClick={() => setOpen(o => !o)}
              className="flex items-center gap-1 text-[10px] font-semibold text-primary hover:text-primary/80 mb-1"
            >
              {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              Show request config
            </button>
            {open && (
              <div className="relative">
                <button
                  onClick={() => copyText(JSON.stringify({ endpoint: cfg.endpoint, headers: cfg.headers, body_note: cfg.body_format }, null, 2), "config", toast)}
                  className="absolute top-1.5 right-1.5 flex items-center gap-1 text-[10px] text-primary z-10"
                >
                  <ClipboardCopy className="h-3 w-3" /> Copy
                </button>
                <pre className="text-[10px] font-mono text-sky-300/70 bg-sky-500/5 border border-sky-500/10 rounded p-2 overflow-x-auto whitespace-pre-wrap break-all">
                  {JSON.stringify({ endpoint: cfg.endpoint, method: cfg.method, headers: cfg.headers, body_format: cfg.body_format }, null, 2)}
                </pre>
                <p className="mt-1.5 text-[10px] text-muted-foreground">{cfg.notes}</p>
              </div>
            )}
          </div>
        )}

        {/* Docs link */}
        {target.docs_url && (
          <a
            href={target.docs_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80"
          >
            <ExternalLink className="h-3 w-3" /> Official docs
          </a>
        )}
      </CardContent>
    </Card>
  );
}

// ── Push panel ────────────────────────────────────────────────────────────────

function PushPanel({ targets }: { targets: Target[] }) {
  const auth = useAuth();
  const ready = auth.isSignedIn && auth.apiSessionStatus === "ready";
  const { toast } = useToast();
  const [targetId, setTargetId] = useState("datadog");
  const [endpoint, setEndpoint]   = useState("");
  const [authHeader, setAuthHeader] = useState("");
  const [format, setFormat] = useState<"json_array" | "json_single" | "cef_syslog">("json_array");
  const [limit, setLimit]   = useState(10);

  const pushMutation = useMutation({
    mutationFn: async () => {
      if (!ready) throw new Error("current_api_session_required");
      const r = await fetch(`${getApiBase()}/api/siem/push`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        credentials: "omit",
        body: JSON.stringify({ endpoint, auth_header: authHeader || undefined, format,
          limit: format === "json_single" ? 1 : limit }),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json.error ?? "Push failed");
      return json;
    },
    onSuccess: (data) => {
      toast({
         title: data.success ? "HTTP request accepted — storage unverified" : "Delivery not confirmed",
        description: data.note,
        variant: data.success ? "default" : "destructive",
      });
    },
    onError: (err: Error) => {
      toast({ title: "Push error", description: err.message, variant: "destructive" });
    },
    onSettled: () => setAuthHeader(""),
  });

  const selected = targets.find(t => t.id === targetId);

  return (
    <div className="rounded-xl border border-white/8 bg-card/50 p-5 space-y-4">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Send className="h-4 w-4 text-primary" />
        Push Test Events
        <Badge variant="outline" className="text-[10px] border-red-500/30 bg-red-500/10 text-red-300 ml-1">ADMIN</Badge>
      </h3>

      <div className="grid sm:grid-cols-2 gap-3">
        {/* Target selector */}
        <div>
          <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground block mb-1.5">Target SIEM</label>
          <select
            value={targetId}
            onChange={e => setTargetId(e.target.value)}
            className="w-full bg-background border border-white/10 rounded px-3 py-2 text-sm text-foreground"
          >
            {targets.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>

        {/* Format */}
        <div>
          <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground block mb-1.5">Event Format</label>
          <select
            value={format}
            onChange={e => setFormat(e.target.value as typeof format)}
            className="w-full bg-background border border-white/10 rounded px-3 py-2 text-sm text-foreground"
          >
            <option value="json_array">JSON Array (Datadog, Sumo Logic)</option>
            <option value="json_single">JSON Single (Elastic)</option>
            <option value="cef_syslog">CEF Syslog (Generic SIEM)</option>
          </select>
        </div>
      </div>

      {/* Endpoint */}
      <div>
        <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground block mb-1.5">
          Webhook Endpoint URL
        </label>
        <input
          type="url"
          value={endpoint}
          onChange={e => setEndpoint(e.target.value)}
          placeholder={selected?.endpoint_template ?? "https://your-siem.example.com/intake"}
          className="w-full bg-background border border-white/10 rounded px-3 py-2 text-sm font-mono text-foreground placeholder:text-zinc-600"
        />
        <p className="text-[10px] text-zinc-500 mt-1">
          HTTPS only. An administrator must approve the exact receiver origin in
          {" "}<code>GP_SIEM_ALLOWED_ORIGINS</code>. A blocked export does not stop other services.
          Requests time out after 5 seconds, do not follow redirects and are not retried automatically.
        </p>
      </div>

      {/* Auth header */}
      <div>
        <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground block mb-1.5">
          Auth Header (optional)
        </label>
        <input
          type="password"
          autoComplete="off"
          value={authHeader}
          onChange={e => setAuthHeader(e.target.value)}
          placeholder={selected?.auth_header ?? "Authorization: Bearer <token>"}
          className="w-full bg-background border border-white/10 rounded px-3 py-2 text-sm font-mono text-foreground placeholder:text-zinc-600"
        />
        <p className="text-[10px] text-zinc-500 mt-1">Format: "Header-Name: value". Not stored, used only for this push.</p>
      </div>

      {/* Event count */}
      <div>
        <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground block mb-1.5">
          Events to send: {format === "json_single" ? 1 : limit}
        </label>
        <input
          type="range" min={1} max={100} value={limit} disabled={format === "json_single"}
          onChange={e => setLimit(Number(e.target.value))}
          className="w-full accent-primary"
        />
      </div>

      <Button
        onClick={() => pushMutation.mutate()}
        disabled={!ready || !endpoint || pushMutation.isPending}
        className="w-full sm:w-auto"
      >
        {pushMutation.isPending
          ? <><RefreshCw className="h-4 w-4 animate-spin mr-2" />Pushing…</>
          : <><Send className="h-4 w-4 mr-2" />Push {format === "json_single" ? 1 : limit} event{format !== "json_single" && limit > 1 ? "s" : ""}</>
        }
      </Button>

      {/* Last result */}
      {pushMutation.data && (
        <div className={`rounded-lg border p-3 text-xs ${
          pushMutation.data.success
            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
            : "border-red-500/30 bg-red-500/10 text-red-300"
        }`}>
          {pushMutation.data.success
            ? <CheckCircle2 className="h-3.5 w-3.5 inline mr-1" />
            : <AlertTriangle className="h-3.5 w-3.5 inline mr-1" />
          }
          {pushMutation.data.note}
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SiemBridge() {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const auth = useAuth();
  const ready = auth.isSignedIn && auth.apiSessionStatus === "ready";
  const owner = `${auth.authSource}:${auth.userId}:${auth.apiSessionEpoch ?? 0}`;

  const eventsQ = useQuery<EventsResponse>({
    queryKey: ["siem-events", owner],
    enabled: ready,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!ready) throw new Error("current_api_session_required");
      const r = await fetch(`${getApiBase()}/api/siem/events?limit=30`, {
        credentials: "omit", cache: "no-store", signal,
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("events_unavailable");
      return r.json();
    },
    refetchInterval: 30_000,
    staleTime: 25_000,
  });

  const targetsQ = useQuery<TargetsResponse>({
    queryKey: ["siem-targets", owner],
    enabled: ready,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!ready) throw new Error("current_api_session_required");
      const r = await fetch(`${getApiBase()}/api/siem/targets`, {
        credentials: "omit", cache: "no-store", signal,
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("targets_unavailable");
      return r.json();
    },
    staleTime: Infinity,
  });

  const previewQ = useQuery<PreviewResponse>({
    queryKey: ["siem-preview", owner],
    enabled: ready,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!ready) throw new Error("current_api_session_required");
      const r = await fetch(`${getApiBase()}/api/siem/preview`, {
        credentials: "omit", cache: "no-store", signal,
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("preview_unavailable");
      return r.json();
    },
    staleTime: 60_000,
  });

  const { toast } = useToast();

  return (
    <div className="min-h-screen bg-background text-foreground">
      {!ready && <p role="status" className="border-b border-amber-500/30 px-6 py-3 text-sm text-amber-200">Connect your verified API session before loading or sending SIEM receipts.</p>}
      {/* ── Hero ──────────────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden border-b border-white/8 bg-gradient-to-br from-violet-500/10 to-transparent px-6 py-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-violet-500/20 bg-violet-500/10 p-3">
                <Zap className="h-6 w-6 text-violet-400" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">SIEM Receipt Bridge</h1>
                <p className="text-sm text-muted-foreground">
                  Push governance receipts to Datadog · Sumo Logic · Elastic · any webhook SIEM
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-[10px] font-bold">
                <Activity className="h-3 w-3 mr-1" />
                {eventsQ.data?.count ?? "—"} events in stream
              </Badge>
              <Badge variant="outline" className="border-violet-500/30 bg-violet-500/10 text-violet-300 text-[10px] font-bold">
                <Shield className="h-3 w-3 mr-1" />
                CEF + JSON
              </Badge>
            </div>
          </div>

          {/* Architecture strip */}
          <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {[
              "PCM^RTOS Receipt",
              "→",
              "Audit Log Chain",
              "→",
              "SIEM Bridge Formatter",
              "→",
              "CEF / JSON Envelope",
              "→",
              "Your SIEM",
            ].map((s, i) => (
              <span key={i} className={s === "→" ? "text-violet-500/60" : "rounded border border-white/8 bg-white/5 px-2 py-0.5 font-mono"}>
                {s}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── Body ──────────────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-6 py-8 space-y-10">

        {/* ── Live event stream ──────────────────────────────────────────────── */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold tracking-widest text-muted-foreground uppercase">
              Live Receipt Stream — click any row to expand CEF / JSON
            </h2>
            <button
              disabled={!ready || eventsQ.isFetching}
              onClick={() => eventsQ.refetch()}
              className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80"
            >
              <RefreshCw className={`h-3 w-3 ${eventsQ.isFetching ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          <div className="rounded-xl border border-white/8 bg-card/50 overflow-hidden">
            {/* Column headers */}
            <div className="flex items-center gap-3 px-4 py-2 border-b border-white/5 text-[10px] font-bold tracking-widest text-zinc-500 uppercase">
              <span className="w-10">SEV</span>
              <span className="w-16">TIME</span>
              <span className="flex-1">PATH / EVENT</span>
              <span className="shrink-0">DOMAINS</span>
              <span className="w-10 text-right">CODE</span>
              <span className="w-4" />
            </div>

            {eventsQ.isLoading && (
              <div className="flex items-center justify-center py-12 text-muted-foreground gap-2 text-sm">
                <RefreshCw className="h-4 w-4 animate-spin" /> Loading event stream…
              </div>
            )}

            {eventsQ.isError && (
              <div className="p-6 text-red-400 text-sm flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                Audit stream unavailable. Global audit export requires administrator access.
                This is not an empty stream or proof of no threats; other services remain independent.
              </div>
            )}

            {eventsQ.data?.events.map((ev, i) => (
              <EventRow
                key={i}
                ev={ev}
                expanded={expandedIdx === i}
                onToggle={() => setExpandedIdx(expandedIdx === i ? null : i)}
              />
            ))}

            {eventsQ.data?.events.length === 0 && (
              <div className="p-6 text-muted-foreground text-sm text-center">
                No audit observations returned. This does not establish that no threats exist.
              </div>
            )}
          </div>

          <p className="mt-2 text-[10px] text-zinc-500">
            Auto-refreshes every 30 s. Severity describes the observed HTTP outcome, not attack seriousness.
            Threat severity and confidence remain UNKNOWN without additional evidence.
            This adapter does not verify mathematical results, signatures or the source audit chain.
            CEF string format: <code className="font-mono">CEF:0|Guardian Posse LLC|PCM^RTOS Governance Kernel|…</code>
          </p>
        </section>

        {/* ── Push panel ────────────────────────────────────────────────────── */}
        {targetsQ.data && (
          <section>
            <h2 className="text-sm font-semibold tracking-widest text-muted-foreground uppercase mb-4">
              Push to Your SIEM
            </h2>
            <PushPanel key={owner} targets={targetsQ.data.targets} />
          </section>
        )}

        {/* ── Target setup guides ───────────────────────────────────────────── */}
        {targetsQ.data && (
          <section>
            <h2 className="text-sm font-semibold tracking-widest text-muted-foreground uppercase mb-4">
              Supported Targets — Setup Guides
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {targetsQ.data.targets.map(t => (
                <TargetCard key={t.id} target={t} preview={previewQ.data} />
              ))}
            </div>
          </section>
        )}

        {/* ── Sample event preview ──────────────────────────────────────────── */}
        {previewQ.data && (
          <section>
            <h2 className="text-sm font-semibold tracking-widest text-muted-foreground uppercase mb-4">
              Sample Event Payload — Dry Run
            </h2>
            <div className="rounded-xl border border-white/8 bg-card/50 p-5 space-y-4">
              <p className="text-xs text-muted-foreground">{previewQ.data.note}</p>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">CEF String</span>
                  <button
                    onClick={() => copyText(previewQ.data!.cef_string, "CEF string", toast)}
                    className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80"
                  >
                    <ClipboardCopy className="h-3 w-3" /> Copy
                  </button>
                </div>
                <pre className="text-[10px] font-mono text-emerald-300/80 bg-emerald-500/5 border border-emerald-500/10 rounded p-3 overflow-x-auto whitespace-pre-wrap break-all">
                  {previewQ.data.cef_string}
                </pre>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">JSON Event</span>
                  <button
                    onClick={() => copyText(JSON.stringify(previewQ.data!.json_event, null, 2), "JSON event", toast)}
                    className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80"
                  >
                    <ClipboardCopy className="h-3 w-3" /> Copy
                  </button>
                </div>
                <pre className="text-[10px] font-mono text-sky-300/80 bg-sky-500/5 border border-sky-500/10 rounded p-3 overflow-x-auto max-h-64 overflow-y-auto">
                  {JSON.stringify(previewQ.data.json_event, null, 2)}
                </pre>
              </div>
            </div>
          </section>
        )}

        {/* ── Option C teaser ───────────────────────────────────────────────── */}
        <section>
          <div className="rounded-xl border border-sky-500/20 bg-gradient-to-br from-sky-500/5 to-transparent p-6">
            <div className="flex items-center gap-3 mb-3">
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-2 shrink-0">
                <Shield className="h-4 w-4 text-sky-400" />
              </div>
              <div>
                <p className="text-sm font-semibold">Next: Cross-Platform SDK</p>
                <p className="text-xs text-muted-foreground">Option C — One install across RTOS, Kubernetes, and WASM</p>
              </div>
              <Badge variant="outline" className="ml-auto border-sky-500/30 bg-sky-500/10 text-sky-300 text-[10px] shrink-0">
                ROADMAP
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Package the governance kernel as a single installable covering FreeRTOS/VxWorks/QNX (existing),
              Kubernetes admission webhook (containerized AI workloads), and browser/WASM (client-side inference).
              One receipt format, every platform where AI runs — receipts automatically flow into this SIEM bridge.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
