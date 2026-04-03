import { useState, useEffect, useCallback, useMemo } from "react";
import { AuthContext } from "@/lib/authContext";
import {
  Loader2, Shield, CheckCircle, Zap, Star, Users,
  HeadphonesIcon, Tag, AlertCircle, ArrowRight, Lock,
  Atom, BarChart3, FileCheck, Camera, Scale, Brain
} from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = BASE_URL.replace("/guardian-qs", "/api-server");
const ADMIN_EMAILS = ["racollins@gmail.com", "kojie@kojie.works", "cpweaeo@gmail.com"];
const SESSION_KEY = "kojie_user_email";
const PORTAL_DIRECT_LINK = "https://billing.stripe.com/p/login/cNi9ATcfO4hd0rU7boasg00";

const FEATURES = [
  { icon: Brain,     text: "4-agent AI consensus on every survey decision" },
  { icon: Camera,    text: "Geotagged photos — AI reads anomalies, feeds claims" },
  { icon: FileCheck, text: "MARSSIM Final Status Survey management" },
  { icon: BarChart3, text: "Progress claims & payment tracking" },
  { icon: Scale,     text: "Legal hub — NRC / KDHE compliance" },
  { icon: Atom,      text: "Monte Carlo radiation simulation" },
];

const HERO_STATS = [
  { value: "112+",     label: "Free tools",    sub: "across 12 disciplines" },
  { value: "4×",       label: "AI agents",     sub: "consensus per survey" },
  { value: "$150–300", label: "per hr saved",  sub: "vs. HP consultant" },
];

const PLAN_FEATURES = [
  "MARSSIM Final Status Survey management",
  "4-agent AI consensus on every determination",
  "Photo library with GPS & AI analysis",
  "Progress claims & payment tracking",
  "Legal hub with NRC / KDHE compliance",
  "Document intelligence engine",
  "Monte Carlo radiation simulation",
  "Bill of Quantities & measurement tools",
  "White Label Rights — brand it as your own",
  "Community support forum",
  "1-on-1 expert onboarding & setup",
  "Ongoing specialist access for changes",
];

interface Plan {
  priceId: string;
  amount: number;
  interval: "month" | "year";
  label: string;
  savings?: string;
}

interface PaywallGateProps {
  children: React.ReactNode;
}

