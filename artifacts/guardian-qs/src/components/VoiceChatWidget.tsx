import { useState, useRef, useEffect, useCallback } from "react";
import { Mic, MicOff, X, Send, Volume2, VolumeX, MessageSquare, Loader2, ShieldCheck, FolderOpen, LogIn } from "lucide-react";
import { getApiBase, apiHeaders } from "@/lib/api";
// NOTE: Do NOT import useClerk/useUser from @clerk/react directly in components
// rendered inside AppLayout — those hooks throw on the Pi (no ClerkProvider).
// Use useAuth() from @/lib/authContext instead, which is always safe.
import { useAuth } from "@/lib/authContext";
import { useAiLoadingMessage, AI_SLOW_MODEL_NOTICE } from "@/lib/aiConfig";

const API_BASE = getApiBase();

interface Message {
  role: "user" | "assistant";
  content: string;
  id: string;
}

interface ProjectContext {
  name: string;
  address?: string | null;
  clientName?: string | null;
  status?: string | null;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}
interface SpeechRecognitionResult {
  readonly length: number;
  [index: number]: SpeechRecognitionAlternative;
  isFinal: boolean;
}
interface SpeechRecognitionResultList {
  readonly length: number;
  [index: number]: SpeechRecognitionResult;
}
interface SpeechRecognitionEvent extends Event {
  readonly results: SpeechRecognitionResultList;
}
interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
}
interface KojieSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: ((ev: Event) => void) | null;
  onend: ((ev: Event) => void) | null;
  onresult: ((ev: SpeechRecognitionEvent) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEvent) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

declare global {
  interface Window {
    SpeechRecognition: { new(): KojieSpeechRecognition } | undefined;
    webkitSpeechRecognition: { new(): KojieSpeechRecognition } | undefined;
  }
}

function uid() {
  return Math.random().toString(36).slice(2);
}

const MALE_VOICE_NAMES = [
  "Microsoft Davis Online (Natural) - English (United States)",
  "Microsoft Mark - English (United States)",
  "Microsoft David - English (United States)",
  "Microsoft David Online (Natural) - English (United States)",
  "Alex",
  "Fred",
  "Google US English",
  "Microsoft Guy Online (Natural) - English (United States)",
];

function getSpeakVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  for (const name of MALE_VOICE_NAMES) {
    const v = voices.find(v => v.name === name);
    if (v) return v;
  }
  return (
    voices.find(v => v.lang === "en-US") ??
    voices.find(v => v.lang.startsWith("en")) ??
    null
  );
}

