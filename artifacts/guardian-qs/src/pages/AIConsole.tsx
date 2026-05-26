/**
 * AI Console — end-to-end validation surface for the Spark integration.
 *
 * A minimal streaming chat UI that talks to the locally-detected
 * Ollama endpoint via the toolkit's /__ai/chat proxy. Lets the user
 * verify the round-trip (renderer → main → Spark → renderer) outside
 * of any specific calculator.
 *
 * Renders an "Offline" notice in the SaaS build instead of hiding the
 * page entirely, so the route is discoverable even when running in the
 * browser.
 */
import { useEffect, useRef, useState } from "react";
import { Cpu, Send, StopCircle, Trash2 } from "lucide-react";
import { isDesktopBuild, sparkChat, useSparkModel, useSparkStatus, type ChatMessage } from "@/lib/sparkAI";
import { SparkModelPicker } from "@/components/SparkModelPicker";

interface DisplayMessage extends ChatMessage {
  id: string;
}

const SYSTEM_PROMPT =
  "You are a precise, concise assistant for a field engineer running the Kojie Field Toolkit. Prefer numbered steps and short paragraphs. Never invent citations.";

export default function AIConsole() {
  const { status } = useSparkStatus();
  const { model } = useSparkModel();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  if (!isDesktopBuild) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-3xl mx-auto px-4 py-12 space-y-4">
          <h1 className="text-3xl font-cormorant font-semibold flex items-center gap-3">
            <Cpu className="w-7 h-7 text-[#00c8a0]" /> AI Console
          </h1>
          <p className="text-sm text-muted-foreground">
            The AI Console is part of the Kojie Field Toolkit desktop installer
            and talks to a local NVIDIA Spark / Ollama endpoint. It is not
            available in the SaaS web app.
          </p>
        </div>
      </div>
    );
  }

  const canSend = status.available && !!model && !streaming && input.trim().length > 0;

  async function send() {
    if (!canSend) return;
    setError(null);
    const userMsg: DisplayMessage = { id: crypto.randomUUID(), role: "user", content: input.trim() };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");

    const assistantId = crypto.randomUUID();
    setMessages((m) => [...m, { id: assistantId, role: "assistant", content: "" }]);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStreaming(true);
    try {
      const wireMessages: ChatMessage[] = [
        { role: "system", content: SYSTEM_PROMPT },
        ...next.map(({ role, content }) => ({ role, content })),
      ];
      for await (const chunk of sparkChat(model!, wireMessages, { signal: ctrl.signal })) {
        setMessages((m) =>
          m.map((msg) => (msg.id === assistantId ? { ...msg, content: msg.content + chunk } : msg)),
        );
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  function stop() { abortRef.current?.abort(); }
  function clear() { setMessages([]); setError(null); }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-4">
        <header className="space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h1 className="text-3xl font-cormorant font-semibold flex items-center gap-3">
              <Cpu className="w-7 h-7 text-[#00c8a0]" /> AI Console
            </h1>
            <button
              type="button"
              onClick={clear}
              disabled={messages.length === 0 || streaming}
              className="text-[10px] font-mono uppercase tracking-wider px-2 py-1 rounded border border-border hover:border-red-400 hover:text-red-400 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
              data-testid="button-console-clear"
            >
              <Trash2 className="w-3 h-3" /> Clear
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            Streams responses from the locally-detected Ollama endpoint via the toolkit's <span className="font-mono">/__ai/chat</span> proxy.
            All traffic stays on this machine (or your LAN, if you configured a Spark endpoint).
          </p>
        </header>

        <SparkModelPicker />

        <div
          ref={scrollRef}
          className="border border-border rounded-lg bg-card/40 p-4 h-[480px] overflow-y-auto space-y-4"
          data-testid="console-transcript"
        >
          {messages.length === 0 && (
            <p className="text-sm text-muted-foreground text-center pt-32">
              {status.available
                ? "Send a message to test the round-trip."
                : "Waiting for a local AI endpoint."}
            </p>
          )}
          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-md p-3 text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-[#00c8a0]/10 border border-[#00c8a0]/30"
                  : "bg-muted/30 border border-border"
              }`}
              data-testid={`console-message-${m.role}`}
            >
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
                {m.role}
              </p>
              <pre className="whitespace-pre-wrap font-sans">{m.content || (streaming && m.role === "assistant" ? "…" : "")}</pre>
            </div>
          ))}
          {error && (
            <p className="text-xs text-red-400 font-mono" data-testid="console-error">
              Error: {error}
            </p>
          )}
        </div>

        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={status.available ? "Type a message — Enter to send, Shift+Enter for a new line" : "Waiting for AI endpoint…"}
            disabled={!status.available || streaming}
            rows={3}
            className="flex-1 resize-none rounded-md border border-border bg-background px-3 py-2 text-sm font-mono disabled:opacity-50"
            data-testid="input-console-message"
          />
          {streaming ? (
            <button
              type="button"
              onClick={stop}
              className="rounded-md border border-red-400 text-red-400 px-4 py-2 text-sm font-mono uppercase tracking-wider flex items-center gap-2"
              data-testid="button-console-stop"
            >
              <StopCircle className="w-4 h-4" /> Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={send}
              disabled={!canSend}
              className="rounded-md border border-[#00c8a0] bg-[#00c8a0]/10 text-[#00c8a0] px-4 py-2 text-sm font-mono uppercase tracking-wider flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              data-testid="button-console-send"
            >
              <Send className="w-4 h-4" /> Send
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
