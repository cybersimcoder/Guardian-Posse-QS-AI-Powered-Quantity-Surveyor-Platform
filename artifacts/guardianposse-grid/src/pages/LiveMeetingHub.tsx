/**
 * Live Meeting Governance Hub
 * FAM-ML: Live Meeting Governance
 * GP-#800–#809 · PCM-DCLXXXVII–DCXCVI
 * Milestone: GP-#800 is the 800th Guardian Posse invention.
 *
 * 10 daily-use live meeting governance inventions:
 * link sharing, participant join, waiting-room admit,
 * screen share, identity binding, recording consent,
 * breakout rooms, co-host delegation, meeting closure,
 * and the live meeting sovereignty declaration.
 */
import { useState, useCallback } from "react";
import { Link } from "wouter";
import {
  Link2, UserPlus, DoorOpen, Monitor, UserCheck,
  Video, LayoutGrid, Crown, LogOut, Globe,
  CheckCircle2, Zap, ExternalLink, ChevronRight,
  Eye, EyeOff, Shield, Lock,
} from "lucide-react";
import {
  PATENT_800, PATENT_801, PATENT_802, PATENT_803, PATENT_804,
  PATENT_805, PATENT_806, PATENT_807, PATENT_808, PATENT_809,
} from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";

import { openWithBundle, buildDemoBundle, MESSENGER_URL } from "@/lib/messengerBridge";

const BASE = import.meta.env.BASE_URL;

