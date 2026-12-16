import { useMemo, useRef, useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { Video, ArrowRight, Copy, Download, ExternalLink, MessageSquare, X, Mail, RefreshCw } from "lucide-react";
import { openWithBundle, buildInviteBundle } from "@/lib/messengerBridge";
import { newMeetingCode, parseMeetingCode, meetingJoinLink, meetingLocalPath, meetingCalendar } from "./meetingFlow";
import { MeetingShell } from "./MeetingShell";
import { CloudMeetingBoundary, CreatePrivateMeeting } from "./PrivateMeetingControls";
import { meetingWorkspace } from "./privateMeetingApi";

type Msg = { kind: "status" | "error"; title: string; body: string } | null;

const UNAVAILABLE = [
  { key: "invite", label: "Email invitations to attendees", why: "Jacob does not send meeting email. Share the link yourself or use a calendar invite." },
  { key: "summary", label: "Meeting summary after the call", why: "No transcript or summary is produced by this meeting page." },
  { key: "record", label: "Recording and recording notices", why: "Meetings are not recorded here." },
];

export default function SecureMeetLanding() {
  const [, navigate] = useLocation();
  const [roomId, setRoomId] = useState(() => newMeetingCode());
  const link = useMemo(() => meetingJoinLink(roomId), [roomId]);

  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState("");
  const [showPrivate, setShowPrivate] = useState(false);
  const [attendeeInput, setAttendeeInput] = useState("");
  const [attendees, setAttendees] = useState<string[]>([]);
  const [msg, setMsg] = useState<Msg>(null);
  const [fallbackText, setFallbackText] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);

  const cal = useMemo(() => meetingCalendar(roomId, link, attendees), [roomId, link, attendees]);

  function start() { navigate(meetingLocalPath(roomId, "prejoin")); }

  function join(e: FormEvent) {
    e.preventDefault();
    const parsed = parseMeetingCode(joinCode);
    if (!parsed) {
      setJoinError("That is not a valid meeting code or link. Paste the full invite link or the code exactly as you received it.");
      return;
    }
    setJoinError("");
    navigate(meetingLocalPath(parsed, "prejoin", meetingWorkspace(joinCode)));
  }

  function addAttendee() {
    const v = attendeeInput.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
      setMsg({ kind: "error", title: "Attendee not added", body: "Enter one complete email address, for example name@company.com." });
      return;
    }
    if (!attendees.includes(v)) setAttendees(p => [...p, v]);
    setAttendeeInput("");
    setMsg(null);
    emailRef.current?.focus();
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(link);
      setFallbackText("");
      setMsg({ kind: "status", title: "Invite link copied", body: "Paste it into your own email, chat or calendar. Nothing was sent by Jacob." });
    } catch {
      setFallbackText(link);
      setMsg({ kind: "error", title: "Could not copy automatically", body: "Your browser blocked clipboard access. Select the link in the box below and copy it manually." });
    }
  }

  function downloadIcs() {
    try {
      const blob = new Blob([cal.ics], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `jacob-meeting-${roomId}.ics`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg({ kind: "status", title: "Calendar file downloaded", body: "Open it in your calendar app and send it from there. Jacob does not deliver or track invitations." });
    } catch {
      setMsg({ kind: "error", title: "Calendar file could not be created", body: "Use the Google or Outlook link instead, or copy the invite link." });
    }
  }

  async function copyForMessenger() {
    const bundle = buildInviteBundle(roomId, link);
    let result: "copied" | "failed" = "failed";
    try { result = await openWithBundle(bundle); } catch { result = "failed"; }
    if (result === "copied") {
      setFallbackText("");
      setMsg({ kind: "status", title: "Messenger text copied", body: "Paste it into your messenger conversation. Jacob did not send it." });
    } else {
      setFallbackText(bundle);
      setMsg({ kind: "error", title: "Messenger text was not copied", body: "Copy the text in the box below manually and paste it into your messenger." });
    }
  }

  return (
    <MeetingShell step="Start or join">
      <div className="jm-container">
        <button className="jm-button" aria-expanded={showPrivate} onClick={() => setShowPrivate(!showPrivate)}>Private workspace meeting</button>
        {showPrivate && <CloudMeetingBoundary><CreatePrivateMeeting /></CloudMeetingBoundary>}
        <section className="jm-hero">
          <div>
            <p className="jm-eyebrow">Jacob Meet</p>
            <h1>Talk it through. <span>Then get back to the work.</span></h1>
            <p className="jm-lede">Start a browser video meeting, share the link with your crew, or join with a code. You check your camera and microphone before anyone sees you.</p>
          </div>
        </section>

        <div className="jm-grid">
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem", minWidth: 0 }}>
            <section className="jm-panel" aria-labelledby="start-h">
              <p className="jm-eyebrow">New meeting</p>
              <h2 id="start-h">Start a meeting</h2>
              <p className="jm-muted" style={{ margin: "0 0 0.9rem" }}>Your meeting code is ready. Share the link now or after you join.</p>
              <div className="jm-link-box" data-testid="text-invite-link">{link}</div>
              <div className="jm-row" style={{ marginTop: "0.85rem" }}>
                <button type="button" className="jm-button jm-primary jm-lg jm-grow" onClick={start} data-testid="button-start-meeting">
                  <Video aria-hidden="true" /> Start meeting
                </button>
                <button type="button" className="jm-button jm-lg" onClick={copyInvite} data-testid="button-copy-invite">
                  <Copy aria-hidden="true" /> Copy invite link
                </button>
                <button type="button" className="jm-button jm-lg" onClick={() => { setRoomId(newMeetingCode()); setMsg(null); setFallbackText(""); }} data-testid="button-new-code">
                  <RefreshCw aria-hidden="true" /> New code
                </button>
              </div>
            </section>

            <section className="jm-panel" aria-labelledby="join-h">
              <p className="jm-eyebrow">Have an invite?</p>
              <h2 id="join-h">Join a meeting</h2>
              <form className="jm-form" onSubmit={join} noValidate style={{ marginTop: "0.75rem" }}>
                <label htmlFor="join-code">Meeting code or invite link</label>
                <div className="jm-row">
                  <input id="join-code" className="jm-grow" value={joinCode} onChange={e => { setJoinCode(e.target.value); setJoinError(""); }}
                    aria-invalid={!!joinError} aria-describedby={joinError ? "join-error" : undefined}
                    autoComplete="off" spellCheck={false} placeholder="Paste the code or link" data-testid="input-join-code" />
                  <button type="submit" className="jm-button jm-primary" disabled={!joinCode.trim()} data-testid="button-join">
                    Join <ArrowRight aria-hidden="true" />
                  </button>
                </div>
                {joinError && <p id="join-error" className="jm-error" role="alert" data-testid="text-join-error">{joinError}</p>}
              </form>
            </section>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem", minWidth: 0 }}>
            <section className="jm-panel" aria-labelledby="share-h">
              <p className="jm-eyebrow">Share</p>
              <h2 id="share-h">Calendar and messenger</h2>
              <p className="jm-muted" style={{ margin: "0 0 0.9rem" }}>These open or download standard invites. You send them from your own calendar or messenger.</p>
              <form className="jm-form" onSubmit={e => { e.preventDefault(); addAttendee(); }}>
                <label htmlFor="attendee">Attendees for the calendar file (optional)</label>
                <div className="jm-row">
                  <input id="attendee" ref={emailRef} type="email" className="jm-grow" value={attendeeInput}
                    onChange={e => setAttendeeInput(e.target.value)} placeholder="name@company.com" data-testid="input-attendee" />
                  <button type="submit" className="jm-button" disabled={!attendeeInput.trim()} data-testid="button-add-attendee">Add</button>
                </div>
              </form>
              {attendees.length > 0 && (
                <ul className="jm-row" style={{ listStyle: "none", padding: 0, margin: "0.75rem 0 0" }}>
                  {attendees.map(a => (
                    <li key={a} className="jm-chip" data-testid={`chip-attendee-${a}`}>
                      {a}
                      <button type="button" aria-label={`Remove ${a}`} onClick={() => setAttendees(p => p.filter(x => x !== a))}><X size={14} aria-hidden="true" /></button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="jm-row" style={{ marginTop: "0.9rem" }}>
                <a className="jm-button jm-grow" href={cal.googleUrl} target="_blank" rel="noopener noreferrer" data-testid="link-google-calendar">
                  <ExternalLink aria-hidden="true" /> Google Calendar
                </a>
                <a className="jm-button jm-grow" href={cal.outlookUrl} target="_blank" rel="noopener noreferrer" data-testid="link-outlook-calendar">
                  <ExternalLink aria-hidden="true" /> Outlook
                </a>
                <button type="button" className="jm-button jm-grow" onClick={downloadIcs} data-testid="button-download-ics">
                  <Download aria-hidden="true" /> Download .ics
                </button>
                <button type="button" className="jm-button jm-grow" onClick={() => void copyForMessenger()} data-testid="button-messenger">
                  <MessageSquare aria-hidden="true" /> Copy for messenger
                </button>
              </div>
              <p className="jm-note" style={{ marginTop: "0.9rem" }}>Calendar times default to 30 minutes from now for one hour. Adjust them in your calendar before sending.</p>
            </section>

            {msg && (
              <div className={msg.kind === "error" ? "jm-error" : "jm-status"} role={msg.kind === "error" ? "alert" : "status"} data-testid={`text-${msg.kind}`}>
                <strong>{msg.title}</strong>{msg.body}
              </div>
            )}
            {fallbackText && (
              <div className="jm-form">
                <label htmlFor="fallback">Copy this text manually</label>
                <textarea id="fallback" readOnly value={fallbackText} onFocus={e => e.currentTarget.select()} data-testid="textarea-copy-fallback" />
              </div>
            )}

            <section className="jm-panel" aria-labelledby="unavail-h">
              <p className="jm-eyebrow" style={{ color: "var(--jm-gold)" }}>Not available here</p>
              <h2 id="unavail-h">Email, summaries and recording</h2>
              <div className="jm-unavailable" style={{ marginTop: "0.75rem" }}>
                {UNAVAILABLE.map(u => (
                  <div key={u.key} className="jm-unavailable-row" data-testid={`row-unavailable-${u.key}`}>
                    <div style={{ flex: "1 1 14rem", minWidth: 0 }}>
                      <div style={{ fontWeight: 650 }}>{u.label}</div>
                      <div className="jm-muted" style={{ fontSize: "0.9rem" }}>{u.why}</div>
                    </div>
                    <span className="jm-badge">UNAVAILABLE</span>
                  </div>
                ))}
              </div>
              <p className="jm-muted" style={{ margin: "0.9rem 0 0", fontSize: "0.92rem" }}>
                <Mail size={16} aria-hidden="true" style={{ display: "inline", verticalAlign: "-3px", marginRight: 6 }} />
                Need authorized messages to a customer workspace? Use{" "}
                <a href="/sovereign-wl-composer/communications" data-testid="link-project-communications">project communications</a>.
              </p>
            </section>
          </div>
        </div>
      </div>
    </MeetingShell>
  );
}
