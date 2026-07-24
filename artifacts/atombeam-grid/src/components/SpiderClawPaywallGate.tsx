import { useEffect, useRef, useState, useCallback } from "react";
import { useSession, useClerk } from "@clerk/react";
import { Lock, Zap, ShieldCheck, ArrowRight, CheckCircle2, AlertCircle } from "lucide-react";
import { API_BASE } from "@/lib/api";

const PRODUCT_KEY = "spiderclaw" as const;

interface PlanInfo {
  productKey: string;
  planId: string;
  name: string;
  price: number;
  purchaseUrl: string;
}

interface AccessStatus {
  hasAccess: boolean;
  isSubscribed: boolean;
  trialUsesRemaining: number | null;
  plans: PlanInfo[];
}

async function apiFetch(
  path: string,
  method: "GET" | "POST" = "GET",
  body?: object,
  token?: string | null
): Promise<AccessStatus> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: "include",
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(`whop ${path} ${res.status}`);
  return res.json();
}

interface Props {
  children: React.ReactNode;
  label?: string;
}

export function SpiderClawPaywallGate({ children, label = "SpiderClaw install" }: Props) {
  const { session, isLoaded } = useSession();
  const { openSignIn } = useClerk();
  const [access, setAccess] = useState<AccessStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const activatedRef = useRef(false);

  const getToken = useCallback(async (): Promise<string | null> => {
    try { return (await session?.getToken()) ?? null; } catch { return null; }
  }, [session]);

  useEffect(() => {
    if (!isLoaded) return;
    let alive = true;

    (async () => {
      try {
        if (!session) {
          if (alive) { setAccess(null); setLoading(false); }
          return;
        }
        const token = await getToken();
        const status = await apiFetch(`whop/access?productKey=${PRODUCT_KEY}`, "GET", undefined, token);
        if (!alive) return;
        setAccess(status);

        const params = new URLSearchParams(window.location.search);
        if (params.get("whop_activated") === "1" && !status.isSubscribed && !activatedRef.current) {
          activatedRef.current = true;
          const configId = params.get("checkoutConfigId");
          if (configId) {
            try {
              const activated = await apiFetch("whop/activate", "POST",
                { checkoutConfigId: configId, productKey: PRODUCT_KEY }, token);
              if (alive) setAccess(activated);
            } catch { /* activation will retry on next load */ }
          }
        }
      } catch (e) {
        if (alive) setError(String(e));
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => { alive = false; };
  }, [isLoaded, session, getToken]);

  async function handleCheckout(planId: string) {
    setCheckoutLoading(planId);
    try {
      const token = await getToken();
      const res = await fetch(`${API_BASE}whop/checkout`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ planId, productKey: PRODUCT_KEY }),
      });
      if (!res.ok) throw new Error(`checkout ${res.status}`);
      const data = await res.json();
      window.location.href = data.purchaseUrl;
    } catch {
      setCheckoutLoading(null);
    }
  }

  async function handleTrialUse() {
    try {
      const token = await getToken();
      const updated = await apiFetch("whop/trial/use", "POST", { productKey: PRODUCT_KEY }, token);
      setAccess(updated);
    } catch { /* ignore */ }
  }

  if (!isLoaded || loading) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-6 flex items-center justify-center gap-3 min-h-[160px]">
        <div className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span className="text-xs font-mono text-zinc-400">Checking access…</span>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="rounded-xl border border-zinc-700/50 bg-zinc-950/80 p-8 text-center">
        <Lock className="w-8 h-8 text-zinc-400 mx-auto mb-3" />
        <p className="text-sm font-semibold text-zinc-100 mb-1">Sign in to access {label}</p>
        <p className="text-xs text-zinc-400 mb-5">Create a free account to start your 5-use trial, then subscribe to unlock unlimited access.</p>
        <button
          onClick={() => openSignIn()}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground text-sm font-bold rounded hover:bg-primary/90 transition-colors"
        >
          Sign in / Create account <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-900/40 bg-red-950/20 p-5 flex items-center gap-3">
        <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
        <p className="text-xs text-red-300">Could not verify access. Please refresh the page.</p>
      </div>
    );
  }

  const cyberPlan = access?.plans.find(p => p.productKey === "cybersecurity");
  const aiGovPlan = access?.plans.find(p => p.productKey === "ai-governance");

  if (access?.hasAccess) {
    return (
      <div>
        {!access.isSubscribed && access.trialUsesRemaining !== null && (
          <div className="mb-3 flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/8 border border-amber-500/20">
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <p className="text-xs text-amber-300">
              Free trial — <strong>{access.trialUsesRemaining} use{access.trialUsesRemaining !== 1 ? "s" : ""} remaining</strong>.{" "}
              Subscribe to unlock unlimited access.
            </p>
            {cyberPlan && (
              <button
                onClick={() => handleCheckout(cyberPlan.planId)}
                disabled={!!checkoutLoading}
                className="ml-auto shrink-0 text-[13px] font-mono font-bold text-amber-200 border border-amber-500/40 bg-amber-500/15 rounded px-2 py-0.5 hover:bg-amber-500/25 transition-colors disabled:opacity-50"
              >
                {checkoutLoading ? "…" : "Subscribe"}
              </button>
            )}
          </div>
        )}
        {access.isSubscribed && (
          <div className="mb-3 flex items-center gap-2 px-3 py-2 rounded-lg bg-green-500/8 border border-green-500/20">
            <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0" />
            <p className="text-xs text-green-300 font-mono">Subscription active — full access unlocked</p>
          </div>
        )}
        <div onClick={!access.isSubscribed ? handleTrialUse : undefined}>
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-zinc-700/50 bg-zinc-950/90 overflow-hidden">
      <div className="px-8 pt-10 pb-6 text-center border-b border-zinc-800/60">
        <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-6 h-6 text-primary" />
        </div>
        <p className="text-lg font-bold text-zinc-100 mb-1">SpiderClaw — Subscription Required</p>
        <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
          You've used all 5 free trial activations. Subscribe to any bundle below for unlimited downloads, installs, and testbed access.
        </p>
      </div>

      <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {cyberPlan && (
          <div className="rounded-xl border border-red-500/30 bg-gradient-to-b from-red-500/8 to-transparent p-5 flex flex-col gap-3">
            <div>
              <div className="text-[13px] font-mono uppercase tracking-widest text-red-400/70 mb-1">Cybersecurity Bundle</div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-black text-red-200">$199</span>
                <span className="text-xs text-zinc-400">/mo</span>
              </div>
            </div>
            <ul className="space-y-1.5 text-xs text-zinc-300">
              {["SpiderClaw unlimited", "ZeroClaw gap analysis", "CMMC L2 evidence spine", "VeriGate receipt chain", "SCADA command authorization"].map(f => (
                <li key={f} className="flex items-center gap-2">
                  <ShieldCheck className="w-3 h-3 text-red-400 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
            <button
              onClick={() => handleCheckout(cyberPlan.planId)}
              disabled={!!checkoutLoading}
              className="mt-auto w-full py-2.5 rounded-xl border border-red-400/60 bg-red-500/20 text-red-100 text-xs font-mono font-bold hover:bg-red-500/30 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {checkoutLoading === cyberPlan.planId ? (
                <><div className="w-3 h-3 border border-red-300 border-t-transparent rounded-full animate-spin" /> Redirecting…</>
              ) : (
                <><Zap className="w-3 h-3" /> Subscribe — $199/mo</>
              )}
            </button>
          </div>
        )}

        {aiGovPlan && (
          <div className="rounded-xl border border-violet-500/30 bg-gradient-to-b from-violet-500/8 to-transparent p-5 flex flex-col gap-3">
            <div>
              <div className="text-[13px] font-mono uppercase tracking-widest text-violet-400/70 mb-1">AI Governance Bundle</div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-black text-violet-200">$249</span>
                <span className="text-xs text-zinc-400">/mo</span>
              </div>
            </div>
            <ul className="space-y-1.5 text-xs text-zinc-300">
              {["SpiderClaw unlimited", "On-prem AI governance", "C2 deployment sovereignty", "RTOS inference gating", "SOC 2 + ATO readiness"].map(f => (
                <li key={f} className="flex items-center gap-2">
                  <ShieldCheck className="w-3 h-3 text-violet-400 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
            <button
              onClick={() => handleCheckout(aiGovPlan.planId)}
              disabled={!!checkoutLoading}
              className="mt-auto w-full py-2.5 rounded-xl border border-violet-400/60 bg-violet-500/20 text-violet-100 text-xs font-mono font-bold hover:bg-violet-500/30 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {checkoutLoading === aiGovPlan.planId ? (
                <><div className="w-3 h-3 border border-violet-300 border-t-transparent rounded-full animate-spin" /> Redirecting…</>
              ) : (
                <><Zap className="w-3 h-3" /> Subscribe — $249/mo</>
              )}
            </button>
          </div>
        )}
      </div>

      <div className="px-6 pb-5 text-center">
        <p className="text-[13px] text-zinc-500">
          Questions? <a href="mailto:hello@kojie.works?subject=SpiderClaw+Access" className="text-zinc-400 hover:text-zinc-200 underline underline-offset-2">Contact us</a> for enterprise licensing and volume discounts.
        </p>
      </div>
    </div>
  );
}