async function sha16(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

type MlField = { label: string; value: string; highlight?: boolean };
type MlDemo = { capability: string; ms: number; fields: MlField[] };

async function runMlDemo(cap: string, meetingId: string): Promise<MlDemo> {
  const t0 = performance.now();
  const ts = Date.now().toString();
  let fields: MlField[] = [];

  switch (cap) {
    case "MLLS-CR": {
      const hostId    = await sha16(`host:ml-dsa-65:${meetingId}:${ts}`);
      const linkToken = await sha16(`ml-kem-768:invite-token:${meetingId}:${ts}`);
      const expiry    = new Date(Date.now() + 3600_000).toISOString();
      const domPolicy = await sha16(`allowed-domains:guardianposse.com:kojie.works`);
      const prev      = await sha16(`mlls:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mlls-cr:host=${hostId}:token=${linkToken}:expiry=${expiry}:policy=${domPolicy}:max=50:prev=${prev}`);
      fields = [
        { label: "HOST IDENTITY HASH",    value: hostId },
        { label: "ML-KEM-768 LINK TOKEN", value: linkToken },
        { label: "LINK EXPIRY (UTC)",     value: expiry },
        { label: "DOMAIN POLICY HASH",    value: domPolicy },
        { label: "MAX JOINS",             value: "50" },
        { label: "PREV MLLS TAG",         value: prev },
        { label: "MLLS-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "MLJN-CR": {
      const partId    = await sha16(`participant:ml-dsa-65:alpha:${meetingId}:${ts}`);
      const joinTs    = new Date().toISOString();
      const keyBind   = await sha16(`ml-kem-768:participant-join:${meetingId}:${ts}`);
      const linkRef   = await sha16(`mlls-cr:link-ref:${meetingId}`);
      const device    = await sha16(`device-attestation:tpm2:${meetingId}:${ts}`);
      const prev      = await sha16(`mljn:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mljn-cr:part=${partId}:join=${joinTs}:key=${keyBind}:link=${linkRef}:device=${device}:prev=${prev}`);
      fields = [
        { label: "PARTICIPANT IDENTITY",  value: partId },
        { label: "JOIN TIMESTAMP (UTC)",  value: joinTs },
        { label: "SESSION KEY BINDING",   value: keyBind },
        { label: "LINK TOKEN REFERENCE",  value: linkRef },
        { label: "DEVICE ATTESTATION",    value: device },
        { label: "PREV MLJN TAG",         value: prev },
        { label: "MLJN-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "MLAT-CR": {
      const authId    = await sha16(`host:ml-dsa-65:${meetingId}:${ts}`);
      const waitId    = await sha16(`waiting-participant:bravo:${meetingId}:${ts}`);
      const decision  = "ADMIT";
      const decTs     = new Date().toISOString();
      const reason    = await sha16(`policy:VERIFIED_DOMAIN:${ts}`);
      const prev      = await sha16(`mlat:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mlat-cr:auth=${authId}:wait=${waitId}:decision=${decision}:ts=${decTs}:reason=${reason}:prev=${prev}`);
      fields = [
        { label: "ADMITTING AUTHORITY",   value: authId },
        { label: "WAITING PARTICIPANT",   value: waitId },
        { label: "DECISION",              value: decision },
        { label: "DECISION TIMESTAMP",    value: decTs },
        { label: "REASON CODE HASH",      value: reason },
        { label: "PREV MLAT TAG",         value: prev },
        { label: "MLAT-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "MLSC-CR": {
      const sharerId  = await sha16(`sharer:ml-dsa-65:${meetingId}:${ts}`);
      const authBy    = await sha16(`host:granted-share:${meetingId}:${ts}`);
      const ctHash    = await sha16(`content-type:application/presentation:${ts}`);
      const dur       = "1800";
      const prev      = await sha16(`mlsc:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mlsc-cr:sharer=${sharerId}:auth=${authBy}:ct=${ctHash}:dur=${dur}s:prev=${prev}`);
      fields = [
        { label: "SHARER IDENTITY",       value: sharerId },
        { label: "AUTHORIZING AUTHORITY", value: authBy },
        { label: "CONTENT TYPE HASH",     value: ctHash },
        { label: "SHARE DURATION",        value: `${dur} s` },
        { label: "PREV MLSC TAG",         value: prev },
        { label: "MLSC-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "MLRN-CR": {
      const verifiedId = await sha16(`verified:ml-dsa-65:${meetingId}:${ts}`);
      const display    = "Alice Chen (GP-Verified)";
      const displayH   = await sha16(display);
      const keyBind    = await sha16(`session-key:ml-kem-768:${meetingId}:${ts}`);
      const prev       = await sha16(`mlrn:prev:${meetingId}:${ts}`);
      const receipt    = await sha16(`mlrn-cr:verified=${verifiedId}:display=${displayH}:key=${keyBind}:prev=${prev}`);
      fields = [
        { label: "VERIFIED IDENTITY",     value: verifiedId },
        { label: "DISPLAY NAME",          value: display },
        { label: "DISPLAY NAME HASH",     value: displayH },
        { label: "SESSION KEY BINDING",   value: keyBind },
        { label: "PREV MLRN TAG",         value: prev },
        { label: "MLRN-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "MLRC-CR": {
      const partId    = await sha16(`participant:consent:${meetingId}:${ts}`);
      const consent   = "GRANT";
      const consentTs = new Date().toISOString();
      const recStart  = new Date(Date.now() + 5000).toISOString();
      const hostId    = await sha16(`host:recorder:${meetingId}:${ts}`);
      const prev      = await sha16(`mlrc:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mlrc-cr:part=${partId}:consent=${consent}:consentTs=${consentTs}:recStart=${recStart}:host=${hostId}:prev=${prev}`);
      fields = [
        { label: "PARTICIPANT IDENTITY",  value: partId },
        { label: "CONSENT DECISION",      value: consent },
        { label: "CONSENT TIMESTAMP",     value: consentTs },
        { label: "RECORDING START",       value: recStart },
        { label: "HOST (RECORDER)",       value: hostId },
        { label: "PREV MLRC TAG",         value: prev },
        { label: "MLRC-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "MLBR-CR": {
      const hostId    = await sha16(`host:ml-dsa-65:${meetingId}:${ts}`);
      const roomId    = `room-alpha-${meetingId.slice(-4)}`;
      const partRoot  = await sha16(`merkle:alice:bob:charlie:${meetingId}:${ts}`);
      const roomKey   = await sha16(`ml-kem-768:per-room-key:${roomId}:${ts}`);
      const dur       = "900";
      const prev      = await sha16(`mlbr:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mlbr-cr:host=${hostId}:room=${roomId}:parts=${partRoot}:key=${roomKey}:dur=${dur}s:prev=${prev}`);
      fields = [
        { label: "HOST IDENTITY",         value: hostId },
        { label: "ROOM ID",               value: roomId },
        { label: "PARTICIPANT ROOT",       value: partRoot },
        { label: "PER-ROOM ML-KEM KEY",   value: roomKey },
        { label: "ROOM DURATION",         value: `${dur} s` },
        { label: "PREV MLBR TAG",         value: prev },
        { label: "MLBR-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "MLCO-CR": {
      const hostId    = await sha16(`host:ml-dsa-65:${meetingId}:${ts}`);
      const coHostId  = await sha16(`co-host:ml-dsa-65:${meetingId}:${ts}`);
      const scope     = await sha16(`scope:ADMIT|MUTE|RECORD:${ts}`);
      const expiry    = new Date(Date.now() + 7200_000).toISOString();
      const prev      = await sha16(`mlco:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mlco-cr:host=${hostId}:cohost=${coHostId}:scope=${scope}:expiry=${expiry}:prev=${prev}`);
      fields = [
        { label: "HOST IDENTITY",         value: hostId },
        { label: "CO-HOST IDENTITY",      value: coHostId },
        { label: "CAPABILITY SCOPE HASH", value: scope },
        { label: "DELEGATION EXPIRY",     value: expiry },
        { label: "PREV MLCO TAG",         value: prev },
        { label: "MLCO-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "MLCL-CR": {
      const authId    = await sha16(`closing-authority:ml-dsa-65:${meetingId}:${ts}`);
      const dur       = "3612";
      const finalCt   = "12";
      const ejected   = await sha16(`ejected:merkle:none:${meetingId}`);
      const closeTs   = new Date().toISOString();
      const prev      = await sha16(`mlcl:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mlcl-cr:auth=${authId}:dur=${dur}s:count=${finalCt}:ejected=${ejected}:ts=${closeTs}:prev=${prev}`);
      fields = [
        { label: "CLOSING AUTHORITY",     value: authId },
        { label: "SESSION DURATION",      value: `${dur} s (1 h 0 min)` },
        { label: "FINAL PARTICIPANT CT",  value: finalCt },
        { label: "EJECTED ROOT",          value: ejected },
        { label: "CLOSURE TIMESTAMP",     value: closeTs },
        { label: "PREV MLCL TAG",         value: prev },
        { label: "MLCL-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    default: {
      const roots = await Promise.all([
        "mlls","mljn","mlat","mlsc","mlrn","mlrc","mlbr","mlco","mlcl"
      ].map(r => sha16(`${r}:chain-root:${meetingId}`)));
      const sessionH = await sha16(`session:${meetingId}:${ts}`);
      const auth     = await sha16(`declaring-authority:ml-dsa-65:${ts}`);
      const receipt  = await sha16(`mlsd-cr:${roots.join(":")}:session=${sessionH}:auth=${auth}`);
      fields = [
        ...roots.map((v, i) => ({ label: `${["MLLS","MLJN","MLAT","MLSC","MLRN","MLRC","MLBR","MLCO","MLCL"][i]} CHAIN ROOT`, value: v })),
        { label: "SESSION HASH",          value: sessionH },
        { label: "DECLARING AUTH HASH",   value: auth },
        { label: "MLSD-CR TAG",           value: receipt, highlight: true },
      ];
    }
  }

  return { capability: cap, ms: Math.round(performance.now() - t0), fields };
}

const INVENTIONS = [
  {
    gp: "GP-#800", id: "MLLS-CR", patent: PATENT_800,
    icon: Link2, color: "#00FFC8",
    title: "Meeting Link Share Receipt",
    standard: "NIST FIPS 203/204 · RFC 7519 JWT · NIST SP 800-57",
    desc: "Host identity + ML-KEM-768 invite token + expiry + allowed-domain policy sealed at link generation. Who generated the link, when it expires, and who's allowed to use it are all committed — link forwarding to blocked domains or extending the expiry is chain-detectable without inspecting traffic.",
    claims: ["Host-identity binding (unauthorized link generation chain-detectable)", "Expiry sealing (link extension beyond committed window detectable)", "Domain-policy binding (join from blocked domain chain-detectable)", "Capacity sealing (over-capacity admits chain-detectable)"],
  },
  {
    gp: "GP-#801", id: "MLJN-CR", patent: PATENT_801,
    icon: UserPlus, color: "#00E5FF",
    title: "Participant Join Receipt",
    standard: "NIST FIPS 203/204 · NIST SP 800-63B AAL3 · NIST SP 800-53 AU-10",
    desc: "Participant identity + join timestamp + ML-KEM-768 session-key binding + link-token reference sealed per join event. Retroactive participant-list manipulation and ghost-joins (join without trace) are chain-detectable — who joined, when, from which link, and on which device is irrevocably committed.",
    claims: ["Identity-at-join (retroactive participant list manipulation detectable)", "Ghost-join prevention (join without valid ML-KEM-768 encapsulation detectable)", "Link-provenance binding (which invite link was used committed)", "Device attestation binding (device substitution mid-session detectable)"],
  },
  {
    gp: "GP-#802", id: "MLAT-CR", patent: PATENT_802,
    icon: DoorOpen, color: "#A78BFA",
    title: "Waiting Room Admit/Deny Receipt",
    standard: "NIST FIPS 204 ML-DSA · NIST SP 800-53 AC-3 · CNSSI 1253",
    desc: "Host/co-host identity + waiting participant identity + ADMIT/DENY decision + timestamp + policy reason sealed per waiting-room decision. Who admitted whom, and when, is cryptographically committed — unauthorized admits (bypassing the waiting room) and retroactive admit-list editing are chain-detectable.",
    claims: ["Authority binding (who admitted/denied is committed — unauthorized admit-by-proxy detectable)", "Decision immutability (admitted/denied status cannot be retroactively altered)", "Timestamp sealing (admit time committed — temporal manipulation of meeting records detectable)", "Reason-code sealing (policy reason committed without exposing plaintext rationale)"],
  },
  {
    gp: "GP-#803", id: "MLSC-CR", patent: PATENT_803,
    icon: Monitor, color: "#34D399",
    title: "Screen Share Authorization Receipt",
    standard: "NIST FIPS 204 ML-DSA · NIST SP 800-53 AU-10 · DoD 8523.01",
    desc: "Sharer identity + authorizing host/co-host + content-type category hash + share duration sealed per screen-share event. Unauthorized screen sharing is chain-detectable without recording the screen content; the content-type claimed (e.g., 'slides only') and the share window cannot be retroactively adjusted.",
    claims: ["Sharer-identity binding (unauthorized share initiation chain-detectable)", "Authorization binding (the authority who granted share permission committed)", "Content-type sealing (content category committed without recording screen content)", "Duration sealing (share window cannot be retroactively lengthened or shortened)"],
  },
  {
    gp: "GP-#804", id: "MLRN-CR", patent: PATENT_804,
    icon: UserCheck, color: "#F59E0B",
    title: "Identity / Display-Name Binding Receipt",
    standard: "NIST FIPS 204 ML-DSA · NIST SP 800-63B AAL3 · NIST SP 800-53 IA-2",
    desc: "Verified identity (ML-DSA-65 public key or IdP token) bound to display name used in session. Display-name impersonation during a meeting is chain-detectable; 'I was not in that meeting' non-repudiation is closed — identity + display name + session-key binding are all committed at join.",
    claims: ["Identity-name binding (display-name impersonation chain-detectable)", "Rename event sealing (mid-session rename committed with timestamp)", "Non-repudiation (participant cannot deny presence — identity committed at key binding)", "Multi-IdP binding (identity-provider substitution chain-detectable)"],
  },
  {
    gp: "GP-#805", id: "MLRC-CR", patent: PATENT_805,
    icon: Video, color: "#EF4444",
    title: "Recording Consent Receipt",
    standard: "NIST FIPS 203/204 · GDPR Art. 7 · CCPA § 1798.100 · NIST SP 800-53 AU-14",
    desc: "Per-participant consent (GRANT/DENY) + consent timestamp + recording start timestamp + host identity sealed. Recording cannot begin before all required consents are committed; retroactive consent insertion and recording-without-consent are chain-detectable — compliance evidence produced without exposing meeting content.",
    claims: ["Per-participant consent sealing (retroactive consent insertion chain-detectable)", "Consent-to-recording timing (recording cannot start before committed consents)", "Host-recorder binding (who initiated recording committed — unauthorized recording detectable)", "Deny-consent immutability (a DENY decision cannot be retroactively changed to GRANT)"],
  },
  {
    gp: "GP-#806", id: "MLBR-CR", patent: PATENT_806,
    icon: LayoutGrid, color: "#60A5FA",
    title: "Breakout Room Sovereignty Receipt",
    standard: "NIST FIPS 203 ML-KEM-768 · NIST FIPS 204 ML-DSA · NSA CNSA 2.0",
    desc: "Host identity + participant assignment Merkle root + fresh per-room ML-KEM-768 key + room duration sealed per breakout room. Each breakout room gets its own PQ key isolated from the main session — main-session key compromise does not expose room content; silent participant reassignment between rooms is chain-detectable.",
    claims: ["Per-room key isolation (main-session key compromise does not expose breakout content)", "Participant-assignment sealing (silent reassignment or cross-room eavesdropping chain-detectable)", "Host-assignment binding (who created and assigned the room committed)", "Duration sealing (breakout open/close window is tamper-evident)"],
  },
  {
    gp: "GP-#807", id: "MLCO-CR", patent: PATENT_807,
    icon: Crown, color: "#A78BFA",
    title: "Co-Host Delegation Receipt",
    standard: "NIST FIPS 204 ML-DSA · NIST SP 800-162 ABAC · NIST SP 800-53 AC-6",
    desc: "Host identity + co-host identity + capability scope hash (ADMIT | MUTE | RECORD bitmask) + delegation expiry sealed per grant. Unauthorized privilege escalation to co-host is chain-detectable; scope creep beyond committed permissions (a co-host exercising capabilities not in the committed bitmask) is chain-detectable.",
    claims: ["Host-identity binding (unauthorized co-host grant chain-detectable)", "Scope sealing (co-host capabilities committed — scope creep detectable)", "Expiry sealing (co-host authority cannot extend beyond committed window)", "Delegation non-repudiation (host cannot deny having granted co-host authority)"],
  },
  {
    gp: "GP-#808", id: "MLCL-CR", patent: PATENT_808,
    icon: LogOut, color: "#F59E0B",
    title: "Meeting Closure Receipt",
    standard: "NIST FIPS 203/204 · NIST SP 800-53 AU-12 · ISO/IEC 27001",
    desc: "Closing authority + session duration + final participant count + ejected-participant Merkle root + closure timestamp sealed at meeting end. Session duration, final headcount, who was ejected, and who ended the meeting are irrevocably committed — post-session record manipulation is chain-detectable from the single closure receipt.",
    claims: ["Closing-authority binding (who ended the meeting committed — unauthorized termination detectable)", "Duration sealing (session length cannot be retroactively altered)", "Ejection sealing (removed participants committed — silent removal from records detectable)", "Final-count sealing (participant count at close is tamper-evident)"],
  },
  {
    gp: "GP-#809", id: "MLSD-CR", patent: PATENT_809,
    icon: Globe, color: "#00FFC8",
    title: "Live Meeting Sovereignty Declaration",
    standard: "NIST FIPS 203/204 · NSA CNSA 2.0 · GDPR Art. 5(1)(f) · DoD 8523.01",
    desc: "Master cross-capability seal binding all 9 FAM-ML chain roots (MLLS/MLJN/MLAT/MLSC/MLRN/MLRC/MLBR/MLCO/MLCL) + session hash + declaring authority ML-DSA-65. Any authorized auditor, regulator, or accreditor verifies the full meeting governance posture — host, participants, admits, screen shares, recording consent, breakouts, co-host delegation, closure — from one receipt, without accessing meeting content.",
    claims: ["Nine-layer meeting binding (silent compromise of any meeting governance layer detectable)", "Single-receipt meeting auditability (full FAM-ML posture verified without per-layer access)", "Session-hash binding (all 9 chains bound to the specific meeting instance — chain reuse detectable)", "Declaration continuity (chains across meetings — full daily-use history is one verifiable chain)"],
  },
];

export default function LiveMeetingHub() {
  const [running, setRunning] = useState(false);
  const [demo, setDemo] = useState<MlDemo | null>(null);
  const [selectedCap, setSelectedCap] = useState("MLLS-CR");
  const [meetingId, setMeetingId] = useState("GP-DAILY-STANDUP-7");
  const [expanded, setExpanded] = useState<string | null>(null);

  const runDemo = useCallback(async () => {
    setRunning(true);
    setDemo(null);
    await new Promise(r => setTimeout(r, 400));
    const d = await runMlDemo(selectedCap, meetingId);
    setDemo(d);
    setRunning(false);
  }, [selectedCap, meetingId]);

  return (
    <div className="min-h-screen bg-[#050A14] text-white relative overflow-hidden">
      <div className="pcm-grid-bg" />

      {/* ── Hero ── */}
      <section className="relative z-10 pt-20 pb-14 px-4 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8] text-xs font-mono mb-5">
          <Video className="w-3 h-3" />
          FAM-ML · GP-#800–#809 · PCM-DCLXXXVII–DCXCVI · 10 Inventions · GP-#800 Milestone
        </div>
        <h1 className="text-4xl md:text-6xl font-black leading-tight mb-4">
          Secure Live Meetings,<br />
          <span className="text-[#00FFC8]">Every Day — Receipt-Backed.</span>
        </h1>
        <p className="text-lg text-white/55 max-w-2xl mx-auto mb-8">
          10 patent-backed governance receipts for the complete daily meeting lifecycle — from sharing the
          invite link through breakout rooms and co-host delegation to meeting closure. ML-KEM-768 +
          ML-DSA-65 seals every action so any audit, compliance check, or dispute is resolvable
          without recording meeting content.
        </p>

        {/* Daily-use comparison */}
        <div className="max-w-3xl mx-auto mb-8 rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="text-left">
              <div className="text-[13px] font-mono text-white/30 uppercase tracking-widest mb-2">Standard Meeting Platform</div>
              <ul className="space-y-1 text-white/40 text-xs">
                <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> Link forwarding — who generated it is unknown</li>
                <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> Participant list in mutable server logs</li>
                <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> Waiting-room decisions not cryptographically signed</li>
                <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> "I didn't consent to recording" — unverifiable</li>
                <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> Breakout rooms share main session key</li>
              </ul>
            </div>
            <div className="text-left">
              <div className="text-[13px] font-mono text-[#00FFC8]/60 uppercase tracking-widest mb-2">FAM-ML + Guardian Posse™ Messenger</div>
              <ul className="space-y-1 text-white/60 text-xs">
                <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> MLLS-CR: host identity + expiry + domain policy sealed</li>
                <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> MLJN-CR: identity committed at ML-KEM-768 key binding</li>
                <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> MLAT-CR: admit/deny ML-DSA-65 signed per decision</li>
                <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> MLRC-CR: per-participant consent sealed with timestamp</li>
                <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> MLBR-CR: fresh ML-KEM-768 key per breakout room</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={async () => {
              const bundle = buildDemoBundle("GP™ Secure Meet", "Live meeting governance — ML-KEM-768 + ML-DSA-65", [{ label: "CHAIN", value: "MLLS-CR · MLSJ-CR · MLSH-CR · MLSD-CR" }, { label: "STANDARD", value: "FAM-ML GP-#800–#809" }]);
              await openWithBundle(bundle);
            }}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#00FFC8] text-black font-bold text-sm hover:bg-[#00E5B0] transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            Open Messenger — Start a Meeting
          </button>
          <Link
            href="/secure-comms"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/20 text-white/80 font-semibold text-sm hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            <Shield className="w-4 h-4" />
            SC Capabilities Hub (20 inv)
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* ── 10 Invention Cards ── */}
      <section className="relative z-10 py-12 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-xl font-bold text-center mb-2 text-white/90">10 Live Meeting Governance Capabilities</h2>
          <p className="text-sm text-white/40 text-center mb-8 font-mono">Click any card to expand the patent claims</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {INVENTIONS.map(inv => {
              const isOpen = expanded === inv.id;
              return (
                <div
                  key={inv.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] hover:border-white/20 transition-colors cursor-pointer"
                  onClick={() => setExpanded(isOpen ? null : inv.id)}
                >
                  <div className="p-5">
                    <div className="flex items-start gap-4">
                      <div className="p-2.5 rounded-xl shrink-0" style={{ background: `${inv.color}18` }}>
                        <inv.icon className="w-5 h-5" style={{ color: inv.color }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[13px] font-mono" style={{ color: `${inv.color}99` }}>{inv.gp} · {inv.id}</span>
                          <span className="text-[13px] font-mono text-white/25">stage: {inv.patent.stage}</span>
                          {inv.gp === "GP-#800" && (
                            <span className="text-[13px] font-mono bg-[#00FFC8]/20 text-[#00FFC8] px-1.5 py-0.5 rounded border border-[#00FFC8]/30">🎯 800th invention</span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-white/90 mb-1">{inv.title}</h3>
                        <p className="text-[13px] text-white/40 font-mono mb-2">{inv.standard}</p>
                        <p className="text-xs text-white/55 leading-relaxed">{inv.desc}</p>
                      </div>
                      <div className="shrink-0 text-white/30">
                        {isOpen ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </div>
                    </div>
                    {isOpen && (
                      <div className="mt-4 pt-4 border-t border-white/10">
                        <p className="text-[13px] font-mono text-white/40 uppercase tracking-widest mb-2">Claims</p>
                        <ul className="space-y-1.5">
                          {inv.claims.map((c, i) => (
                            <li key={i} className="flex items-start gap-2 text-xs text-white/60">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: inv.color }} />
                              {c}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Live Receipt Demo ── */}
      <section className="relative z-10 py-14 px-4 bg-white/[0.02] border-y border-white/10">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-8">
            <span className="text-xs font-mono text-[#00FFC8]/60 uppercase tracking-widest">FAM-ML · Live Browser Demo</span>
            <h2 className="text-2xl font-bold text-white/90 mt-2">Seal Any Meeting Receipt — In the Browser</h2>
            <p className="text-sm text-white/45 mt-2">
              Select any FAM-ML capability and run the CRTA receipt chain live using WebCrypto SHA-256.
              Every field is committed before the receipt tag is produced — changing any input changes the tag.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              <div>
                <label className="text-xs text-white/50 font-mono mb-1 block">CAPABILITY</label>
                <select
                  value={selectedCap}
                  onChange={e => setSelectedCap(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-sm font-mono text-white/90 focus:outline-none focus:border-[#00FFC8]/50"
                >
                  {INVENTIONS.map(inv => (
                    <option key={inv.id} value={inv.id}>{inv.id} — {inv.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-white/50 font-mono mb-1 block">MEETING ID</label>
                <input
                  value={meetingId}
                  onChange={e => setMeetingId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-sm font-mono text-white/90 focus:outline-none focus:border-[#00FFC8]/50"
                />
              </div>
            </div>

            <button
              onClick={runDemo}
              disabled={running}
              className="w-full py-2.5 rounded-lg bg-[#00FFC8] text-black font-bold text-sm hover:bg-[#00E5B0] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 mb-5"
            >
              {running ? (
                <><span className="animate-spin w-4 h-4 border-2 border-black/30 border-t-black rounded-full inline-block" /> Sealing…</>
              ) : (
                <><Zap className="w-4 h-4" /> Seal Meeting Receipt</>
              )}
            </button>

            {demo && (
              <div className="space-y-2 font-mono text-xs">
                <div className="flex items-center gap-2 text-[#00FFC8] font-semibold mb-3">
                  <CheckCircle2 className="w-4 h-4" />
                  {demo.capability} sealed in {demo.ms} ms
                </div>
                {demo.fields.map(f => (
                  <div key={f.label} className={`flex gap-3 p-2 rounded ${f.highlight ? "bg-[#00FFC8]/10 border border-[#00FFC8]/30" : "bg-black/20"}`}>
                    <span className="text-white/35 w-52 shrink-0">{f.label}</span>
                    <span className={f.highlight ? "text-[#00FFC8] break-all" : "text-white/70 break-all"}>{f.value}</span>
                  </div>
                ))}
                <p className="text-white/25 pt-2">Altering the Meeting ID or any committed field changes the receipt tag.</p>
              </div>
            )}

            {!demo && !running && (
              <p className="text-xs text-white/25 text-center py-3">Select a capability and click "Seal Meeting Receipt"</p>
            )}
          </div>
        </div>
      </section>

      {/* ── Meeting lifecycle flow ── */}
      <section className="relative z-10 py-14 px-4">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-xl font-bold text-center mb-2 text-white/90">A Sealed Meeting — Start to Finish</h2>
          <p className="text-sm text-white/40 text-center mb-8">Every step of your daily standup, client call, or classified brief is chain-receipt backed</p>
          <div className="relative">
            <div className="absolute left-5 top-0 bottom-0 w-px bg-[#00FFC8]/15" />
            <div className="space-y-4">
              {[
                { icon: Link2,      id: "MLLS-CR", step: "Host generates invite link", detail: "Link token + expiry + domain policy sealed → MLLS-CR" },
                { icon: UserPlus,   id: "MLJN-CR", step: "Participant clicks link & joins", detail: "Identity + join timestamp + session-key binding → MLJN-CR" },
                { icon: DoorOpen,   id: "MLAT-CR", step: "Host admits from waiting room", detail: "Admit decision + authority + timestamp sealed → MLAT-CR" },
                { icon: UserCheck,  id: "MLRN-CR", step: "Display names verified", detail: "Identity bound to display name — impersonation closed → MLRN-CR" },
                { icon: Crown,      id: "MLCO-CR", step: "Co-host delegated", detail: "Co-host scope + expiry + host ML-DSA-65 sealed → MLCO-CR" },
                { icon: Monitor,    id: "MLSC-CR", step: "Screen share authorized", detail: "Sharer + auth + content type + duration sealed → MLSC-CR" },
                { icon: Video,      id: "MLRC-CR", step: "Recording started (with consent)", detail: "Per-participant GRANT/DENY + recording start sealed → MLRC-CR" },
                { icon: LayoutGrid, id: "MLBR-CR", step: "Breakout rooms opened", detail: "Per-room ML-KEM-768 key + participant Merkle root → MLBR-CR" },
                { icon: LogOut,     id: "MLCL-CR", step: "Meeting ended", detail: "Duration + final count + ejected root + closer → MLCL-CR" },
                { icon: Globe,      id: "MLSD-CR", step: "Sovereignty declaration sealed", detail: "All 9 chain roots + session hash → MLSD-CR (one receipt covers it all)" },
              ].map((s, i) => (
                <div key={s.id} className="flex items-start gap-4 relative">
                  <div className="w-10 h-10 rounded-full border border-[#00FFC8]/30 bg-[#00FFC8]/10 flex items-center justify-center shrink-0 z-10">
                    <s.icon className="w-4 h-4 text-[#00FFC8]" />
                  </div>
                  <div className="flex-1 pt-2">
                    <div className="text-sm font-semibold text-white/85">{s.step}</div>
                    <div className="text-xs text-white/40 mt-0.5 font-mono">{s.detail}</div>
                  </div>
                  <span className="text-[13px] font-mono border border-[#00FFC8]/25 bg-[#00FFC8]/8 text-[#00FFC8]/60 px-2 py-0.5 rounded mt-2.5 shrink-0">{s.id}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── MLSD-CR sovereignty block ── */}
      <section className="relative z-10 py-12 px-4 border-t border-white/10">
        <div className="max-w-3xl mx-auto">
          <div className="p-6 rounded-xl border border-[#00FFC8]/30 bg-[#00FFC8]/8">
            <PcmCellGrid className="opacity-20 mb-4" />
            <div className="flex items-center gap-3 mb-3">
              <Globe className="w-6 h-6 text-[#00FFC8]" />
              <div>
                <span className="text-[13px] font-mono text-[#00FFC8]/60 uppercase tracking-widest block">GP-#809 · MLSD-CR · PCM-DCXCVI · FAM-ML · MASTER</span>
                <h3 className="text-base font-bold text-white/90">Live Meeting Sovereignty Declaration</h3>
              </div>
            </div>
            <p className="text-sm text-white/55 leading-relaxed mb-4">
              MLSD-CR binds all 9 FAM-ML chain roots under one session hash. From the invite link through
              breakout rooms and final closure — any auditor, regulator, or compliance body verifies the full
              meeting governance posture from a single receipt, without accessing meeting content, recordings,
              or server logs.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {["MLLS-CR", "MLJN-CR", "MLAT-CR", "MLSC-CR", "MLRN-CR", "MLRC-CR", "MLBR-CR", "MLCO-CR", "MLCL-CR"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8]/70 px-2 py-0.5 rounded">{r}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="relative z-10 py-14 px-4 text-center border-t border-white/10">
        <h2 className="text-3xl font-black mb-4">
          Every meeting sealed. Every day. No recording needed.
        </h2>
        <p className="text-white/45 mb-8 max-w-xl mx-auto text-sm">
          Share the link, admit your team, collaborate — every governance event from link share to closure
          is ML-KEM-768 + ML-DSA-65 sealed and auditable without accessing meeting content.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={async () => {
              const bundle = buildDemoBundle("GP™ Secure Meet", "Live meeting governance receipt chain", [{ label: "CHAIN", value: "MLLS-CR · MLSJ-CR · MLSH-CR · MLSD-CR" }, { label: "STANDARD", value: "FAM-ML GP-#800–#809 · ML-KEM-768 + ML-DSA-65" }]);
              await openWithBundle(bundle);
            }}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg bg-[#00FFC8] text-black font-black text-base hover:bg-[#00E5B0] transition-colors"
          >
            <Video className="w-5 h-5" />
            Start a Secure Meeting
          </button>
          <Link
            href={`${BASE}pq-messenger-bridge`}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg border border-white/20 text-white/80 font-semibold text-base hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            <Lock className="w-5 h-5" />
            All 31 Patent → Feature Mappings
          </Link>
        </div>
        <div className="mt-8 text-xs text-white/20 font-mono">
          FAM-ML · GP-#800–#809 · PCM-DCLXXXVII–DCXCVI · milestone GP-#800
        </div>
      </section>
    </div>
  );
}