export function PaywallGate({ children }: PaywallGateProps) {
  const [step, setStep] = useState<"checking" | "signup" | "signin" | "pricing" | "loading" | "granted">("checking");
  const [email, setEmail] = useState("");
  const [inputEmail, setInputEmail] = useState("");
  const [inputName, setInputName]   = useState("");
  const [signinEmail, setSigninEmail] = useState("");
  const [error, setError] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [billing, setBilling] = useState<"monthly" | "yearly">("yearly");
  const [plans, setPlans] = useState<Plan[]>([]);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  // ── Lead capture enhancements ──────────────────────────────────────────
  // #1 Multi-step form
  const [signupStep, setSignupStep] = useState<1 | 2 | 3>(1);
  // #2 Extended fields (company, role, howFound)
  const [inputCompany, setInputCompany] = useState("");
  const [inputRole, setInputRole] = useState("");
  const [howFound, setHowFound] = useState("");
  // #5 UTM tracking
  const [utmSource, setUtmSource] = useState("");
  const [utmMedium, setUtmMedium] = useState("");
  const [utmCampaign, setUtmCampaign] = useState("");
  const [referrer, setReferrer] = useState("");
  // #3 Social proof
  const [leadCount, setLeadCount] = useState(47);
  // #10 Exit intent
  const [showExitIntent, setShowExitIntent] = useState(false);
  const [exitIntentShown, setExitIntentShown] = useState(false);
  const [exitEmail, setExitEmail] = useState("");
  const [exitSubmitting, setExitSubmitting] = useState(false);
  const [exitSuccess, setExitSuccess] = useState(false);
  // #6 Real-time email validation
  const [emailTouched, setEmailTouched] = useState(false);

  const grantAccess = (userEmail: string) => {
    setEmail(userEmail);
    localStorage.setItem(SESSION_KEY, userEmail);
    setStep("granted");
  };

  const checkExistingAccess = useCallback(async (userEmail: string) => {
    setStep("loading");
    if (ADMIN_EMAILS.includes(userEmail.toLowerCase())) {
      grantAccess(userEmail);
      return;
    }
    try {
      const res  = await fetch(`${API_BASE}/api/stripe/subscription-status?email=${encodeURIComponent(userEmail)}`);
      const data = await res.json();
      if (data.active) {
        grantAccess(userEmail);
      } else {
        setStep("pricing");
        loadPlans();
      }
    } catch {
      setStep("pricing");
      loadPlans();
    }
  }, []);

  const loadPlans = async () => {
    try {
      const res  = await fetch(`${API_BASE}/api/stripe/plans`);
      const data = await res.json();
      const rows = (data.plans ?? []) as any[];
      const mapped: Plan[] = rows.map((r) => {
        const interval = (r.recurring as any)?.interval ?? r.interval ?? "month";
        const amount   = Number(r.unit_amount ?? 0);
        return {
          priceId:  r.price_id,
          amount,
          interval,
          label:    interval === "year" ? "Yearly" : "Monthly",
          savings:  interval === "year" ? "Save $1,067 — 2 months free" : undefined,
        };
      });
      setPlans(mapped);
    } catch {
      setPlans([
        { priceId: "monthly_fallback", amount: 29700, interval: "month", label: "Monthly" },
        { priceId: "yearly_fallback",  amount: 249700, interval: "year",  label: "Yearly", savings: "Save $1,067 — 2 months free" },
      ]);
    }
  };

  useEffect(() => {
    const params         = new URLSearchParams(window.location.search);
    const checkoutStatus = params.get("checkout");
    const emailParam     = params.get("email");

    if (checkoutStatus === "success" && emailParam) {
      window.history.replaceState({}, "", window.location.pathname);
      checkExistingAccess(emailParam);
      return;
    }

    const saved = localStorage.getItem(SESSION_KEY);
    if (saved) {
      checkExistingAccess(saved);
    } else {
      setStep("signup");
    }
  }, [checkExistingAccess]);

  // #5 UTM tracking — capture on mount
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setUtmSource(p.get("utm_source") ?? "");
    setUtmMedium(p.get("utm_medium") ?? "");
    setUtmCampaign(p.get("utm_campaign") ?? "");
    setReferrer(document.referrer ?? "");
  }, []);

  // #3 Social proof — fetch real lead count (public endpoint, no auth needed)
  useEffect(() => {
    fetch(`${API_BASE}/api/leads/count`)
      .then(r => r.json())
      .then((data: { count?: number }) => { if (typeof data.count === "number") setLeadCount(Math.max(data.count + 44, 47)); })
      .catch(() => {});
  }, []);

  // #10 Exit intent popup — fires once when mouse exits top of viewport
  useEffect(() => {
    if (step !== "signup") return;
    const handler = (e: MouseEvent) => {
      if (e.clientY <= 5 && !exitIntentShown) {
        setShowExitIntent(true);
        setExitIntentShown(true);
      }
    };
    document.addEventListener("mouseleave", handler);
    return () => document.removeEventListener("mouseleave", handler);
  }, [step, exitIntentShown]);

  // Step 1 → 2 transition (name + email collected)
  const handleStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputEmail.trim() || !agreedToTerms) return;
    const normalizedEmail = inputEmail.trim().toLowerCase();
    if (ADMIN_EMAILS.includes(normalizedEmail)) {
      grantAccess(normalizedEmail);
      return;
    }
    setSignupStep(2);
  };

  // Step 2 → 3 transition (company + role collected)
  const handleStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setSignupStep(3);
  };

  // Step 3 → final submit (howFound collected, API call made)
  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputEmail.trim()) return;
    setError("");
    setStep("loading");

    const normalizedEmail = inputEmail.trim().toLowerCase();

    if (ADMIN_EMAILS.includes(normalizedEmail)) {
      grantAccess(normalizedEmail);
      return;
    }

    try {
      const res  = await fetch(`${API_BASE}/api/auth/signup`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          name:        inputName.trim(),
          email:       normalizedEmail,
          company:     inputCompany.trim(),
          role:        inputRole.trim(),
          howFound,
          utmSource,
          utmMedium,
          utmCampaign,
          referrer,
        }),
      });
      const data = await res.json();

      if (data.isAdmin || data.active) {
        grantAccess(normalizedEmail);
      } else {
        setInputEmail(normalizedEmail);
        setStep("pricing");
        loadPlans();
      }
    } catch {
      setSignupStep(1);
      setStep("signup");
      setError("Network error — please try again.");
    }
  };

  const handleSignin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signinEmail.trim()) return;
    setError("");
    await checkExistingAccess(signinEmail.trim().toLowerCase());
  };

  const handleCheckout = async (priceId: string) => {
    if (priceId.includes("fallback")) {
      setError("Pricing not loaded yet — please refresh and try again.");
      return;
    }
    setCheckoutLoading(true);
    setError("");
    try {
      const userEmail = inputEmail.trim().toLowerCase() || localStorage.getItem(SESSION_KEY) || "";
      if (!userEmail) { setStep("signup"); return; }
      const res  = await fetch(`${API_BASE}/api/stripe/checkout`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ email: userEmail, priceId }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        setError("Could not start checkout — please try again.");
      }
    } catch {
      setError("Network error — please try again.");
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleSignOut = () => {
    localStorage.removeItem(SESSION_KEY);
    setStep("signup");
    setInputEmail("");
    setInputName("");
    setSigninEmail("");
    setEmail("");
  };

  const openBillingPortal = useCallback(async () => {
    try {
      const res  = await fetch(`${API_BASE}/api/stripe/customer-portal`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ email }),
      });
      const data = await res.json();
      window.open(data.url ?? PORTAL_DIRECT_LINK, "_blank");
    } catch {
      window.open(PORTAL_DIRECT_LINK, "_blank");
    }
  }, [email]);

  const authValue = useMemo(() => ({
    userEmail: email,
    signOut: handleSignOut,
    openBillingPortal,
  }), [email, handleSignOut, openBillingPortal]);

  if (step === "granted") {
    return (
      <AuthContext.Provider value={authValue}>
        {children}
      </AuthContext.Provider>
    );
  }

  if (step === "checking" || step === "loading") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
          <p className="text-sm text-muted-foreground font-mono">Verifying access…</p>
        </div>
      </div>
    );
  }

  if (step === "signin") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="w-full max-w-md space-y-8 text-center">
          <div className="flex justify-center">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center">
              <Atom className="w-5 h-5 text-primary" />
            </div>
          </div>
          <div>
            <h1 className="text-3xl font-display font-black text-foreground">
              <span className="text-primary">KOJIE</span><span className="text-foreground">.WORKS</span>
            </h1>
            <p className="text-muted-foreground text-sm mt-2">Sign in to your account</p>
          </div>
          <form onSubmit={handleSignin} className="space-y-4 text-left">
            <div className="space-y-1">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Work Email</label>
              <input
                type="email"
                required
                value={signinEmail}
                onChange={(e) => setSigninEmail(e.target.value)}
                placeholder="you@yourfirm.com"
                className="w-full px-4 py-3 rounded-xl bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors"
              />
            </div>
            {error && <p className="text-xs text-red-400 flex items-center gap-1.5"><AlertCircle className="w-3 h-3" />{error}</p>}
            <button type="submit" className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2">
              <Lock className="w-4 h-4" /> Sign In
            </button>
          </form>
          <button onClick={() => { setError(""); setStep("signup"); }} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
            New here? Create an account →
          </button>
        </div>
      </div>
    );
  }

  if (step === "signup") {
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inputEmail);
    const isFreeDomain = ["gmail.com","yahoo.com","hotmail.com","outlook.com","icloud.com"].includes(inputEmail.split("@")[1] ?? "");

    return (
      <>
      {/* Exit intent popup */}
      {showExitIntent && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#0a0f1c] border border-primary/30 rounded-2xl p-8 text-center shadow-[0_0_60px_rgba(0,255,200,0.15)] mx-4">
            {exitSuccess ? (
              <>
                <div className="text-4xl mb-3">✅</div>
                <h2 className="text-xl font-display font-black text-foreground mb-2">Your checklist is downloading!</h2>
                <p className="text-muted-foreground text-sm mb-5">
                  Check your downloads folder for the <span className="text-primary font-semibold">MARSSIM FSS Checklist</span>. We'll be in touch.
                </p>
                <button
                  onClick={() => { setShowExitIntent(false); setExitSuccess(false); }}
                  className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity"
                >
                  Continue to site →
                </button>
              </>
            ) : (
              <>
                <div className="text-4xl mb-3">📋</div>
                <h2 className="text-xl font-display font-black text-foreground mb-2">Before you go…</h2>
                <p className="text-muted-foreground text-sm mb-5">
                  Download our free <span className="text-primary font-semibold">NRC MARSSIM FSS Checklist</span> — 47 surveyors use it every week to prepare Final Status Survey reports.
                </p>
                <input
                  type="email"
                  placeholder="your@email.com"
                  value={exitEmail}
                  onChange={e => setExitEmail(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-muted border border-border text-foreground text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground"
                  onKeyDown={async e => {
                    if (e.key === "Enter" && exitEmail.includes("@")) {
                      e.currentTarget.blur();
                    }
                  }}
                />
                <button
                  disabled={!exitEmail.includes("@") || exitSubmitting}
                  onClick={async () => {
                    if (!exitEmail.includes("@")) return;
                    setExitSubmitting(true);
                    try {
                      await fetch(`${API_BASE}/api/leads`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          email: exitEmail,
                          source: "exit_intent_checklist",
                          magnetDownloaded: "marssim-checklist",
                          utmSource,
                          utmMedium,
                          utmCampaign,
                          referrer,
                        }),
                      });
                    } catch { /* non-fatal */ }
                    // Trigger download
                    const a = document.createElement("a");
                    a.href = `${API_BASE}/api/documents/marssim-checklist`;
                    a.download = "MARSSIM-FSS-Checklist.docx";
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setExitSubmitting(false);
                    setExitSuccess(true);
                    setLeadCount(n => n + 1);
                  }}
                  className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-bold text-sm mb-3 hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {exitSubmitting ? (
                    <><span className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin inline-block" /> Generating…</>
                  ) : (
                    "Download Free Checklist →"
                  )}
                </button>
                <button onClick={() => setShowExitIntent(false)} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                  No thanks, I'll skip it
                </button>
              </>
            )}
          </div>
        </div>
      )}
      <div className="min-h-screen bg-background flex">
        <div className="hidden lg:flex lg:w-[55%] flex-col justify-between p-12 bg-[#050a14] border-r border-border relative overflow-hidden">
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-0 left-0 w-[600px] h-[600px] bg-primary/5 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2" />
            <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-secondary/5 rounded-full blur-3xl translate-x-1/4 translate-y-1/4" />
          </div>

          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-12">
              <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0">
                <Atom className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-base font-display font-black leading-none tracking-widest">
                  <span className="text-primary">KOJIE</span><span className="text-foreground">.WORKS</span>
                </p>
                <p className="text-[9px] font-bold font-mono uppercase tracking-wider leading-none" style={{ color: "#d4a843" }}>Powered by Guardian Posse</p>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-wider mb-6">
              <Atom className="w-3 h-3 animate-pulse" />
              Nuclear Decommissioning Platform
            </div>

            <h2 className="text-4xl font-display font-black text-foreground leading-tight mb-4">
              The D&amp;D Report<br />
              <span className="text-primary">NRC Reviewers</span><br />
              Accept First Time.
            </h2>
            <p className="text-muted-foreground text-base leading-relaxed mb-7 max-w-sm">
              MARSSIM-native. 4-agent AI. Crypto-signed. Every calculation, photo, and compliance note packaged for submission — while your whole team uses 112+ free engineering tools across 12 disciplines.
            </p>

            <div className="grid grid-cols-3 gap-2.5 mb-8">
              {HERO_STATS.map(({ value, label, sub }) => (
                <div key={label} className="bg-primary/5 border border-primary/10 rounded-xl p-3 text-center">
                  <p className="text-primary font-display font-black text-lg leading-none">{value}</p>
                  <p className="text-foreground/80 text-[10px] font-semibold mt-1 leading-tight">{label}</p>
                  <p className="text-muted-foreground text-[9px] mt-0.5">{sub}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3">
              {FEATURES.map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <span className="text-sm text-foreground/80">{text}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10">
            <blockquote className="border-l-2 border-primary/40 pl-4 mb-3">
              <p className="text-sm text-foreground/70 italic leading-relaxed">
                "Nuclear D&D consultants bill $150–300/hr. This platform pays for itself in two working hours and eliminates weeks of Excel rework before NRC submission."
              </p>
            </blockquote>
            <p className="text-xs text-muted-foreground font-mono">Robert Collins · Collins Federal Services</p>
          </div>
        </div>

        <div className="flex-1 flex flex-col justify-center px-6 py-12 lg:px-16">
          <div className="w-full max-w-md mx-auto">
            <div className="flex items-center gap-3 mb-8 lg:hidden">
              <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0">
                <Atom className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-base font-display font-black leading-none tracking-widest">
                  <span className="text-primary">KOJIE</span><span className="text-foreground">.WORKS</span>
                </p>
                <p className="text-[9px] font-bold font-mono uppercase tracking-wider leading-none" style={{ color: "#d4a843" }}>Powered by Guardian Posse</p>
              </div>
            </div>

            {/* #3 Social proof + #4 Urgency */}
            <div className="flex items-center gap-3 mb-6 flex-wrap">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-xs text-primary font-medium">
                <Users className="w-3 h-3" />
                {leadCount} nuclear D&amp;D professionals
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary/10 border border-secondary/20 text-xs text-secondary font-medium">
                <Star className="w-3 h-3" />
                Founding member pricing
              </div>
            </div>

            {/* Step indicator */}
            <div className="flex items-center gap-2 mb-5">
              {[1, 2, 3].map(n => (
                <div key={n} className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-mono font-bold transition-all ${signupStep >= n ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>{n}</div>
                  {n < 3 && <div className={`h-px w-6 transition-all ${signupStep > n ? "bg-primary" : "bg-border"}`} />}
                </div>
              ))}
              <span className="text-xs text-muted-foreground ml-2 font-mono">
                {signupStep === 1 ? "Your Details" : signupStep === 2 ? "Your Organisation" : "Last Question"}
              </span>
            </div>

            {/* ── Step 1: Name + Email ── */}
            {signupStep === 1 && (
              <>
                <div className="mb-6">
                  <h1 className="text-2xl font-display font-black text-foreground mb-1">Create your account</h1>
                  <p className="text-sm text-muted-foreground">Free DCGL &amp; WRS calculators included — no card required.</p>
                </div>
                <form onSubmit={handleStep1} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Full Name</label>
                    <input type="text" value={inputName} onChange={e => setInputName(e.target.value)} placeholder="Jane Doe"
                      className="w-full px-4 py-3 rounded-xl bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors" />
                  </div>
                  {/* #6 Real-time email validation */}
                  <div className="space-y-1">
                    <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Work Email</label>
                    <div className="relative">
                      <input type="email" required value={inputEmail}
                        onChange={e => { setInputEmail(e.target.value); setEmailTouched(true); }}
                        onBlur={() => setEmailTouched(true)}
                        placeholder="you@yourfirm.com"
                        className={`w-full px-4 py-3 pr-10 rounded-xl bg-card border text-foreground placeholder:text-muted-foreground focus:outline-none transition-colors ${emailTouched && !emailValid ? "border-red-400/60 focus:border-red-400/80" : emailTouched && emailValid ? "border-primary/60" : "border-border focus:border-primary/60"}`}
                      />
                      {emailTouched && emailValid && <CheckCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary" />}
                      {emailTouched && !emailValid && inputEmail && <AlertCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-red-400" />}
                    </div>
                    {emailTouched && emailValid && isFreeDomain && (
                      <p className="text-[11px] text-secondary flex items-center gap-1"><Zap className="w-3 h-3" />Corporate email unlocks higher support priority</p>
                    )}
                  </div>
                  <label className="flex items-start gap-3 cursor-pointer group">
                    <input type="checkbox" checked={agreedToTerms} onChange={e => setAgreedToTerms(e.target.checked)} className="mt-0.5 w-4 h-4 accent-primary shrink-0 cursor-pointer" />
                    <span className="text-xs text-muted-foreground leading-relaxed group-hover:text-foreground transition-colors">
                      I agree to the <a href="/legal" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">Terms of Service</a> and <a href="/legal" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">Privacy Policy</a>. This platform processes radiation survey data; regulatory compliance remains with my organisation.
                    </span>
                  </label>
                  {error && <p className="text-xs text-red-400 flex items-center gap-1.5"><AlertCircle className="w-3 h-3" />{error}</p>}
                  <button type="submit" disabled={!agreedToTerms || !emailValid}
                    className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 text-sm disabled:opacity-40 disabled:cursor-not-allowed">
                    Continue <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}

            {/* ── Step 2: Company + Role ── */}
            {signupStep === 2 && (
              <>
                <div className="mb-6">
                  <h1 className="text-2xl font-display font-black text-foreground mb-1">Your Organisation</h1>
                  <p className="text-sm text-muted-foreground">Helps us personalise your onboarding. Optional but recommended.</p>
                </div>
                <form onSubmit={handleStep2} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Company / Organisation</label>
                    <input type="text" value={inputCompany} onChange={e => setInputCompany(e.target.value)} placeholder="Collins Federal Services"
                      className="w-full px-4 py-3 rounded-xl bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Your Role</label>
                    <select value={inputRole} onChange={e => setInputRole(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-card border border-border text-foreground focus:outline-none focus:border-primary/60 transition-colors">
                      <option value="">Select your role…</option>
                      <option>Health Physicist / RSO</option>
                      <option>Quantity Surveyor / Estimator</option>
                      <option>D&amp;D Project Manager</option>
                      <option>NRC / Agreement State Consultant</option>
                      <option>Radiation Protection Technician</option>
                      <option>D&amp;D Contractor</option>
                      <option>Federal Agency (DOE/NRC/Army)</option>
                      <option>Other</option>
                    </select>
                  </div>
                  <button type="submit"
                    className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 text-sm">
                    Continue <ArrowRight className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => setSignupStep(1)} className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors py-1">← Back</button>
                </form>
              </>
            )}

            {/* ── Step 3: Attribution ── */}
            {signupStep === 3 && (
              <>
                <div className="mb-6">
                  <h1 className="text-2xl font-display font-black text-foreground mb-1">One last thing</h1>
                  <p className="text-sm text-muted-foreground">How did you hear about Kojie.works?</p>
                </div>
                <form onSubmit={handleSignup} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    {["LinkedIn", "Google / Search", "NRC / Industry Forum", "Colleague Referral", "Conference / Event", "Podcast / Webinar", "Reddit / Social", "Other"].map(opt => (
                      <button key={opt} type="button"
                        onClick={() => setHowFound(opt)}
                        className={`py-3 px-4 rounded-xl border text-sm text-left transition-all ${howFound === opt ? "border-primary bg-primary/10 text-primary font-semibold" : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"}`}>
                        {opt}
                      </button>
                    ))}
                  </div>
                  {error && <p className="text-xs text-red-400 flex items-center gap-1.5"><AlertCircle className="w-3 h-3" />{error}</p>}
                  <button type="submit"
                    className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 text-sm">
                    Create My Account <ArrowRight className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => setSignupStep(2)} className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors py-1">← Back</button>
                </form>
              </>
            )}

            {signupStep === 1 && (
            <>
            <div className="mt-6 flex items-center gap-2">
              <div className="flex-1 h-px bg-border" />
              <span className="text-xs text-muted-foreground">or</span>
              <div className="flex-1 h-px bg-border" />
            </div>
            <button onClick={() => { setError(""); setStep("signin"); }}
              className="mt-4 w-full py-3 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-all text-sm font-medium">
              Sign in to existing account
            </button>
            <p className="mt-4 text-center text-xs text-muted-foreground leading-relaxed">
              <button onClick={() => { setStep("pricing"); loadPlans(); }} className="text-primary hover:underline mt-1 inline-block">View pricing & plans →</button>
            </p>
            <p className="mt-3 text-center">
              <a href="/kojie-tools" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                Not ready? Browse 112+ free engineering tools →
              </a>
            </p>
            </>
            )}
          </div>
        </div>
      </div>
      </>
    );
  }

  const monthlyPlan  = plans.find(p => p.interval === "month");
  const yearlyPlan   = plans.find(p => p.interval === "year");
  const activePlan   = billing === "yearly" ? yearlyPlan : monthlyPlan;

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-5xl mx-auto px-4 py-16 space-y-12">
        <div className="text-center space-y-4">
          <div className="flex justify-center mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center">
                <Atom className="w-5 h-5 text-primary" />
              </div>
              <div className="text-left">
                <p className="text-lg font-display font-black leading-none tracking-widest">
                  <span className="text-primary">KOJIE</span><span className="text-foreground">.WORKS</span>
                </p>
                <p className="text-[9px] font-bold font-mono uppercase tracking-wider leading-none" style={{ color: "#d4a843" }}>Powered by Guardian Posse</p>
              </div>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-wider">
            <Atom className="w-3 h-3 animate-pulse" /> Nuclear Decommissioning Platform
          </div>
          <h1 className="text-4xl md:text-5xl font-display font-black text-foreground">
            The D&amp;D Report<br /><span className="text-primary">NRC Reviewers</span> Accept.
          </h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            MARSSIM-native. 4-agent AI consensus. Crypto-signed audit trail. Every calculation, photo, and compliance note — ready for submission. Choose your plan below.
          </p>
        </div>

        <div className="flex justify-center">
          <div className="inline-flex items-center bg-card border border-border rounded-xl p-1 gap-1">
            <button
              onClick={() => setBilling("monthly")}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${billing === "monthly" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              Monthly
            </button>
            <button
              onClick={() => setBilling("yearly")}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${billing === "yearly" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              Yearly
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${billing === "yearly" ? "bg-primary-foreground/20 text-primary-foreground" : "bg-secondary/20 text-secondary"}`}>
                Save 30%
              </span>
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto">
          <div className={`relative bg-card border rounded-2xl p-8 space-y-6 ${billing === "yearly" ? "border-primary/40 shadow-[0_0_30px_rgba(0,255,200,0.08)]" : "border-border"}`}>
            {billing === "yearly" && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                <span className="px-3 py-1 bg-primary text-primary-foreground text-xs font-bold rounded-full font-mono uppercase tracking-wider">Most Popular</span>
              </div>
            )}
            <div>
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">{activePlan?.label ?? "—"} Plan</p>
              <div className="flex items-end gap-2">
                <span className="text-5xl font-display font-black text-foreground">
                  ${activePlan ? Math.floor(activePlan.amount / 100) : "—"}
                </span>
                <span className="text-muted-foreground mb-2">/{activePlan?.interval ?? "—"}</span>
              </div>
              {billing === "yearly" && yearlyPlan && (
                <p className="text-xs text-secondary font-medium mt-1 flex items-center gap-1">
                  <Tag className="w-3 h-3" />{yearlyPlan.savings}
                </p>
              )}
              {billing === "monthly" && (
                <p className="text-xs text-muted-foreground mt-1">Billed monthly · cancel anytime</p>
              )}
            </div>

            <div className="space-y-2.5">
              {PLAN_FEATURES.map((f) => (
                <div key={f} className="flex items-start gap-2.5">
                  <CheckCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span className="text-sm text-foreground">{f}</span>
                </div>
              ))}
            </div>

            {error && <p className="text-xs text-red-400 flex items-center gap-1.5"><AlertCircle className="w-3 h-3" />{error}</p>}

            <button
              onClick={() => activePlan && handleCheckout(activePlan.priceId)}
              disabled={checkoutLoading || !activePlan}
              className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {checkoutLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
              {checkoutLoading ? "Redirecting…" : "Get Full Access"}
            </button>

            <p className="text-center text-xs text-muted-foreground">Secured by Stripe · No setup fees · Cancel anytime</p>
          </div>

          <div className="space-y-6">
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-secondary/10 flex items-center justify-center">
                  <Users className="w-5 h-5 text-secondary" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">Community Support</p>
                  <p className="text-xs text-muted-foreground">Forum · shared knowledge base · peer Q&amp;A</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <HeadphonesIcon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">1-on-1 Expert Onboarding</p>
                  <p className="text-xs text-muted-foreground">Setup assistance personalised to your operations</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                  <Star className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">White Label Rights</p>
                  <p className="text-xs text-muted-foreground">Present Kojie as your firm's own platform</p>
                </div>
              </div>
            </div>

            <div className="bg-card border border-border rounded-2xl p-6 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Why professionals choose Kojie</p>
              <blockquote className="text-sm text-foreground italic leading-relaxed border-l-2 border-primary/40 pl-4">
                "Nuclear D&D consultants bill $150–300/hr. This platform pays for itself in two working hours and eliminates weeks of Excel rework before NRC submission."
              </blockquote>
              <p className="text-xs text-muted-foreground">— Robert Collins, Collins Federal Services</p>
            </div>

            <div className="text-center">
              <button onClick={() => setStep("signup")} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                Already have an account? Sign in →
              </button>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Kojie.works · Powered by Guardian Posse LLC · Kansas City, KS ·{" "}
          <a href="mailto:kojie@kojie.works" className="text-primary hover:underline">kojie@kojie.works</a>
        </p>
      </div>
    </div>
  );
}
