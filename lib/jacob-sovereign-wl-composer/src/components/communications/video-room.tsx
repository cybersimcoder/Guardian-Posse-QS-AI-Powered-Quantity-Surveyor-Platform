import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PhoneOff, Video } from 'lucide-react';
import type { CommsMessage, CommsView } from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';

type Signal = (type: 'offer' | 'answer', sdp: string) => Promise<CommsView | null>;

/** Wait for full ICE gathering so the SDP carries all host candidates (no trickle, no STUN/TURN). */
function gathered(pc: RTCPeerConnection) {
  return new Promise<void>(resolve => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const done = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', done); resolve(); } };
    pc.addEventListener('icegatheringstatechange', done);
    setTimeout(() => { pc.removeEventListener('icegatheringstatechange', done); resolve(); }, 8000);
  });
}

export function VideoRoom({ message, isAuthor, onSignal, onEnd }: { message: CommsMessage; isAuthor: boolean; onSignal: Signal; onEnd: () => void }) {
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const appliedAnswer = useRef(false);
  const generation = useRef(0);
  const [state, setState] = useState<string>('not started');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const signalRef = useRef(onSignal); signalRef.current = onSignal;

  const terminate = useCallback((reason?: string) => {
    generation.current++;
    pcRef.current?.getSenders().forEach(s => s.track?.stop());
    pcRef.current?.close(); pcRef.current = null;
    streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null;
    if (localVideo.current) localVideo.current.srcObject = null;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    setState(reason ? 'closed' : 'not started');
    if (reason) setNote(reason);
  }, []);

  useEffect(() => () => terminate(), [terminate]);
  useEffect(() => {
    if (message.status !== 'active') terminate(`Session ${message.status}. Peer connection and camera closed.`);
  }, [message.status, terminate]);

  // Author applies the recipient answer exactly once.
  useEffect(() => {
    const pc = pcRef.current;
    if (!isAuthor || !pc || appliedAnswer.current || !message.answer || pc.signalingState !== 'have-local-offer') return;
    appliedAnswer.current = true;
    pc.setRemoteDescription({ type: 'answer', sdp: message.answer }).catch(() => terminate('The answer could not be applied. Create a new video session to retry.'));
  }, [isAuthor, message.answer, terminate]);

  const canJoin = message.status === 'active' && !pcRef.current && (isAuthor ? !message.offer : !!message.offer && !message.answer);

  async function join() {
    const attempt = ++generation.current;
    setBusy(true); setNote('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (generation.current !== attempt) { stream.getTracks().forEach(t => t.stop()); return; }
      streamRef.current = stream;
      if (localVideo.current) localVideo.current.srcObject = stream;
      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;
      stream.getTracks().forEach(t => pc.addTrack(t, stream));
      pc.ontrack = e => { if (remoteVideo.current) remoteVideo.current.srcObject = e.streams[0]; };
      pc.onconnectionstatechange = () => {
        setState(pc.connectionState);
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') terminate(`Peer connection ${pc.connectionState}. End this session and create a new video draft to reconnect.`);
      };
      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') terminate(`ICE ${pc.iceConnectionState}. End this session and create a new video draft to reconnect.`);
      };
      setState(pc.connectionState);
      if (isAuthor) {
        await pc.setLocalDescription(await pc.createOffer());
        await gathered(pc);
        if (pcRef.current !== pc) return;
        const result = await signalRef.current('offer', pc.localDescription!.sdp);
        if (!result) terminate('Offer was not accepted by the server.');
      } else {
        await pc.setRemoteDescription({ type: 'offer', sdp: message.offer! });
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered(pc);
        if (pcRef.current !== pc) return;
        const result = await signalRef.current('answer', pc.localDescription!.sdp);
        if (!result) terminate('Answer was not accepted by the server.');
      }
    } catch (cause) {
      terminate(cause instanceof Error ? `Could not start: ${cause.message}` : 'Could not start camera or peer connection.');
    } finally { setBusy(false); }
  }

  const live = !!pcRef.current;
  return (
    <section aria-label="Two-person video room" className="rounded-md border border-primary/20 bg-primary/[0.03] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Two-person video room</h4>
        <span data-testid="status-peer-connection" className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">RTCPeerConnection: {state}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Host candidates only, no external STUN/TURN. Server signaling stores SDP; it is not video delivery. Only the live connection state above reflects media connectivity.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <video ref={localVideo} autoPlay playsInline muted aria-label="Your camera" className="aspect-video w-full rounded bg-primary/90" />
        <video ref={remoteVideo} autoPlay playsInline aria-label="Remote participant" className="aspect-video w-full rounded bg-primary/90" />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" data-testid="button-video-join" disabled={!canJoin || busy} onClick={join}><Video className="mr-1.5 h-4 w-4" />{busy ? 'Gathering candidates' : isAuthor ? 'Start camera and publish offer' : 'Start camera and answer'}</Button>
        {live && <Button size="sm" variant="outline" data-testid="button-video-leave" onClick={() => terminate('You left. Tracks stopped.')}>Leave locally</Button>}
        {message.status === 'active' && <Button size="sm" variant="destructive" data-testid="button-video-end" onClick={() => { terminate('Session ended.'); onEnd(); }}><PhoneOff className="mr-1.5 h-4 w-4" />End session</Button>}
      </div>
      {!canJoin && !live && message.status === 'active' && <p className="mt-2 text-xs text-muted-foreground" data-testid="text-video-wait">
        {isAuthor ? (message.offer ? 'An offer was already published for this room. Offers are single-use: end this session and create a new video draft to reconnect.' : '')
          : (!message.offer ? 'Waiting for the author to publish an offer. State refreshes every 3 seconds.' : 'An answer was already published for this room. Ask the author to create a new session to reconnect.')}
      </p>}
      {note && <p role="status" className="mt-2 text-xs font-medium">{note}</p>}
    </section>
  );
}
