import { useCallback, useEffect, useRef, useState } from "react";
import { useMeetingSignal, type SignalMessage, type MeetingTicketProvider } from "../../hooks/useMeetingSignal";
import { stopStream } from "./useMeetingMedia";
import { newMeetingCode } from "./meetingFlow";
import { iceRecovery, parseMeetingIcePolicy, type MeetingIcePolicy } from "./meetingIcePolicy";
import { meetingConnectionEvidence } from "./meetingConnectionEvidence";

export interface CallEvent { id: string; at: string; detail: string }
export function useMeetingCall(room: string, stream: MediaStream | null, enabled: boolean, getTicket?: MeetingTicketProvider) {
  const [status, setStatus] = useState("Preparing devices");
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [sharing, setSharing] = useState(false);
  const [sharePending, setSharePending] = useState(false);
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [events, setEvents] = useState<CallEvent[]>([]);
  const policy = useRef<MeetingIcePolicy | null>(null);
  const [iceProfile, setIceProfile] = useState<MeetingIcePolicy["profile"]>();
  const [evidence, setEvidence] = useState<object[]>([]);
  const [evidencePending, setEvidencePending] = useState(false);
  const pc = useRef<RTCPeerConnection | null>(null);
  const negotiationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peer = useRef("");
  const candidates = useRef<RTCIceCandidateInit[]>([]);
  const sequence = useRef(Promise.resolve());
  const alive = useRef(false);
  const generation = useRef(0);
  const screenLease = useRef(0);
  const display = useRef<MediaStream | null>(null);
  const record = useCallback((detail: string) => {
    if (alive.current) setEvents(old => [{ id: newMeetingCode(), at: new Date().toISOString(), detail }, ...old].slice(0, 100));
  }, []);
  const closePeer = useCallback(() => {
    if (negotiationTimer.current) clearTimeout(negotiationTimer.current);
    negotiationTimer.current = null;
    if (pc.current) {
      pc.current.onconnectionstatechange = null; pc.current.onicecandidate = null; pc.current.ontrack = null;
      pc.current.close(); pc.current = null;
    }
    peer.current = ""; candidates.current = [];
    setConnected(false); setRemote(null);
  }, []);
  const cleanup = useCallback(() => {
    ++generation.current;
    ++screenLease.current; stopStream(display.current); display.current = null;
    setSharing(false); setSharePending(false); setScreen(null);
    closePeer();
  }, [closePeer]);
  const sender = () => pc.current?.getTransceivers().find(t => t.receiver.track.kind === "video")?.sender;
  const stopSharing = useCallback(async () => {
    ++screenLease.current;
    stopStream(display.current); display.current = null;
    setScreen(null); setSharing(false);
    try { await sender()?.replaceTrack(stream?.getVideoTracks()[0] ?? null); }
    catch { if (alive.current) setError("Could not restore the camera. Return to preview and rejoin."); }
  }, [stream]);
  // Assigned before socket callbacks can run; each message is serialized with SDP work.
  const handle = useRef<(m: SignalMessage) => Promise<void>>(async () => {});
  const signal = useMeetingSignal(enabled ? room : null, msg => {
    const current = generation.current;
    sequence.current = sequence.current.then(async () => {
      if (alive.current && current === generation.current) await handle.current(msg);
    }).catch(() => {
      if (alive.current && current === generation.current) {
        closePeer(); setError(`Call negotiation or network policy failed. ${iceRecovery(policy.current?.profile)}`); setStatus("Connection failed");
      }
    });
  }, getTicket);
  const createPeer = () => {
    closePeer();
    const config = parseMeetingIcePolicy(policy.current);
    const instance = new RTCPeerConnection({ iceServers: config.iceServers, iceTransportPolicy: config.iceTransportPolicy });
    pc.current = instance;
    negotiationTimer.current = setTimeout(() => {
      if (alive.current && pc.current === instance && instance.connectionState !== "connected") {
        closePeer(); setStatus("Peer connection timed out");
        setError(`The peer connection did not complete. ${iceRecovery(policy.current?.profile)}`);
      }
    }, 30_000);
    const tracks = stream?.getTracks() ?? [];
    tracks.forEach(t => instance.addTrack(t, stream!));
    for (const kind of ["audio", "video"] as const) {
      if (!tracks.some(t => t.kind === kind)) instance.addTransceiver(kind, { direction: "recvonly" });
    }
    instance.onicecandidate = e => {
      if (alive.current && instance === pc.current && e.candidate && peer.current) {
        try { signal.send({ type: "ice-candidate", targetId: peer.current, candidate: e.candidate.toJSON() }); } catch { /* socket error is already surfaced */ }
      }
    };
    instance.ontrack = e => {
      if (alive.current && instance === pc.current) setRemote(e.streams[0] ?? new MediaStream([e.track]));
    };
    instance.onconnectionstatechange = () => {
      if (!alive.current || pc.current !== instance) return;
      const state = instance.connectionState;
      setConnected(state === "connected");
      if (state === "connected") {
        if (negotiationTimer.current) clearTimeout(negotiationTimer.current);
        negotiationTimer.current = null;
        setStatus("Peer connection established"); setError(""); record(getTicket
          ? "Browser peer connection established; separate workspace admission required"
          : "Browser peer connection established; identity not verified");
      }
      if (state === "failed" || state === "disconnected") {
        setStatus("Peer connection interrupted"); setRemote(null);
        setError(`Could not maintain the peer connection. ${iceRecovery(policy.current?.profile)}`);
      }
    };
    return instance;
  };
  handle.current = async msg => {
    if (msg.type === "error") {
      setError(msg.code === "ROOM_FULL" ? "This room already has two participants." :
        msg.code === "ICE_POLICY_UNAVAILABLE" ? "The Hub's ICE policy is not configured correctly. Ask the operator to check the approved relay settings, then return to preview and rejoin." :
        "The signaling server rejected this room."); return;
    }
    if (msg.type === "joined") {
      policy.current = parseMeetingIcePolicy(msg.icePolicy); setIceProfile(policy.current.profile);
      setStatus(msg.peers.length ? "Waiting for peer negotiation" : "Waiting for another participant");
      record(`Network policy: ${policy.current.profile}; not cross-network qualification`);
      record(getTicket ? "Workspace-approved signaling admission; not proof of media connectivity" : "Joined link-access signaling room; not proof of a connected call");
      peer.current = msg.peers[0] ?? ""; return;
    }
    if (msg.type === "peer-joined") {
      const instance = createPeer(); peer.current = msg.participantId;
      const offer = await instance.createOffer();
      if (!alive.current || pc.current !== instance) return;
      await instance.setLocalDescription(offer);
      if (!alive.current || pc.current !== instance) return;
      signal.send({ type: "offer", targetId: peer.current, sdp: instance.localDescription });
      setStatus("Connecting to participant"); return;
    }
    if (msg.type === "peer-left") {
      if (msg.participantId === peer.current) {
        await stopSharing(); closePeer(); setStatus("Participant left; waiting for another participant"); record("Peer left signaling room");
      }
      return;
    }
    if (!("fromId" in msg) || msg.fromId !== peer.current) return;
    if (msg.type === "offer") {
      const pending = candidates.current.splice(0);
      const id = msg.fromId, instance = createPeer(); peer.current = id;
      candidates.current = pending;
      await instance.setRemoteDescription(msg.sdp);
      if (!alive.current || pc.current !== instance) return;
      const answer = await instance.createAnswer();
      if (!alive.current || pc.current !== instance) return;
      await instance.setLocalDescription(answer);
      if (!alive.current || pc.current !== instance) return;
      signal.send({ type: "answer", targetId: id, sdp: instance.localDescription });
    } else if (msg.type === "answer") {
      await pc.current?.setRemoteDescription(msg.sdp);
    } else if (msg.type === "ice-candidate") {
      if (pc.current?.remoteDescription) await pc.current.addIceCandidate(msg.candidate);
      else { if (candidates.current.length < 128) candidates.current.push(msg.candidate); }
    }
    if (pc.current?.remoteDescription) {
      for (const c of candidates.current.splice(0)) await pc.current.addIceCandidate(c);
    }
  };
  useEffect(() => {
    alive.current = true;
    if (enabled) setStatus("Connecting to signaling");
    return () => { alive.current = false; cleanup(); };
  }, [cleanup, enabled]);
  useEffect(() => {
    if (signal.error) { cleanup(); setStatus("Signaling disconnected"); }
  }, [signal.error, cleanup]);
  const collectEvidence = async () => {
    const instance = pc.current;
    if (!instance || instance.connectionState !== "connected" || evidencePending) return;
    setEvidencePending(true);
    try {
      const stats = await instance.getStats();
      if (!alive.current || pc.current !== instance) return;
      const snapshot = meetingConnectionEvidence(stats);
      setEvidence(old => [...old, {
        at: new Date().toISOString(), profile: policy.current?.profile,
        connectionState: instance.connectionState,
        iceConnectionState: instance.iceConnectionState,
        iceGatheringState: instance.iceGatheringState, ...snapshot,
      }].slice(-20));
      record("Sanitized connection counters sampled; not proof of media content or separate networks");
    } catch {
      if (alive.current && pc.current === instance) setError("Connection statistics are unavailable in this browser. Retry or record this case as unqualified.");
    } finally {
      if (alive.current) setEvidencePending(false);
    }
  };
  const share = async () => {
    if (sharePending) return;
    if (sharing) { await stopSharing(); return; }
    if (!connected || !stream?.getVideoTracks().length || !navigator.mediaDevices?.getDisplayMedia) {
      setError("Screen sharing needs a connected peer, a camera track enabled in preview and browser screen-sharing support."); return;
    }
    const request = ++screenLease.current;
    setSharePending(true);
    let result: MediaStream | null = null;
    try {
      result = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      if (!alive.current || request !== screenLease.current || !pc.current) { stopStream(result); return; }
      const track = result.getVideoTracks()[0];
      if (!track || !sender()) throw new Error("No screen sender");
      await sender()!.replaceTrack(track);
      if (!alive.current || request !== screenLease.current) { stopStream(result); return; }
      display.current = result; setScreen(result); setSharing(true); record("Screen sharing started by this browser");
      track.onended = () => { if (alive.current) void stopSharing(); };
    } catch {
      stopStream(result);
      if (alive.current && request === screenLease.current) setError("Screen sharing was canceled, denied or could not start. Your camera choice is unchanged.");
    } finally {
      if (alive.current && request === screenLease.current) setSharePending(false);
    }
  };
  return { status, connected, remote, sharing, sharePending, screen, events, share,
    iceProfile, evidence, evidencePending, collectEvidence,
    error: error || signal.error, signaling: signal.connected, admitted: signal.admitted, cleanup };
}
