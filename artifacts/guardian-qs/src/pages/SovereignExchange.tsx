/**
 * FAM-SXC — Sovereign Exchange Channel Dashboard
 * GP-#2280–#2289 · GP-NP-137 · "Sovereign Communications Integrity Chain"
 *
 * Simplicity: select a channel → type → Send & Seal
 * Protection: every message is Merkle-chained and CRTA-sealed; chain validity shown inline
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { getApiBase } from "@/lib/api";
import { useUser } from "@clerk/react";
import { isOfflineMode } from "@/lib/authContext";
import SiteMeta from "@/components/SiteMeta";

// ─── types ────────────────────────────────────────────────────────────────────
interface Channel {
  id: number;
  name: string;
  participants: string[];
  channel_type: string;
  crta_tag: string;
  created_by: string;
  created_at: string;
  message_count: string;
  last_message_at: string | null;
}

interface Message {
  id: number;
  sender_email: string;
  plaintext: string;
  crta_tag: string;
  prev_crta_tag: string;
  delivery_status: string;
  delivery_route: string;
  sent_at: string;
}

// ─── helpers ─────────────────────────────────────────────────────────────────
function shortTag(tag: string) { return tag.slice(0, 12) + "…"; }
function initials(email: string) {
  const [name] = email.split("@");
  const parts = name.split(/[._-]/);
  return parts.length >= 2
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : name.slice(0, 2).toUpperCase();
}
function timeLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

// ─── sub-components ───────────────────────────────────────────────────────────
function SealBadge({ tag, valid }: { tag: string; valid?: boolean }) {
  return (
    <span
      title={`CRTA: ${tag}`}
      className={`inline-flex items-center gap-1 text-[9px] font-mono px-1.5 py-0.5 rounded border cursor-help ${
        valid === false
          ? "bg-red-500/10 border-red-500/25 text-red-400"
          : "bg-emerald-500/8 border-emerald-500/20 text-emerald-500/70"
      }`}
    >
      <span className={`h-1 w-1 rounded-full ${valid === false ? "bg-red-400" : "bg-emerald-500"}`} />
      {shortTag(tag)}
    </span>
  );
}

function EncBadge() {
  return (
    <span className="inline-flex items-center gap-1 text-[9px] font-mono px-1.5 py-0.5 rounded border bg-violet-500/10 border-violet-500/20 text-violet-400/80">
      🔑 ML-KEM-768
    </span>
  );
}

// ─── New channel modal ────────────────────────────────────────────────────────
function NewChannelModal({ onClose, onCreated }: { onClose: () => void; onCreated: (ch: Channel) => void }) {
  const [name, setName] = useState("");
  const [participants, setParticipants] = useState("");
  const [type, setType] = useState<"direct" | "group" | "sovereign-ops">("direct");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const base = getApiBase();

  async function create() {
    if (!name.trim()) { setError("Channel name is required"); return; }
    setCreating(true); setError("");
    try {
      const res = await fetch(`${base}/sxc/channels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          participants: participants.split(/[\s,;]+/).filter(Boolean),
          channelType: type,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();
      onCreated(d.channel);
    } catch { setError("Failed to create channel"); }
    finally { setCreating(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-2xl p-6 w-full max-w-md">
        <h2 className="text-sm font-mono font-bold text-slate-200 mb-1">New Sovereign Channel</h2>
        <p className="text-[10px] font-mono text-slate-600 mb-4">Messages are Merkle-chained and CRTA-sealed at creation.</p>
        <div className="space-y-3">
          <div>
            <label className="text-[9px] font-mono tracking-widest uppercase text-slate-600 block mb-1">Channel Name</label>
            <input
              value={name} onChange={e => setName(e.target.value)}
              onKeyDown={e => e.key === "Enter" && create()}
              placeholder="e.g. Pi Fleet Operations"
              className="w-full bg-[#0a0d10] border border-[#2a2a3a] rounded-lg px-3 py-2.5 text-sm font-mono text-slate-200 placeholder-slate-700 focus:outline-none focus:border-emerald-500/40"
            />
          </div>
          <div>
            <label className="text-[9px] font-mono tracking-widest uppercase text-slate-600 block mb-1">Participants (email, comma-separated)</label>
            <input
              value={participants} onChange={e => setParticipants(e.target.value)}
              placeholder="alice@example.com, bob@example.com"
              className="w-full bg-[#0a0d10] border border-[#2a2a3a] rounded-lg px-3 py-2.5 text-xs font-mono text-slate-200 placeholder-slate-700 focus:outline-none focus:border-emerald-500/40"
            />
          </div>
          <div>
            <label className="text-[9px] font-mono tracking-widest uppercase text-slate-600 block mb-1">Channel Type</label>
            <div className="flex gap-2">
              {(["direct", "group", "sovereign-ops"] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  className={`flex-1 py-2 rounded-lg border text-[10px] font-mono font-bold transition-colors ${
                    type === t
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                      : "bg-[#0a0d10] border-[#2a2a3a] text-slate-600 hover:text-slate-400"
                  }`}
                >
                  {t === "direct" ? "Direct" : t === "group" ? "Group" : "Ops"}
                </button>
              ))}
            </div>
          </div>
          {error && <div className="text-xs text-red-400 font-mono">{error}</div>}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-lg border border-[#2a2a3a] text-xs font-mono text-slate-500 hover:text-slate-300 transition-colors">Cancel</button>
            <button
              onClick={create} disabled={creating || !name.trim()}
              className={`flex-1 py-2.5 rounded-lg border text-xs font-mono font-bold transition-all ${
                creating || !name.trim()
                  ? "bg-emerald-500/5 border-emerald-500/15 text-emerald-500/30 cursor-not-allowed"
                  : "bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
              }`}
            >
              {creating ? "Sealing…" : "Create & Seal →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────
export default function SovereignExchange() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const currentEmail = user?.primaryEmailAddress?.emailAddress ?? "operator@local";

  const [channels, setChannels]         = useState<Channel[]>([]);
  const [selectedId, setSelectedId]     = useState<number | null>(null);
  const [messages, setMessages]         = useState<Message[]>([]);
  const [chainValid, setChainValid]     = useState<boolean>(true);
  const [composing, setComposing]       = useState("");
  const [sending, setSending]           = useState(false);
  const [showNew, setShowNew]           = useState(false);
  const [loadingMsgs, setLoadingMsgs]   = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const base = getApiBase();

  const loadChannels = useCallback(async () => {
    try {
      const res = await fetch(`${base}/sxc/channels`);
      if (!res.ok) return;
      const d = await res.json();
      setChannels(d.channels ?? []);
    } catch { /* nothing */ }
  }, [base]);

  const loadMessages = useCallback(async (chId: number) => {
    setLoadingMsgs(true);
    try {
      const res = await fetch(`${base}/sxc/channels/${chId}/messages`);
      if (!res.ok) return;
      const d = await res.json();
      setMessages(d.messages ?? []);
      setChainValid(d.chainValid ?? true);
    } catch { /* nothing */ }
    finally { setLoadingMsgs(false); }
  }, [base]);

  useEffect(() => { loadChannels(); }, [loadChannels]);

  useEffect(() => {
    if (selectedId !== null) loadMessages(selectedId);
    else setMessages([]);
  }, [selectedId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    if (!composing.trim() || selectedId === null || sending) return;
    setSending(true);
    try {
      const res = await fetch(`${base}/sxc/channels/${selectedId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plaintext: composing.trim() }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setComposing("");
      await loadMessages(selectedId);
      await loadChannels();
    } catch { /* nothing */ }
    finally { setSending(false); }
  }

  const selectedChannel = channels.find(c => c.id === selectedId) ?? null;
  const participants: string[] = Array.isArray(selectedChannel?.participants)
    ? (selectedChannel!.participants as unknown as string[])
    : [];

  return (
    <div className="command-readable min-h-screen bg-[#080b0d] text-slate-200 flex flex-col">
      <SiteMeta title="Sovereign Exchange — Guardian Posse" description="Manage sovereign data exchange and trusted transactions." />
      {showNew && (
        <NewChannelModal
          onClose={() => setShowNew(false)}
          onCreated={ch => { setChannels(prev => [ch, ...prev]); setSelectedId(ch.id); setShowNew(false); }}
        />
      )}

      {/* ── Top bar ──────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-[#1a1a24] flex-shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-mono font-bold text-slate-100">Sovereign Exchange</h1>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border bg-emerald-500/10 border-emerald-500/20 text-emerald-500/70 tracking-widest">
              FAM-SXC · GP-#2280–#2289
            </span>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border bg-amber-500/10 border-amber-500/15 text-amber-500/60 tracking-widest">
              GP-NP-137 · PATENT PENDING
            </span>
          </div>
          <p className="text-[10px] text-slate-600 font-mono">Merkle-chained · CRTA-sealed · Pi-relay routed</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <EncBadge />
          {!chainValid && (
            <span className="text-[9px] font-mono px-2 py-0.5 rounded border bg-red-500/15 border-red-500/30 text-red-400 animate-pulse font-bold">
              ⚠ CHAIN BREAK
            </span>
          )}
        </div>
      </div>

      {/* ── Body: sidebar + thread ──────────────────────────────────────────── */}
      <div className="flex flex-1 min-h-0">

        {/* Sidebar — channel list */}
        <div className="w-60 flex-shrink-0 border-r border-[#1a1a24] flex flex-col">
          <div className="p-3 border-b border-[#1a1a24]">
            <button
              onClick={() => setShowNew(true)}
              className="w-full py-2 rounded-lg border border-emerald-500/25 bg-emerald-500/8 text-emerald-400 text-[10px] font-mono font-bold tracking-widest hover:bg-emerald-500/15 transition-colors"
            >
              + New Channel
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {channels.length === 0 ? (
              <div className="p-4 text-center">
                <div className="text-2xl mb-2 opacity-30">🔒</div>
                <div className="text-[10px] font-mono text-slate-600">No channels yet</div>
                <div className="text-[9px] font-mono text-slate-700 mt-1">Create one to start a sealed conversation</div>
              </div>
            ) : (
              channels.map(ch => {
                const isActive = ch.id === selectedId;
                const typeColor = ch.channel_type === "sovereign-ops"
                  ? "text-amber-400/70"
                  : ch.channel_type === "group"
                    ? "text-blue-400/70"
                    : "text-emerald-500/60";
                return (
                  <button
                    key={ch.id}
                    onClick={() => setSelectedId(ch.id)}
                    className={`w-full text-left px-3 py-3 border-b border-[#1a1a24] transition-colors ${
                      isActive ? "bg-[#0f1316]" : "hover:bg-[#0a0d10]"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className={`text-[9px] font-mono ${typeColor}`}>
                        {ch.channel_type === "sovereign-ops" ? "⚡" : ch.channel_type === "group" ? "◆" : "◈"}
                      </span>
                      <span className="text-xs font-mono text-slate-300 truncate font-medium">{ch.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-mono text-slate-700">{ch.message_count} msg</span>
                      {ch.last_message_at && (
                        <>
                          <span className="text-[9px] text-slate-800">·</span>
                          <span className="text-[9px] font-mono text-slate-700">{timeLabel(ch.last_message_at)}</span>
                        </>
                      )}
                    </div>
                    {isActive && (
                      <div className="mt-1">
                        <SealBadge tag={ch.crta_tag} />
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Sidebar footer — identity */}
          <div className="p-3 border-t border-[#1a1a24]">
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-[9px] font-mono font-bold text-emerald-400">
                {initials(currentEmail)}
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-mono text-slate-500 truncate">{currentEmail}</div>
                <div className="text-[8px] font-mono text-slate-700">SXCC · Identity attested</div>
              </div>
            </div>
          </div>
        </div>

        {/* Thread panel */}
        <div className="flex-1 flex flex-col min-w-0">
          {selectedChannel === null ? (
            /* Empty state */
            <div className="flex-1 flex items-center justify-center p-8">
              <div className="text-center max-w-xs">
                <div className="text-4xl mb-4 opacity-20">🔐</div>
                <div className="text-sm font-mono text-slate-400 mb-2">Select a channel to view the sealed thread</div>
                <div className="text-xs text-slate-600 leading-relaxed">
                  Every message is Merkle-chained — each one links cryptographically to the last.
                  No one can insert, delete, or modify a message without breaking the chain.
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Channel header */}
              <div className="px-4 py-3 border-b border-[#1a1a24] flex items-center gap-3 flex-shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-mono font-bold text-slate-100">{selectedChannel.name}</span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                      selectedChannel.channel_type === "sovereign-ops"
                        ? "bg-amber-500/10 border-amber-500/20 text-amber-400/80"
                        : selectedChannel.channel_type === "group"
                          ? "bg-blue-500/10 border-blue-500/20 text-blue-400/80"
                          : "bg-emerald-500/8 border-emerald-500/20 text-emerald-500/70"
                    }`}>
                      {selectedChannel.channel_type}
                    </span>
                    {chainValid ? (
                      <span className="text-[9px] font-mono text-emerald-500/50">chain intact ✓</span>
                    ) : (
                      <span className="text-[9px] font-mono text-red-400 animate-pulse font-bold">⚠ chain broken</span>
                    )}
                  </div>
                  <div className="text-[9px] font-mono text-slate-700">
                    {participants.join(", ") || selectedChannel.created_by}
                  </div>
                </div>
                <div className="ml-auto">
                  <a
                    href={`${base}/sxc/channels/${selectedChannel.id}/audit`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[9px] font-mono text-slate-600 hover:text-slate-400 border border-[#2a2a3a] rounded px-2 py-1 transition-colors"
                  >
                    Export Audit →
                  </a>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {loadingMsgs ? (
                  <div className="text-center text-xs font-mono text-slate-700 py-8">Loading sealed messages…</div>
                ) : messages.length === 0 ? (
                  <div className="text-center py-8">
                    <div className="text-2xl mb-2 opacity-20">💬</div>
                    <div className="text-xs font-mono text-slate-600">No messages yet — send the first sealed message below</div>
                  </div>
                ) : (
                  messages.map((msg, idx) => {
                    const isMe = msg.sender_email === currentEmail;
                    const prevOk = idx === 0 || msg.prev_crta_tag === messages[idx - 1].crta_tag;
                    return (
                      <div key={msg.id} className={`flex gap-2.5 ${isMe ? "flex-row-reverse" : ""}`}>
                        {/* Avatar */}
                        <div className={`h-7 w-7 rounded-full flex-shrink-0 flex items-center justify-center text-[9px] font-mono font-bold border ${
                          isMe
                            ? "bg-emerald-500/15 border-emerald-500/25 text-emerald-400"
                            : "bg-blue-500/10 border-blue-500/20 text-blue-400"
                        }`}>
                          {initials(msg.sender_email)}
                        </div>
                        {/* Bubble */}
                        <div className={`max-w-sm ${isMe ? "items-end" : "items-start"} flex flex-col gap-1`}>
                          <div className={`px-3 py-2.5 rounded-xl text-sm leading-relaxed ${
                            isMe
                              ? "bg-emerald-500/10 border border-emerald-500/15 text-slate-200 rounded-tr-sm"
                              : "bg-[#0f1316] border border-[#2a2a3a] text-slate-300 rounded-tl-sm"
                          }`}>
                            {msg.plaintext}
                          </div>
                          {/* Seal row */}
                          <div className={`flex items-center gap-1.5 ${isMe ? "flex-row-reverse" : ""}`}>
                            <SealBadge tag={msg.crta_tag} valid={prevOk} />
                            {!prevOk && (
                              <span className="text-[9px] font-mono text-red-400 font-bold">⚠ chain gap</span>
                            )}
                            <span className="text-[9px] text-slate-700 font-mono">{timeLabel(msg.sent_at)}</span>
                            {msg.delivery_route !== "direct" && (
                              <span className="text-[8px] text-slate-800 font-mono">via {msg.delivery_route}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Compose bar */}
              <div className="p-3 border-t border-[#1a1a24] flex-shrink-0">
                <div className="flex gap-2 items-end">
                  <div className="flex-1 relative">
                    <textarea
                      value={composing}
                      onChange={e => setComposing(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                      rows={composing.split("\n").length > 1 ? 3 : 1}
                      placeholder="Type a message… (Enter to send & seal, Shift+Enter for newline)"
                      className="w-full bg-[#0a0d10] border border-[#2a2a3a] rounded-xl px-4 py-3 pr-12 text-sm text-slate-200 placeholder-slate-700 focus:outline-none focus:border-emerald-500/40 font-sans resize-none transition-colors"
                    />
                    {composing.length > 0 && (
                      <div className="absolute bottom-2.5 right-3 text-[8px] font-mono text-slate-700">
                        {composing.length}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={send}
                    disabled={sending || !composing.trim()}
                    className={`flex-shrink-0 px-4 py-3 rounded-xl border text-xs font-mono font-bold transition-all ${
                      sending || !composing.trim()
                        ? "bg-emerald-500/5 border-emerald-500/10 text-emerald-500/30 cursor-not-allowed"
                        : "bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                    }`}
                  >
                    {sending ? "Sealing" : "Send & Seal"}
                  </button>
                </div>
                <div className="flex items-center gap-2 mt-1.5 px-1">
                  <EncBadge />
                  <span className="text-[8px] font-mono text-slate-700">
                    Each message is Merkle-chained to the previous · CRTA-sealed on send
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Invention footer ───────────────────────────────────────────────────── */}
      <div className="border-t border-[#1a1a24] px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-[8px] font-mono text-slate-800 tracking-widest uppercase">FAM-SXC Invention Registry · GP-#2280–#2289 · GP-NP-137</span>
          {[
            "SXCA Composer", "SXCB Relay Router", "SXCC Identity Attest",
            "SXCD Integrity Chain", "SXCE Receipt Sealer", "SXCF Key Exchange",
            "SXCG Group Governance", "SXCH Offline Queue", "SXCI Audit Export", "SXCQ Comms Report",
          ].map(m => (
            <span key={m} className="text-[8px] font-mono text-slate-800">{m}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
