/**
 * FAM-LCH — Local Channel Hub
 * GP-#2290–#2299 · GP-NP-138 · "Sovereign Local IPC Integrity Channel"
 *
 * The most established communication channel on any local machine: HTTP + curl.
 * No SDK. No authentication. No setup. Just curl localhost and your message
 * is CRTA-sealed and broadcast to every subscriber in real time.
 */
import { useState, useEffect, useRef, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

// ─── types ────────────────────────────────────────────────────────────────────
interface LchMessage {
  id: number;
  channel: string;
  sender: string;
  sender_process?: string;
  message: string;
  priority: string;
  crtaTag?: string;
  crta_tag?: string;
  sentAt?: string;
  sent_at?: string;
  subscribers?: number;
}

interface Status {
  status: string;
  sseSubscribers: number;
  totalMessages: number;
  lastHour: number;
  lastMinute: number;
  prevCrtaTag: string;
  channels: string[];
}

interface Subscriber {
  process_name: string;
  callback_url: string | null;
  channels: string[];
  registered_at: string;
  last_seen_at: string;
}

// ─── helpers ─────────────────────────────────────────────────────────────────
function shortTag(tag?: string) {
  if (!tag) return "—";
  return tag.slice(0, 12) + "…";
}

function channelColor(ch: string) {
  const map: Record<string, string> = {
    ops:    "bg-emerald-500/10 border-emerald-500/25 text-emerald-400",
    alert:  "bg-red-500/10 border-red-500/25 text-red-400",
    status: "bg-blue-500/10 border-blue-500/25 text-blue-400",
  };
  return map[ch] ?? "bg-violet-500/10 border-violet-500/25 text-violet-400";
}

function priorityDot(p: string) {
  if (p === "high" || p === "critical") return "bg-red-400 animate-pulse";
  if (p === "low") return "bg-slate-600";
  return "bg-emerald-400";
}

function timeAgo(iso?: string) {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 5_000)  return "just now";
  if (diff < 60_000) return `${Math.floor(diff / 1_000)}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// ─── CopyBlock ────────────────────────────────────────────────────────────────
function CopyBlock({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); });
  }
  return (
    <div className="rounded-xl border border-[#2a2a3a] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 bg-[#0a0d10] border-b border-[#2a2a3a]">
        <span className="text-[9px] font-mono text-slate-600 tracking-widest uppercase">{label}</span>
        <button
          onClick={copy}
          className={`text-[9px] font-mono font-bold tracking-wider transition-colors ${
            copied ? "text-emerald-400" : "text-slate-600 hover:text-slate-400"
          }`}
        >
          {copied ? "✓ Copied" : "Copy"}
        </button>
      </div>
      <pre className="px-4 py-3 text-[11px] font-mono text-slate-400 bg-[#060809] overflow-x-auto whitespace-pre leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────
export default function LocalChannelHub() {
  const [tab, setTab]                 = useState<"feed" | "commands" | "history" | "subscribers">("feed");
  const [status, setStatus]           = useState<Status | null>(null);
  const [feed, setFeed]               = useState<LchMessage[]>([]);
  const [history, setHistory]         = useState<LchMessage[]>([]);
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [filterCh, setFilterCh]       = useState("all");
  const [connected, setConnected]     = useState(false);
  const [testMsg, setTestMsg]         = useState("");
  const [testCh, setTestCh]           = useState("ops");
  const [sending, setSending]         = useState(false);
  const feedBottom = useRef<HTMLDivElement>(null);
  const esRef      = useRef<EventSource | null>(null);
  const base       = getApiBase();

  // Derive the base URL (strip trailing slash) for the curl examples
  const apiRoot = base.endsWith("/") ? base.slice(0, -1) : base;
  const localPort = typeof window !== "undefined"
    ? (window.location.port || (window.location.protocol === "https:" ? "443" : "80"))
    : "8080";

  const loadStatus = useCallback(async () => {
    try {
      const r = await fetch(`${base}lch/status`);
      if (r.ok) setStatus(await r.json());
    } catch { /* not yet */ }
  }, [base]);

  const loadHistory = useCallback(async () => {
    try {
      const url = filterCh === "all" ? `${base}lch/messages` : `${base}lch/messages?channel=${filterCh}`;
      const r = await fetch(url);
      if (r.ok) { const d = await r.json(); setHistory(d.messages ?? []); }
    } catch { /* skip */ }
  }, [base, filterCh]);

  const loadSubscribers = useCallback(async () => {
    try {
      const r = await fetch(`${base}lch/subscribers`);
      if (r.ok) { const d = await r.json(); setSubscribers(d.subscribers ?? []); }
    } catch { /* skip */ }
  }, [base]);

  // Initial load
  useEffect(() => { loadStatus(); loadHistory(); loadSubscribers(); }, [loadStatus, loadHistory, loadSubscribers]);
  useEffect(() => { loadHistory(); }, [filterCh, loadHistory]);

  // LCHB: SSE live feed
  useEffect(() => {
    const url = filterCh === "all" ? `${base}lch/feed` : `${base}lch/feed?channel=${filterCh}`;
    const es = new EventSource(url);
    esRef.current = es;

    es.addEventListener("connected", () => {
      setConnected(true);
      loadStatus();
    });
    es.addEventListener("message", (e: MessageEvent) => {
      try {
        const msg = JSON.parse(e.data) as LchMessage;
        setFeed(prev => [...prev.slice(-99), msg]);
        loadStatus();
      } catch { /* skip */ }
    });
    es.addEventListener("subscriber", () => { loadSubscribers(); });
    es.onerror = () => { setConnected(false); };

    return () => { es.close(); setConnected(false); };
  }, [base, filterCh, loadStatus, loadSubscribers]);

  // Auto-scroll feed
  useEffect(() => {
    feedBottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [feed]);

  // Reload history when switching to that tab
  useEffect(() => {
    if (tab === "history") loadHistory();
    if (tab === "subscribers") loadSubscribers();
  }, [tab, loadHistory, loadSubscribers]);

  async function sendTest() {
    if (!testMsg.trim() || sending) return;
    setSending(true);
    try {
      await fetch(`${base}lch/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Local-Process": "guardian-qs-ui" },
        body: JSON.stringify({ message: testMsg.trim(), channel: testCh, sender: "guardian-qs-ui" }),
      });
      setTestMsg("");
    } catch { /* ignore */ }
    finally { setSending(false); }
  }

  // LCHC: pre-built curl commands
  const curlSend = (ch: string, msg: string, sender = "my-process") =>
    `curl -s -X POST ${apiRoot}/api/lch/send \\
  -H "Content-Type: application/json" \\
  -H "X-Local-Process: ${sender}" \\
  -d '{"message":"${msg}","channel":"${ch}","sender":"${sender}"}'`;

  const curlFeed = (ch = "all") =>
    `curl -sN "${apiRoot}/api/lch/feed${ch !== "all" ? `?channel=${ch}` : ""}"`;

  const curlStatus = () => `curl -s ${apiRoot}/api/lch/status | jq .`;

  const curlSubscribe = (name = "my-service") =>
    `curl -s -X POST ${apiRoot}/api/lch/subscribe \\
  -H "Content-Type: application/json" \\
  -d '{"processName":"${name}","channels":["ops","alert"]}'`;

  const CHANNELS = ["all", "ops", "alert", "status"];

  return (
    <div className="command-readable min-h-screen bg-[#080b0d] text-slate-200 flex flex-col">
      <SiteMeta title="Local Channel Hub — Guardian Posse" description="Manage local communication channels and agent connectivity." />

      {/* ── Top bar ──────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-[#1a1a24]">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <h1 className="text-sm font-mono font-bold text-slate-100">Local Channel Hub</h1>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border bg-emerald-500/10 border-emerald-500/20 text-emerald-500/70">
              FAM-LCH · GP-#2290–#2299
            </span>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border bg-amber-500/10 border-amber-500/15 text-amber-500/60">
              GP-NP-138 · PATENT PENDING
            </span>
          </div>
          <p className="text-[10px] text-slate-600 font-mono">curl localhost · SSE live feed · CRTA-sealed · no auth required</p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          {/* Connection pill */}
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-mono font-bold ${
            connected
              ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400"
              : "bg-slate-800 border-slate-700 text-slate-600"
          }`}>
            <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
            {connected ? "LIVE" : "connecting…"}
          </div>
        </div>
      </div>

      {/* ── Stats bar ────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-px bg-[#1a1a24] border-b border-[#1a1a24]">
        {[
          { label: "SSE Subscribers", value: status?.sseSubscribers ?? 0, color: "text-emerald-400" },
          { label: "Total Messages",  value: status?.totalMessages ?? 0,  color: "text-slate-200" },
          { label: "Last Hour",       value: status?.lastHour ?? 0,       color: "text-blue-400" },
          { label: "Last Minute",     value: status?.lastMinute ?? 0,     color: "text-amber-400" },
          { label: "Processes",       value: subscribers.length,          color: "text-violet-400" },
        ].map(s => (
          <div key={s.label} className="bg-[#080b0d] px-4 py-3">
            <div className={`text-xl font-mono font-bold ${s.color}`}>{s.value}</div>
            <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Channel filter + quick-send ───────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2 px-5 py-2.5 border-b border-[#1a1a24]">
        <div className="flex gap-1">
          {CHANNELS.map(ch => (
            <button
              key={ch}
              onClick={() => setFilterCh(ch)}
              className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-bold tracking-wider transition-colors ${
                filterCh === ch
                  ? channelColor(ch === "all" ? "ops" : ch).replace("10", "20")
                  : "text-slate-600 hover:text-slate-400"
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
        <div className="flex-1 flex gap-2 items-center min-w-0 ml-2">
          <select
            value={testCh}
            onChange={e => setTestCh(e.target.value)}
            className="bg-[#0a0d10] border border-[#2a2a3a] rounded-lg px-2 py-1.5 text-[10px] font-mono text-slate-400 focus:outline-none"
          >
            {["ops", "alert", "status"].map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <input
            value={testMsg}
            onChange={e => setTestMsg(e.target.value)}
            onKeyDown={e => e.key === "Enter" && sendTest()}
            placeholder="Quick send — or use curl below"
            className="flex-1 bg-[#0a0d10] border border-[#2a2a3a] rounded-lg px-3 py-1.5 text-xs font-mono text-slate-300 placeholder-slate-700 focus:outline-none focus:border-emerald-500/40 transition-colors"
          />
          <button
            onClick={sendTest}
            disabled={sending || !testMsg.trim()}
            className={`px-3 py-1.5 rounded-lg border text-[10px] font-mono font-bold tracking-wider transition-all ${
              sending || !testMsg.trim()
                ? "bg-emerald-500/5 border-emerald-500/10 text-emerald-500/30 cursor-not-allowed"
                : "bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
            }`}
          >
            {sending ? "…" : "Send"}
          </button>
        </div>
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────────────── */}
      <div className="flex gap-0 border-b border-[#1a1a24] px-5">
        {([
          ["feed",        `Live Feed (${feed.length})`],
          ["commands",    "Curl Commands"],
          ["history",     `History (${history.length})`],
          ["subscribers", `Processes (${subscribers.length})`],
        ] as const).map(([t, label]) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-[10px] font-mono font-bold tracking-widest uppercase border-b-2 -mb-px transition-colors ${
              tab === t ? "border-emerald-500 text-emerald-400" : "border-transparent text-slate-600 hover:text-slate-400"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ── Tab content ──────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto p-5">

        {/* LIVE FEED */}
        {tab === "feed" && (
          <div className="space-y-1.5">
            {feed.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16">
                <div className="text-3xl mb-4 opacity-20">📡</div>
                <div className="text-sm font-mono text-slate-500 mb-2">Listening for messages…</div>
                <div className="text-xs text-slate-600 max-w-xs text-center leading-relaxed">
                  Send a message using the quick-send bar above, or run a curl command from your terminal.
                  Every message appears here in real time.
                </div>
              </div>
            ) : (
              [...feed].map((msg, i) => {
                const tag = msg.crtaTag ?? msg.crta_tag;
                const ts  = msg.sentAt ?? msg.sent_at;
                const sender = msg.sender ?? msg.sender_process;
                return (
                  <div key={`${msg.id}-${i}`} className={`flex items-start gap-3 bg-[#0f1316] border rounded-xl px-4 py-3 transition-colors ${
                    msg.priority === "critical" || msg.priority === "high"
                      ? "border-red-500/25"
                      : "border-[#2a2a3a]"
                  }`}>
                    <div className={`mt-1.5 h-2 w-2 rounded-full flex-shrink-0 ${priorityDot(msg.priority)}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${channelColor(msg.channel)}`}>
                          {msg.channel}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">{sender}</span>
                        <span className="text-[9px] text-slate-700">·</span>
                        <span className="text-[9px] font-mono text-slate-700">{timeAgo(ts)}</span>
                        {msg.subscribers !== undefined && (
                          <>
                            <span className="text-[9px] text-slate-800">·</span>
                            <span className="text-[9px] font-mono text-slate-700">{msg.subscribers} rcvd</span>
                          </>
                        )}
                      </div>
                      <div className="text-sm text-slate-300 leading-snug">{msg.message}</div>
                      {tag && (
                        <div className="mt-1">
                          <span title={tag} className="inline-flex items-center gap-1 text-[9px] font-mono px-1.5 py-0.5 rounded border bg-emerald-500/8 border-emerald-500/15 text-emerald-500/50 cursor-help">
                            <span className="h-1 w-1 rounded-full bg-emerald-500/60" />
                            CRTA {shortTag(tag)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={feedBottom} />
          </div>
        )}

        {/* CURL COMMANDS — LCHC */}
        {tab === "commands" && (
          <div className="max-w-3xl space-y-5">
            <div className="bg-[#0f1316] border border-emerald-500/15 rounded-xl p-4 mb-2">
              <div className="text-[9px] font-mono tracking-widest uppercase text-emerald-500/60 mb-1">LCHC · Established Interface</div>
              <p className="text-xs text-slate-500 leading-relaxed">
                These commands work from <strong className="text-slate-400">any terminal on your machine</strong> — bash, zsh, PowerShell, Python, Node, Go — no SDK, no auth token, no setup.
                Every message is CRTA-sealed the moment it arrives at the channel.
              </p>
            </div>

            <div>
              <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-2">Send a message</div>
              <div className="space-y-2">
                <CopyBlock label="send to ops channel" code={curlSend("ops", "Pi fleet is ready", "my-process")} />
                <CopyBlock label="send a high-priority alert" code={`curl -s -X POST ${apiRoot}/api/lch/send \\
  -H "Content-Type: application/json" \\
  -d '{"message":"Rogue device detected on subnet","channel":"alert","priority":"high","sender":"lna-scanner"}'`} />
                <CopyBlock label="send from a Python script" code={`import requests
requests.post("${apiRoot}/api/lch/send", json={
    "message": "Job complete — 1247 records processed",
    "channel": "status",
    "sender":  "data-pipeline"
})`} />
              </div>
            </div>

            <div>
              <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-2">Subscribe to a live feed (SSE)</div>
              <div className="space-y-2">
                <CopyBlock label="stream all channels" code={curlFeed("all")} />
                <CopyBlock label="stream ops channel only" code={curlFeed("ops")} />
                <CopyBlock label="stream alerts only" code={curlFeed("alert")} />
                <CopyBlock label="parse with jq (pretty-print)" code={`${curlFeed("all")} | grep "^data:" | sed 's/^data://' | jq .`} />
              </div>
            </div>

            <div>
              <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-2">Register a process + check status</div>
              <div className="space-y-2">
                <CopyBlock label="register your process as a named subscriber" code={curlSubscribe("my-service")} />
                <CopyBlock label="check channel status" code={curlStatus()} />
              </div>
            </div>

            <div>
              <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-2">One-liners for scripts</div>
              <div className="space-y-2">
                <CopyBlock
                  label="send from a shell script (fire-and-forget)"
                  code={`# Add to any script — instant sovereign notification
LCH="${apiRoot}/api/lch/send"
notify() { curl -sf -X POST $LCH -H "Content-Type: application/json" \\
  -d "{\\"message\\":\\"$1\\",\\"channel\\":\\"$2\\",\\"sender\\":\\"$(hostname)\\"}" > /dev/null; }

notify "Deploy started" ops
# ... your script ...
notify "Deploy complete" status`}
                />
                <CopyBlock
                  label="background process watchdog"
                  code={`# Watch a process and alert if it dies
while true; do
  pgrep -x my-daemon > /dev/null || \\
    curl -sf -X POST ${apiRoot}/api/lch/send \\
      -H "Content-Type: application/json" \\
      -d '{"message":"my-daemon is NOT running","channel":"alert","priority":"critical","sender":"watchdog"}'
  sleep 30
done`}
                />
              </div>
            </div>

            <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-4">
              <div className="text-[9px] font-mono tracking-widest uppercase text-slate-700 mb-2">LCHE · Chain integrity</div>
              <div className="text-xs text-slate-600 leading-relaxed">
                Every message sent through this channel is chained to the previous via SHA-256 (CRTA). 
                The chain is continuous across all channels and senders — no message can be inserted 
                or deleted without breaking the sequence. The current chain head is:
              </div>
              <div className="mt-2 font-mono text-[10px] text-emerald-500/50 break-all">{status?.prevCrtaTag ?? "—"}</div>
            </div>
          </div>
        )}

        {/* HISTORY */}
        {tab === "history" && (
          <div className="space-y-1.5">
            {history.length === 0 ? (
              <div className="text-center py-12 text-xs font-mono text-slate-600">No messages yet — send one from your terminal.</div>
            ) : (
              history.map(msg => {
                const tag = msg.crta_tag ?? msg.crtaTag;
                const ts  = msg.sent_at ?? msg.sentAt;
                const sender = msg.sender_process ?? msg.sender;
                return (
                  <div key={msg.id} className="flex items-start gap-3 bg-[#0f1316] border border-[#2a2a3a] rounded-xl px-4 py-3">
                    <div className={`mt-1.5 h-2 w-2 rounded-full flex-shrink-0 ${priorityDot(msg.priority)}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-0.5">
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${channelColor(msg.channel)}`}>{msg.channel}</span>
                        <span className="text-[10px] font-mono text-slate-500">{sender}</span>
                        <span className="text-[9px] font-mono text-slate-700">{timeAgo(ts)}</span>
                      </div>
                      <div className="text-sm text-slate-400">{msg.message}</div>
                      {tag && <div className="mt-0.5 text-[9px] font-mono text-slate-700">CRTA {shortTag(tag)}</div>}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* SUBSCRIBERS */}
        {tab === "subscribers" && (
          <div className="space-y-3">
            {/* SSE connections */}
            <div className="bg-[#0f1316] border border-emerald-500/15 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs font-mono font-bold text-emerald-400">{status?.sseSubscribers ?? 0} active SSE connections</span>
              </div>
              <div className="text-[10px] text-slate-600 font-mono">
                These are live curl / EventSource connections receiving messages right now. They disconnect automatically when the terminal process exits.
              </div>
            </div>

            {/* Registered processes */}
            {subscribers.length === 0 ? (
              <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-6 text-center text-xs font-mono text-slate-600">
                No registered processes yet. Run the <span className="text-slate-400">subscribe</span> curl command to register your process.
              </div>
            ) : (
              subscribers.map(s => (
                <div key={s.process_name} className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl px-4 py-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-mono font-bold text-slate-200">{s.process_name}</span>
                    {s.callback_url && (
                      <span className="text-[9px] font-mono text-slate-600 truncate">{s.callback_url}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1 mb-1">
                    {(Array.isArray(s.channels) ? s.channels : ["all"]).map((ch: string) => (
                      <span key={ch} className={`text-[8px] font-mono px-1.5 py-0.5 rounded border ${channelColor(ch === "all" ? "ops" : ch)}`}>{ch}</span>
                    ))}
                  </div>
                  <div className="text-[9px] font-mono text-slate-700">Last seen {timeAgo(s.last_seen_at)}</div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* ── Invention footer ──────────────────────────────────────────────────── */}
      <div className="border-t border-[#1a1a24] px-5 py-3 flex-shrink-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-[8px] font-mono text-slate-800 tracking-widest">FAM-LCH · GP-#2290–#2299 · GP-NP-138</span>
          {[
            "LCHA HTTP Daemon", "LCHB SSE Feed", "LCHC curl Commands", "LCHD Process Registry",
            "LCHE CRTA Seal", "LCHF Channel Router", "LCHG Offline Buffer",
            "LCHH Audit Log", "LCHI SXC Bridge", "LCHQ Evidence Export",
          ].map(m => <span key={m} className="text-[8px] font-mono text-slate-800">{m}</span>)}
        </div>
      </div>
    </div>
  );
}
