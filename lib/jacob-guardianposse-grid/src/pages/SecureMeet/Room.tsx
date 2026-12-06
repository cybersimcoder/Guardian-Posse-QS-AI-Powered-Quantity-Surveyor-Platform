import { useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "wouter";
import { MeetingShell } from "./MeetingShell";
import { clearMeetingPreferences, meetingJoinLink, meetingLocalPath, parseMeetingCode, readMeetingPreferences } from "./meetingFlow";
import { useMeetingMedia } from "./useMeetingMedia";
import { useMeetingCall } from "./useMeetingCall";
import { isPrivateMeeting } from "./privateMeetingApi";
import { CloudMeetingBoundary, PrivateMeetingAccess } from "./PrivateMeetingControls";
import type { MeetingTicketProvider } from "../../hooks/useMeetingSignal";
import { icePolicyDescription } from "./meetingIcePolicy";

export default function SecureMeetRoom() {
  const { roomId = "" } = useParams<{ roomId: string }>();
  return isPrivateMeeting(roomId) ? <CloudMeetingBoundary><PrivateMeetingAccess roomId={roomId}>
    {access => <RoomBody key={access.identityKey} getTicket={access.getTicket} revoke={access.revoke} canRevoke={access.canRevoke} />}
  </PrivateMeetingAccess></CloudMeetingBoundary> : <RoomBody />;
}
function RoomBody({ getTicket, revoke, canRevoke = false }: { getTicket?: MeetingTicketProvider; revoke?: () => Promise<void>; canRevoke?: boolean }) {
  const { roomId = "" } = useParams<{ roomId: string }>();
  const [, navigate] = useLocation();
  const valid = parseMeetingCode(roomId) === roomId;
  const [prefs] = useState(() => valid ? readMeetingPreferences(roomId) : null);
  const supported = typeof RTCPeerConnection !== "undefined";
  const [accessEnded, setAccessEnded] = useState("");
  const media = useMeetingMedia(prefs ?? { mic: false, cam: false, name: "You" }, !!prefs && supported && !accessEnded);
  const call = useMeetingCall(roomId, media.stream, valid && !!prefs && media.ready && supported && !accessEnded, getTicket);
  useEffect(() => {
    if (getTicket && call.error) { setAccessEnded(call.error); media.stop(); call.cleanup(); }
  }, [getTicket, call.error, media.stop, call.cleanup]);
  const local = useRef<HTMLVideoElement>(null), remote = useRef<HTMLVideoElement>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const [showEvents, setShowEvents] = useState(false);
  useEffect(() => { if (local.current) local.current.srcObject = call.screen || media.stream; }, [media.stream, call.screen]);
  useEffect(() => { if (remote.current) remote.current.srcObject = call.remote; }, [call.remote]);
  function exit(preview = false) {
    call.cleanup(); media.stop();
    try { clearMeetingPreferences(roomId); }
    finally { navigate(preview && valid ? meetingLocalPath(roomId, "prejoin") : "/secure-comms"); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(meetingJoinLink(roomId)); setCopyStatus(getTicket
      ? "Private link copied. Only the selected approved workspace account can join."
      : "Invite link copied. Sharing it allows another person to join."); }
    catch { setCopyStatus("Clipboard unavailable. Select and copy the room link below."); }
  }
  function downloadEvents() {
    const blob = new Blob([JSON.stringify({ kind: "unsigned-browser-observations",
      identityVerified: false, cuiAllowed: false, crossNetworkQualified: false,
      events: call.events, connectionSamples: call.evidence }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = "jacob-browser-meeting-events.json"; a.click(); URL.revokeObjectURL(url);
  }
  return <MeetingShell step="In meeting" roomId={valid ? roomId : undefined}>
    <main className="jm-container">
      {!valid ? <p className="jm-error" role="alert">Invalid meeting code.</p> : !prefs ? <section className="jm-panel">
        <h1>Check devices before joining</h1>
        <p className="jm-muted">No recent choices were saved for this room. Camera and microphone have not been requested.</p>
        <button className="jm-button jm-primary" onClick={() => navigate(meetingLocalPath(roomId, "prejoin"))}>Go to device preview</button>
      </section> : <>
        <h1>Meeting room</h1>
        {getTicket && <p role="status">Identity admission: {accessEnded ? "ended" : call.admitted ? "workspace-approved" : "pending"}. Media connectivity: {call.connected ? "connected" : "not connected"}.</p>}
        {accessEnded && <p role="alert" className="jm-error">{accessEnded}</p>}
        <p className={!supported || media.error || call.error ? "jm-error" : call.connected ? "jm-status" : "jm-status jm-waiting"} role="status">{accessEnded ? "Private access ended; media stopped" : !supported ? "This browser does not support WebRTC calling. Open a current Chrome, Firefox or Safari browser; this browser remains unqualified." :
          !media.ready ? "Preparing selected devices" : call.status}</p>
        <div className="jm-call-layout">
          <section className="jm-video-area" aria-label="Meeting video">
            <div className="jm-stage">
              <video ref={remote} autoPlay playsInline aria-hidden={!call.remote} aria-label="Remote participant video" />
              {!call.connected && <div className="jm-stage-message"><p>{call.signaling ? call.status : "No peer connection"}</p>
                <p className="jm-muted">A signaling connection alone is not a connected call.</p></div>}
            </div>
            <div className="jm-local">
              <video ref={local} autoPlay muted playsInline aria-hidden={!call.sharing && (!media.choices.cam || !media.stream?.getVideoTracks().length)} aria-label="Your local video" />
              {!call.sharing && (!media.choices.cam || !media.stream) && <div className="jm-stage-message">Camera off</div>}
              <span className="jm-local-label">{prefs.name}{call.sharing ? " · sharing screen" : " · you"}</span>
            </div>
            <div className="jm-controls">
              <button className="jm-button" aria-pressed={media.choices.mic}
                disabled={!media.stream?.getAudioTracks().length}
                onClick={() => media.choose("mic", !media.choices.mic)}>{media.choices.mic ? "Mute microphone" : "Unmute microphone"}</button>
              <button className="jm-button" aria-pressed={media.choices.cam}
                disabled={!media.stream?.getVideoTracks().length}
                onClick={() => media.choose("cam", !media.choices.cam)}>{media.choices.cam ? "Turn camera off" : "Turn camera on"}</button>
              <button className="jm-button" aria-pressed={call.sharing}
                disabled={call.sharePending || !call.sharing && (!call.connected || !media.stream?.getVideoTracks().length || !navigator.mediaDevices?.getDisplayMedia)}
                onClick={() => void call.share()}>{call.sharePending ? "Choosing screen…" : call.sharing ? "Stop screen sharing" : "Share screen"}</button>
              <button className="jm-button jm-danger" onClick={() => exit()}>Leave meeting</button>
            </div>
          </section>
          <aside className="jm-panel jm-form">
            <h2>Invite and connection</h2>
            <button className="jm-button jm-primary" onClick={() => void copy()}>Copy invite link</button>
            <label htmlFor="room-invite">Room link</label>
            <input id="room-invite" value={meetingJoinLink(roomId)} readOnly onFocus={e => e.currentTarget.select()} />
            {copyStatus && <p role="status">{copyStatus}</p>}
            <p className="jm-note">{getTicket
              ? "Private room: two explicitly approved active workspace accounts. Admission is separate from media connectivity. No CUI."
              : "Guest mode: two-person, link-access room. Identity is not verified. No CUI."} Media uses the browser WebRTC stack; PQC media protection and signed governance receipts are not established.</p>
            {canRevoke && <button className="jm-button jm-danger" disabled={!!accessEnded} onClick={() => void revoke?.()}>End private access for everyone</button>}
            <p className="jm-muted">{icePolicyDescription(call.iceProfile)} Screen sharing requires a connected peer, a selected camera track and browser support.</p>
            <button className="jm-button" onClick={() => exit(true)}>Change devices or reconnect</button>
          </aside>
        </div>
        {(media.error || call.error) && <section className="jm-panel">
          <p className="jm-error" role="alert">{media.error || call.error}</p>
          {media.error && <div className="jm-controls">
            <button className="jm-button" onClick={() => void media.start()}>Retry devices</button>
            <button className="jm-button" onClick={media.listenOnly}>Listen only</button>
          </div>}
        </section>}
        <section className="jm-panel">
          <button className="jm-button" aria-expanded={showEvents} onClick={() => setShowEvents(!showEvents)}>Browser session events ({call.events.length})</button>
          {showEvents && <div className="jm-events">
            <p className="jm-muted">Observed in this browser, unsigned and temporary. No media content, transcript, addresses, SDP, relay credentials, room link, remote identity proof or server audit receipt is exported. This list is lost on reload.</p>
            <button className="jm-button" disabled={!call.connected || call.evidencePending}
              onClick={() => void call.collectEvidence()}>{call.evidencePending ? "Checking connection…" : "Check connection evidence"}</button>
            <p className="jm-muted">{call.evidence.length} sanitized connection samples. Take two samples several seconds apart on each device. Counters alone do not prove audible audio, visible media or separate networks.</p>
            <button className="jm-button" onClick={downloadEvents}>Download browser events</button>
            <ol>{call.events.map(e => <li key={e.id}><time>{new Date(e.at).toLocaleTimeString()}</time> — {e.detail}</li>)}</ol>
          </div>}
        </section>
        <section className="jm-panel">
          <h2>Recording and transcript unavailable</h2>
          <p className="jm-muted">This room does not record, transcribe, generate AI summaries or automatically send email. No simulated transcript or recording receipt is presented as real activity.</p>
          <button className="jm-button" disabled>Recording unavailable</button>{" "}
          <button className="jm-button" disabled>Transcript unavailable</button>
          <p><a href="/sovereign-wl-composer/communications">Open authorized project communications</a> for separately approved workspace actions.</p>
        </section>
      </>}
    </main>
  </MeetingShell>;
}
