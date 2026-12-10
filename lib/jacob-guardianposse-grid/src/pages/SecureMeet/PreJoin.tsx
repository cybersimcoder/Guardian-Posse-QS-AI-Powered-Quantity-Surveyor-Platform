import { useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "wouter";
import { MeetingShell } from "./MeetingShell";
import { meetingLocalPath, parseMeetingCode, readMeetingPreferences, saveMeetingPreferences } from "./meetingFlow";
import { useMeetingMedia } from "./useMeetingMedia";
import { isPrivateMeeting } from "./privateMeetingApi";
import { CloudMeetingBoundary, PrivateMeetingAccess } from "./PrivateMeetingControls";

export default function SecureMeetPreJoin() {
  const { roomId = "" } = useParams<{ roomId: string }>();
  return isPrivateMeeting(roomId) ? <CloudMeetingBoundary><PrivateMeetingAccess roomId={roomId}>
    {access => <PreJoinBody key={access.identityKey} privateRoom />}</PrivateMeetingAccess></CloudMeetingBoundary> : <PreJoinBody />;
}
function PreJoinBody({ privateRoom = false }: { privateRoom?: boolean }) {
  const { roomId = "" } = useParams<{ roomId: string }>();
  const [, navigate] = useLocation();
  const valid = parseMeetingCode(roomId) === roomId;
  const [saved] = useState(() => readMeetingPreferences(roomId));
  const [name, setName] = useState(saved?.name || "You");
  const [joinError, setJoinError] = useState("");
  const media = useMeetingMedia(saved ?? { mic: true, cam: true, name: "You" });
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = media.stream;
  }, [media.stream]);
  function join() {
    if (!valid || !media.ready) return;
    try {
      saveMeetingPreferences(roomId, { ...media.choices, name });
      media.stop();
      navigate(meetingLocalPath(roomId, "room"));
    } catch { setJoinError("Browser session storage is unavailable. Enable it to preserve your device choices before joining."); }
  }
  return <MeetingShell step="Check devices" roomId={valid ? roomId : undefined}>
    <main className="jm-container">
      <h1>Check your camera and microphone</h1>
      <p className="jm-muted">Nothing is captured until you enable devices. Your choices carry into the room. Joining listen only does not request capture.</p>
      {!valid ? <p role="alert" className="jm-error">Invalid meeting code. Return to Secure Comms and enter a valid room link or code.</p> :
        <div className="jm-grid">
          <section className="jm-panel">
            <div className="jm-stage">
              <video ref={video} autoPlay muted playsInline aria-hidden={!media.choices.cam || !media.stream?.getVideoTracks().length} aria-label="Your camera preview" />
              {(!media.stream || !media.choices.cam) && <div className="jm-stage-message">
                {media.phase === "requesting" ? "Waiting for browser device permission…" : "Camera preview is off"}
              </div>}
            </div>
            <div className="jm-controls">
              <button className="jm-button" aria-pressed={media.choices.mic}
                onClick={() => media.choose("mic", !media.choices.mic)}>Microphone {media.choices.mic ? "on" : "off"}</button>
              <button className="jm-button" aria-pressed={media.choices.cam}
                onClick={() => media.choose("cam", !media.choices.cam)}>Camera {media.choices.cam ? "on" : "off"}</button>
            </div>
            {media.error && <p role="alert" className="jm-error">{media.error}</p>}
            <div className="jm-controls">
              <button className="jm-button jm-primary" disabled={media.phase === "requesting"}
                onClick={() => void media.start()}>{media.phase === "requesting" ? "Permission pending" : media.phase === "error" ? "Retry devices" : "Enable or apply device choices"}</button>
              <button className="jm-button" onClick={media.listenOnly}>Listen only</button>
            </div>
            {media.phase === "requesting" && <button className="jm-button" onClick={media.stop}>Cancel device request</button>}
            <p className="jm-muted" role="status">{media.ready ? "Device choices ready. Join when you are ready." : "Enable your selected devices, or choose listen only."}</p>
          </section>
          <section className="jm-panel jm-form">
            <label htmlFor="meeting-display-name">Local display label</label>
            <input id="meeting-display-name" value={name} maxLength={80} onChange={e => setName(e.target.value)} />
            <p className="jm-note">{privateRoom
              ? "Only the two approved workspace accounts may join. This label is local only; it cannot supply signaling identity. Non-CUI only."
              : "This is a display label, not verified identity. Anyone with this room link can join, up to two participants. Use only approved non-CUI discussion."}</p>
            <button className="jm-button jm-primary" disabled={!media.ready} onClick={join}>Join meeting</button>
            {joinError && <p role="alert" className="jm-error">{joinError}</p>}
            <p className="jm-muted">The room reconnects the selected devices after you join. If permissions change, you can retry or return here. Post-quantum media protection is not verified.</p>
          </section>
        </div>}
    </main>
  </MeetingShell>;
}
