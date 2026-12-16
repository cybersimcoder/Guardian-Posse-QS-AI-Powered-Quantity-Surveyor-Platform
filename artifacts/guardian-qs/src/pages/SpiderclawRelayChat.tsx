import { useState, useEffect, useRef } from "react";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { readSpiderclawRelayStream } from "@/lib/spiderclawRelayStream";

const API = getApiBase();

interface Message { id: number; role: "user" | "assistant"; user_label: string; content: string; created_at: string; }
function isMessage(value: unknown): value is Message {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<Message>;
  return typeof row.id === "number" && Number.isSafeInteger(row.id) &&
    (row.role === "user" || row.role === "assistant") && typeof row.content === "string" &&
    typeof row.user_label === "string" && typeof row.created_at === "string";
}

function genLabel(): string {
  const words = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf", "Hotel"];
  return words[Math.floor(Math.random() * words.length)] + "-" + Math.floor(Math.random() * 99 + 1);
}

export default function SpiderclawRelayChat() {
  const auth = useAuth();
  const sessionReady = auth.apiSessionStatus === "ready";
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [label] = useState(() => genLabel());
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setConnected(false); setMessages([]);
    if (!sessionReady) return;
    const controller = new AbortController();
    let cleared = false;
    setError(null);
    const merge = (incoming: Message[]) => setMessages(previous =>
      Array.from(new Map([...previous, ...incoming].map(message => [message.id, message])).values()).sort((a, b) => a.id - b.id));
    fetch(`${API}/api/spiderclaw/relay-chat/messages`, { credentials: "include", headers: apiHeaders(), signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Chat history unavailable; no empty history is inferred.");
        const history = await response.json();
        if (!Array.isArray(history) || !history.every(isMessage)) throw new Error("Invalid chat history");
        if (!controller.signal.aborted && !cleared) merge(history);
      }).catch(cause => { if (!controller.signal.aborted) setError((cause as Error).message); });
    void readSpiderclawRelayStream(`${API}/api/spiderclaw/relay-chat/stream`, controller.signal,
      () => { if (!controller.signal.aborted) setConnected(true); },
      (event, data) => {
        if (controller.signal.aborted) return;
        try {
          if (event === "cleared") { cleared = true; setMessages([]); }
          else if (event === "message") {
            const message: unknown = JSON.parse(data);
            if (!isMessage(message)) throw new Error("Invalid chat message");
            merge([message]);
          }
          else if (event === "inference-audit") {
            const result = JSON.parse(data);
            const explanations: Record<string, string> = {
              MODEL_NOT_CALLED: "Governance could not be retained; the model was not called.",
              MODEL_REQUEST_FAILED: "The configured local model did not reply. Review its failed-attempt audit.",
              AUDIT_RETENTION_UNAVAILABLE: "The model replied, but its audit could not be retained; no governed reply was released.",
              CHAT_RETENTION_UNAVAILABLE: "The model replied but chat storage failed; refresh history before retrying.",
              CHAT_STORAGE_UNAVAILABLE: "Chat storage is unavailable. Your submitted message may already be retained; refresh before retrying.",
            };
            setError(explanations[result.status] ?? "Chat inference evidence unavailable.");
            window.dispatchEvent(new Event("spiderclaw-audit-updated"));
          }
        } catch { setError("Invalid chat stream event; refresh the connection."); }
      }).then(() => {
        if (!controller.signal.aborted) { setConnected(false); setError("Chat stream ended. Reconnect to receive new replies."); }
      }).catch(cause => {
        if (!controller.signal.aborted) { setConnected(false); setError((cause as Error).message); }
      });
    return () => { controller.abort(); };
  }, [sessionReady, auth.authSource, auth.userId, connectionAttempt]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function send() {
    if (!input.trim() || sending) return;
    if (!sessionReady || !connected) { setError("Restore the API session and reconnect before sending."); return; }
    const text = input.trim();
    setInput(""); setSending(true); setError(null);
    try {
      const r = await fetch(`${API}/api/spiderclaw/relay-chat/send`, {
        method: "POST",
        credentials: "include", headers: apiHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ content: text, user_label: label }),
      });
      if (!r.ok) { const d = await r.json(); throw new Error(d.error); }
    } catch (e) { setError((e as Error).message); setInput(current => current || text); }
    finally { setSending(false); }
  }

  async function clearChat() {
    if (!window.confirm("Clear this shared chat history? Inference audit records are not deleted.")) return;
    try {
      const response = await fetch(`${API}/api/spiderclaw/relay-chat/clear`, { method: "DELETE", credentials: "include", headers: apiHeaders() });
      if (!response.ok) throw new Error("Chat clearing was not confirmed; refresh history before retrying.");
    } catch (cause) { setError((cause as Error).message); }
  }

  function timeStr(iso: string) {
    return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 flex flex-col" style={{ height: "calc(100vh - 80px)" }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold">Relay Chat</h1>
          <p className="text-sm text-muted-foreground">
            Invention #7 — Multi-user local AI channel. Any device on the network can join.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={`h-2 w-2 rounded-full ${connected ? "bg-green-400" : "bg-muted-foreground"}`} />
            {connected ? "Live transport" : sessionReady ? "Disconnected" : "API session not ready"}
          </div>
          {!connected && <button className="text-xs underline disabled:opacity-50" disabled={!sessionReady} onClick={() => setConnectionAttempt(attempt => attempt + 1)}>Reconnect</button>}
          <button className="text-xs text-muted-foreground hover:text-foreground border border-border px-2 py-1 rounded" onClick={clearChat}>
            Clear
          </button>
        </div>
      </div>

      <div className="text-xs text-muted-foreground mb-3">
        Your label: <span className="font-mono text-foreground">{label}</span>
        <span className="ml-2 text-muted-foreground/60">— share this page's URL with teammates on the same network</span>
      </div>

      {error && <div className="border border-red-500/40 bg-red-500/10 text-red-300 text-xs px-3 py-2 rounded mb-3">{error}</div>}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto border border-border rounded bg-background/40 p-4 space-y-4 mb-4">
        {messages.length === 0 && (
          <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
            No messages yet. Start the conversation below.
          </div>
        )}
        {messages.map(msg => {
          const isAI = msg.role === "assistant";
          return (
            <div key={msg.id} className={`flex gap-3 ${isAI ? "" : "flex-row-reverse"}`}>
              <div className={`h-7 w-7 rounded-full flex-none flex items-center justify-center text-xs font-bold
                ${isAI ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"}`}>
                {isAI ? "AI" : msg.user_label.slice(0, 2).toUpperCase()}
              </div>
              <div className={`max-w-[78%] ${isAI ? "" : "items-end"} flex flex-col gap-0.5`}>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">{msg.user_label}</span>
                  <span className="text-xs text-muted-foreground/50">{timeStr(msg.created_at)}</span>
                </div>
                <div className={`rounded-lg px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap
                  ${isAI ? "bg-primary/10 text-foreground" : "bg-muted text-foreground"}`}>
                  {msg.content}
                </div>
              </div>
            </div>
          );
        })}
        {sending && (
          <div className="flex gap-3">
            <div className="h-7 w-7 rounded-full bg-primary/20 text-primary flex-none flex items-center justify-center text-xs font-bold">AI</div>
            <div className="bg-primary/10 rounded-lg px-3 py-2 text-sm text-muted-foreground animate-pulse">Nucleus AI is thinking…</div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="flex gap-2">
        <input
          className="flex-1 bg-background border border-border rounded px-3 py-2 text-sm"
          placeholder="Type a message…"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          disabled={sending}
        />
        <button
          className="bg-primary text-primary-foreground text-sm px-5 py-2 rounded disabled:opacity-50 whitespace-nowrap"
          onClick={send}
          disabled={sending || !input.trim()}
        >
          Send
        </button>
      </div>
    </div>
  );
}
