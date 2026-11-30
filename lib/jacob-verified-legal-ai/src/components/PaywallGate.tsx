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

async function apiFetch(path: string, method: "GET" | "POST" = "GET", body?: object, token?: string | null): Promise<AccessStatus> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: "include",
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(`whop ${path} failed: ${res.status}`);
  return res.json();
}

export async function recordTrialUse(productKey: ProductKey, token: string | null): Promise<AccessStatus> {
  return apiFetch("whop/trial/use", "POST", { productKey }, token);
}

export async function fetchAccess(productKey: ProductKey, token: string | null): Promise<AccessStatus> {
  return apiFetch(`whop/access?productKey=${productKey}`, "GET", undefined, token);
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
}

export function PaywallGate({ productKey, children }: Props) {
  const { session, isLoaded } = useSession();
  const [access, setAccess] = useState<AccessStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const activatedRef = useRef(false);

  const getToken = useCallback(async (): Promise<string | null> => {
    try { return (await session?.getToken()) ?? null; } catch { return null; }
  }, [session]);

  useEffect(() => {
    if (!isLoaded) return;
    let alive = true;

    (async () => {
      try {
        const token = await getToken();
        const params = new URLSearchParams(window.location.search);
        const checkoutConfigId = params.get("checkoutConfigId");

        if (checkoutConfigId && !activatedRef.current) {
          activatedRef.current = true;
          await fetch(`${API_BASE}whop/activate`, {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ checkoutConfigId, productKey }),
          }).catch(console.error);
          window.history.replaceState({}, "", window.location.pathname);
        }

        const status = await fetchAccess(productKey, token);
        if (alive) setAccess(status);
      } catch (err) {
        console.error("[PaywallGate]", err);
        if (alive) setAccess({ hasAccess: true, isSubscribed: false, trialUsesRemaining: null, plans: [] });
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => { alive = false; };
  }, [isLoaded, productKey, getToken]);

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

  if (!isLoaded || loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!access?.hasAccess) {
    return (
      <PaywallModal
        plans={access?.plans ?? []}
        productKey={productKey}
        onCheckout={handleCheckout}
        checkoutLoading={checkoutLoading}
      />
    );
  }

  return (
    <>
      {!access.isSubscribed && access.trialUsesRemaining !== null && access.trialUsesRemaining > 0 && (
        <div className="bg-amber-950/30 border border-amber-700/40 rounded-lg px-4 py-3 mb-6 flex items-center justify-between gap-4 text-sm max-w-4xl mx-auto">
          <span className="text-amber-300">
            <span className="font-semibold">{access.trialUsesRemaining} free {access.trialUsesRemaining === 1 ? "query" : "queries"} remaining</span>
            {" "}— subscribe for unlimited access.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {access.plans.find(p => p.productKey === "legal-ai") && (() => {
              const p = access.plans.find(q => q.productKey === "legal-ai")!;
              return (
                <button
                  onClick={() => handleCheckout(p)}
                  disabled={!!checkoutLoading}
                  className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold px-3 py-1.5 rounded-md transition-colors disabled:opacity-50"
                >
                  {checkoutLoading === p.planId ? "Loading…" : `Subscribe $${p.price}/mo`}
                </button>
              );
            })()}
          </div>
        </div>
      )}
      {children}
    </>
  );
}

function PaywallModal({ plans, productKey, onCheckout, checkoutLoading }: {
  plans: PlanInfo[];
  productKey: ProductKey;
  onCheckout: (plan: PlanInfo) => void;
  checkoutLoading: string | null;
}) {
  const productPlans = plans.filter(p => p.productKey === productKey || p.isBundle);
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-card border border-border rounded-2xl overflow-hidden shadow-2xl">
        <div className="bg-gradient-to-br from-violet-600/20 to-cyan-600/10 px-8 py-8 border-b border-border">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-violet-600/20 flex items-center justify-center text-2xl">⚖️</div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Trial Complete</p>
              <h2 className="text-xl font-bold text-foreground">Upgrade to Continue</h2>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            You've used your 5 free legal AI queries. Subscribe for unlimited access.
          </p>
        </div>

        <div className="px-8 py-6 space-y-3">
          {productPlans.map(plan => (
            <button
              key={plan.planId}
              onClick={() => onCheckout(plan)}
              disabled={!!checkoutLoading}
              className={`w-full text-left rounded-xl border px-5 py-4 transition-all disabled:opacity-50 group ${
                plan.isBundle
                  ? "border-violet-500/60 bg-violet-600/10 hover:bg-violet-600/20"
                  : "border-border hover:border-primary/50 hover:bg-primary/5"
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-foreground text-sm">{plan.name}</p>
                  {plan.isBundle && (
                    <p className="text-xs text-muted-foreground mt-0.5">Talent Scout + Legal AI — save $19/mo</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-bold text-foreground">${plan.price}<span className="text-xs font-normal text-muted-foreground">/mo</span></p>
                  {checkoutLoading === plan.planId ? (
                    <p className="text-xs text-primary">Loading…</p>
                  ) : (
                    <p className="text-xs text-primary group-hover:underline">Subscribe →</p>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>

        <div className="px-8 py-4 border-t border-border bg-muted/20">
          <p className="text-xs text-muted-foreground text-center">
            Secure checkout via Whop · Cancel anytime · <a href="mailto:hello@kojie.works" className="underline hover:text-foreground">Contact us</a>
          </p>
        </div>
      </div>
    </div>
  );
}
