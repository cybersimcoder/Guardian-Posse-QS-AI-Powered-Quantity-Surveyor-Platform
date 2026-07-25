import { useState, useEffect, useRef, useCallback } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

interface ModelInfo { model: string; contextWindow: number; isLocal: boolean; }
interface Message { role: "user" | "assistant"; content: string; }

function countTokens(messages: Message[]): number {
  const total = messages.reduce((acc, m) => acc + m.content.length + 12, 0);
  return Math.ceil(total / 3.8);
}

function MeterBar({ used, total }: { used: number; total: number }) {
  const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
  const color = pct < 60 ? "bg-green-500" : pct < 85 ? "bg-yellow-500" : "bg-red-500";
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Context used</span>
        <span className={`font-mono font-bold ${pct >= 85 ? "text-red-400" : pct >= 60 ? "text-yellow-400" : "text-green-400"}`}>
          {used.toLocaleString()} / {total.toLocaleString()} tok ({pct.toFixed(1)}%)
        </span>
      </div>
      <div className="h-3 w-full bg-muted rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      {pct >= 85 && (
        <p className="text-xs text-red-400 font-medium">
          ⚠ Context window nearly full — consider summarizing the conversation.
        </p>
      )}
    </div>
  );
}

export default function SpiderclawContextMeter() {
  const [info, setInfo] = useState<ModelInfo | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`${API}/api/spiderclaw/context-meter/info`)
      .then(r => r.json()).then(setInfo).catch(() => {});
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const tokenCount = countTokens(messages);
  const contextWindow = info?.contextWindow ?? 4096;
  const pct = contextWindow > 0 ? (tokenCount / contextWindow) * 100 : 0;

  async function send() {
    if (!input.trim() || loading || !info) return;
    const userMsg: Message = { role: "user", content: input.trim() };
    setMessages(prev => [...prev, userMsg]);
    setInput(""); setLoading(true); setError(null);

    try {
      const r = await fetch(`${API}/api/spiderclaw/relay-chat/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: userMsg.content, user_label: "ContextMeter" }),
      });
      if (!r.ok) throw new Error((await r.json()).error);

      const aiContent = await new Promise<string>((resolve) => {
        const es = new EventSource(`${API}/api/spiderclaw/relay-chat/stream`);
        const timeout = setTimeout(() => { es.close(); resolve("(timeout)"); }, 90_000);
        es.addEventListener("message", (e) => {
          try {
            const msg = JSON.parse(e.data);
            if (msg.role === "assistant") {
              clearTimeout(timeout);
              es.close();
              resolve(msg.content);
            }
          } catch {}
        });
        es.onerror = () => { clearTimeout(timeout); es.close(); resolve("(connection error)"); };
      });

      setMessages(prev => [...prev, { role: "assistant", content: aiContent }]);
    } catch (e) { setError((e as Error).message); setMessages(prev => prev.slice(0, -1)); }
    finally { setLoading(false); }
  }

  const summarize = useCallback(async () => {
    if (!messages.length || !info) return;
    setSummarizing(true); setError(null);
    try {
      const transcript = messages.map(m => `${m.role.toUpperCase()}: ${m.content}`).join("\n\n");
      const r = await fetch(`${API}/api/spiderclaw/relay-chat/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: `Please summarize this conversation into 3-5 key points so we can continue with a fresh context window:\n\n${transcript}`,
          user_label: "ContextMeter-Summarize",
        }),
      });
      if (!r.ok) throw new Error((await r.json()).error);

      const summary = await new Promise<string>((resolve) => {
        const es = new EventSource(`${API}/api/spiderclaw/relay-chat/stream`);
        const timeout = setTimeout(() => { es.close(); resolve("(timeout)"); }, 90_000);
        es.addEventListener("message", (e) => {
          try {
            const msg = JSON.parse(e.data);
            if (msg.role === "assistant") { clearTimeout(timeout); es.close(); resolve(msg.content); }
          } catch {}
        });
        es.onerror = () => { clearTimeout(timeout); es.close(); resolve("(error)"); };
      });

      setMessages([{ role: "assistant", content: `📋 Summary of previous conversation:\n\n${summary}` }]);
    } catch (e) { setError((e as Error).message); }
    finally { setSummarizing(false); }
  }, [messages, info]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 flex flex-col" style={{ height: "calc(100vh - 80px)" }}>
      <div className="mb-5">
        <h1 className="text-2xl font-bold">Context Window Meter</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Invention #6 — Live token budget gauge. See exactly how full the model's context window is and auto-summarize when approaching the limit.
        </p>
      </div>

      {/* Meter card */}
      <div className="border border-border rounded p-4 mb-5 space-y-3">
        {info ? (
          <>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-muted-foreground">{info.model}</span>
              <span className="text-xs text-muted-foreground">{info.contextWindow.toLocaleString()} tok window</span>
            </div>
            <MeterBar used={tokenCount} total={contextWindow} />
            {pct >= 70 && (
              <button
                className="text-xs border border-border px-3 py-1.5 rounded hover:bg-muted disabled:opacity-50 w-full text-center"
                onClick={summarize}
                disabled={summarizing || !messages.length}
              >
                {summarizing ? "Summarizing…" : "⚡ Auto-summarize conversation to reclaim space"}
              </button>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground animate-pulse">Loading model info…</p>
        )}
      </div>

      {error && <div className="border border-red-500/40 bg-red-500/10 text-red-300 text-xs px-3 py-2 rounded mb-3">{error}</div>}

      {/* Chat */}
      <div className="flex-1 overflow-y-auto border border-border rounded bg-background/40 p-4 space-y-3 mb-4">
        {messages.length === 0 && (
          <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
            Start a conversation. The meter updates live as your context fills.
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : ""}`}>
            <div className={`h-7 w-7 rounded-full flex-none flex items-center justify-center text-xs font-bold
              ${msg.role === "assistant" ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"}`}>
              {msg.role === "assistant" ? "AI" : "U"}
            </div>
            <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap
              ${msg.role === "assistant" ? "bg-primary/10" : "bg-muted"}`}>
              {msg.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex gap-3">
            <div className="h-7 w-7 rounded-full bg-primary/20 text-primary flex-none flex items-center justify-center text-xs">AI</div>
            <div className="bg-primary/10 rounded-lg px-3 py-2 text-sm text-muted-foreground animate-pulse">Thinking…</div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="flex gap-2">
        <input
          className="flex-1 bg-background border border-border rounded px-3 py-2 text-sm"
          placeholder="Chat with Nucleus AI…"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          disabled={loading || !info}
        />
        <button
          className="bg-primary text-primary-foreground text-sm px-5 py-2 rounded disabled:opacity-50"
          onClick={send}
          disabled={loading || !input.trim() || !info}
        >
          Send
        </button>
      </div>
    </div>
  );
}
