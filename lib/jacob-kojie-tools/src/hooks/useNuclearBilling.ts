import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@clerk/react";

export type BillingStatus = "active" | "inactive" | "trialing" | "past_due" | "loading" | "error";

export interface EntitlementState {
  status: BillingStatus;
  plan: "monthly" | "annual" | null;
  currentPeriodEnd?: string;
  cancelAtPeriodEnd?: boolean;
}

export interface NuclearPlan {
  price_id: string;
  unit_amount: number | null;
  currency: string;
  recurring: { interval: string } | null;
}

const BASE = import.meta.env.BASE_URL ?? "/kojie-tools/";
const API_BASE = import.meta.env.PROD ? "" : BASE.replace(/\/kojie-tools\/?$/, "/api-server");

export function useNuclearBilling() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [jwt, setJwt] = useState<string | null>(null);
  const [entitlement, setEntitlement] = useState<EntitlementState>({
    status: "loading",
    plan: null,
  });
  const [isExchanging, setIsExchanging] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState<"monthly" | "annual" | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [plans, setPlans] = useState<NuclearPlan[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const fetchedRef = useRef(false);

  const fetchEntitlement = useCallback(async (localJwt: string) => {
    try {
      const [statusRes, plansRes] = await Promise.all([
        fetch(`${API_BASE}/api/stripe/nuclear/status`, {
          headers: { Authorization: `Bearer ${localJwt}` },
        }),
        fetch(`${API_BASE}/api/stripe/nuclear/plans`, {
          headers: { Authorization: `Bearer ${localJwt}` },
        }),
      ]);
      if (!statusRes.ok) throw new Error("Failed to fetch billing status");
      const data = await statusRes.json();
      if (plansRes.ok) {
        const planData = await plansRes.json();
        setPlans(Array.isArray(planData.plans) ? planData.plans : []);
      }
      setEntitlement({
        status: data.status || "inactive",
        plan: data.plan || null,
        currentPeriodEnd: data.currentPeriodEnd,
        cancelAtPeriodEnd: data.cancelAtPeriodEnd,
      });
    } catch (err) {
      setEntitlement({ status: "error", plan: null });
    }
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    
    if (!isSignedIn) {
      setEntitlement({ status: "inactive", plan: null });
      setJwt(null);
      return;
    }

    if (fetchedRef.current) return;
    
    const exchangeToken = async () => {
      setIsExchanging(true);
      try {
        const clerkToken = await getToken();
        if (!clerkToken) throw new Error("No clerk token");
        
        const res = await fetch(`${API_BASE}/api/auth/clerk-exchange`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${clerkToken}`
          }
        });
        
        if (!res.ok) throw new Error("Failed to exchange token");
        
        const data = await res.json();
        if (data.token) {
          setJwt(data.token);
          await fetchEntitlement(data.token);
        }
      } catch (err) {
        console.error("Token exchange failed", err);
        setEntitlement({ status: "error", plan: null });
      } finally {
        setIsExchanging(false);
        fetchedRef.current = true;
      }
    };

    exchangeToken();
  }, [isLoaded, isSignedIn, getToken, fetchEntitlement]);

  const checkout = async (plan: "monthly" | "annual") => {
    if (!jwt) {
      setActionError("A verified session is required before checkout.");
      return;
    }
    setActionError(null);
    setCheckoutLoading(plan);
    try {
      const res = await fetch(`${API_BASE}/api/stripe/nuclear/checkout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${jwt}`
        },
        body: JSON.stringify({ plan })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout is unavailable.");
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Checkout is unavailable.");
    } finally {
      setCheckoutLoading(null);
    }
  };

  const openPortal = async () => {
    if (!jwt) {
      setActionError("A verified session is required to manage billing.");
      return;
    }
    setActionError(null);
    setPortalLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/stripe/nuclear/portal`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${jwt}`
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Billing management is unavailable.");
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Billing management is unavailable.");
    } finally {
      setPortalLoading(false);
    }
  };

  return {
    isLoaded: isLoaded && !isExchanging,
    isSignedIn,
    jwt,
    entitlement,
    checkout,
    openPortal,
    checkoutLoading,
    portalLoading,
    plans,
    actionError,
    refresh: () => jwt && fetchEntitlement(jwt)
  };
}
