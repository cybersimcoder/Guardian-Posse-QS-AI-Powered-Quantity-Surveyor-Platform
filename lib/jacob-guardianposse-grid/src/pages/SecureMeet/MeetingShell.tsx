import type { ReactNode } from "react";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { JacobIdentity } from "@workspace/brand-tokens/JacobIdentity";
import "./secure-meet.css";
import { isPrivateMeeting } from "./privateMeetingApi";

export function MeetingShell({ children, step, roomId }: { children: ReactNode; step: string; roomId?: string }) {
  return (
    <div className="jm-page" data-testid="meeting-shell">
      <header className="jm-header">
        <div className="jm-header-inner">
          <Link href="/secure-comms" className="jm-back" data-testid="link-back-secure-comms">
            <ArrowLeft aria-hidden="true" size={18} /> Secure Comms
          </Link>
          <div className="jm-brand">
            <JacobIdentity size={36} className="rounded-lg" data-testid="img-jacob-identity" />
            <div>
              <div className="jm-brand-name">Jacob Meet</div>
              <div className="jm-brand-sub">Video meetings for project teams</div>
            </div>
          </div>
          <div className="jm-step" data-testid="text-meeting-step">
            <span>Step: <strong>{step}</strong></span>
            {roomId && <span>Room <span className="jm-room-code" data-testid="text-room-id">{roomId}</span></span>}
          </div>
        </div>
        <p className="jm-notice" role="note">
          <b>Non-CUI only.</b> Do not discuss or share Controlled Unclassified Information in this meeting. {roomId && isPrivateMeeting(roomId)
            ? "Private room: server-verified workspace admission is required. A link alone grants no access."
            : "Guest mode: anyone with the link can join while a place is available; identity is not verified."}
        </p>
      </header>
      <div>{children}</div>
    </div>
  );
}

export default MeetingShell;