export function VoiceChatWidget({ projectId }: { projectId?: string }) {
  const [open, setOpen] = useState(false);
  const { isSignedIn } = useAuth();
  const isLoggedIn = isSignedIn;
  const [projectContext, setProjectContext] = useState<ProjectContext | null>(null);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "KOJIE ready. Ask me anything about nuclear decommissioning — MARSSIM, DCGL, FSS reports, survey units, or progress claims.",
      id: uid(),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const { loadingMessage: aiLoadingMessage } = useAiLoadingMessage(`${API_BASE}/api`, {
    fast: "Analysing…",
    slow: `Analysing… ${AI_SLOW_MODEL_NOTICE.charAt(0).toLowerCase()}${AI_SLOW_MODEL_NOTICE.slice(1)}`,
  });
  const [voiceOn, setVoiceOn] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<KojieSpeechRecognition | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isSpeakingRef = useRef(false);
  const hasSentRef = useRef(false);
  const messagesRef = useRef<Message[]>(messages);

  useEffect(() => { messagesRef.current = messages; }, [messages]);


  useEffect(() => {
    if (!projectId) {
      setProjectContext(null);
      return;
    }
    fetch(`${API_BASE}/api/projects/${projectId}`, { headers: apiHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then((data: ProjectContext | null) => {
        if (data?.name) setProjectContext(data);
      })
      .catch(() => setProjectContext(null));
  }, [projectId]);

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

  const speakText = useCallback((text: string) => {
    if (!window.speechSynthesis || !voiceOn) return;
    window.speechSynthesis.cancel();
    isSpeakingRef.current = true;
    setSpeaking(true);

    const doSpeak = () => {
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = 0.95;
      utt.pitch = 0.85;
      utt.volume = 1.0;
      utt.lang = "en-US";
      const voice = getSpeakVoice();
      if (voice) utt.voice = voice;

      utt.onend = () => {
        isSpeakingRef.current = false;
        setSpeaking(false);
      };
      utt.onerror = () => {
        isSpeakingRef.current = false;
        setSpeaking(false);
      };

      window.speechSynthesis.speak(utt);
    };

    if (window.speechSynthesis.getVoices().length === 0) {
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.onvoiceschanged = null;
        doSpeak();
      };
    } else {
      doSpeak();
    }
  }, [voiceOn]);

  const sendMessage = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError(null);
    setInput("");

    const userMsg: Message = { role: "user", content: trimmed, id: uid() };
    const history = [...messagesRef.current, userMsg];
    setMessages(history);
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history.map(m => ({ role: m.role, content: m.content })),
          projectContext: projectContext ?? undefined,
        }),
      });

      const data = await res.json() as { reply?: string; error?: string };

      if (!res.ok || data.error) {
        throw new Error(data.error ?? "Request failed");
      }

      const reply = data.reply ?? "No response received.";
      const assistantMsg: Message = { role: "assistant", content: reply, id: uid() };
      setMessages(prev => [...prev, assistantMsg]);

      speakText(reply);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Connection error. Please try again.";
      setError(msg);
      setMessages(prev => [...prev, { role: "assistant", content: `⚠ ${msg}`, id: uid() }]);
    } finally {
      setLoading(false);
    }
  }, [loading, speakText, projectContext]);

  const startListening = useCallback(() => {
    if (loading) return;

    window.speechSynthesis?.cancel();
    isSpeakingRef.current = false;
    setSpeaking(false);

    const SpeechRecognitionCtor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setError("Voice input is not supported in this browser. Use Chrome or Edge.");
      return;
    }

    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.onresult = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.stop();
    }

    hasSentRef.current = false;
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
      setError(null);
      setInput("");
    };

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map(r => r[0].transcript)
        .join("");
      setInput(transcript);
    };

    recognition.onend = () => {
      setListening(false);
      if (!hasSentRef.current) {
        hasSentRef.current = true;
        const currentInput = inputRef.current?.value ?? "";
        if (currentInput.trim()) {
          sendMessage(currentInput);
        }
      }
    };

    recognition.onerror = (event) => {
      setListening(false);
      hasSentRef.current = true;
      if (event.error !== "aborted" && event.error !== "no-speech") {
        setError(`Voice error: ${event.error}. Try again.`);
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  }, [loading, sendMessage]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    setListening(false);
  }, []);

  const toggleVoice = useCallback(() => {
    if (speaking || isSpeakingRef.current) {
      window.speechSynthesis?.cancel();
      isSpeakingRef.current = false;
      setSpeaking(false);
    }
    setVoiceOn(prev => !prev);
  }, [speaking]);

  const handleKey = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const val = (e.target as HTMLInputElement).value;
      if (val.trim()) sendMessage(val);
    }
  }, [sendMessage]);

  const handleSendClick = useCallback(() => {
    const val = inputRef.current?.value ?? input;
    if (val.trim()) sendMessage(val);
  }, [input, sendMessage]);

  const unreadBadge = !open && messages.filter(m => m.role === "assistant").length > 1;

  return (
    <>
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

      {open && !isLoggedIn && (
        <div className="fixed bottom-24 right-6 z-50 w-[340px] max-w-[calc(100vw-2rem)] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-primary/10 to-secondary/5 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center">
                <span className="text-xs font-black text-primary font-mono">KJ</span>
              </div>
              <div>
                <p className="text-sm font-bold text-foreground leading-none">KOJIE Assistant</p>
                <p className="text-[10px] text-muted-foreground mt-0.5 font-mono">Sign in to chat</p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg hover:bg-muted/40 transition-colors text-muted-foreground hover:text-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="px-5 py-6 flex flex-col items-center text-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center">
              <LogIn className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground leading-snug">Sign in to chat with KOJIE</p>
              <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                Voice + text AI assistant for nuclear decommissioning, MARSSIM, DCGL, and critical infrastructure projects.
              </p>
            </div>
            <a
              href="/signin"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity"
            >
              <LogIn className="w-4 h-4" />
              Sign In to Guardian Posse
            </a>
            <p className="text-[9px] text-muted-foreground/60 font-mono uppercase tracking-widest">
              KOJIE · Guardian Posse · Secured
            </p>
          </div>
        </div>
      )}

      {open && isLoggedIn && (
        <div className="fixed bottom-24 right-6 z-50 w-[370px] max-w-[calc(100vw-2rem)] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200">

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
              {projectContext ? (
                <p className="text-[10px] text-primary mt-0.5 flex items-center gap-1 truncate" title={projectContext.name}>
                  <FolderOpen className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{projectContext.name}</span>
                </p>
              ) : (
                <p className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1">
                  <ShieldCheck className="w-2.5 h-2.5 text-green-400" />
                  All projects · Secured
                </p>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={toggleVoice}
                title={voiceOn ? "Mute voice" : "Enable voice"}
                className="p-1.5 rounded-lg hover:bg-muted/40 transition-colors text-muted-foreground hover:text-foreground"
              >
                {voiceOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg hover:bg-muted/40 transition-colors text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {speaking && (
            <div className="flex items-center gap-2 px-4 py-2 bg-secondary/10 border-b border-border">
              <Volume2 className="w-3 h-3 text-secondary animate-pulse" />
              <div className="flex gap-0.5 items-end">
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

          {listening && (
            <div className="flex items-center gap-2 px-4 py-2 bg-red-500/10 border-b border-border">
              <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <p className="text-[10px] text-red-400 font-mono">Listening — speak now, release when done</p>
            </div>
          )}

          <div className="flex-1 h-80 overflow-y-auto px-4 py-3 space-y-3">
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
                  <span className="text-xs text-muted-foreground">
                    {aiLoadingMessage}
                  </span>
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

          <div className="px-3 pb-3 pt-2 border-t border-border bg-card/80">
            <div className="flex items-center gap-2">
              <button
                onMouseDown={startListening}
                onMouseUp={stopListening}
                onTouchStart={startListening}
                onTouchEnd={stopListening}
                disabled={loading}
                title={listening ? "Release to send" : "Hold to speak"}
                className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-150 disabled:opacity-40 ${
                  listening
                    ? "bg-red-500 text-white scale-110 shadow-lg shadow-red-500/30"
                    : "bg-muted hover:bg-primary/10 text-muted-foreground hover:text-primary border border-border"
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKey}
                placeholder={listening ? "Listening…" : "Type or hold mic to speak…"}
                disabled={loading || listening}
                maxLength={1000}
                className="flex-1 bg-muted/40 border border-border rounded-xl px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors disabled:opacity-60"
              />

              <button
                onClick={handleSendClick}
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
              KOJIE · {projectContext ? projectContext.name : "All projects"} · Secured
            </p>
          </div>
        </div>
      )}
    </>
  );
}
