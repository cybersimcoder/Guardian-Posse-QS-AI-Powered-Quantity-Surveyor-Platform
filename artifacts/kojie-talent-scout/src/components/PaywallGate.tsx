import { useEffect, useRef, useState, useCallback } from "react";
import { useSession } from "@clerk/react";
import { API_BASE } from "../lib/api";

export type ProductKey = "talent-scout" | "legal-ai" | "bundle";

export interface PlanInfo {
  productKey: string;
  planId: string;
  name: string;
  price: number;
  isBundle: boolean;
  purchaseUrl: string;
}

export interface AccessStatus {
  hasAccess: boolean;
  isSubscribed: boolean;
  trialUsesRemaining: number | null;
  plans: PlanInfo[];
}

async function fetchAccess(productKey: ProductKey, token: string | null): Promise<AccessStatus> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}whop/access?productKey=${productKey}`, {
    credentials: "include",
    headers,
  });
  if (!res.ok) throw new Error(`access check failed: ${res.status}`);
  return res.json();
}

async function incrementTrial(productKey: ProductKey, token: string | null): Promise<AccessStatus> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}whop/trial/use`, {
    method: "POST",
    credentials: "include",
    headers,
    body: JSON.stringify({ productKey }),
  });
  if (!res.ok) throw new Error(`trial use failed: ${res.status}`);
  return res.json();
}

const BFS_CONTACT = "mailto:hello@kojie.works?subject=Talent%20Scout%20Access%20%E2%80%94%20BFS%20Inquiry";

interface Props {
  productKey: ProductKey;
  children: React.ReactNode;
  incrementOnMount?: boolean;
}

export function PaywallGate({ productKey, children, incrementOnMount = false }: Props) {
  const { session, isLoaded } = useSession();
  const [access, setAccess] = useState<AccessStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [activating, setActivating] = useState(false);
  const incrementedRef = useRef(false);

  const getToken = useCallback(async () => {
    try { return (await session?.getToken()) ?? null; } catch { return null; }
  }, [session]);

  useEffect(() => {
    if (!isLoaded || !session) return;
    let alive = true;

    (async () => {
      try {
        const token = await getToken();
        const params = new URLSearchParams(window.location.search);
        const checkoutConfigId = params.get("checkoutConfigId") ?? params.get("whop_activated");

        if (checkoutConfigId && checkoutConfigId !== "1") {
          setActivating(true);
          await fetch(`${API_BASE}whop/activate`, {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ checkoutConfigId, productKey }),
          });
          window.history.replaceState({}, "", window.location.pathname);
          setActivating(false);
        }

        let status = await fetchAccess(productKey, token);

        if (incrementOnMount && !incrementedRef.current && !status.isSubscribed && (status.trialUsesRemaining ?? 0) > 0) {
          incrementedRef.current = true;
          status = await incrementTrial(productKey, token);
        }

        if (alive) setAccess(status);
      } catch (err) {
        console.error("[PaywallGate]", err);
        if (alive) setAccess({ hasAccess: true, isSubscribed: false, trialUsesRemaining: null, plans: [] });
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => { alive = false; };
  }, [isLoaded, session, productKey, incrementOnMount, getToken]);

  if (!isLoaded || loading || activating) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!access?.hasAccess) {
    return <AccessWall />;
  }

  const trialLeft = access.trialUsesRemaining;

  return (
    <>
      {!access.isSubscribed && trialLeft !== null && trialLeft > 0 && (
        <TrialBanner remaining={trialLeft} />
      )}
      {children}
    </>
  );
}

function TrialBanner({ remaining }: { remaining: number }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="bg-amber-950/30 border border-amber-700/40 rounded-lg px-4 py-3 mb-4 flex items-center justify-between gap-4 text-sm">
      <span className="text-amber-300">
        <span className="font-semibold">{remaining} free {remaining === 1 ? "use" : "uses"} remaining</span>
        {" "}— contact BFS AI Services for full access.
      </span>
      <div className="flex items-center gap-2 shrink-0">
        <a
          href={BFS_CONTACT}
          className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold px-3 py-1.5 rounded-md transition-colors"
        >
          Contact BFS →
        </a>
        <button onClick={() => setDismissed(true)} className="text-amber-500 hover:text-amber-300 text-xs">Dismiss</button>
      </div>
    </div>
  );
}

function AccessWall() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-card border border-border rounded-2xl overflow-hidden shadow-2xl">
        <div className="bg-gradient-to-br from-cyan-600/20 to-violet-600/10 px-8 py-8 border-b border-border">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-600/20 flex items-center justify-center text-xl">🔑</div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Access Required</p>
              <h2 className="text-xl font-bold text-foreground">Contact BFS AI Services</h2>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Your trial is complete. Reach out to BFS AI Services to get full access to Kojie Talent Scout.
          </p>
        </div>

        <div className="px-8 py-6">
          <a
            href={BFS_CONTACT}
            className="block w-full text-center bg-cyan-600 hover:bg-cyan-500 text-white font-semibold px-5 py-3.5 rounded-xl transition-colors text-sm"
          >
            Contact BFS →
          </a>
          <p className="text-xs text-muted-foreground text-center mt-3">
            hello@kojie.works · BFS AI Services · Federal AI Deployment
          </p>
        </div>

        <div className="px-8 py-4 border-t border-border bg-muted/20">
          <p className="text-xs text-muted-foreground text-center">
            Questions? <a href={BFS_CONTACT} className="underline hover:text-foreground">hello@kojie.works</a>
          </p>
        </div>
      </div>
    </div>
  );
}
