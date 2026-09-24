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

async function startCheckout(planId: string, productKey: ProductKey, token: string | null): Promise<string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}whop/checkout`, {
    method: "POST",
    credentials: "include",
    headers,
    body: JSON.stringify({ planId, productKey }),
  });
  if (!res.ok) throw new Error(`checkout failed: ${res.status}`);
  const data = await res.json();
  return data.purchaseUrl as string;
}

interface Props {
  productKey: ProductKey;
  children: React.ReactNode;
  incrementOnMount?: boolean;
}

export function PaywallGate({ productKey, children, incrementOnMount = false }: Props) {
  const { session, isLoaded } = useSession();
  const [access, setAccess] = useState<AccessStatus | null>(null);
  const [accessError, setAccessError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);
  const incrementedRef = useRef(false);

  const getToken = useCallback(async () => {
    try { return (await session?.getToken()) ?? null; } catch { return null; }
  }, [session]);

  useEffect(() => {
    if (!isLoaded || !session) return;
    let alive = true;
    setLoading(true);
    setAccessError(false);
    setAccess(null);

    (async () => {
      try {
        const token = await getToken();
        const params = new URLSearchParams(window.location.search);
        const checkoutConfigId = params.get("checkoutConfigId") ?? params.get("whop_activated");

        if (checkoutConfigId && checkoutConfigId !== "1") {
          setActivating(true);
          const activation = await fetch(`${API_BASE}whop/activate`, {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ checkoutConfigId, productKey }),
          });
          if (!activation.ok) throw new Error(`activation failed: ${activation.status}`);
          window.history.replaceState({}, "", window.location.pathname);
          setActivating(false);
        }

        let status = await fetchAccess(productKey, token);

        if (incrementOnMount && !incrementedRef.current && !status.isSubscribed && (status.trialUsesRemaining ?? 0) > 0) {
          status = await incrementTrial(productKey, token);
          incrementedRef.current = true;
        }

        if (alive) setAccess(status);
      } catch (err) {
        console.error("[PaywallGate]", err);
        if (alive) setAccessError(true);
      } finally {
        if (alive) { setActivating(false); setLoading(false); }
      }
    })();

    return () => { alive = false; };
  }, [isLoaded, session, productKey, incrementOnMount, getToken, retryKey]);

  const handleCheckout = async (plan: PlanInfo) => {
    setCheckoutLoading(plan.planId);
    try {
      const token = await getToken();
      const url = await startCheckout(plan.planId, plan.productKey as ProductKey, token);
      window.location.href = url;
    } catch (err) {
      console.error("[PaywallGate] checkout error:", err);
      setCheckoutLoading(null);
    }
  };

  if (!isLoaded || loading || activating) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (accessError) {
    return (
      <div role="alert" className="mx-auto max-w-md p-8 text-center">
        <h1 className="text-xl font-semibold">Could not verify workspace access</h1>
        <p className="mt-2 text-sm text-muted-foreground">The access check is unavailable. Your trial balance will be checked again when you retry.</p>
        <button type="button" className="mt-5 rounded-md bg-primary px-4 py-2 text-primary-foreground"
          onClick={() => setRetryKey(value => value + 1)}>Retry access check</button>
      </div>
    );
  }

  if (!access?.hasAccess) {
    return <PaywallModal plans={access?.plans ?? []} productKey={productKey} onCheckout={handleCheckout} checkoutLoading={checkoutLoading} />;
  }

  const trialLeft = access.trialUsesRemaining;

  return (
    <>
      {!access.isSubscribed && trialLeft !== null && trialLeft > 0 && (
        <TrialBanner remaining={trialLeft} plans={access.plans ?? []} onCheckout={handleCheckout} checkoutLoading={checkoutLoading} />
      )}
      {children}
    </>
  );
}

function TrialBanner({ remaining, plans, onCheckout, checkoutLoading }: {
  remaining: number;
  plans: PlanInfo[];
  onCheckout: (plan: PlanInfo) => void;
  checkoutLoading: string | null;
}) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  const mainPlan = plans.find(p => !p.isBundle) ?? plans[0];

  return (
    <div className="bg-amber-950/30 border border-amber-700/40 rounded-lg px-4 py-3 mb-4 flex items-center justify-between gap-4 text-sm">
      <span className="text-amber-300">
        <span className="font-semibold">{remaining} free {remaining === 1 ? "use" : "uses"} remaining</span>
        {" "}— upgrade to continue after your trial.
      </span>
      <div className="flex items-center gap-2 shrink-0">
        <a
          href="https://www.brownfederalservices.com/contact"
          target="_blank"
          rel="noreferrer"
          className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold px-3 py-1.5 rounded-md transition-colors"
        >
          Contact BFS →
        </a>
        <button onClick={() => setDismissed(true)} className="text-amber-500 hover:text-amber-300 text-xs">Dismiss</button>
      </div>
    </div>
  );
}

function PaywallModal({ plans, productKey, onCheckout, checkoutLoading }: {
  plans: PlanInfo[];
  productKey: ProductKey;
  onCheckout: (plan: PlanInfo) => void;
  checkoutLoading: string | null;
}) {
  const productPlans = plans.filter(p => p.productKey === productKey || p.isBundle);
  const bundlePlan = plans.find(p => p.isBundle);

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-card border border-border rounded-2xl overflow-hidden shadow-2xl">
        <div className="bg-gradient-to-br from-violet-600/20 to-cyan-600/10 px-8 py-8 border-b border-border">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-violet-600/20 flex items-center justify-center text-xl">🔒</div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Trial Complete</p>
              <h2 className="text-xl font-bold text-foreground">Upgrade to Continue</h2>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            You've used your 5 free trial queries. Subscribe to keep full access.
          </p>
        </div>

        <div className="px-8 py-6 space-y-3">
          {productPlans.map(plan => (
            <PlanCard key={plan.planId} plan={plan} onCheckout={onCheckout} loading={checkoutLoading === plan.planId} />
          ))}

          {bundlePlan && !productPlans.find(p => p.isBundle) && (
            <PlanCard plan={bundlePlan} onCheckout={onCheckout} loading={checkoutLoading === bundlePlan.planId} />
          )}
        </div>

        <div className="px-8 py-4 border-t border-border bg-muted/20">
          <p className="text-xs text-muted-foreground text-center">
            Licensing available through Brown Federal Services ·{" "}
            <a href="https://www.brownfederalservices.com/contact" target="_blank" rel="noreferrer" className="underline hover:text-foreground">Contact BFS</a>
            {" "}· Questions? <a href="mailto:kojie@kojie.works" className="underline hover:text-foreground">kojie@kojie.works</a>
          </p>
        </div>
      </div>
    </div>
  );
}

function PlanCard({ plan }: { plan: PlanInfo; onCheckout: (p: PlanInfo) => void; loading: boolean }) {
  return (
    <a
      href="https://www.brownfederalservices.com/contact"
      target="_blank"
      rel="noreferrer"
      className={`w-full text-left rounded-xl border px-5 py-4 transition-all group flex items-center justify-between ${
        plan.isBundle
          ? "border-violet-500/60 bg-violet-600/10 hover:bg-violet-600/20"
          : "border-border hover:border-primary/50 hover:bg-primary/5"
      }`}
    >
      <div>
        <p className="font-semibold text-foreground text-sm">{plan.name}</p>
        {plan.isBundle && (
          <p className="text-xs text-muted-foreground mt-0.5">Talent Scout + Legal AI bundle</p>
        )}
      </div>
      <div className="text-right shrink-0">
        <p className="text-xs font-semibold text-primary group-hover:underline">Contact BFS →</p>
      </div>
    </a>
  );
}
