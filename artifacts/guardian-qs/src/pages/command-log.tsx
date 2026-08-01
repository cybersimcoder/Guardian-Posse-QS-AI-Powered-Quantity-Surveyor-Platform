import { useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { cn } from "@/lib/utils";
import {
  NotebookPen, Bot, CheckSquare, CalendarDays,
  Trash2, CalendarCheck, ChevronDown, ChevronUp, Copy, Check,
  Clock, Webhook, Info, RefreshCw, Lock,
  ArrowDownLeft, ListChecks, X, Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { isAdminEmail } from "@workspace/admin-emails";
import { useAiLoadingMessage } from "@/lib/aiConfig";

// ── Types ────────────────────────────────────────────────────────────────────

interface CommandLogEntry {
  id: number;
  projectId: number | null;
  authorEmail: string;
  direction: string;
  entryType: string;
  content: string;
  status: string;
  priority: string;
  scheduledFor: string | null;
  calendarEventId: number | null;
  agentResponse: string | null;
  agentRespondedAt: string | null;
  webhookSource: string | null;
  metadata: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

interface WebhookInfo {
  url: string;
  token: string;
  method: string;
  headers_required: Record<string, string>;
  payload_schema: Record<string, string>;
  example: Record<string, string>;
}

// ── Constants ────────────────────────────────────────────────────────────────

const ENTRY_TYPES = [
  { key: "note",        label: "Note",       icon: NotebookPen,  color: "text-orange-400",  bg: "bg-orange-500/10",  border: "border-orange-500/20" },
  { key: "task",        label: "Task",       icon: CheckSquare,  color: "text-amber-400",   bg: "bg-amber-500/10",   border: "border-amber-500/20" },
  { key: "agent-task",  label: "Ask KOJIE",  icon: Bot,          color: "text-blue-400",    bg: "bg-blue-500/10",    border: "border-blue-500/20" },
];

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  active:       { label: "Active",       color: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  draft:        { label: "Draft",        color: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20" },
  scheduled:    { label: "Scheduled",    color: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  completed:    { label: "Done",         color: "bg-teal-500/10 text-teal-400 border-teal-500/20" },
  acknowledged: { label: "Acknowledged", color: "bg-purple-500/10 text-purple-400 border-purple-500/20" },
};

const PRIORITY_CONFIG: Record<string, { color: string }> = {
  low:    { color: "text-zinc-500" },
  normal: { color: "text-zinc-400" },
  high:   { color: "text-amber-400" },
  urgent: { color: "text-red-400" },
};

const TABS = [
  { key: "all",       label: "All" },
  { key: "task",      label: "Tasks" },
  { key: "agent-task",label: "KOJIE" },
  { key: "scheduled", label: "Scheduled" },
  { key: "inbound",   label: "Incoming" },
];

function typeConfig(entryType: string, direction: string) {
  if (direction === "inbound") return { icon: ArrowDownLeft, color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/20", label: "Incoming" };
  return ENTRY_TYPES.find(t => t.key === entryType) ?? ENTRY_TYPES[0];
}

function fmt(dt: string) {
  const d = new Date(dt);
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
}

// ── Schedule Modal ───────────────────────────────────────────────────────────

function ScheduleModal({
  entry, onClose, onScheduled,
}: { entry: CommandLogEntry; onClose: () => void; onScheduled: () => void }) {
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [title, setTitle] = useState(entry.content.slice(0, 80));
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  async function schedule() {
    if (!date) return;
    setBusy(true);
    try {
      const r = await fetch(`${getApiBase()}/api/command-log/${entry.id}/schedule`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ date, title }),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      toast({ title: "Scheduled", description: `Added to calendar for ${date}` });
      onScheduled();
      onClose();
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-primary" /> Schedule to Calendar
          </h3>
          <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Calendar Title</label>
            <input
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/50"
              value={title}
              onChange={e => setTitle(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Date</label>
            <input
              type="date"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/50"
              value={date}
              onChange={e => setDate(e.target.value)}
            />
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed border-l-2 border-primary/30 pl-3">
            {entry.content.slice(0, 150)}{entry.content.length > 150 ? "…" : ""}
          </p>
        </div>
        <div className="flex gap-2 pt-1">
          <Button onClick={onClose} variant="outline" className="flex-1 text-xs h-9">Cancel</Button>
          <Button onClick={schedule} disabled={busy || !date} className="flex-1 text-xs h-9 bg-primary text-white">
            {busy ? <RefreshCw className="w-3 h-3 animate-spin" /> : <><CalendarDays className="w-3 h-3 mr-1.5" />Add to Calendar</>}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Webhook Info Panel ────────────────────────────────────────────────────────

function WebhookPanel({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  const { data: info } = useQuery<WebhookInfo>({
    queryKey: ["command-log-webhook-info"],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/command-log/webhook-info`, { headers: apiHeaders() });
      return r.json();
    },
  });

  function copy(val: string, key: string) {
    navigator.clipboard.writeText(val);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-2xl p-6 space-y-5 shadow-2xl my-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <Webhook className="w-4 h-4 text-purple-400" /> Inbound Webhook
          </h3>
          <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Use this endpoint to receive messages into the Command Log from any external system — future Zapier flows, n8n automations, or your own integrations. All messages are logged and secured with an HMAC token.
        </p>
        {info ? (
          <div className="space-y-4">
            <div className="bg-zinc-800 rounded-xl p-4 space-y-3">
              <div>
                <p className="text-xs font-mono text-muted-foreground mb-1">ENDPOINT</p>
                <div className="flex items-center gap-2">
                  <code className="text-xs text-purple-300 flex-1 break-all">{info.url}</code>
                  <button onClick={() => copy(info.url, "url")} className="text-zinc-500 hover:text-white shrink-0">
                    {copied === "url" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div>
                <p className="text-xs font-mono text-muted-foreground mb-1">AUTH TOKEN (X-Command-Token header)</p>
                <div className="flex items-center gap-2">
                  <code className="text-xs text-amber-300 flex-1 font-mono">{info.token}</code>
                  <button onClick={() => copy(info.token, "token")} className="text-zinc-500 hover:text-white shrink-0">
                    {copied === "token" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-mono text-muted-foreground mb-2">EXAMPLE REQUEST</p>
              <div className="bg-zinc-950 rounded-xl p-4 overflow-x-auto">
                <pre className="text-xs text-zinc-300 leading-relaxed">
{`POST ${info.url}
Content-Type: application/json
X-Command-Token: ${info.token}

${JSON.stringify(info.example, null, 2)}`}
                </pre>
              </div>
            </div>
            <div>
              <p className="text-xs font-mono text-muted-foreground mb-2">PAYLOAD FIELDS</p>
              <div className="space-y-1.5">
                {Object.entries(info.payload_schema).map(([k, v]) => (
                  <div key={k} className="flex items-start gap-3">
                    <code className="text-xs text-primary font-mono shrink-0 w-24">{k}</code>
                    <span className="text-xs text-muted-foreground">{v}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-start gap-2 bg-amber-500/5 border border-amber-500/20 rounded-lg p-3">
              <Lock className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
              <p className="text-xs text-amber-300 leading-relaxed">Keep your token secure. All inbound messages are logged with source, timestamp, and signature status. Token is derived from the platform secret — rotating the secret generates a new token.</p>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center py-8">
            <RefreshCw className="w-4 h-4 animate-spin text-primary" />
          </div>
        )}
      </div>
    </div>
  );
}

// ── Entry Card ───────────────────────────────────────────────────────────────

function EntryCard({
  entry, onRefresh,
}: { entry: CommandLogEntry; onRefresh: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [agentBusy, setAgentBusy] = useState(false);
  const { toast } = useToast();
  const { loadingMessage: aiLoadingMessage } = useAiLoadingMessage(`${getApiBase()}/api`, {
    fast: "Asking…",
    slow: "Asking… running on a local AI model, this can take up to 2 minutes.",
  });

  const tc = typeConfig(entry.entryType, entry.direction);
  const Icon = tc.icon;
  const statusCfg = STATUS_CONFIG[entry.status] ?? STATUS_CONFIG.active;
  const priorityCfg = PRIORITY_CONFIG[entry.priority ?? "normal"];

  async function askAgent() {
    setAgentBusy(true);
    try {
      const r = await fetch(`${getApiBase()}/api/command-log/${entry.id}/ask-agent`, {
        method: "POST",
        headers: apiHeaders(),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      toast({ title: "KOJIE responded", description: "Agent response logged below" });
      onRefresh();
    } catch (e: any) {
      toast({ title: "Agent error", description: e.message, variant: "destructive" });
    } finally {
      setAgentBusy(false);
    }
  }

  async function markStatus(status: string) {
    await fetch(`${getApiBase()}/api/command-log/${entry.id}`, {
      method: "PATCH",
      headers: apiHeaders(),
      body: JSON.stringify({ status }),
    });
    onRefresh();
  }

  async function del() {
    if (!confirm("Delete this entry?")) return;
    await fetch(`${getApiBase()}/api/command-log/${entry.id}`, {
      method: "DELETE",
      headers: apiHeaders(),
    });
    onRefresh();
  }

  const hasAgentResponse = !!entry.agentResponse;
  const isScheduled = !!entry.scheduledFor || !!entry.calendarEventId;

  return (
    <>
      {scheduleOpen && (
        <ScheduleModal
          entry={entry}
          onClose={() => setScheduleOpen(false)}
          onScheduled={onRefresh}
        />
      )}
      <div className={cn(
        "rounded-xl border transition-all duration-200",
        tc.bg, tc.border,
        entry.direction === "inbound" ? "border-purple-500/25" : "",
      )}>
        <div className="p-4">
          <div className="flex items-start gap-3">
            <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border", tc.bg, tc.border)}>
              <Icon className={cn("w-4 h-4", tc.color)} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1.5">
                <span className={cn("text-xs font-bold font-mono", tc.color)}>{tc.label}</span>
                <Badge className={cn("text-[10px] py-0 px-1.5 border", statusCfg.color)}>{statusCfg.label}</Badge>
                {entry.priority !== "normal" && (
                  <span className={cn("text-[10px] font-mono font-bold uppercase", priorityCfg.color)}>{entry.priority}</span>
                )}
                {isScheduled && (
                  <span className="text-[10px] text-blue-400 font-mono flex items-center gap-1">
                    <CalendarDays className="w-2.5 h-2.5" />
                    {entry.scheduledFor ? new Date(entry.scheduledFor).toLocaleDateString() : "On calendar"}
                  </span>
                )}
                {entry.direction === "inbound" && entry.webhookSource && (
                  <span className="text-[10px] text-purple-400 font-mono">via {entry.webhookSource}</span>
                )}
              </div>
              <p className={cn(
                "text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap break-words",
                !expanded && entry.content.length > 220 ? "line-clamp-3" : "",
              )}>
                {entry.content}
              </p>
              {entry.content.length > 220 && (
                <button
                  onClick={() => setExpanded(e => !e)}
                  className="text-xs text-primary/70 hover:text-primary mt-1 flex items-center gap-1"
                >
                  {expanded ? <><ChevronUp className="w-3 h-3" />Show less</> : <><ChevronDown className="w-3 h-3" />Show more</>}
                </button>
              )}

              {hasAgentResponse && (
                <div className="mt-3 bg-blue-500/5 border border-blue-500/20 rounded-lg p-3 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <Bot className="w-3 h-3 text-blue-400" />
                    <span className="text-[10px] font-mono text-blue-400 font-bold">KOJIE RESPONSE</span>
                    {entry.agentRespondedAt && (
                      <span className="text-[10px] text-muted-foreground">{fmt(entry.agentRespondedAt)}</span>
                    )}
                  </div>
                  <p className="text-xs text-blue-200/80 leading-relaxed whitespace-pre-wrap">{entry.agentResponse}</p>
                </div>
              )}

              <div className="flex items-center justify-between mt-3">
                <span className="text-[10px] text-muted-foreground font-mono flex items-center gap-1">
                  <Clock className="w-2.5 h-2.5" />{fmt(entry.createdAt)}
                </span>
                <div className="flex items-center gap-1.5">
                  {!isScheduled && entry.direction !== "inbound" && (
                    <button
                      onClick={() => setScheduleOpen(true)}
                      className="text-[10px] text-blue-400/70 hover:text-blue-300 flex items-center gap-1 transition-colors px-2 py-1 rounded-md hover:bg-blue-500/10"
                    >
                      <CalendarDays className="w-3 h-3" />→ Calendar
                    </button>
                  )}
                  {!hasAgentResponse && entry.direction !== "inbound" && (
                    <button
                      onClick={askAgent}
                      disabled={agentBusy}
                      title={agentBusy ? aiLoadingMessage : undefined}
                      className="text-[10px] text-blue-400/70 hover:text-blue-300 flex items-center gap-1 transition-colors px-2 py-1 rounded-md hover:bg-blue-500/10 disabled:opacity-50"
                    >
                      {agentBusy ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Bot className="w-3 h-3" />}
                      {agentBusy ? aiLoadingMessage : "→ Ask KOJIE"}
                    </button>
                  )}
                  {entry.status === "active" && (
                    <button
                      onClick={() => markStatus(entry.direction === "inbound" ? "acknowledged" : "completed")}
                      className="text-[10px] text-emerald-400/70 hover:text-emerald-300 flex items-center gap-1 transition-colors px-2 py-1 rounded-md hover:bg-emerald-500/10"
                    >
                      <Check className="w-3 h-3" />
                      {entry.direction === "inbound" ? "Acknowledge" : "Done"}
                    </button>
                  )}
                  <button
                    onClick={del}
                    className="text-[10px] text-red-400/40 hover:text-red-400 transition-colors p-1 rounded-md hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────

export default function CommandLog() {
  const [tab, setTab] = useState("all");
  const [entryType, setEntryType] = useState("note");
  const [content, setContent] = useState("");
  const [priority, setPriority] = useState("normal");
  const [submitting, setSubmitting] = useState(false);
  const [webhookOpen, setWebhookOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { userEmail } = useAuth();
  const isAdminUser = isAdminEmail(userEmail);
  const { toast } = useToast();

  const { data: entries = [], refetch, isLoading } = useQuery<CommandLogEntry[]>({
    queryKey: ["command-log", tab],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: "150" });
      if (tab === "inbound")   params.set("direction", "inbound");
      else if (tab === "scheduled") params.set("status", "scheduled");
      else if (tab !== "all") params.set("type", tab);
      const r = await fetch(`${getApiBase()}/api/command-log?${params}`, { headers: apiHeaders() });
      if (!r.ok) throw new Error(`command-log fetch failed: ${r.status}`);
      return r.json();
    },
    refetchInterval: 15_000,
  });

  async function submit(mode: "save" | "agent") {
    if (!content.trim()) return;
    setSubmitting(true);
    try {
      const type = mode === "agent" ? "agent-task" : entryType;
      const r = await fetch(`${getApiBase()}/api/command-log`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          content:     content.trim(),
          entryType:   type,
          priority,
          authorEmail: userEmail || "user",
        }),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      const entry = await r.json();

      if (mode === "agent") {
        toast({ title: "Sent to KOJIE", description: "Agent is processing…" });
        await fetch(`${getApiBase()}/api/command-log/${entry.id}/ask-agent`, {
          method: "POST",
          headers: apiHeaders(),
        });
        toast({ title: "KOJIE responded", description: "Response logged below" });
      } else {
        toast({ title: "Logged", description: "Entry saved to Command Log" });
      }

      setContent("");
      refetch();
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  }

  const inboundCount = entries.filter(e => e.direction === "inbound" && e.status === "active").length;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {webhookOpen && <WebhookPanel onClose={() => setWebhookOpen(false)} />}

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
            <NotebookPen className="w-6 h-6 text-primary" />
            Command Log
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Secure notepad · calendar bridge · KOJIE agent tasking · inbound comms
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => refetch()}
            className="p-2 rounded-lg text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          {isAdminUser && (
            <button
              onClick={() => setWebhookOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-purple-500/30 bg-purple-500/5 text-xs text-purple-400 hover:bg-purple-500/10 transition-colors font-mono"
            >
              <Webhook className="w-3.5 h-3.5" />Webhook
            </button>
          )}
        </div>
      </div>

      {/* Compose Panel */}
      <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground">Type</span>
          <div className="flex gap-1.5">
            {ENTRY_TYPES.map(t => (
              <button
                key={t.key}
                onClick={() => setEntryType(t.key)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border",
                  entryType === t.key
                    ? cn(t.bg, t.color, t.border)
                    : "bg-transparent border-zinc-700 text-zinc-500 hover:border-zinc-600 hover:text-zinc-300",
                )}
              >
                <t.icon className="w-3 h-3" />
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex-1" />
          <select
            value={priority}
            onChange={e => setPriority(e.target.value)}
            className="bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-400 focus:outline-none focus:border-primary/50"
          >
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </div>

        <Textarea
          ref={textareaRef}
          value={content}
          onChange={e => setContent(e.target.value)}
          placeholder={
            entryType === "agent-task"
              ? "Type your question or task for KOJIE — e.g. 'What DCGL should I use for C-14 in a Class 2 survey unit with background of 2.4 dpm/100 cm²?'"
              : entryType === "task"
              ? "Describe the task — e.g. 'Review Zone 4 WRS results before Monday NRC call' — then schedule it to the calendar"
              : "Log a note, observation, decision, or communication…"
          }
          className="min-h-[110px] bg-zinc-800/50 border-zinc-700 text-sm resize-none focus:border-primary/40 focus:ring-0 rounded-xl text-foreground placeholder:text-zinc-600"
          onKeyDown={e => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit("save");
          }}
        />

        <div className="flex items-center justify-between gap-3">
          <p className="text-[10px] text-muted-foreground font-mono">Ctrl+Enter to save</p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!content.trim() || submitting}
              onClick={() => submit("save")}
              className="text-xs h-9 gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              {entryType === "task" ? "Log Task" : "Save Note"}
            </Button>
            <Button
              size="sm"
              disabled={!content.trim() || submitting}
              onClick={() => submit("agent")}
              className="text-xs h-9 gap-1.5 bg-blue-600 hover:bg-blue-500 text-white border-0"
            >
              {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
              {submitting ? "Working…" : "Ask KOJIE"}
            </Button>
          </div>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Total Entries", value: entries.length, color: "text-primary", icon: ListChecks },
          { label: "Active Tasks", value: entries.filter(e => e.entryType === "task" && e.status === "active").length, color: "text-amber-400", icon: CheckSquare },
          { label: "Scheduled", value: entries.filter(e => e.status === "scheduled").length, color: "text-blue-400", icon: CalendarDays },
          { label: "Incoming", value: inboundCount, color: "text-purple-400", icon: ArrowDownLeft },
        ].map(s => (
          <div key={s.label} className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-3 text-center">
            <s.icon className={cn("w-4 h-4 mx-auto mb-1", s.color)} />
            <p className={cn("text-xl font-display font-black leading-none", s.color)}>{s.value}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5 font-mono">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 flex-wrap">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-medium transition-all border",
              tab === t.key
                ? "bg-primary/10 text-primary border-primary/30"
                : "bg-transparent border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300",
            )}
          >
            {t.label}
            {t.key === "inbound" && inboundCount > 0 && (
              <span className="ml-1.5 bg-purple-500 text-white text-[9px] font-bold rounded-full px-1.5 py-0.5">
                {inboundCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Feed */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <RefreshCw className="w-5 h-5 animate-spin text-primary" />
        </div>
      ) : entries.length === 0 ? (
        <div className="text-center py-16 space-y-3">
          <NotebookPen className="w-10 h-10 text-zinc-700 mx-auto" />
          <p className="text-sm text-muted-foreground">
            {tab === "all"
              ? "Your Command Log is empty — write your first note above."
              : `No ${tab} entries yet.`}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map(entry => (
            <EntryCard key={entry.id} entry={entry} onRefresh={refetch} />
          ))}
        </div>
      )}

      {/* Info footer */}
      <div className="flex items-start gap-2 bg-zinc-900/30 border border-zinc-800/60 rounded-xl p-4">
        <Info className="w-3.5 h-3.5 text-muted-foreground mt-0.5 shrink-0" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          All entries are encrypted in transit and stored in the Guardian Posse secure database. Admin users can access the inbound webhook endpoint to receive automated messages from external systems. No third-party integrations required — everything stays on your platform.
        </p>
      </div>
    </div>
  );
}
