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
import {
  Cpu, Send, StopCircle, Trash2,
  Download, Terminal, Server, Shield, Sparkles, ExternalLink, CheckCircle2,
} from "lucide-react";
import { isDesktopBuild, sparkChat, useSparkModel, useSparkStatus, type ChatMessage } from "@/lib/sparkAI";
import { SparkModelPicker } from "@/components/SparkModelPicker";
import { AI_SLOW_MODEL_NOTICE } from "@/lib/aiConfig";
import { GovernedCloudAssistant } from "@/components/GovernedCloudAssistant";
import { hubAuth } from "@/lib/hub-auth-mode";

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
  const [cloudWorkflow, setCloudWorkflow] = useState<"jacob" | "cmmc">("jacob");
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  if (!isDesktopBuild) {
    if (hubAuth.local) return <AIConsoleSaaSLanding />;
    return <main className="mx-auto max-w-4xl space-y-5 p-4 text-foreground md:p-6">
      <header>
        <h1 className="text-3xl font-semibold">Jacob Cloud AI Console</h1>
        <p className="mt-2 text-sm text-muted-foreground">Engineering help, CMMC evidence guidance, and retained inference execution records.</p>
      </header>
      <label className="block space-y-1 text-sm font-medium">
        <span>Assistance workflow</span>
        <select className="block rounded border border-border bg-background p-2 text-foreground"
          value={cloudWorkflow} onChange={event => setCloudWorkflow(event.target.value as "jacob" | "cmmc")}>
          <option value="jacob">Jacob · Platform and engineering</option>
          <option value="cmmc">Jacob · CMMC evidence and gap-review guidance</option>
        </select>
      </label>
      <GovernedCloudAssistant workflow={cloudWorkflow} />
    </main>;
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
          {streaming && (
            <p
              className="text-xs text-muted-foreground flex items-center gap-1.5"
              data-testid="console-slow-notice"
            >
              <Cpu className="w-3 h-3 animate-pulse text-[#00c8a0]" aria-hidden />
              {AI_SLOW_MODEL_NOTICE}
            </p>
          )}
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

const SPARK_STEPS = [
  {
    icon: Download,
    title: "Install the Kojie Field Toolkit",
    body: "Windows installer, portable .exe, or Linux AppImage — your choice. 100% offline, no admin required for the per-user install.",
  },
  {
    icon: Terminal,
    title: "Start Ollama on your AI host",
    body: "NVIDIA DGX Spark ships with Ollama preinstalled. On Ubuntu / any Linux: curl -fsSL https://ollama.com/install.sh | sh && ollama serve.",
  },
  {
    icon: Server,
    title: "Pull a model and point the toolkit at it",
    body: "ollama pull llama3.1:8b for fast round-trip, or llama3.1:70b on Spark GB10 for narrative-grade reports. Launch the toolkit with KOJIE_AI_ENDPOINT=http://spark.local:11434 if it isn't on the same machine.",
  },
];

function AIConsoleSaaSLanding() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-10">
        <header className="space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#00c8a0]/40 bg-[#00c8a0]/10 px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[#00c8a0]">
            <Sparkles className="w-3 h-3" /> Desktop toolkit · on-prem AI
          </div>
          <h1 className="text-4xl font-cormorant font-semibold flex items-center gap-3">
            <Cpu className="w-8 h-8 text-[#00c8a0]" /> AI Console (Spark)
          </h1>
          <p className="text-base text-muted-foreground max-w-3xl leading-relaxed">
            The AI Console streams responses from a local LLM endpoint —
            NVIDIA DGX Spark, an Ubuntu workstation running Ollama, or any
            Ollama-compatible server on your network. It ships inside the
            Kojie Field Toolkit desktop installer. <strong className="text-foreground">No cloud round-trip,
            no telemetry, no fallback to the internet.</strong>
          </p>
        </header>

        <section className="rounded-xl border border-border bg-card/40 p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-mono uppercase tracking-wider text-muted-foreground">
            <Shield className="w-4 h-4 text-[#00c8a0]" /> Why it's not in the browser
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            This SaaS web app deliberately ships <em>no</em> AI calls. The toolkit's
            Electron main process is the only thing that ever talks to your AI
            endpoint — the browser stays locked to <span className="font-mono text-foreground">127.0.0.1</span> at
            three layers (CSP, will-navigate, webRequest filter). That's a
            procurement requirement for DOE, NRC, and CMMC environments where
            outbound LLM traffic from a browser tab would fail the audit.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-cormorant font-semibold">Three steps to a working AI Console</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {SPARK_STEPS.map(({ icon: Icon, title, body }, i) => (
              <div key={title} className="rounded-xl border border-border bg-card/40 p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#00c8a0]/15 font-mono text-sm font-bold text-[#00c8a0]">
                    {i + 1}
                  </span>
                  <Icon className="w-4 h-4 text-muted-foreground" />
                </div>
                <h3 className="text-base font-semibold leading-tight">{title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-card/40 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-mono uppercase tracking-wider text-muted-foreground">
              <Server className="w-4 h-4 text-[#00c8a0]" /> Endpoint resolution order
            </div>
            <ol className="space-y-1.5 text-sm text-muted-foreground">
              <li>1. <code className="rounded bg-muted/40 px-1 text-xs text-foreground">KOJIE_AI_ENDPOINT</code> env var (if set)</li>
              <li>2. <code className="rounded bg-muted/40 px-1 text-xs text-foreground">http://127.0.0.1:11434</code> — same host</li>
              <li>3. <code className="rounded bg-muted/40 px-1 text-xs text-foreground">http://spark.local:11434</code> — DGX Spark via mDNS</li>
            </ol>
          </div>
          <div className="rounded-xl border border-border bg-card/40 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-mono uppercase tracking-wider text-muted-foreground">
              <CheckCircle2 className="w-4 h-4 text-[#00c8a0]" /> What lights up once Spark is detected
            </div>
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              <li>· This page — streaming chat against the picked model</li>
              <li>· Bottom-right Spark badge — live status + model picker</li>
              <li>· Settings → Local AI card — endpoint + diagnostics</li>
              <li>· <code className="rounded bg-muted/40 px-1 text-xs text-foreground">&lt;SparkAssist&gt;</code> panels inside calculators</li>
            </ul>
          </div>
        </section>

        <div className="flex flex-wrap gap-3 pt-2">
          <a
            href="/downloads"
            className="inline-flex items-center gap-2 rounded-lg bg-[#00c8a0] px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-[#00c8a0]/90"
            data-testid="link-ai-console-downloads"
          >
            <Download className="w-4 h-4" />
            Download the toolkit
          </a>
          <a
            href="https://ollama.com/library"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card/40 px-5 py-2.5 text-sm font-semibold hover:border-[#00c8a0]/50"
          >
            <ExternalLink className="w-4 h-4" />
            Browse Ollama models
          </a>
        </div>
      </div>
    </div>
  );
}
