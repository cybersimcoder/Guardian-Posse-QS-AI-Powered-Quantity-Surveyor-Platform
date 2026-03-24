import { useState, useRef, useEffect, useCallback } from "react";
import { Mic, MicOff, X, Send, Volume2, VolumeX, MessageSquare, Loader2, ShieldCheck } from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = BASE_URL.replace("/guardian-qs", "/api-server");

interface Message {
  role: "user" | "assistant";
  content: string;
  id: string;
}

declare global {
  interface Window {
    SpeechRecognition: typeof SpeechRecognition;
    webkitSpeechRecognition: typeof SpeechRecognition;
  }
}

function uid() {
  return Math.random().toString(36).slice(2);
}

function getSpeakVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const preferred = [
    "Microsoft Aria Online (Natural) - English (United States)",
    "Google US English",
    "Samantha",
    "Karen",
    "Alex",
  ];
  for (const name of preferred) {
    const v = voices.find(v => v.name === name);
    if (v) return v;
  }
  return voices.find(v => v.lang.startsWith("en")) ?? null;
}

function speak(text: string, onEnd?: () => void) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.rate = 0.95;
  utt.pitch = 1.0;
  utt.volume = 1.0;
  const voice = getSpeakVoice();
  if (voice) utt.voice = voice;
  utt.onend = () => onEnd?.();
  utt.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utt);
}

