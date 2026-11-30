/**
 * Blog Post Ask-Anything Widget
 *
 * A floating chat widget that appears on blog post pages.
 * Readers can ask questions about the article content or related topics.
 * The AI answers with engineering authority, grounded in the post context.
 */

import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Send, Atom, Loader2 } from "lucide-react";
import { safeFetchJson } from "@/lib/aiFetch";
import { useIsLocalAiMode } from "@/lib/aiConfig";

const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");
const API_BASE = import.meta.env.PROD ? "" : BASE.replace("/kojie-tools", "/api-server");

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

interface Props {
  postTitle: string;
  postExcerpt?: string;
  postTags?: string[];
  postContent: string;
}

interface Message {
  role: "user" | "assistant";
  text: string;
}

export default function BlogAskWidget({ postTitle, postExcerpt, postTags, postContent }: Props) {
  const [open, setOpen]       = useState(false);
  const [input, setInput]     = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError]     = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isLocalAiMode = useIsLocalAiMode(`${API_BASE}/api`);

  const contentText = stripHtml(postContent);

  useEffect(() => {
    if (open && textareaRef.current) {
      setTimeout(() => textareaRef.current?.focus(), 100);
    }
  }, [open]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleAsk() {
    const q = input.trim();
    if (!q || loading) return;

    setInput("");
    setError(null);
    setMessages(prev => [...prev, { role: "user", text: q }]);
    setLoading(true);

    try {
      const data = await safeFetchJson<{ answer: string }>(
        `${API_BASE}/api/blog-ask`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: q, postTitle, postExcerpt, postTags, contentText }),
        },
      );
      setMessages(prev => [...prev, { role: "assistant", text: data.answer }]);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleAsk();
    }
  }

  return (
    <>
      {/* Floating button */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-orange-600 hover:bg-orange-500 text-white font-semibold text-sm rounded-full shadow-lg transition-all hover:shadow-orange-500/25 hover:shadow-xl"
          aria-label="Ask a question about this article"
        >
          <MessageCircle className="w-4 h-4" />
          Ask a question
        </button>
      )}

      {/* Chat panel */}
      {open && (
        <div className="fixed bottom-6 right-6 z-50 w-[380px] max-w-[calc(100vw-24px)] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          style={{ maxHeight: "520px" }}>
          {/* Header */}
          <div className="flex items-center gap-2 px-4 py-3 bg-orange-900/40 border-b border-border shrink-0">
            <Atom className="w-4 h-4 text-orange-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">Ask Kojie AI</p>
              <p className="text-[13px] text-muted-foreground truncate">{postTitle}</p>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-foreground transition-colors ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
            {messages.length === 0 && !loading && (
              <div className="text-center py-4 space-y-2">
                <p className="text-sm text-muted-foreground">
                  Have a question about this article? Ask anything — regulatory guidance, calculations, methodology.
                </p>
                <div className="flex flex-wrap gap-1.5 justify-center pt-1">
                  {[
                    "What does this mean for my project?",
                    "How does this apply under 10 CFR 20?",
                    "What's the difference between Class 1 and Class 2?",
                  ].filter((_, i) => i < 2).map(suggestion => (
                    <button
                      key={suggestion}
                      onClick={() => { setInput(suggestion); textareaRef.current?.focus(); }}
                      className="text-[13px] px-2.5 py-1 bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 border border-orange-500/30 rounded-full transition-colors"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-orange-600 text-white"
                    : "bg-muted text-foreground"
                }`}>
                  {msg.text}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-muted rounded-xl px-3 py-2 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 text-orange-400 animate-spin" />
                  <span className="text-xs text-muted-foreground">
                    {isLocalAiMode
                      ? "Thinking… running on a local AI model, this can take up to 2 minutes."
                      : "Thinking…"}
                  </span>
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-red-400 text-center">{error}</p>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="border-t border-border p-3 shrink-0 flex gap-2 items-end">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about this article…"
              rows={1}
              className="flex-1 resize-none bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-orange-500 transition-colors"
              style={{ minHeight: "36px", maxHeight: "80px" }}
              disabled={loading}
            />
            <button
              onClick={handleAsk}
              disabled={!input.trim() || loading}
              className="shrink-0 p-2 bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
