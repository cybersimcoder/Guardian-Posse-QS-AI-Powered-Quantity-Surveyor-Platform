import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/api";
import { useActivityIdentity } from "@/lib/activityIdentity";

export type LiveSourceState = "loading" | "connected" | "not_connected" | "unavailable";

export interface LivePlatformRecord {
  id: string;
  name: string;
  slug: string;
  status: string;
  eventCount: number;
  chainHead: string;
  lastSeen: string | null;
}

export interface LiveReceiptRecord {
  platformId: string;
  receiptId: string;
  eventType: string;
  payloadHash: string;
  chainHead: string;
  ts: string;
}

export interface LiveOtComplyPosture {
  generatedAt: string;
  assessmentLabel?: string;
  catalog?: {
    framework?: string;
    controlCount?: number | null;
    sourceAuthority?: {
      authoritative?: boolean;
      current?: boolean;
      reason?: string | null;
    };
  };
  available?: {
    projects: { id: number; name: string }[];
    pilots: { id: number; projectId: number; systemName: string; active: boolean }[];
  };
  score?: {
    accepted: number;
    met: number;
    applicable: number;
    total: number;
    unassessed: number;
    percent: number;
  } | null;
  poams?: {
    active: number;
    overdue: number;
    closedCount: number;
  };
  policyNotice?: string;
  selection?: { projectId: number | null; pilotId: number | null; selectionRequired: boolean };
}

export interface LiveComplianceRecords {
  spiderclaw: {
    state: LiveSourceState;
    detail: string;
    platforms: LivePlatformRecord[];
    receipts: LiveReceiptRecord[];
    ts: string | null;
  };
  otcomply: {
    state: LiveSourceState;
    detail: string;
    posture: LiveOtComplyPosture | null;
  };
  refresh: () => void;
}

export function useLiveComplianceRecords(projectId?: number, pilotId?: number): LiveComplianceRecords {
  const identity = useActivityIdentity();
  const getCredential = useRef(identity.getCredential);
  getCredential.current = identity.getCredential;

  const [nonce, setNonce] = useState(0);
  const [spiderclaw, setSpiderclaw] = useState<LiveComplianceRecords["spiderclaw"]>({
    state: "loading",
    detail: "Loading SpiderClaw platforms and receipts…",
    platforms: [],
    receipts: [],
    ts: null,
  });
  const [otcomply, setOtcomply] = useState<LiveComplianceRecords["otcomply"]>({
    state: "loading",
    detail: "Checking OTComply posture…",
    posture: null,
  });

  useEffect(() => {
    let live = true;
    const ctl = new AbortController();

    setSpiderclaw(prev => ({ ...prev, state: "loading" }));
    void (async () => {
      try {
        const res = await fetch(`${API_BASE}zeroclaw/records`, {
          cache: "no-store",
          signal: ctl.signal,
          headers: { Accept: "application/json" },
        });
        if (!live) return;
        if (!res.ok) {
          setSpiderclaw({
            state: res.status === 424 ? "not_connected" : "unavailable",
            detail: res.status === 424 ? "Not connected: SpiderClaw storage is not installed." : "Unavailable: SpiderClaw receipt feed could not be read.",
            platforms: [],
            receipts: [],
            ts: null,
          });
          return;
        }
        const body = await res.json() as {
          ok?: boolean;
          platforms?: LivePlatformRecord[];
          receipts?: LiveReceiptRecord[];
          ts?: string;
        };
        if (!live) return;
        if (!body?.ok || !Array.isArray(body.platforms) || !Array.isArray(body.receipts)) {
          setSpiderclaw({
            state: "unavailable",
            detail: "Unavailable: SpiderClaw receipt feed returned an unexpected response.",
            platforms: [],
            receipts: [],
            ts: null,
          });
          return;
        }
        const platforms = Array.isArray(body.platforms) ? body.platforms : [];
        const receipts = Array.isArray(body.receipts) ? body.receipts : [];
        setSpiderclaw({
          state: "connected",
          detail: receipts.length > 0 || platforms.length > 0
            ? `${platforms.length} platform${platforms.length === 1 ? "" : "s"} · ${receipts.length} recent receipt${receipts.length === 1 ? "" : "s"}`
            : "Connected. No SpiderClaw platforms or receipts recorded yet.",
          platforms,
          receipts,
          ts: body.ts ?? null,
        });
      } catch {
        if (!live) return;
        setSpiderclaw({
          state: "unavailable",
          detail: "Unavailable: could not reach SpiderClaw receipt storage.",
          platforms: [],
          receipts: [],
          ts: null,
        });
      }
    })();

    return () => {
      live = false;
      ctl.abort();
    };
  }, [nonce]);

  useEffect(() => {
    if (identity.loading) return;
    let live = true;
    const ctl = new AbortController();
    setOtcomply({ state: "loading", detail: "Checking OTComply posture…", posture: null });

    void (async () => {
      try {
        const cred = await getCredential.current(ctl.signal);
        if (!live) return;
        if (cred.kind !== "token") {
          setOtcomply({
            state: "not_connected",
            detail: cred.kind === "signed-out"
              ? "Not connected: sign in to read your OTComply posture."
              : "Not connected: your account could not be verified for OTComply posture.",
            posture: null,
          });
          return;
        }
        const scope = projectId && pilotId ? `?projectId=${projectId}&pilotId=${pilotId}` : "";
        const res = await fetch(`${API_BASE}otcomply/intelligence/posture${scope}`, {
          credentials: "omit",
          cache: "no-store",
          signal: ctl.signal,
          headers: { Authorization: `Bearer ${cred.token}`, Accept: "application/json" },
        });
        if (!live) return;
        if (!res.ok) {
          setOtcomply({
            state: [401, 403, 404, 424].includes(res.status) ? "not_connected" : "unavailable",
            detail: [401, 403].includes(res.status) ? "Not connected: sign in with an authorized OTComply account." : "Unavailable: OTComply posture could not be read.",
            posture: null,
          });
          return;
        }
        const posture = await res.json() as LiveOtComplyPosture;
        if (!live) return;
        if (!posture || typeof posture.generatedAt !== "string" || !posture.selection) {
          throw new Error("Invalid posture response");
        }
        setOtcomply({
          state: "connected",
          detail: posture.catalog?.framework
            ? `Connected to ${posture.catalog.framework}`
            : "Connected to OTComply posture.",
          posture,
        });
      } catch {
        if (!live) return;
        setOtcomply({
          state: "unavailable",
          detail: "Unavailable: could not read OTComply posture.",
          posture: null,
        });
      }
    })();

    return () => {
      live = false;
      ctl.abort();
    };
  }, [identity.key, identity.loading, nonce, projectId, pilotId]);

  const refresh = useCallback(() => setNonce(n => n + 1), []);

  // Never render the previous account's posture on the account-change render.
  const ownerKey = useRef(identity.key);
  const changed = ownerKey.current !== identity.key;
  useEffect(() => { ownerKey.current = identity.key; }, [identity.key]);
  return { spiderclaw, otcomply: changed || identity.loading
    ? { state: "loading", detail: "Checking OTComply posture…", posture: null } : otcomply, refresh };
}