export function VoiceChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "KOJIE ready. Ask me anything about Smith-East Lab decommissioning — MARSSIM, DCGL, FSS reports, survey units, or progress claims.",
      id: uid(),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, scrollToBottom]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 100);
  }, [open]);

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
      recognitionRef.current?.stop();
    };
  }, []);

  const sendMessage = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: Message = { role: "user", content: trimmed, id: uid() };
    const history = [...messages, userMsg];
    setMessages(history);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history.map(m => ({ role: m.role, content: m.content })),
        }),
      });

      const data = await res.json() as { reply?: string; error?: string };

      if (!res.ok || data.error) {
        throw new Error(data.error ?? "Request failed");
      }

      const reply = data.reply ?? "No response received.";
      const assistantMsg: Message = { role: "assistant", content: reply, id: uid() };
      setMessages(prev => [...prev, assistantMsg]);

      if (voiceOn) {
        setSpeaking(true);
        speak(reply, () => setSpeaking(false));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Connection error. Please try again.";
      setError(msg);
      setMessages(prev => [...prev, { role: "assistant", content: `⚠ ${msg}`, id: uid() }]);
    } finally {
      setLoading(false);
    }
  }, [messages, loading, voiceOn]);

  const startListening = useCallback(() => {
    const SpeechRecognitionCtor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setError("Voice recognition is not supported in this browser. Use Chrome or Edge.");
      return;
    }

    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
      setError(null);
      window.speechSynthesis?.cancel();
      setSpeaking(false);
    };

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map(r => r[0].transcript)
        .join("");
      setInput(transcript);
    };

    recognition.onend = () => {
      setListening(false);
      setInput(prev => {
        if (prev.trim()) {
          setTimeout(() => sendMessage(prev), 100);
        }
        return prev;
      });
    };

    recognition.onerror = (event) => {
      setListening(false);
      if (event.error !== "aborted") {
        setError(`Voice error: ${event.error}. Try again.`);
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  }, [sendMessage]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
  }, []);

  const toggleVoice = useCallback(() => {
    if (speaking) {
      window.speechSynthesis?.cancel();
      setSpeaking(false);
    }
    setVoiceOn(prev => !prev);
  }, [speaking]);

  const handleKey = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  }, [input, sendMessage]);

  const unreadBadge = !open && messages.filter(m => m.role === "assistant").length > 1;

  return (
    <>
      {/* Floating trigger button */}
      <button
        onClick={() => setOpen(o => !o)}
        aria-label="Open KOJIE voice assistant"
        className={`fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-2xl flex items-center justify-center transition-all duration-300 border-2 ${
          open
            ? "bg-destructive border-destructive/50 scale-90"
            : "bg-primary border-primary/50 hover:scale-110"
        }`}
      >
        {open
          ? <X className="w-6 h-6 text-primary-foreground" />
          : <MessageSquare className="w-6 h-6 text-primary-foreground" />
        }
        {unreadBadge && (
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-secondary border-2 border-background" />
        )}
      </button>

      {/* Chat panel */}
      {open && (
        <div className="fixed bottom-24 right-6 z-50 w-[370px] max-w-[calc(100vw-2rem)] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200">

          {/* Header */}
          <div className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-primary/10 to-secondary/5 border-b border-border">
            <div className="relative">
              <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center">
                <span className="text-xs font-black text-primary font-mono">KJ</span>
              </div>
              {speaking && (
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-secondary animate-pulse border border-background" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-foreground leading-none">KOJIE Assistant</p>
              <p className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1">
                <ShieldCheck className="w-2.5 h-2.5 text-green-400" />
                Smith-East Lab · Secured
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={toggleVoice}
                title={voiceOn ? "Mute voice" : "Enable voice"}
                className="p-1.5 rounded-lg hover:bg-muted/40 transition-colors text-muted-foreground hover:text-foreground"
              >
                {voiceOn
                  ? <Volume2 className="w-4 h-4" />
                  : <VolumeX className="w-4 h-4" />
                }
              </button>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg hover:bg-muted/40 transition-colors text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Speaking indicator */}
          {speaking && (
            <div className="flex items-center gap-2 px-4 py-2 bg-secondary/10 border-b border-border">
              <Volume2 className="w-3 h-3 text-secondary animate-pulse" />
              <div className="flex gap-0.5">
                {[0, 1, 2, 3].map(i => (
                  <div
                    key={i}
                    className="w-1 bg-secondary rounded-full animate-bounce"
                    style={{ height: `${8 + (i % 3) * 4}px`, animationDelay: `${i * 0.1}s` }}
                  />
                ))}
              </div>
              <p className="text-[10px] text-secondary font-mono">Speaking…</p>
            </div>
          )}

          {/* Listening indicator */}
          {listening && (
            <div className="flex items-center gap-2 px-4 py-2 bg-red-500/10 border-b border-border">
              <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <p className="text-[10px] text-red-400 font-mono">Listening — speak now</p>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 h-80 overflow-y-auto px-4 py-3 space-y-3 scrollbar-thin">
            {messages.map(msg => (
              <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] px-3 py-2 rounded-xl text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-sm"
                      : "bg-muted/50 text-foreground rounded-bl-sm border border-border"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-muted/50 border border-border px-3 py-2 rounded-xl rounded-bl-sm flex items-center gap-2">
                  <Loader2 className="w-3 h-3 animate-spin text-primary" />
                  <span className="text-xs text-muted-foreground">Analysing…</span>
                </div>
              </div>
            )}

            {error && (
              <div className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input row */}
          <div className="px-3 pb-3 pt-2 border-t border-border bg-card/80">
            <div className="flex items-center gap-2">
              {/* Mic button */}
              <button
                onMouseDown={startListening}
                onMouseUp={stopListening}
                onTouchStart={startListening}
                onTouchEnd={stopListening}
                onClick={listening ? stopListening : undefined}
                disabled={loading}
                title={listening ? "Release to send" : "Hold to speak"}
                className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-150 disabled:opacity-40 ${
                  listening
                    ? "bg-red-500 text-white scale-110 shadow-lg shadow-red-500/30"
                    : "bg-muted hover:bg-primary/10 text-muted-foreground hover:text-primary border border-border"
                }`}
              >
                {listening
                  ? <MicOff className="w-4 h-4" />
                  : <Mic className="w-4 h-4" />
                }
              </button>

              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKey}
                placeholder={listening ? "Listening…" : "Type or hold mic to speak…"}
                disabled={loading || listening}
                className="flex-1 bg-muted/40 border border-border rounded-xl px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors disabled:opacity-60"
              />

              <button
                onClick={() => sendMessage(input)}
                disabled={!input.trim() || loading}
                className="shrink-0 w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center hover:opacity-90 transition-opacity disabled:opacity-30 disabled:cursor-not-allowed"
              >
                {loading
                  ? <Loader2 className="w-4 h-4 animate-spin" />
                  : <Send className="w-4 h-4" />
                }
              </button>
            </div>

            <p className="text-[9px] text-muted-foreground/60 text-center mt-2 font-mono">
              KOJIE · Secured · Nuclear decommissioning AI only
            </p>
          </div>
        </div>
      )}
    </>
  );
}
