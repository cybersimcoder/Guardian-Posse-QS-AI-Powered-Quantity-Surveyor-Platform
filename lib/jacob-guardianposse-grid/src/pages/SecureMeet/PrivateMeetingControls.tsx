import { useAuth } from "@clerk/react";
import { Component, useCallback, useEffect, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { meetingLocalPath } from "./meetingFlow";
import { meetingWorkspace, privateMeetingCommand } from "./privateMeetingApi";

// Clerk's optional context is safe on native/offline pages too; never translate
// a local account, operator session or email into cloud workspace membership.
export class CloudMeetingBoundary extends Component<{ children: ReactNode }, { unavailable: boolean }> {
  state = { unavailable: false };
  static getDerivedStateFromError() { return { unavailable: true }; }
  render() {
    return this.state.unavailable
      ? <p role="alert">Private meetings require cloud workspace sign-in. Local accounts are not admitted.</p>
      : this.props.children;
  }
}

export function CreatePrivateMeeting() {
  const { getToken } = useAuth();
  const [, navigate] = useLocation();
  const [workspace, setWorkspace] = useState("");
  const [members, setMembers] = useState<{ memberId: number; email: string }[]>([]);
  const [peer, setPeer] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function run(create: boolean) {
    setBusy(true); setError("");
    try {
      const value = await privateMeetingCommand(workspace,
        create ? { action: "create", peerMemberId: Number(peer), nonCuiConfirmed: true } : { action: "members" },
        await getToken());
      if ("members" in value) { setMembers(value.members); setPeer(""); }
      if ("roomId" in value) navigate(meetingLocalPath(value.roomId, "prejoin", workspace));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="jm-panel jm-form">
    <h2>Create a private workspace meeting</h2>
    <p className="jm-note">Only you and one selected active cloud workspace member may enter. A link alone grants no access. Rooms expire after 30 minutes and end on server restart. Non-CUI only.</p>
    <label htmlFor="private-workspace">Workspace slug</label>
    <input id="private-workspace" value={workspace} disabled={busy} onChange={e => { setWorkspace(e.target.value); setMembers([]); setPeer(""); }} />
    <button className="jm-button" disabled={busy || !workspace} onClick={() => void run(false)}>Load approved members</button>
    <label htmlFor="private-peer">Approved participant</label>
    <select id="private-peer" value={peer} disabled={busy} onChange={e => setPeer(e.target.value)}>
      <option value="">Select a member</option>
      {members.map(m => <option key={m.memberId} value={m.memberId}>{m.email}</option>)}
    </select>
    <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> I confirm this discussion is non-CUI.</label>
    <button className="jm-button jm-primary" disabled={busy || !peer || !confirmed} onClick={() => void run(true)}>Create private meeting</button>
    {error && <p role="alert" className="jm-error">{error}</p>}
  </section>;
}

export function PrivateMeetingAccess({ roomId, children }: {
  roomId: string; children: (access: { getTicket: () => Promise<string>; revoke: () => Promise<void>; canRevoke: boolean; identityKey: string }) => ReactNode;
}) {
  const { getToken, userId } = useAuth();
  const workspace = meetingWorkspace();
  const [info, setInfo] = useState<{ userId: string; canRevoke: boolean; expiresAt: number } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    setInfo(null); setError("");
    void (async () => {
      try {
        const value = await privateMeetingCommand(workspace, { action: "inspect", roomId }, await getToken());
        if (alive && userId && "roomId" in value) setInfo({ userId, canRevoke: value.canRevoke, expiresAt: value.expiresAt });
      } catch (e) { if (alive) setError((e as Error).message); }
    })();
    return () => { alive = false; };
  }, [workspace, roomId, getToken, userId]);
  const getTicket = useCallback(async () => {
    const value = await privateMeetingCommand(workspace, { action: "admit", roomId }, await getToken());
    if (!("ticket" in value)) throw new Error("Private admission unavailable");
    return value.ticket;
  }, [workspace, roomId, getToken]);
  async function revoke() {
    try {
      await privateMeetingCommand(workspace, { action: "revoke", roomId }, await getToken());
      setInfo(null); setError("This private meeting has ended. Both participants have lost access.");
    } catch (e) { setError((e as Error).message); setInfo(null); }
  }
  if (error || !info || info.userId !== userId) return <main className="jm-container"><p role={error ? "alert" : "status"}>
    {error || "Checking private workspace admission. No guest fallback."}</p></main>;
  return <><p className="jm-container jm-note">Approved private workspace room · expires {new Date(info.expiresAt).toLocaleTimeString()} · Non-CUI only</p>
    {children({ getTicket, revoke, canRevoke: info.canRevoke, identityKey: info.userId })}</>;
}
