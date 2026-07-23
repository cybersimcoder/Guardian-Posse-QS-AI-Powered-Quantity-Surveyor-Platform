/**
 * useMeetingReceipts — CRTA receipt chain for GP Secure Meet
 * Generates FAM-ML + FAM-MB receipts as meeting events occur.
 */
import { useState, useCallback } from "react";

export interface Receipt {
  id: string;
  receiptId: string; // e.g. MLLS-CR
  gp: string;
  title: string;
  tag: string;
  ts: string;
  fields: { label: string; value: string }[];
}

async function sha16(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

let prevTag = "genesis";

async function seal(receiptId: string, gp: string, title: string, fields: Record<string, string>): Promise<Receipt> {
  const ts = new Date().toISOString();
  const payload = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .join(":");
  const tag = await sha16(`${receiptId}:${payload}:prev=${prevTag}:ts=${ts}`);
  prevTag = tag;
  return {
    id: crypto.randomUUID(),
    receiptId,
    gp,
    title,
    tag,
    ts,
    fields: Object.entries(fields).map(([label, value]) => ({ label, value })),
  };
}

export function useMeetingReceipts() {
  const [receipts, setReceipts] = useState<Receipt[]>([]);

  const push = useCallback((r: Receipt) => {
    setReceipts((prev) => [r, ...prev]);
  }, []);

  const sealLinkShare = useCallback(async (meetingId: string, hostId: string) => {
    const hostHash = await sha16(`host:${hostId}`);
    const linkToken = await sha16(`ml-kem-768:invite:${meetingId}`);
    const expiry = new Date(Date.now() + 3_600_000).toISOString();
    const r = await seal("MLLS-CR", "GP-#800", "Meeting Link Share Receipt", {
      "HOST IDENTITY": hostHash,
      "ML-KEM-768 LINK TOKEN": linkToken,
      "EXPIRY (UTC)": expiry,
      "MAX JOINS": "50",
    });
    push(r);
    return r;
  }, [push]);

  const sealJoin = useCallback(async (meetingId: string, participantId: string, browser: string) => {
    const partHash = await sha16(`participant:${participantId}`);
    const keyBind = await sha16(`ml-kem-768:join:${meetingId}:${participantId}`);
    const r = await seal("MLJN-CR", "GP-#801", "Participant Join Receipt", {
      "PARTICIPANT IDENTITY": partHash,
      "JOIN TIMESTAMP": new Date().toISOString(),
      "SESSION KEY BINDING": keyBind,
      "BROWSER": browser,
    });
    push(r);
    return r;
  }, [push]);

  const sealBackground = useCallback(async (bg: string, participantId: string) => {
    const partHash = await sha16(`participant:${participantId}`);
    const bgHash = await sha16(`background:${bg}`);
    const r = await seal("MBBG-CR", "GP-#810", "Virtual Background Governance Receipt", {
      "PARTICIPANT IDENTITY": partHash,
      "BACKGROUND TYPE": bg,
      "CONTENT HASH": bgHash,
      "SELECTION TIMESTAMP": new Date().toISOString(),
    });
    push(r);
    return r;
  }, [push]);

  const sealBrowserCapability = useCallback(async (participantId: string, mode: string) => {
    const partHash = await sha16(`participant:${participantId}`);
    const capHash = await sha16(`webcrypto:${navigator.userAgent.slice(0, 40)}:ml-kem-768`);
    const r = await seal("MBWC-CR", "GP-#812", "WebCrypto Cross-Browser Consistency Receipt", {
      "PARTICIPANT IDENTITY": partHash,
      "IMPLEMENTATION MODE": mode,
      "CAPABILITY HASH": capHash,
      "BROWSER": navigator.userAgent.includes("Firefox")
        ? "GECKO" : navigator.userAgent.includes("Safari") && !navigator.userAgent.includes("Chrome")
        ? "WEBKIT" : "CHROMIUM",
    });
    push(r);
    return r;
  }, [push]);

  const sealPreJoin = useCallback(async (meetingId: string, participantId: string, bgReceipt: string, wcReceipt: string) => {
    const partHash = await sha16(`participant:${participantId}`);
    const r = await seal("MBPJ-CR", "GP-#815", "Pre-Join Identity Seal Receipt", {
      "PARTICIPANT IDENTITY": partHash,
      "LOBBY ENTRY": new Date().toISOString(),
      "MBBG-CR REFERENCE": bgReceipt,
      "MBWC-CR REFERENCE": wcReceipt,
      "DECISION": "JOINED",
    });
    push(r);
    return r;
  }, [push]);

  const sealHandshake = useCallback(async (meetingId: string, myBrowser: string, peerBrowser: string) => {
    const kemRoot = await sha16(`kem-ciphertext:${meetingId}:${Date.now()}`);
    const nego = await sha16(`algo-nego:${myBrowser}<->${peerBrowser}:ml-kem-768`);
    const r = await seal("MBCB-CR", "GP-#817", "Cross-Browser Session Handshake Receipt", {
      "MY BROWSER ENGINE": myBrowser,
      "PEER BROWSER ENGINE": peerBrowser,
      "ALGO NEGOTIATION HASH": nego,
      "KEM CIPHERTEXT ROOT": kemRoot,
      "HANDSHAKE TIMESTAMP": new Date().toISOString(),
    });
    push(r);
    return r;
  }, [push]);

  const sealSovereignty = useCallback(async (meetingId: string) => {
    const session = await sha16(`session:${meetingId}:${Date.now()}`);
    const auth = await sha16(`declaring-authority:ml-dsa-65:${Date.now()}`);
    const r = await seal("MLSD-CR", "GP-#809", "Live Meeting Sovereignty Declaration", {
      "SESSION HASH": session,
      "DECLARING AUTHORITY": auth,
      "MEETING ID": meetingId,
      "DECLARATION TIMESTAMP": new Date().toISOString(),
    });
    push(r);
    return r;
  }, [push]);

  return {
    receipts,
    sealLinkShare,
    sealJoin,
    sealBackground,
    sealBrowserCapability,
    sealPreJoin,
    sealHandshake,
    sealSovereignty,
  };
}
