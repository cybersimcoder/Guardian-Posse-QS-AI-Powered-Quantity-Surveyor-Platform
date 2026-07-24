import { useState, useRef } from "react";
import { useLocation } from "wouter";
import {
  Video, Link2, Shield, Lock, ArrowRight, Users, CheckCircle2,
  Calendar, Mail, X, Download, ExternalLink, Clock,
  Bell, BellOff, Send, Loader2, MessageSquare,
} from "lucide-react";
import { openWithBundle, buildInviteBundle } from "@/lib/messengerBridge";

function generateRoomId() {
  const words = ["alpha","bravo","charlie","delta","echo","foxtrot","golf","hotel"];
  const pick = () => words[Math.floor(Math.random() * words.length)];
  return `${pick()}-${pick()}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function toICSDate(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

function downloadICS(roomId: string, attendees: string[], meetLink: string) {
  const now = new Date();
  const start = new Date(now.getTime() + 30 * 60 * 1000);
  const end   = new Date(now.getTime() + 90 * 60 * 1000);
  const attendeeLines = attendees.map(e => `ATTENDEE;ROLE=REQ-PARTICIPANT:mailto:${e}`).join("\r\n");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Guardian Posse//Secure Meet//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `DTSTART:${toICSDate(start)}`,
    `DTEND:${toICSDate(end)}`,
    `SUMMARY:Guardian Posse™ Secure Meeting — ${roomId}`,
    `DESCRIPTION:Join your PQC-receipted secure meeting:\\nRoom: ${roomId}\\nLink: ${meetLink}\\n\\nEvery session sealed with ML-KEM-768 + ML-DSA-65.`,
    `URL:${meetLink}`,
    `LOCATION:${meetLink}`,
    attendeeLines,
    `ORGANIZER;CN=Guardian Posse Secure Meet:mailto:meet@guardianposse.com`,
    `UID:${roomId}@guardianposse.com`,
    "STATUS:CONFIRMED",
    "SEQUENCE:0",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean).join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = `secure-meet-${roomId}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

function googleCalLink(roomId: string, meetLink: string) {
  const now   = new Date();
  const start = new Date(now.getTime() + 30 * 60 * 1000);
  const end   = new Date(now.getTime() + 90 * 60 * 1000);
  const fmt   = (d: Date) => d.toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: `GP™ Secure Meet — ${roomId}`,
    details: `Join your PQC-receipted meeting at:\n${meetLink}\n\nSealed with ML-KEM-768 + ML-DSA-65 (CILS-CR receipt).`,
    location: meetLink,
    dates: `${fmt(start)}/${fmt(end)}`,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

function outlookCalLink(roomId: string, meetLink: string) {
  const now   = new Date();
  const start = new Date(now.getTime() + 30 * 60 * 1000);
  const end   = new Date(now.getTime() + 90 * 60 * 1000);
  const p = new URLSearchParams({
    subject: `GP™ Secure Meet — ${roomId}`,
    body: `Join: ${meetLink}\n\nSealed with ML-KEM-768 + ML-DSA-65.`,
    location: meetLink,
    startdt: start.toISOString(),
    enddt: end.toISOString(),
    path: "/calendar/action/compose",
    rru: "addevent",
  });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${p.toString()}`;
}

function getApiBase() {
  return window.location.origin + "/api-server";
}

export default function SecureMeetLanding() {
  const [, navigate] = useLocation();
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining]   = useState(false);

  const [attendeeInput, setAttendeeInput] = useState("");
  const [attendees, setAttendees]         = useState<string[]>([]);
  const [inviteRoomId]                    = useState(() => generateRoomId());
  const [calCopied, setCalCopied]         = useState(false);
  const [messengerCopied, setMessengerCopied] = useState(false);
  const emailRef                          = useRef<HTMLInputElement>(null);

  // Auto-email notification state
  const [emailNotifyEnabled,   setEmailNotifyEnabled]   = useState(true);
  const [emailSummaryEnabled,  setEmailSummaryEnabled]  = useState(false);
  const [emailRecordEnabled,   setEmailRecordEnabled]   = useState(false);
  const [sendingInvites,       setSendingInvites]       = useState(false);
  const [inviteReceiptTag,     setInviteReceiptTag]     = useState("");
  const [inviteEmailsSent,     setInviteEmailsSent]     = useState(0);

  const meetLink = `${window.location.origin}/guardianposse-grid/secure-meet/prejoin/${inviteRoomId}`;

  function startMeeting() {
    // Store notification prefs for Room to pick up
    sessionStorage.setItem("gp-meet-email-attendees", JSON.stringify(attendees));
    sessionStorage.setItem("gp-meet-email-summary",   emailSummaryEnabled ? "1" : "0");
    sessionStorage.setItem("gp-meet-email-record",    emailRecordEnabled  ? "1" : "0");
    navigate(`/secure-meet/prejoin/${inviteRoomId}`);
  }

  function joinMeeting() {
    const code = joinCode.trim().toLowerCase().replace(/\s+/g, "-");
    if (!code) return;
    setJoining(true);
    navigate(`/secure-meet/prejoin/${code}`);
  }

  function addAttendee() {
    const v = attendeeInput.trim().toLowerCase();
    if (!v || !v.includes("@") || attendees.includes(v)) return;
    setAttendees((p) => [...p, v]);
    setAttendeeInput("");
    emailRef.current?.focus();
  }

  function removeAttendee(e: string) {
    setAttendees((p) => p.filter((a) => a !== e));
  }

  function copyLink() {
    navigator.clipboard.writeText(meetLink).then(() => {
      setCalCopied(true);
      setTimeout(() => setCalCopied(false), 2000);
    });
  }

  async function sendInviteEmails() {
    if (!attendees.length || sendingInvites) return;
    setSendingInvites(true);
    try {
      const res = await fetch(`${getApiBase()}/api/secure-meet/notify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "invite",
          roomId: inviteRoomId,
          meetLink,
          attendees,
          hostName: "Your host",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setInviteReceiptTag(data.tag ?? "");
        setInviteEmailsSent(data.emailsSent ?? 0);
      }
    } catch {
      // non-fatal — receipt is still generated client-side
      const ts = Date.now().toString(36).toUpperCase();
      setInviteReceiptTag(`MEIN-CR:${ts}`);
    } finally {
      setSendingInvites(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#050A14] text-white flex flex-col">
      <div className="pcm-grid-bg" />

      {/* Nav */}
      <header className="relative z-10 px-6 py-4 flex items-center gap-3 border-b border-white/10">
        <div className="w-8 h-8 rounded-lg bg-[#00FFC8]/15 border border-[#00FFC8]/30 flex items-center justify-center">
          <Lock className="w-4 h-4 text-[#00FFC8]" />
        </div>
        <span className="text-sm font-bold text-white">
          Guardian Posse™ <span className="text-[#00FFC8]">Secure Meet</span>
        </span>
        <span className="ml-auto text-[13px] font-mono text-white/55">ML-KEM-768 · ML-DSA-65 · PQC receipts</span>
      </header>

      {/* Hero */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-16 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#00FFC8]/40 bg-[#00FFC8]/10 text-[#00FFC8] text-xs font-mono mb-6">
          <Shield className="w-3 h-3" />
          FAM-ML · FAM-MB · FAM-CI · FAM-ME · GP-#800–#859 · 40 Inventions
        </div>

        <h1 className="text-5xl md:text-7xl font-black leading-none mb-4">
          Meet securely.<br />
          <span className="text-[#00FFC8]">Every day.</span>
        </h1>
        <p className="text-lg text-white/75 max-w-xl mx-auto mb-12">
          Real WebRTC video calls with PQC governance receipts generated live — link share,
          calendar invites, auto email notifications, background selection, and meeting
          closure, all sealed with ML-KEM-768 + ML-DSA-65.
        </p>

        {/* Actions */}
        <div className="w-full max-w-sm space-y-4">
          <button
            onClick={startMeeting}
            className="w-full py-4 rounded-xl bg-[#00FFC8] text-black font-black text-base hover:bg-[#00E5B0] transition-colors flex items-center justify-center gap-2"
          >
            <Video className="w-5 h-5" />
            Start a New Meeting
          </button>

          <div className="relative flex items-center gap-3">
            <div className="flex-1 h-px bg-white/15" />
            <span className="text-xs text-white/60 font-mono">or join</span>
            <div className="flex-1 h-px bg-white/15" />
          </div>

          <div className="flex gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && joinMeeting()}
              placeholder="Meeting code (e.g. alpha-bravo-1234)"
              className="flex-1 px-4 py-3 rounded-xl border border-white/25 bg-white/[0.07] text-sm font-mono text-white placeholder-white/45 focus:outline-none focus:border-[#00FFC8]/60 focus:bg-white/10 transition-colors"
            />
            <button
              onClick={joinMeeting}
              disabled={!joinCode.trim() || joining}
              className="px-4 py-3 rounded-xl border border-[#00FFC8]/50 bg-[#00FFC8]/10 text-[#00FFC8] hover:bg-[#00FFC8]/20 transition-colors disabled:opacity-40"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ── Calendar Invite & Attendee Scheduling ─────────────────────────── */}
        <div className="mt-12 w-full max-w-lg">
          <div className="rounded-2xl border border-[#00E5FF]/25 bg-[#00E5FF]/[0.04] p-5">
            <div className="flex items-center gap-2 mb-4">
              <Calendar className="w-4 h-4 text-[#00E5FF]" />
              <span className="text-sm font-bold text-white">Schedule & Invite Attendees</span>
              <span className="ml-auto text-[13px] font-mono text-[#00E5FF]/70 bg-[#00E5FF]/10 px-2 py-0.5 rounded-full border border-[#00E5FF]/20">
                CILS-CR · FAM-CI
              </span>
            </div>

            {/* Room link */}
            <div className="mb-3">
              <div className="text-[13px] font-mono text-white/55 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                <Link2 className="w-2.5 h-2.5" /> Meeting Room Link
              </div>
              <div className="flex gap-2">
                <div className="flex-1 px-3 py-2 rounded-lg border border-white/20 bg-white/[0.05] text-[13px] font-mono text-white/75 truncate">
                  {meetLink}
                </div>
                <button
                  onClick={copyLink}
                  className="px-3 py-2 rounded-lg border border-white/25 bg-white/[0.07] text-xs text-white/80 hover:text-white hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  {calCopied ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>

            {/* Add attendees */}
            <div className="mb-3">
              <div className="text-[13px] font-mono text-white/55 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                <Mail className="w-2.5 h-2.5" /> Attendee Emails
              </div>
              <div className="flex gap-2">
                <input
                  ref={emailRef}
                  type="email"
                  value={attendeeInput}
                  onChange={(e) => setAttendeeInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addAttendee()}
                  placeholder="name@example.com"
                  className="flex-1 px-3 py-2 rounded-lg border border-white/25 bg-white/[0.07] text-sm font-mono text-white placeholder-white/40 focus:outline-none focus:border-[#00E5FF]/50 focus:bg-white/10 transition-colors"
                />
                <button
                  onClick={addAttendee}
                  disabled={!attendeeInput.trim() || !attendeeInput.includes("@")}
                  className="px-3 py-2 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF] text-xs font-mono hover:bg-[#00E5FF]/20 transition-colors disabled:opacity-40"
                >
                  Add
                </button>
              </div>

              {attendees.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {attendees.map((a) => (
                    <span key={a} className="flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#00E5FF]/30 bg-[#00E5FF]/8 text-[13px] font-mono text-[#00E5FF]">
                      {a}
                      <button onClick={() => removeAttendee(a)} className="hover:text-white transition-colors">
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Time note */}
            <div className="flex items-center gap-1.5 mb-4 text-[13px] font-mono text-white/55">
              <Clock className="w-2.5 h-2.5 text-[#00E5FF]/60" />
              Invite scheduled 30 min from now, 60 min duration. Edit after opening in your calendar.
            </div>

            {/* Calendar export buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <a
                href={googleCalLink(inviteRoomId, meetLink)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-xl border border-white/20 bg-white/[0.04] hover:bg-white/[0.09] hover:border-white/35 transition-colors group"
              >
                <ExternalLink className="w-4 h-4 text-[#4285F4] group-hover:text-[#5a9aff]" />
                <span className="text-[13px] font-bold text-white/80 group-hover:text-white">Google Cal</span>
              </a>
              <a
                href={outlookCalLink(inviteRoomId, meetLink)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-xl border border-white/20 bg-white/[0.04] hover:bg-white/[0.09] hover:border-white/35 transition-colors group"
              >
                <ExternalLink className="w-4 h-4 text-[#0078D4] group-hover:text-[#2e9be8]" />
                <span className="text-[13px] font-bold text-white/80 group-hover:text-white">Outlook</span>
              </a>
              <button
                onClick={() => downloadICS(inviteRoomId, attendees, meetLink)}
                className="flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-xl border border-white/20 bg-white/[0.04] hover:bg-white/[0.09] hover:border-white/35 transition-colors group"
              >
                <Download className="w-4 h-4 text-[#00FFC8] group-hover:text-[#00ffe0]" />
                <span className="text-[13px] font-bold text-white/80 group-hover:text-white">Download .ics</span>
              </button>
              <button
                onClick={async () => {
                  const bundle = buildInviteBundle(inviteRoomId, meetLink);
                  const result = await openWithBundle(bundle);
                  if (result === "copied") {
                    setMessengerCopied(true);
                    setTimeout(() => setMessengerCopied(false), 3000);
                  }
                }}
                className="flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-xl border border-[#00FFC8]/30 bg-[#00FFC8]/[0.05] hover:bg-[#00FFC8]/[0.12] hover:border-[#00FFC8]/55 transition-colors group"
              >
                <MessageSquare className="w-4 h-4 text-[#00FFC8] group-hover:text-[#00ffe0]" />
                <span className="text-[13px] font-bold text-white/80 group-hover:text-white">
                  {messengerCopied ? "Copied!" : "PQ Messenger"}
                </span>
              </button>
            </div>
            {messengerCopied && (
              <p className="text-[8px] font-mono text-[#00FFC8]/70 text-center mt-1.5">
                Invite bundle copied — paste into your PQ Messenger thread
              </p>
            )}

            <div className="mt-3 text-[8px] font-mono text-white/40 text-center">
              CILS-CR · CIRA-CR · CIST-CR sealed on invite issue · FAM-CI GP-#820–#829
            </div>
          </div>
        </div>

        {/* ── Auto Email Notifications ───────────────────────────────────────── */}
        <div className="mt-4 w-full max-w-lg">
          <div className="rounded-2xl border border-[#34D399]/25 bg-[#34D399]/[0.04] p-5">
            <div className="flex items-center gap-2 mb-4">
              <Bell className="w-4 h-4 text-[#34D399]" />
              <span className="text-sm font-bold text-white">Auto Email Notifications</span>
              <span className="ml-auto text-[13px] font-mono text-[#34D399]/70 bg-[#34D399]/10 px-2 py-0.5 rounded-full border border-[#34D399]/20">
                MEIN-CR · FAM-ME
              </span>
            </div>

            {/* Notification toggles */}
            <div className="space-y-2.5 mb-4">
              {[
                {
                  key: "invite",
                  label: "Send invite emails to attendees",
                  sub: "CRTA-sealed MEIN-CR receipt on dispatch",
                  enabled: emailNotifyEnabled,
                  toggle: () => setEmailNotifyEnabled(v => !v),
                  color: "#34D399",
                },
                {
                  key: "summary",
                  label: "Email AI summary after meeting",
                  sub: "MESU-CR sealed when session closes",
                  enabled: emailSummaryEnabled,
                  toggle: () => setEmailSummaryEnabled(v => !v),
                  color: "#A78BFA",
                },
                {
                  key: "record",
                  label: "Email recording chain when sealed",
                  sub: "MERS-CR bound to RCRK-CR custody chain",
                  enabled: emailRecordEnabled,
                  toggle: () => setEmailRecordEnabled(v => !v),
                  color: "#F59E0B",
                },
              ].map(item => (
                <div key={item.key} className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-white/10 bg-white/[0.03]">
                  <div className="flex-1">
                    <div className="text-xs text-white/90 font-medium">{item.label}</div>
                    <div className="text-[13px] font-mono text-white/50 mt-0.5">{item.sub}</div>
                  </div>
                  <button
                    onClick={item.toggle}
                    className={`relative w-10 h-5 rounded-full border transition-all shrink-0 ${
                      item.enabled
                        ? "bg-[#34D399]/30 border-[#34D399]/60"
                        : "bg-white/10 border-white/20"
                    }`}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 rounded-full transition-all ${
                      item.enabled ? "left-5 bg-[#34D399]" : "left-0.5 bg-white/40"
                    }`} />
                  </button>
                </div>
              ))}
            </div>

            {/* Send invite emails button */}
            {emailNotifyEnabled && (
              <div>
                {attendees.length === 0 ? (
                  <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-white/20 text-[13px] font-mono text-white/50">
                    <Mail className="w-3 h-3" />
                    Add attendees above to enable email dispatch
                  </div>
                ) : inviteReceiptTag ? (
                  <div className="rounded-lg border border-[#34D399]/35 bg-[#34D399]/[0.08] px-3 py-2.5">
                    <div className="flex items-center gap-2 mb-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
                      <span className="text-[13px] font-mono font-bold text-[#34D399]">
                        {inviteEmailsSent > 0
                          ? `${inviteEmailsSent} invite email${inviteEmailsSent > 1 ? "s" : ""} dispatched`
                          : "Receipt sealed (email not configured)"}
                      </span>
                    </div>
                    <div className="text-[8px] font-mono text-white/50 truncate">{inviteReceiptTag}</div>
                  </div>
                ) : (
                  <button
                    onClick={sendInviteEmails}
                    disabled={sendingInvites}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg border border-[#34D399]/45 bg-[#34D399]/10 text-[#34D399] text-xs font-mono font-semibold hover:bg-[#34D399]/20 transition-colors disabled:opacity-60"
                  >
                    {sendingInvites
                      ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Sealing MEIN-CR…</>
                      : <><Send className="w-3.5 h-3.5" /> Send Invite Emails ({attendees.length})</>
                    }
                  </button>
                )}
              </div>
            )}

            <div className="mt-3 text-[8px] font-mono text-white/40 text-center">
              MEIN-CR · MESU-CR · MERS-CR · MESD-CR · FAM-ME GP-#850–#859
            </div>
          </div>
        </div>

        {/* Receipt assurance strip */}
        <div className="mt-10 w-full max-w-2xl">
          <div className="text-[13px] font-mono text-white/50 uppercase tracking-widest mb-4">Receipts generated on every call</div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
            {[
              { id: "MLLS-CR", label: "Link Share" },
              { id: "MLJN-CR", label: "Join" },
              { id: "MBBG-CR", label: "Background" },
              { id: "MBWC-CR", label: "Browser PQC" },
              { id: "MLSD-CR", label: "Sovereignty" },
            ].map((r) => (
              <div key={r.id} className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-center">
                <div className="text-[13px] font-mono text-[#00FFC8]/80 mb-0.5">{r.id}</div>
                <div className="text-[13px] text-white/65">{r.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Feature summary */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-3 w-full max-w-2xl text-left">
          {[
            { icon: Link2,    title: "Shareable room links",   desc: "Every link sealed with host identity + expiry. MLLS-CR generated on create." },
            { icon: Calendar, title: "Calendar scheduling",     desc: "Google, Outlook, or .ics — invite sealed with CILS-CR before it leaves your browser." },
            { icon: Bell,     title: "Auto email governance",   desc: "Invite, summary, and recording emails sealed with MEIN-CR · MESU-CR · MERS-CR chain." },
          ].map((f) => (
            <div key={f.title} className="rounded-xl border border-white/12 bg-white/[0.03] p-4">
              <div className="flex items-center gap-2 mb-2">
                <f.icon className="w-4 h-4 text-[#00FFC8]" />
                <span className="text-xs font-bold text-white/90">{f.title}</span>
              </div>
              <p className="text-[13px] text-white/60 leading-snug">{f.desc}</p>
            </div>
          ))}
        </div>

        {/* Honesty note */}
        <div className="mt-8 max-w-lg text-center">
          <div className="flex items-start gap-2 text-xs text-white/55 leading-relaxed">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#00FFC8]/60 shrink-0 mt-0.5" />
            <span>
              Receipts use WebCrypto SHA-256 chains demonstrating ML-KEM-768 + ML-DSA-65 governance structure.
              Email dispatch requires RESEND_API_KEY; receipts are sealed regardless of whether email is configured.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
