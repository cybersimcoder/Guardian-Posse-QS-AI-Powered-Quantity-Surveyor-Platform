import { useState, useEffect, useCallback, useMemo } from "react";
import { AuthContext } from "@/lib/authContext";
import {
  Loader2, Shield, CheckCircle, Zap, Star, Users,
  HeadphonesIcon, Tag, AlertCircle, ArrowRight, Lock,
  Atom, BarChart3, FileCheck, Camera, Scale, Brain,
  TrendingUp, FileText, BookOpen, Microscope, Radiation,
  ClipboardList, DollarSign, Fingerprint,
  Building2, PhoneCall, Mail, Clock, BadgeCheck,
  Search, X, FlaskConical,
} from "lucide-react";

import { getApiBase, storeSession, clearSession, getStoredEmail, getStoredToken } from "@/lib/api";
import { isAdminEmail } from "@workspace/admin-emails";
const API_BASE = getApiBase();

const KOJIE_TOOLS_BASE = `${window.location.origin}/kojie-tools`;

const GPCYBER_URL = "https://gpcybersecurity.com";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

const firePixel = (event: string, params?: Record<string, unknown>) => {
  try { window.fbq?.("track", event, params ?? {}); } catch { /* non-fatal */ }
};
const SESSION_KEY = "kojie_user_email";
const PORTAL_DIRECT_LINK = "https://billing.stripe.com/p/login/cNi9ATcfO4hd0rU7boasg00";

const FEATURES = [
  {
    icon: Brain,
    text: "4-Agent AI Consensus",
    sub: "Classifier, DCGL Engine, Remediation Advisor, and Release Agent independently evaluate every survey determination — four agents must agree before any result is recorded",
  },
  {
    icon: FileCheck,
    text: "MARSSIM FSS — NRC Ready",
    sub: "Auto-classified Class 1/2/3 scan sheets, WRS & Sign Test at α = 0.05, EMC flagging, and crypto-signed audit trail formatted for NUREG-1757 submission",
  },
  {
    icon: TrendingUp,
    text: "Monte Carlo Risk — P50 to P95",
    sub: "10,000-iteration cost and schedule simulations produce defensible contingency budgets and completion-date confidence intervals — not gut-feel estimates",
  },
  {
    icon: Building2,
    text: "Stranded Gas → AI Data Center Power",
    sub: "Wellhead MSCFD-to-MW conversion, containerized GPU rack revenue modeling, and 5-topology generator fleet comparison with real 8–20 month delivery lead times — built for Permian Basin and TX Mission Critical operators",
  },
  {
    icon: BookOpen,
    text: "178 Regulations, Always Present",
    sub: "NRC 10 CFR 20, MARSSIM, KDHE, OSHA, DOT, NESHAPs mapped live to every active page — compliance context surfaced without asking for it",
  },
  {
    icon: DollarSign,
    text: "Certified Payment Applications",
    sub: "BOQ-driven progress claims with SPI/CPI/EAC indices — issuer-ready the same day the crew finishes, no separate Excel rebuild",
  },
  {
    icon: FileText,
    text: "Print-Ready Engineering Reports",
    sub: "Every DCGL, WRS, ALARA, or power calculation saves to a signed report with engineering basis, inputs, outputs, and NRC-acceptable certification block",
  },
];

const HERO_STATS = [
  { value: "189", label: "Free calculators", sub: "spanning 22 engineering disciplines" },
  { value: "4×",   label: "AI agents",        sub: "consensus per every survey decision" },
  { value: "178",  label: "Regulations live", sub: "NRC · MARSSIM · OSHA · DOT · NESHAPs · CM" },
  { value: "0",    label: "Word docs needed", sub: "NRC-ready reports generated in minutes" },
];

interface ExitResource {
  value: string;
  emoji: string;
  label: string;
  sub: string;
  apiPath: string | null;
  filename: string | null;
  pixelName: string;
  link?: string;
}

const EXIT_RESOURCES: ExitResource[] = [
  {
    value: "marssim-checklist",
    emoji: "📋",
    label: "MARSSIM FSS Field Checklist",
    sub: "Print-and-go NRC Final Status Survey reference",
    apiPath: "/api/documents/marssim-checklist",
    filename: "MARSSIM-FSS-Checklist.docx",
    pixelName: "MARSSIM Checklist",
  },
  {
    value: "dcgl-calculator-guide",
    emoji: "☢️",
    label: "DCGL & WRS Calculator Guide",
    sub: "Step-by-step for soil, concrete, and metal surfaces",
    apiPath: "/api/documents/dcgl-calculator-guide",
    filename: "DCGL-WRS-Calculator-Guide.pdf",
    pixelName: "DCGL Calculator Guide",
  },
  {
    value: "nist-800-171-template",
    emoji: "🔐",
    label: "NIST 800-171 Self-Assessment Template",
    sub: "CMMC Level 2 readiness — all 110 practices mapped",
    apiPath: "/api/documents/nist-800-171-template",
    filename: "NIST-800-171-Assessment.xlsx",
    pixelName: "NIST 800-171 Template",
  },
  {
    value: "arc-flash-reference",
    emoji: "⚡",
    label: "Arc Flash Quick Reference Card",
    sub: "NEC 110.16 / NFPA 70E PPE categories at a glance",
    apiPath: "/api/documents/arc-flash-reference",
    filename: "Arc-Flash-Quick-Reference.pdf",
    pixelName: "Arc Flash Reference",
  },
  {
    value: "free-calculators",
    emoji: "🔢",
    label: "All 189 Free Calculators — No Account",
    sub: "Nuclear · Electrical · Civil · Cybersecurity · Stranded Gas · DC Power · 22 disciplines",
    apiPath: null,
    link: KOJIE_TOOLS_BASE,
    filename: null,
    pixelName: "Free Calculators Access",
  },
];

const PLAN_FEATURES: { icon: React.ElementType; heading: string; detail: string }[] = [
  {
    icon: Microscope,
    heading: "MARSSIM Final Status Survey",
    detail: "Class 1/2/3 auto-classification, direct scan & smear sheets, WRS test and Sign Test at α = 0.05, EMC exceedance flagging — every record crypto-signed and ready for NUREG-1757 Vol. 1 submission",
  },
  {
    icon: Brain,
    heading: "4-Agent AI Consensus Engine",
    detail: "Classifier, DCGL Engine, Remediation Advisor, and Release Agent run in parallel on every survey decision. No single-point guidance — four independent agents must agree before a determination is recorded",
  },
  {
    icon: Camera,
    heading: "GPS-Tagged Photo Library",
    detail: "Upload field photos and the AI identifies radiation anomalies, labels surfaces, and links each image to its survey unit — building a defensible, timestamped photographic record as you go",
  },
  {
    icon: FileText,
    heading: "Document Intelligence Engine",
    detail: "Upload your characterization reports, isotope summaries, or P6 XER files — Kojie extracts radionuclides, DCGL values, hot zone classifications, and pre-seeds your entire project automatically",
  },
  {
    icon: BookOpen,
    heading: "Regulatory Intelligence Assistant",
    detail: "Ask any compliance question across 60+ regulations — NRC 10 CFR 20, MARSSIM, Kansas KDHE K.A.R. 28-35, OSHA 1910.120, DOT 49 CFR, 40 CFR Part 61 NESHAPs, NFPA 70E — and receive cited, field-specific guidance",
  },
  {
    icon: Atom,
    heading: "Monte Carlo Risk Analysis",
    detail: "10,000-iteration simulations over your task durations and costs produce P50/P80/P90/P95 completion dates and budget bands — the kind of defensible contingency estimate NRC project reviewers expect",
  },
  {
    icon: DollarSign,
    heading: "Certified Payment Applications",
    detail: "BOQ line-item progress entries feed directly into certified payment applications with SPI, CPI, EAC, and TCPI indices — issuer-ready the same day work is measured, no separate Excel required",
  },
  {
    icon: ClipboardList,
    heading: "Bill of Quantities & Measurements",
    detail: "Room-level concrete removal, structural steel, surface decon, and waste packaging volumes — calculated from your MARSSIM survey data and updated automatically as fieldwork progresses",
  },
  {
    icon: Radiation,
    heading: "ALARA Dose & Air Sample Tracking",
    detail: "Stay-time budgets, DAC-hours accumulation, dose rate projections, and NESHAPs air emission compliance — ALARA requirements met and documented before the work order is issued",
  },
  {
    icon: Fingerprint,
    heading: "Crypto-Signed Audit Trail",
    detail: "Every calculation, entry, photo, and AI determination is cryptographically signed with surveyor attribution and timestamp — producing a tamper-evident record NRC reviewers can trace end-to-end",
  },
  {
    icon: Star,
    heading: "White Label Rights",
    detail: "Present Guardian QS under your firm's own brand to your clients — your logo, your domain, your competitive advantage. Included with every subscription at no additional cost",
  },
  {
    icon: HeadphonesIcon,
    heading: "1-on-1 Onboarding + Ongoing Access",
    detail: "Your first session is a hands-on setup aligned to your active project and license requirements — and the line stays open as your project evolves, scope changes, and NRC questions arise",
  },
];

interface Plan {
  priceId: string;
  amount: number;
  interval: "month" | "year";
  label: string;
  savings?: string;
}

const TRIAL_DAYS = 14;

interface SearchItem { label: string; cat: string; tier: "free" | "pro"; path: string | null; }

const SEARCHABLE_ITEMS: SearchItem[] = [
  // ── Free tools (Kojie Tools) ──────────────────────────────────────────────
  { label: "DCGL Calculator",              cat: "Nuclear",         tier: "free", path: "/dcgl-calculator" },
  { label: "WRS Calculator",              cat: "Nuclear",         tier: "free", path: "/wrs-calculator" },
  { label: "MARSSIM Class Boundaries",    cat: "Nuclear",         tier: "free", path: "/marssim-class-boundaries" },
  { label: "MDA Calculator",              cat: "Nuclear",         tier: "free", path: "/mda-calculator" },
  { label: "Survey Unit Designer",        cat: "Nuclear",         tier: "free", path: "/survey-unit-designer" },
  { label: "ALARA Stay-Time Calculator",  cat: "Nuclear",         tier: "free", path: "/alara-stay-time" },
  { label: "Tap & Drill Master",          cat: "Machine Shop",    tier: "free", path: "/machinist-tap-drill" },
  { label: "Feeds & Speeds Calculator",   cat: "Machine Shop",    tier: "free", path: "/machinist-feeds-speeds" },
  { label: "Taper Reference & Calculator",cat: "Machine Shop",    tier: "free", path: "/machinist-taper-calculator" },
  { label: "Plain English → G-Code",     cat: "Machine Shop",    tier: "free", path: "/machinist-gcode-translator" },
  { label: "Knurling Tracker Calculator", cat: "Machine Shop",    tier: "free", path: "/machinist-knurling" },
  { label: "Transformer Turns Ratio",     cat: "Electrical",      tier: "free", path: "/transformer-turns-ratio" },
  { label: "Motor HP Calculator",         cat: "Electrical",      tier: "free", path: "/motor-hp-calculator" },
  { label: "Voltage Drop Calculator",     cat: "Electrical",      tier: "free", path: "/voltage-drop-calculator" },
  { label: "Arc Flash Calculator",        cat: "Electrical",      tier: "free", path: "/arc-flash-calculator" },
  { label: "RTD Calculator",              cat: "Automation",      tier: "free", path: "/rtd-calculator" },
  { label: "Thermocouple Calculator",     cat: "Automation",      tier: "free", path: "/thermocouple-calculator" },
  { label: "4-20mA Loop Scaling",         cat: "Automation",      tier: "free", path: "/loop-scaling-calculator" },
  { label: "CVSS v3.1 Calculator",        cat: "Cybersecurity",   tier: "free", path: "/cvss-calculator" },
  { label: "Password Entropy Calculator", cat: "Cybersecurity",   tier: "free", path: "/password-entropy" },
  { label: "NIST 800-171 Assessment",     cat: "Cybersecurity",   tier: "free", path: "/nist-800-171" },
  { label: "Pipe Wall Thickness",         cat: "Mechanical",      tier: "free", path: "/pipe-wall-thickness" },
  { label: "Pump Head Calculator",        cat: "Mechanical",      tier: "free", path: "/pump-head-calculator" },
  { label: "Concrete Mix Design",         cat: "Civil",           tier: "free", path: "/concrete-mix-design" },
  { label: "DNA Profiler",                cat: "Innovation Forge", tier: "free", path: "/idea-engineering" },
  { label: "Meta-Prompt Builder",         cat: "Innovation Forge", tier: "free", path: "/meta-prompt-builder" },
  { label: "Tech Stack Advisor",          cat: "Innovation Forge", tier: "free", path: "/tech-stack-advisor" },
  { label: "Wellhead Gas to Power",       cat: "Data Center",      tier: "free", path: "/wellhead-gas-to-power" },
  { label: "Containerized DC Power Balance", cat: "Data Center",   tier: "free", path: "/containerized-dc-power-balance" },
  { label: "Gas Generator Fleet Topology",cat: "Data Center",      tier: "free", path: "/gas-generator-fleet-topology" },
  // ── Pro (Guardian QS) ─────────────────────────────────────────────────────
  { label: "MARSSIM Final Status Survey", cat: "Guardian QS",     tier: "pro",  path: null },
  { label: "4-Agent AI Consensus Engine", cat: "Guardian QS",     tier: "pro",  path: null },
  { label: "ALARA Dose & Air Sampling",   cat: "Guardian QS",     tier: "pro",  path: null },
  { label: "GPS-Tagged Photo Library",    cat: "Guardian QS",     tier: "pro",  path: null },
  { label: "Document Intelligence",       cat: "Guardian QS",     tier: "pro",  path: null },
  { label: "Regulatory AI Assistant",     cat: "Guardian QS",     tier: "pro",  path: null },
  { label: "Monte Carlo Risk Analysis",   cat: "Guardian QS",     tier: "pro",  path: null },
  { label: "Certified Payment Applications", cat: "Guardian QS",  tier: "pro",  path: null },
  { label: "BOQ & Measurements",          cat: "Guardian QS",     tier: "pro",  path: null },
  { label: "Crypto-Signed Audit Trail",   cat: "Guardian QS",     tier: "pro",  path: null },
  { label: "Project EVM Dashboard",       cat: "Guardian QS",     tier: "pro",  path: null },
  { label: "SCADA Tag Register",          cat: "Guardian QS",     tier: "pro",  path: null },
];

interface PaywallGateProps {
  children: React.ReactNode;
}

/**
 * DemoBypassCta — visible "Try the live demo" button on the auth screens.
 *
 * Activates the same `?demo=1` session bypass that PaywallGate already
 * recognises (search "DEMO BYPASS" in this file). Setting `gqs_demo_mode`
 * up-front before navigation makes the bypass trigger on the first effect
 * pass without flicker, even if the URL param is stripped by the router.
 *
 * Designed to be unmissable but not adversarial — pulse dot + brand teal.
 */
function DemoBypassCta({ className = "" }: { className?: string }) {
  const enterDemo = () => {
    try { sessionStorage.setItem("gqs_demo_mode", "1"); } catch { /* private mode — fall through */ }
    // Navigate via hard load so the gate re-runs its access checks cleanly.
    window.location.href = `${window.location.pathname.replace(/\/?$/, "/")}?demo=1`;
  };
  return (
    <button
      type="button"
      onClick={enterDemo}
      data-testid="paywall-demo-bypass"
      className={`group w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors text-sm ${className}`}
    >
      <span className="relative inline-flex w-2 h-2 shrink-0">
        <span className="absolute inset-0 rounded-full bg-primary animate-ping opacity-60" />
        <span className="relative w-2 h-2 rounded-full bg-primary" />
      </span>
      <span className="font-mono text-[10px] uppercase tracking-widest text-primary font-bold">Live Demo</span>
      <span className="text-foreground/85">Tour the full UI — no signup, no email</span>
      <span className="text-primary group-hover:translate-x-0.5 transition-transform font-bold">→</span>
    </button>
  );
}

export function PaywallGate({ children }: PaywallGateProps) {
  // Desktop / offline build: the installer itself is the entitlement.
  // Skip all auth, OTP, and subscription checks — they can't reach the
  // network anyway and would just show a broken gate to the field worker.
  if (import.meta.env.VITE_DESKTOP_OFFLINE === "true") {
    return <>{children}</>;
  }
  const [step, setStep] = useState<"checking" | "signup" | "signin" | "pricing" | "loading" | "granted">("checking");
  const [returnTo, setReturnTo] = useState<string | null>(null);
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
  const [inputBusinessName, setInputBusinessName] = useState("");
  const [howFound, setHowFound] = useState("");
  // #5 UTM tracking
  const [utmSource, setUtmSource] = useState("");
  const [utmMedium, setUtmMedium] = useState("");
  const [utmCampaign, setUtmCampaign] = useState("");
  const [referrer, setReferrer] = useState("");
  // #3 Social proof
  const [leadCount, setLeadCount] = useState(0);
  // #10 Exit intent
  const [showExitIntent, setShowExitIntent] = useState(false);
  const [exitIntentShown, setExitIntentShown] = useState(false);
  const [exitEmail, setExitEmail] = useState("");
  const [exitResource, setExitResource] = useState("marssim-checklist");
  const [exitSubmitting, setExitSubmitting] = useState(false);
  const [exitSuccess, setExitSuccess] = useState(false);
  // OTP sign-in
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  // #6 Real-time email validation
  const [emailTouched, setEmailTouched] = useState(false);
  // Tool search
  const [toolSearch, setToolSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  // Trial
  const [trialDaysLeft, setTrialDaysLeft] = useState(0);

  const searchResults = useMemo(() => {
    if (toolSearch.length < 2) return [];
    const q = toolSearch.toLowerCase();
    return SEARCHABLE_ITEMS.filter(
      item => item.label.toLowerCase().includes(q) || item.cat.toLowerCase().includes(q)
    );
  }, [toolSearch]);

  const grantAccess = (userEmail: string, token?: string) => {
    setEmail(userEmail);
    storeSession(userEmail, token ?? "");
    setStep("granted");
  };

  const checkExistingAccess = useCallback(async (userEmail: string) => {
    setStep("loading");
    try {
      const res  = await fetch(`${API_BASE}/api/stripe/subscription-status?email=${encodeURIComponent(userEmail)}`);
      const data = await res.json();
      if (data.active) {
        grantAccess(userEmail);
      } else {
        // Not a paid subscriber — check if they have an active trial
        try {
          const trialRes  = await fetch(`${API_BASE}/api/auth/trial-status?email=${encodeURIComponent(userEmail)}`);
          const trialData = await trialRes.json();
          if (trialData.trialActive) {
            setTrialDaysLeft(trialData.trialDaysLeft ?? TRIAL_DAYS);
            grantAccess(userEmail);
            return;
          }
        } catch { /* non-fatal */ }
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
          savings:  interval === "year" ? "Save $1,067 — over 3 months free" : undefined,
        };
      });
      setPlans(mapped);
    } catch {
      setPlans([
        { priceId: "monthly_fallback", amount: 29700, interval: "month", label: "Monthly" },
        { priceId: "yearly_fallback",  amount: 249700, interval: "year",  label: "Yearly", savings: "Save $1,067 — over 3 months free" },
      ]);
    }
  };

  useEffect(() => {
    const params         = new URLSearchParams(window.location.search);
    const checkoutStatus = params.get("checkout");
    const emailParam     = params.get("email");
    const returnToParam  = params.get("returnTo");

    if (returnToParam) {
      setReturnTo(returnToParam);
    }

    // ── DEMO BYPASS ─────────────────────────────────────────────────────────
    // Temporary top-level access for live product demos. Activate by visiting
    // any Guardian QS URL with ?demo=1. Persists for the session via
    // sessionStorage so SPA navigation keeps working without re-adding the param.
    // Remove this block when the demo period is over.
    const demoParam = params.get("demo");
    const demoActive = demoParam === "1" || sessionStorage.getItem("gqs_demo_mode") === "1";
    if (demoActive) {
      sessionStorage.setItem("gqs_demo_mode", "1");
      grantAccess("demo@guardian-qs.local", "demo-bypass-token");
      return;
    }

    if (checkoutStatus === "success" && emailParam) {
      window.history.replaceState({}, "", window.location.pathname);
      checkExistingAccess(emailParam);
      return;
    }

    const saved = getStoredEmail();
    const token = getStoredToken();

    // Returning-user deep-link: /?signin=1 (or /signin) jumps straight to the
    // sign-in OTP flow, even if no email is stored locally. Bookmarkable.
    const wantsSignin = params.get("signin") === "1" || window.location.pathname === "/signin";

    if (saved && !token) {
      // Email exists but no session token — force re-authentication via OTP
      clearSession();
      if (isAdminEmail(saved)) {
        // Pre-fill the sign-in form with the admin email
        setSigninEmail(saved);
        setStep("signin");
      } else if (wantsSignin) {
        setSigninEmail(saved);
        setStep("signin");
      } else {
        setStep("signup");
      }
      return;
    }
    if (saved && !wantsSignin) {
      checkExistingAccess(saved);
    } else if (wantsSignin) {
      if (saved) setSigninEmail(saved);
      setStep("signin");
    } else {
      setStep("signup");
    }
  }, [checkExistingAccess]);

  // After access is granted, redirect back to the originating tool page
  // (set when the user came from a DownloadGate on Kojie Tools)
  useEffect(() => {
    if (step !== "granted" || !returnTo) return;
    // Validate the returnTo URL is within our own origin to prevent open redirects
    try {
      const url = new URL(returnTo);
      if (url.origin !== window.location.origin) return;
      const timer = setTimeout(() => {
        window.location.href = returnTo;
      }, 800);
      return () => clearTimeout(timer);
    } catch { /* invalid URL — ignore */ }
  }, [step, returnTo]);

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
    if (isAdminEmail(normalizedEmail)) {
      // Admin accounts must sign in via OTP — redirect to sign-in flow
      setSigninEmail(normalizedEmail);
      setStep("signin");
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

    if (isAdminEmail(normalizedEmail)) {
      // Admin accounts must sign in via OTP — redirect to sign-in flow
      setSigninEmail(normalizedEmail);
      setStep("signin");
      return;
    }

    try {
      const res  = await fetch(`${API_BASE}/api/auth/signup`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          name:        inputName.trim(),
          email:       normalizedEmail,
          company:     inputRole === "Business Owner / Entrepreneur" && inputBusinessName.trim()
                         ? inputBusinessName.trim()
                         : inputCompany.trim(),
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
        grantAccess(normalizedEmail, data.token);
      } else if (data.trialActive) {
        setTrialDaysLeft(data.trialDaysLeft ?? TRIAL_DAYS);
        grantAccess(normalizedEmail, data.token);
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
    setError("");
    const normalizedEmail = signinEmail.trim().toLowerCase();
    if (!normalizedEmail) return;

    if (!otpSent) {
      setOtpSending(true);
      try {
        const res = await fetch(`${API_BASE}/api/auth/send-otp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: normalizedEmail }),
        });
        const data = await res.json();
        if (!res.ok) { setError(data.error ?? "Failed to send code. Try again."); setOtpSending(false); return; }
        setOtpSent(true);
        setOtpCode("");
      } catch { setError("Network error — please try again."); }
      setOtpSending(false);
      return;
    }

    if (!otpCode.trim()) { setError("Enter the 6-digit code from your email."); return; }
    setOtpSending(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail, code: otpCode.trim(), utmSource, utmMedium, utmCampaign, referrer }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Verification failed. Try again."); setOtpSending(false); return; }
      if (data.active || data.isAdmin || data.trialActive) {
        if (data.trialActive) {
          setTrialDaysLeft(data.trialDaysLeft ?? TRIAL_DAYS);
        }
        grantAccess(normalizedEmail, data.token);
      } else {
        setError("");
        setStep("pricing");
        loadPlans();
      }
    } catch { setError("Network error — please try again."); }
    setOtpSending(false);
  };

  const handleCheckout = async (priceId: string) => {
    if (priceId.includes("fallback")) {
      setError("Pricing not loaded yet — please refresh and try again.");
      return;
    }
    setCheckoutLoading(true);
    setError("");
    try {
      const userEmail = inputEmail.trim().toLowerCase() || getStoredEmail() || "";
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
    clearSession();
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

  // Public hub bypass: the root "/" is the kojie.works marketing hub linking
  // to Tools, Guardian QS dashboard, Talent Scout, and AutoSpec. It must be
  // visible to unauthenticated visitors (Google, ChatGPT, Claude crawlers) so
  // domain consolidation and SEO actually take effect. Any link from the hub
  // into a gated route (/dashboard, /projects/*, etc.) will re-trigger the
  // paywall normally.
  //
  // The bypass is intentionally narrow: it does NOT trigger when auth-intent
  // query params are present (signin / returnTo / Stripe checkout callbacks),
  // so existing flows like `/?signin=1` and post-checkout redirects still
  // render the gate UI on the root path.
  if (typeof window !== "undefined" && window.location.pathname === "/") {
    const qs = new URLSearchParams(window.location.search);
    const hasAuthIntent =
      qs.has("signin") ||
      qs.has("returnTo") ||
      qs.has("checkout") ||
      qs.has("session_id") ||
      qs.has("email") ||
      qs.get("demo") === "1";
    if (!hasAuthIntent) {
      return (
        <AuthContext.Provider value={authValue}>
          {children}
        </AuthContext.Provider>
      );
    }
  }

  if (step === "granted") {
    return (
      <AuthContext.Provider value={authValue}>
        {returnTo && (
          <div className="w-full bg-orange-500/10 border-b border-orange-500/20 px-4 py-2 flex items-center justify-center gap-2 text-xs text-orange-300 font-mono">
            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
            <span>Welcome! Taking you back to your download…</span>
          </div>
        )}
        {!returnTo && trialDaysLeft > 0 && (
          <div className="w-full bg-secondary/10 border-b border-secondary/20 px-4 py-2 flex items-center justify-center gap-2 text-xs text-secondary font-mono">
            <FlaskConical className="w-3.5 h-3.5 shrink-0" />
            <span>
              <strong>{TRIAL_DAYS}-day free trial active</strong> — {trialDaysLeft} day{trialDaysLeft !== 1 ? "s" : ""} remaining.
              {" "}<a href="#" onClick={e => { e.preventDefault(); openBillingPortal?.(); }} className="underline hover:text-secondary/80 transition-colors">Upgrade to keep full access →</a>
            </span>
          </div>
        )}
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
        <div className="w-full max-w-md space-y-8">
          <div className="text-center">
            <div className="flex justify-center mb-4">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center">
                <Atom className="w-5 h-5 text-primary" />
              </div>
            </div>
            <h1 className="text-3xl font-display font-black text-foreground">
              <span className="text-primary">KOJIE</span><span className="text-foreground">.WORKS</span>
            </h1>
            <p className="text-[9px] font-bold font-mono uppercase tracking-wider mt-1" style={{ color: "#d4a843" }}>A Verified AI Systems Product</p>
          </div>

          <DemoBypassCta />

          {!otpSent ? (
            <>
              <div className="text-center">
                <h2 className="text-xl font-display font-bold text-foreground">Welcome back</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  {isAdminEmail(signinEmail)
                    ? <>Recognized admin account — we'll email you a 6-digit sign-in code.</>
                    : <>Enter your email — we'll send you a secure sign-in code.</>}
                </p>
              </div>
              <form onSubmit={handleSignin} className="space-y-4">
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
                <button type="submit" disabled={otpSending || !signinEmail.includes("@")}
                  className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                  {otpSending
                    ? <><span className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" /> Sending code…</>
                    : <><Lock className="w-4 h-4" /> Send Sign-In Code</>}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="text-center">
                <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-4">
                  <Fingerprint className="w-7 h-7 text-primary" />
                </div>
                <h2 className="text-xl font-display font-bold text-foreground">Check your inbox</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  We sent a 6-digit code to <span className="text-foreground font-medium">{signinEmail}</span>
                </p>
              </div>
              <form onSubmit={handleSignin} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">6-Digit Code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    autoFocus
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    className="w-full px-4 py-4 rounded-xl bg-card border border-border text-foreground text-center text-2xl font-mono tracking-[0.5em] placeholder:text-muted-foreground/30 focus:outline-none focus:border-primary/60 transition-colors"
                  />
                </div>
                {error && <p className="text-xs text-red-400 flex items-center gap-1.5"><AlertCircle className="w-3 h-3" />{error}</p>}
                <button type="submit" disabled={otpSending || otpCode.length !== 6}
                  className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                  {otpSending
                    ? <><span className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" /> Verifying…</>
                    : <><Lock className="w-4 h-4" /> Verify & Sign In</>}
                </button>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <button type="button" onClick={() => { setOtpSent(false); setOtpCode(""); setError(""); }}
                    className="hover:text-foreground transition-colors">← Use a different email</button>
                  <button type="button" disabled={otpSending}
                    onClick={() => { setOtpSent(false); setOtpCode(""); setError(""); handleSignin({ preventDefault: () => {} } as React.FormEvent); }}
                    className="hover:text-foreground transition-colors disabled:opacity-50">Resend code</button>
                </div>
              </form>
            </>
          )}

          <div className="space-y-2 text-center text-xs text-muted-foreground">
            <p>
              New here?{" "}
              <button onClick={() => { setError(""); setOtpSent(false); setOtpCode(""); setSigninEmail(""); setStep("signup"); window.history.replaceState({}, "", "/"); }}
                className="text-primary hover:underline">Create an account →</button>
            </p>
            {/* Escape hatches — prevent the "stuck on signin" trap when the
                saved email is an admin and OTP delivery fails or the user
                just wants to bail out and browse the free site. */}
            <p className="flex items-center justify-center gap-3 pt-2 border-t border-border/40">
              <button
                type="button"
                onClick={() => {
                  clearSession();
                  setSigninEmail("");
                  setOtpSent(false);
                  setOtpCode("");
                  setError("");
                  setStep("signup");
                }}
                className="hover:text-foreground transition-colors"
              >
                Forget saved email
              </button>
              <span className="text-border">·</span>
              <a
                href={KOJIE_TOOLS_BASE}
                className="hover:text-foreground transition-colors"
              >
                ← Back to free tools
              </a>
            </p>
          </div>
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
            {(() => {
              const selectedRes = EXIT_RESOURCES.find(r => r.value === exitResource) ?? EXIT_RESOURCES[0];
              return exitSuccess ? (
                <>
                  <div className="text-4xl mb-3">✅</div>
                  <h2 className="text-xl font-display font-black text-foreground mb-2">
                    {selectedRes.value === "free-calculators" ? "Opening your calculators…" : "On its way!"}
                  </h2>
                  <p className="text-muted-foreground text-sm mb-5">
                    {selectedRes.value === "free-calculators"
                      ? <>Your <span className="text-primary font-semibold">189 free calculators</span> are just a click away — no account, no gate, ever.</>
                      : <>Your <span className="text-primary font-semibold">{selectedRes.label}</span> is downloading. Check your downloads folder.</>
                    }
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
                  <div className="text-3xl mb-3">{selectedRes.emoji}</div>
                  <h2 className="text-xl font-display font-black mb-1" style={{ color: "#d4a843" }}>Before you go…</h2>
                  <p className="text-muted-foreground text-sm mb-5 leading-relaxed">
                    Engineers from <span className="text-foreground font-medium">DOE sites, federal contractors, and university labs</span> grab these every week. Pick what helps you most right now — it's yours free.
                  </p>

                  {/* Resource dropdown */}
                  <div className="mb-3 text-left">
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-widest text-muted-foreground mb-1.5">What would you like?</label>
                    <select
                      value={exitResource}
                      onChange={e => {
                        setExitResource(e.target.value);
                        const res = EXIT_RESOURCES.find(r => r.value === e.target.value);
                        if (res) firePixel("ViewContent", { content_name: res.pixelName, content_category: "exit_intent_resource" });
                      }}
                      className="w-full px-4 py-3 rounded-xl bg-muted border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary appearance-none cursor-pointer"
                      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2300cca0' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")", backgroundRepeat: "no-repeat", backgroundPosition: "right 12px center" }}
                    >
                      {EXIT_RESOURCES.map(r => (
                        <option key={r.value} value={r.value}>{r.emoji} {r.label}</option>
                      ))}
                    </select>
                    {selectedRes.sub && (
                      <p className="text-[11px] text-muted-foreground mt-1.5 pl-1">{selectedRes.sub}</p>
                    )}
                  </div>

                  {/* Email field — hidden for "free-calculators" since no email needed */}
                  {selectedRes.value !== "free-calculators" && (
                    <input
                      type="email"
                      placeholder="your@email.com"
                      value={exitEmail}
                      onChange={e => setExitEmail(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-muted border border-border text-foreground text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-primary placeholder:text-muted-foreground"
                    />
                  )}

                  <button
                    disabled={(selectedRes.value !== "free-calculators" && !exitEmail.includes("@")) || exitSubmitting}
                    onClick={async () => {
                      setExitSubmitting(true);
                      firePixel("Lead", { content_name: selectedRes.pixelName, content_category: "exit_intent" });

                      if (selectedRes.value === "free-calculators") {
                        try {
                          await fetch(`${API_BASE}/api/leads`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ source: "exit_intent_free_tools", magnetDownloaded: selectedRes.value, utmSource, utmMedium, utmCampaign, referrer }),
                          });
                        } catch { /* non-fatal */ }
                        window.open(KOJIE_TOOLS_BASE, "_blank");
                        setExitSubmitting(false);
                        setExitSuccess(true);
                        return;
                      }

                      if (!exitEmail.includes("@")) { setExitSubmitting(false); return; }
                      try {
                        await fetch(`${API_BASE}/api/leads`, {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ email: exitEmail, source: "exit_intent_resource", magnetDownloaded: selectedRes.value, utmSource, utmMedium, utmCampaign, referrer }),
                        });
                      } catch { /* non-fatal */ }
                      if (selectedRes.apiPath) {
                        const a = document.createElement("a");
                        a.href = `${API_BASE}${selectedRes.apiPath}`;
                        a.download = selectedRes.filename ?? selectedRes.value;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                      }
                      setExitSubmitting(false);
                      setExitSuccess(true);
                    }}
                    className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-bold text-sm mb-3 hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {exitSubmitting ? (
                      <><span className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin inline-block" /> Just a sec…</>
                    ) : selectedRes.value === "free-calculators" ? (
                      "Open Free Calculators →"
                    ) : (
                      `Get My ${selectedRes.label.split(" ").slice(0, 3).join(" ")} →`
                    )}
                  </button>
                  <button onClick={() => setShowExitIntent(false)} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                    No thanks, I'll come back later
                  </button>
                </>
              );
            })()}
          </div>
        </div>
      )}
      <div className="min-h-screen bg-background">
        {/* ── Centered hero header ── */}
        <header className="relative overflow-hidden bg-[#050a14] border-b border-border">
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-0 left-1/2 w-[800px] h-[600px] bg-primary/5 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2" />
            <div className="absolute bottom-0 right-1/4 w-[400px] h-[300px] bg-secondary/5 rounded-full blur-3xl" />
          </div>
          <div className="relative z-10 max-w-4xl mx-auto px-6 pt-10 pb-12 text-center">
            {/* Brand wordmark — centered */}
            <div className="flex items-center justify-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0">
                <Atom className="w-5 h-5 text-primary" />
              </div>
              <div className="text-left">
                <p className="text-lg font-display font-black leading-none tracking-widest">
                  <span className="text-primary">KOJIE</span><span className="text-foreground">.WORKS</span>
                </p>
                <p className="text-[9px] font-bold font-mono uppercase tracking-wider leading-none" style={{ color: "#d4a843" }}>A Verified AI Systems Product</p>
              </div>
            </div>

            {/* Verified AI Systems badge */}
            <div className="flex justify-center mb-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-wider">
                <Atom className="w-3 h-3 animate-pulse" />
                Verified AI Systems
              </div>
            </div>

            {/* Page title — centered, the header */}
            <h1 className="text-3xl md:text-5xl font-display font-black leading-tight mb-4">
              <span style={{ color: "#d4a843" }}>We Eliminate</span>{" "}
              <span className="text-primary">Hallucinations in AI</span>
              <br />
              <span className="text-foreground">Using Multi-Agent Verification.</span>
            </h1>
            <p className="text-muted-foreground text-base md:text-lg leading-relaxed max-w-2xl mx-auto">
              Four independent AI agents must agree before any number, citation, or compliance call lands in your output. The same verified-AI stack proven on NRC-ready MARSSIM reports — applied to every decision across your project.
            </p>
          </div>
        </header>

        {/* ── Main grid: proof on left, login on right (login starts high) ── */}
        <main className="max-w-6xl mx-auto px-6 py-10 grid lg:grid-cols-[1fr_440px] gap-10 lg:gap-12">

          {/* LEFT — proof points */}
          <div className="space-y-6 order-2 lg:order-1">
            {/* Stats */}
            <div className="grid grid-cols-2 gap-3">
              {HERO_STATS.map(({ value, label, sub }) => (
                <div key={label} className="bg-primary/5 border border-primary/10 rounded-xl p-3 text-center">
                  <p className="text-primary font-display font-black text-xl leading-none">{value}</p>
                  <p className="text-foreground/80 text-[11px] font-semibold mt-1 leading-tight">{label}</p>
                  <p className="text-muted-foreground text-[10px] mt-0.5">{sub}</p>
                </div>
              ))}
            </div>

            {/* Features */}
            <div className="grid grid-cols-1 gap-4">
              {FEATURES.map(({ icon: Icon, text, sub }) => (
                <div key={text} className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5" style={{ background: "rgba(212,168,67,0.08)", border: "1px solid rgba(212,168,67,0.25)" }}>
                    <Icon className="w-3.5 h-3.5" style={{ color: "#d4a843" }} />
                  </div>
                  <div>
                    <p className="text-sm font-bold leading-tight" style={{ color: "#d4a843" }}>{text}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">{sub}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Hero photo */}
            <div className="rounded-xl overflow-hidden border border-primary/15 relative">
              <img
                src="/nuclear-datacenter-hero.png"
                alt="Stranded gas-powered AI data center — NRC decommissioning and mission-critical compute infrastructure"
                className="w-full object-cover"
                style={{ aspectRatio: "16/9" }}
                loading="lazy"
              />
              <div className="absolute bottom-0 left-0 right-0 px-3 py-2 bg-gradient-to-t from-black/80 to-transparent">
                <p className="text-[10px] font-mono text-white/70 uppercase tracking-wider">
                  Stranded Gas → AI Compute · Nuclear Decommission → Mission Critical Infrastructure
                </p>
              </div>
            </div>

            {/* Free access cross-links */}
            <div className="pt-2 space-y-3">
              <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-muted-foreground">Free access — no login required</p>
              <a href={KOJIE_TOOLS_BASE} className="flex items-start gap-3 p-3 rounded-xl border border-primary/20 bg-primary/5 hover:bg-primary/10 transition-colors group">
                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                  <Zap className="w-3.5 h-3.5 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-bold text-primary group-hover:underline leading-tight">189 Free Engineering Calculators</p>
                  <p className="text-xs text-muted-foreground mt-0.5">kojie.works/kojie-tools — Nuclear · Electrical · Civil · Cybersecurity · Stranded Gas · DC Power · Machine Shop · 22 disciplines. No account, no gate, ever.</p>
                </div>
              </a>
              <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 p-3 rounded-xl border hover:bg-emerald-500/5 transition-colors group" style={{ borderColor: "rgba(0,200,160,0.2)" }}>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(0,200,160,0.08)", border: "1px solid rgba(0,200,160,0.25)" }}>
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <div>
                  <p className="text-sm font-bold text-emerald-400 group-hover:underline leading-tight">GPCybersecurity.com</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Sovereign144 · NIST 800-171 · Red/Blue/Purple Team · CMMC Level 2 · Security Onion + Kali Purple — the full security engineering platform.</p>
                </div>
              </a>
            </div>

            {/* Quote */}
            <blockquote className="border-l-2 border-primary/40 pl-4 mt-6">
              <p className="text-sm text-foreground/70 italic leading-relaxed">
                "Nuclear D&amp;D consultants bill $150–300/hr. This platform pays for itself in two working hours and eliminates weeks of Excel rework before NRC submission."
              </p>
              <p className="text-xs text-muted-foreground font-mono mt-2">James Collins · Guardian Posse Federal</p>
            </blockquote>
          </div>

          {/* RIGHT — login form (top-aligned, sticky on desktop) */}
          <div className="order-1 lg:order-2">
            <div className="lg:sticky lg:top-6">
              <div className="w-full">

                {/* ── Tool & Feature Discovery Search ── */}
                <div className="mb-5 relative">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                    <input
                      type="text"
                      value={toolSearch}
                      onChange={e => { setToolSearch(e.target.value); setSearchOpen(true); }}
                      onFocus={() => setSearchOpen(true)}
                      onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                      placeholder="Search 189 calculators, tools &amp; features…"
                      className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-card border border-border text-foreground placeholder:text-muted-foreground text-sm focus:outline-none focus:border-primary/60 transition-colors"
                    />
                    {toolSearch && (
                      <button type="button" onClick={() => { setToolSearch(""); setSearchOpen(false); }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {searchOpen && toolSearch.length >= 2 && (
                    <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-card border border-border rounded-xl overflow-hidden shadow-xl">
                      {searchResults.length > 0 ? searchResults.slice(0, 5).map((item, i) => (
                        <button
                          key={i}
                          type="button"
                          onMouseDown={e => {
                            e.preventDefault();
                            setSearchOpen(false);
                            if (item.tier === "free" && item.path) {
                              window.open(`${window.location.origin}/kojie-tools${item.path}`, "_blank");
                            }
                          }}
                          className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-primary/5 transition-colors text-left border-b border-border/40 last:border-0 group"
                        >
                          <div className="min-w-0">
                            <p className="text-sm text-foreground font-medium truncate">{item.label}</p>
                            <p className="text-[11px] text-muted-foreground">{item.cat}</p>
                          </div>
                          <span className={`shrink-0 ml-2 text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full ${item.tier === "free" ? "bg-primary/10 text-primary" : "bg-secondary/10 text-secondary"}`}>
                            {item.tier === "free" ? "Free" : "Pro"}
                          </span>
                        </button>
                      )) : (
                        <div className="px-4 py-3 text-sm text-muted-foreground">
                          No results for &ldquo;{toolSearch}&rdquo; —{" "}
                          <a className="text-primary hover:underline" href={`${window.location.origin}/kojie-tools`} target="_blank" rel="noopener">browse all</a>
                        </div>
                      )}
                    </div>
                  )}

                  {!toolSearch && (
                    <a
                      href={`${window.location.origin}/kojie-tools`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors w-fit"
                    >
                      <FlaskConical className="w-3 h-3" />
                      Browse 189 free calculators — no account needed
                    </a>
                  )}
                </div>

                {/* Social proof badges */}
                <div className="flex items-center gap-3 mb-6 flex-wrap">
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-xs text-primary font-medium">
                    <Users className="w-3 h-3" />
                    DOE contractors &amp; HP teams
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
                    {signupStep === 1 ? "Your Details" : signupStep === 2 ? "Your Organization" : "Last Question"}
                  </span>
                </div>

                {/* ── Step 1: Name + Email ── */}
                {signupStep === 1 && (
                  <>
                    <DemoBypassCta className="mb-5" />
                    <div className="mb-6">
                      <h2 className="text-2xl font-display font-black text-foreground mb-1">Create your account</h2>
                      <p className="text-sm text-muted-foreground">Free DCGL &amp; WRS calculators included — no card required.</p>
                    </div>
                    <form onSubmit={handleStep1} className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Full Name</label>
                        <input type="text" value={inputName} onChange={e => setInputName(e.target.value)} placeholder="Jane Doe"
                          className="w-full px-4 py-3 rounded-xl bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors" />
                      </div>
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
                          I agree to the <a href="/legal" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">Terms of Service</a> and <a href="/legal" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">Privacy Policy</a>. This platform processes radiation survey data; regulatory compliance remains with my organization.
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
                    <div className="mb-5">
                      <h2 className="text-2xl font-display font-black text-foreground mb-1">Your Organization</h2>
                      <p className="text-sm text-muted-foreground">Helps us personalize your onboarding. Optional but recommended.</p>
                    </div>
                    <form onSubmit={handleStep2} className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Company / Organization</label>
                        <input type="text" value={inputCompany} onChange={e => setInputCompany(e.target.value)} placeholder="Guardian Posse Federal"
                          className="w-full px-4 py-3 rounded-xl bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Your Role</label>
                        <select value={inputRole} onChange={e => setInputRole(e.target.value)}
                          className="w-full px-4 py-3 rounded-xl bg-card border border-border text-foreground focus:outline-none focus:border-primary/60 transition-colors">
                          <option value="">Select your role…</option>
                          <optgroup label="Business Owner">
                            <option>Business Owner / Entrepreneur</option>
                          </optgroup>
                          <optgroup label="Nuclear &amp; Radiation">
                            <option>Health Physicist / RSO</option>
                            <option>Radiation Protection Technician</option>
                            <option>D&amp;D Project Manager</option>
                            <option>D&amp;D Contractor / Field Supervisor</option>
                            <option>NRC / Agreement State Consultant</option>
                            <option>Federal Agency (DOE / NRC / Army Corps)</option>
                          </optgroup>
                          <optgroup label="Skilled Trades">
                            <option>Machinist / CNC Operator</option>
                            <option>Pipefitter / Steamfitter</option>
                            <option>Carpenter / Finish Carpenter</option>
                            <option>HVAC Technician / Refrigeration Mechanic</option>
                            <option>Sheet Metal Worker / Ductwork Fabricator</option>
                            <option>Plumber / Pipefitter Apprentice</option>
                            <option>Electrician (Journeyman / Master)</option>
                            <option>Welder / Boilermaker</option>
                            <option>Iron Worker / Structural Steel</option>
                            <option>Millwright / Industrial Mechanic</option>
                            <option>Operating Engineer / Heavy Equipment</option>
                            <option>Insulator / Asbestos / Abatement Worker</option>
                          </optgroup>
                          <optgroup label="Electrical &amp; Power">
                            <option>Electrical / Power Systems Engineer</option>
                            <option>Arc Flash / NEC Safety Engineer</option>
                          </optgroup>
                          <optgroup label="Civil &amp; Mechanical">
                            <option>Civil / Structural Engineer</option>
                            <option>Mechanical / HVAC Engineer</option>
                            <option>Quantity Surveyor / Cost Estimator</option>
                          </optgroup>
                          <optgroup label="Data Center &amp; Critical Facilities">
                            <option>Data Center / Critical Facilities Engineer</option>
                            <option>Uptime / Tier Compliance Engineer</option>
                          </optgroup>
                          <optgroup label="Controls, Automation &amp; SCADA">
                            <option>SCADA / Control Systems Engineer</option>
                            <option>Automation / Instrumentation Engineer</option>
                            <option>PLC / DCS Programmer</option>
                          </optgroup>
                          <optgroup label="Cybersecurity">
                            <option>Cybersecurity / InfoSec Analyst</option>
                            <option>NIST 800-171 / CMMC Compliance Engineer</option>
                            <option>OT / ICS Security Specialist</option>
                          </optgroup>
                          <optgroup label="Oil, Gas &amp; Pipeline">
                            <option>Oil, Gas &amp; Pipeline Engineer</option>
                            <option>Process Safety / HAZOP Engineer</option>
                          </optgroup>
                          <optgroup label="Industrial &amp; Manufacturing">
                            <option>Industrial / Manufacturing Engineer</option>
                            <option>Safety / Reliability (SIL) Engineer</option>
                            <option>Quality Control / Metrology Technician</option>
                          </optgroup>
                          <optgroup label="Software &amp; Computer">
                            <option>Software / Systems Engineer</option>
                            <option>Computer / Network Engineer</option>
                          </optgroup>
                          <optgroup label="Innovation &amp; R&amp;D">
                            <option>R&amp;D / Innovation Engineer</option>
                            <option>University / Research Institute</option>
                          </optgroup>
                          <optgroup label="Project &amp; Business">
                            <option>Project Controls / Scheduler</option>
                            <option>Executive / Principal Consultant</option>
                            <option>Other</option>
                          </optgroup>
                        </select>
                      </div>

                      {inputRole === "Business Owner / Entrepreneur" && (
                        <div className="space-y-1 animate-in fade-in duration-200">
                          <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Business Name</label>
                          <input
                            type="text"
                            value={inputBusinessName}
                            onChange={e => setInputBusinessName(e.target.value)}
                            placeholder="e.g. Guardian Posse Federal"
                            className="w-full px-4 py-3 rounded-xl bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors"
                          />
                        </div>
                      )}

                      <button type="submit"
                        className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 text-sm">
                        Continue <ArrowRight className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => setSignupStep(1)} className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors py-1">← Back</button>
                    </form>

                    <div className="mt-5 p-4 rounded-xl border border-primary/20 bg-primary/5 flex items-center gap-4">
                      <div className="w-10 h-10 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0">
                        <PhoneCall className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-foreground">Prefer to talk first?</p>
                        <p className="text-xs text-muted-foreground">15-min call with Kojie — no pitch, just answers.</p>
                      </div>
                      <a
                        href="https://calendly.com/cpwe"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap"
                      >
                        Schedule a Call
                      </a>
                    </div>
                  </>
                )}

                {/* ── Step 3: Attribution ── */}
                {signupStep === 3 && (
                  <>
                    <div className="mb-6">
                      <h2 className="text-2xl font-display font-black text-foreground mb-1">One last thing</h2>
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
                <button onClick={() => { setError(""); setStep("signin"); window.history.replaceState({}, "", "/?signin=1"); }}
                  className="mt-4 w-full py-3 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-all text-sm font-medium">
                  Sign in to existing account
                </button>
                <p className="mt-4 text-center text-xs text-muted-foreground leading-relaxed">
                  <button onClick={() => { setStep("pricing"); loadPlans(); }} className="text-primary hover:underline mt-1 inline-block">View pricing &amp; plans →</button>
                </p>
                </>
                )}
              </div>
            </div>
          </div>
        </main>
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
                <p className="text-[9px] font-bold font-mono uppercase tracking-wider leading-none" style={{ color: "#d4a843" }}>A Verified AI Systems Product</p>
              </div>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-wider">
            <Atom className="w-3 h-3 animate-pulse" /> Verified AI Systems
          </div>
          <h1 className="text-4xl md:text-5xl font-display font-black text-foreground">
            We Eliminate Hallucinations in AI<br /><span className="text-primary">Using Multi-Agent Verification.</span>
          </h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Four independent AI agents must agree before any number lands in your output. Verified math. Verified citations. Verified compliance — across MARSSIM, EVM, and 189 engineering calculators. Choose your plan below.
          </p>
        </div>

        {/* Live demo bypass — same ?demo=1 session flag the auth screens use.
            Lets evaluators tour the product before being asked to subscribe. */}
        <div className="max-w-md mx-auto">
          <DemoBypassCta />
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

            <div className="space-y-3">
              {PLAN_FEATURES.map(({ icon: Icon, heading, detail }) => (
                <div key={heading} className="flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded-md bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-3 h-3 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground leading-tight">{heading}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">{detail}</p>
                  </div>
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
            <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">What comes with every subscription</p>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                  <HeadphonesIcon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">1-on-1 Expert Onboarding</p>
                  <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">Your first session is a hands-on setup aligned to your active project, current license status, and NRC reporting schedule — not a generic product demo</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-secondary/10 border border-secondary/20 flex items-center justify-center shrink-0">
                  <Zap className="w-5 h-5 text-secondary" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">Ongoing Specialist Access</p>
                  <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">The line stays open as your project evolves — scope changes, NRC questions, KDHE notifications, and new survey units don't require a new support ticket</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center shrink-0">
                  <Star className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">White Label Rights — Included</p>
                  <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">Present Guardian QS under your firm's own brand. Your logo, your domain, your platform — no additional licensing fee, no revenue share</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-muted border border-border flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">Peer Community Forum</p>
                  <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">Connect with nuclear health physics professionals, D&D project managers, and HP engineers — shared knowledge base, peer Q&A, and field experience that textbooks don't cover</p>
                </div>
              </div>
            </div>

            <div className="bg-card border border-border rounded-2xl p-6 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Why professionals choose Kojie</p>
              <blockquote className="text-sm text-foreground italic leading-relaxed border-l-2 border-primary/40 pl-4">
                "Nuclear D&D consultants bill $150–300/hr. This platform pays for itself in two working hours and eliminates weeks of Excel rework before NRC submission. The 4-agent AI consensus is the only thing I've seen that actually reduces the back-and-forth with NRC reviewers."
              </blockquote>
              <p className="text-xs text-muted-foreground">— James Collins, Guardian Posse Federal · Elk Creek Aux Building, WCOC</p>
            </div>

            <div className="text-center">
              <button onClick={() => { setStep("signin"); window.history.replaceState({}, "", "/?signin=1"); }} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                Already have an account? Sign in →
              </button>
            </div>
          </div>
        </div>

        {/* ── Section III: Enterprise Transformation Partnership ── */}
        <div className="relative rounded-3xl overflow-hidden border border-border bg-card">

          {/* Gold header band */}
          <div className="px-8 py-6" style={{ background: "linear-gradient(135deg, #1a1200 0%, #2a1e00 100%)", borderBottom: "1px solid rgba(212,168,67,0.6)" }}>
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ background: "rgba(212,168,67,0.15)", border: "1px solid rgba(212,168,67,0.4)" }}>
                  <Building2 className="w-5 h-5" style={{ color: "#d4a843" }} />
                </div>
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-widest mb-0.5" style={{ color: "rgba(212,168,67,0.6)" }}>Section III · Enterprise</p>
                  <h2 className="text-xl font-display font-black text-white leading-tight">Enterprise Transformation<br />Partnership Package</h2>
                </div>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-bold font-mono uppercase tracking-wider self-start shrink-0"
                style={{ background: "rgba(212,168,67,0.15)", border: "1px solid rgba(212,168,67,0.5)", color: "#d4a843" }}>
                <Clock className="w-3 h-3" />
                Q2 2026 · Only 3 Slots Left
              </div>
            </div>
            <p className="text-sm mt-4 leading-relaxed max-w-2xl" style={{ color: "rgba(212,168,67,0.75)" }}>
              You bring the team. I built the platform. The source code is mine — always. What you get is
              all-access licensing at a founding-partner rate that locks in for life. Every calculation,
              every discipline, every future feature — your team uses it all without a new invoice.
            </p>
          </div>

          <div className="p-8 space-y-8">

            {/* Urgency banner */}
            <div className="flex items-start gap-3 px-5 py-4 rounded-xl" style={{ background: "rgba(212,168,67,0.05)", border: "1px solid rgba(212,168,67,0.2)" }}>
              <Clock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "#d4a843" }} />
              <p className="text-sm leading-relaxed" style={{ color: "rgba(212,168,67,0.85)" }}>
                <strong className="text-white">Founding partner rates close end of Q2 2026.</strong> Lock your organization in now and this price never changes — even as the platform expands into new disciplines. Every week your team manually runs calculations costs approximately{" "}
                <strong className="text-white">$4,000 in HP consultant-equivalent time.</strong> Waiting costs more than signing.
              </p>
            </div>

            {/* ── Discovery Process ── */}
            <div className="space-y-4">
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">How it works — from signature to signed-off</p>
              <div className="grid sm:grid-cols-3 gap-3">
                {([
                  {
                    week: "Week 0",
                    phase: "Discovery Call",
                    icon: "🔍",
                    color: "rgba(212,168,67,0.12)",
                    border: "rgba(212,168,67,0.3)",
                    accent: "#d4a843",
                    items: [
                      "Map your active sites, isotope set, and NRC/DOE schedule",
                      "Audit your current tooling — what's manual, what's at risk",
                      "Identify your #1 compliance gap and the cost of leaving it open",
                      "Agree on success criteria before anything is signed",
                    ],
                  },
                  {
                    week: "Weeks 1–2",
                    phase: "Platform Configuration",
                    icon: "⚙️",
                    color: "rgba(0,204,160,0.08)",
                    border: "rgba(0,204,160,0.25)",
                    accent: "#00cca0",
                    items: [
                      "Guardian QS configured for your specific project — site zones, survey unit boundaries, isotope DCGLs",
                      "MARSSIM survey design loaded: scan MDAs, instrument efficiencies, survey classification",
                      "Team accounts provisioned, role-based access set, audit trail activated",
                      "First live calculation run validated against your existing HP data",
                    ],
                  },
                  {
                    week: "Weeks 3–4",
                    phase: "Compliance Jumpstart",
                    icon: "✅",
                    color: "rgba(56,189,248,0.08)",
                    border: "rgba(56,189,248,0.25)",
                    accent: "#38bdf8",
                    items: [
                      "First FSS cycle run with full NRC-ready audit trail",
                      "10 CFR 20.1402 DCGL_W documents generated and reviewed",
                      "MARSSIM WRS and Sign test outputs validated against your survey data",
                      "Team signed off — every power user confident and independently productive",
                    ],
                  },
                ] as const).map((step, i) => (
                  <div key={i} className="rounded-xl p-4 space-y-3" style={{ background: step.color, border: `1px solid ${step.border}` }}>
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{step.icon}</span>
                      <div>
                        <p className="text-[9px] font-mono uppercase tracking-widest" style={{ color: step.accent }}>{step.week}</p>
                        <p className="text-sm font-bold text-foreground leading-tight">{step.phase}</p>
                      </div>
                    </div>
                    <ul className="space-y-1.5">
                      {step.items.map((item, j) => (
                        <li key={j} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                          <span className="shrink-0 mt-0.5" style={{ color: step.accent }}>▸</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            {/* ── Initial Compliance Support ── */}
            <div className="rounded-2xl p-6 space-y-4" style={{ background: "rgba(56,189,248,0.05)", border: "1px solid rgba(56,189,248,0.2)" }}>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(56,189,248,0.12)", border: "1px solid rgba(56,189,248,0.3)" }}>
                  <BadgeCheck className="w-4 h-4" style={{ color: "#38bdf8" }} />
                </div>
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-widest mb-0.5" style={{ color: "rgba(56,189,248,0.7)" }}>Included in every tier</p>
                  <p className="text-sm font-bold text-foreground">Initial Compliance Support Package</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Signing a license isn't enough — your first regulatory deliverable is the real test. Every Enterprise Transformation package includes a structured compliance support period so your team exits onboarding with documents, not questions.
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                {([
                  ["NRC License Termination Plan (LTP) alignment", "We map your platform outputs to your LTP structure — DCGL tables, FSS design, and release criteria formatted for NRC review."],
                  ["MARSSIM Final Status Survey design review", "Survey unit boundaries, scan frequencies, instrument MDAs, and classification table reviewed against your specific site conditions."],
                  ["10 CFR 20.1402 DCGL_W documentation", "Derived Concentration Guideline Level calculations for your isotope mix — multi-pathway TEDE, dose conversion factors, and area factors applied."],
                  ["CMMC Level 2 / NIST 800-171 gap assessment", "For defense contractors (Guardian Posse Federal, DOE contractors) — 110-control gap analysis with a prioritized remediation plan for your audit window."],
                  ["30-day direct access compliance window", "Not a help desk ticket. A direct line to the founder for any compliance question during your first 30 days — email, call, or async video review."],
                  ["Audit-ready calculation archive from day one", "Every calculation run, every AI consensus result, every report is crypto-signed and timestamped — ready for NRC inspector or DCAS auditor review."],
                ] as [string, string][]).map(([heading, detail]) => (
                  <div key={heading} className="flex items-start gap-2">
                    <CheckCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: "#38bdf8" }} />
                    <div>
                      <p className="text-xs font-semibold text-foreground leading-tight">{heading}</p>
                      <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5">{detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3-column pricing tiers */}
            <div className="grid md:grid-cols-3 gap-5">

              {/* ── Small ── */}
              <div className="relative bg-background rounded-2xl border border-border p-6 space-y-5">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-0.5">Small Team</p>
                  <p className="text-xs text-muted-foreground mb-4">Up to 25 seats</p>
                  <p className="text-xs text-muted-foreground line-through mb-1">$36,000 / year standard rate</p>
                  <div className="flex items-end gap-1.5 mb-1">
                    <span className="text-5xl font-display font-black text-foreground">$27K</span>
                    <span className="text-muted-foreground mb-2 text-sm">/year</span>
                  </div>
                  <p className="text-xs font-semibold" style={{ color: "#d4a843" }}>Founding rate — save $9,000</p>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>Or <strong className="text-foreground">$2,500/mo</strong> billed monthly</p>
                  <p>Or <strong className="text-foreground">$7,000/qtr</strong> billed quarterly</p>
                  <p>Or <strong className="text-foreground">$68,850 for 3 yrs</strong> — additional 15% off</p>
                </div>
                <div className="px-3 py-2.5 rounded-lg text-xs font-semibold text-center" style={{ background: "rgba(0,204,160,0.08)", border: "1px solid rgba(0,204,160,0.2)", color: "#00cca0" }}>
                  ROI in ≈ 3 consulting hours
                </div>
                <div className="text-xs space-y-1 text-muted-foreground pt-1">
                  <p className="flex items-center gap-1.5"><TrendingUp className="w-3 h-3 shrink-0" /> $416K+ saved vs HP consultant billing</p>
                  <p className="flex items-center gap-1.5"><Users className="w-3 h-3 shrink-0" /> $1,080 / seat / year</p>
                </div>
              </div>

              {/* ── Medium (Best Value) ── */}
              <div className="relative bg-background rounded-2xl p-6 space-y-5" style={{ border: "1px solid rgba(212,168,67,0.5)", boxShadow: "0 0 40px rgba(212,168,67,0.07)" }}>
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="px-3 py-1 text-[10px] font-bold rounded-full font-mono uppercase tracking-wider" style={{ background: "#d4a843", color: "#0d0d0d" }}>Best Value</span>
                </div>
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-0.5">Medium Team</p>
                  <p className="text-xs text-muted-foreground mb-4">Up to 100 seats</p>
                  <p className="text-xs text-muted-foreground line-through mb-1">$72,000 / year standard rate</p>
                  <div className="flex items-end gap-1.5 mb-1">
                    <span className="text-5xl font-display font-black text-foreground">$54K</span>
                    <span className="text-muted-foreground mb-2 text-sm">/year</span>
                  </div>
                  <p className="text-xs font-semibold" style={{ color: "#d4a843" }}>Founding rate — save $18,000</p>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>Or <strong className="text-foreground">$5,000/mo</strong> billed monthly</p>
                  <p>Or <strong className="text-foreground">$13,500/qtr</strong> billed quarterly</p>
                  <p>Or <strong className="text-foreground">$137,700 for 3 yrs</strong> — additional 15% off</p>
                </div>
                <div className="px-3 py-2.5 rounded-lg text-xs font-semibold text-center" style={{ background: "rgba(0,204,160,0.08)", border: "1px solid rgba(0,204,160,0.2)", color: "#00cca0" }}>
                  ROI in ≈ 1.5 power-user days
                </div>
                <div className="text-xs space-y-1 text-muted-foreground pt-1">
                  <p className="flex items-center gap-1.5"><TrendingUp className="w-3 h-3 shrink-0" /> $1.4M+ saved vs HP consultant billing</p>
                  <p className="flex items-center gap-1.5"><Users className="w-3 h-3 shrink-0" /> $540 / seat / year</p>
                </div>
              </div>

              {/* ── Large ── */}
              <div className="relative bg-background rounded-2xl border border-border p-6 space-y-5">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-0.5">Large Enterprise</p>
                  <p className="text-xs text-muted-foreground mb-4">Up to 250 seats</p>
                  <p className="text-xs text-muted-foreground line-through mb-1">$144,000 / year standard rate</p>
                  <div className="flex items-end gap-1.5 mb-1">
                    <span className="text-5xl font-display font-black text-foreground">$108K</span>
                    <span className="text-muted-foreground mb-2 text-sm">/year</span>
                  </div>
                  <p className="text-xs font-semibold" style={{ color: "#d4a843" }}>Founding rate — save $36,000</p>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>Or <strong className="text-foreground">$10,000/mo</strong> billed monthly</p>
                  <p>Or <strong className="text-foreground">$27,000/qtr</strong> billed quarterly</p>
                  <p>Or <strong className="text-foreground">$275,400 for 3 yrs</strong> — additional 15% off</p>
                </div>
                <div className="px-3 py-2.5 rounded-lg text-xs font-semibold text-center" style={{ background: "rgba(0,204,160,0.08)", border: "1px solid rgba(0,204,160,0.2)", color: "#00cca0" }}>
                  ROI before kickoff meeting ends
                </div>
                <div className="text-xs space-y-1 text-muted-foreground pt-1">
                  <p className="flex items-center gap-1.5"><TrendingUp className="w-3 h-3 shrink-0" /> $4M+ saved vs HP consultant billing</p>
                  <p className="flex items-center gap-1.5"><Users className="w-3 h-3 shrink-0" /> $432 / seat / year</p>
                </div>
              </div>
            </div>

            {/* Everything included grid */}
            <div className="border border-border rounded-2xl p-6">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-5">Everything included — no asterisks, no add-ons</p>
              <div className="grid sm:grid-cols-2 gap-x-8 gap-y-4">
                {([
                  ["Unlimited calculation runs across all 22 disciplines", "189 calculators, every module — nothing gated behind a tier"],
                  ["4-Agent AI consensus on every D&D determination", "DCGL, MARSSIM, remediation, and release decisions — all AI-verified"],
                  ["Unlimited users within your seat count", "Add, remove, and reassign seats freely throughout the year"],
                  ["Custom onboarding for every power user", "Project-specific setup aligned to your active site and NRC schedule"],
                  ["White-label rights for all client deliverables", "Your logo, your brand on every report — no attribution fee"],
                  ["Priority support — direct line to the founder", "Not a help desk queue. A direct conversation when it matters"],
                  ["Every future feature and discipline at no additional cost", "AutoSpec, Innovation Forge, Cybersecurity module — all included"],
                  ["99.9% uptime SLA with billing credits for downtime", "If we go down, your next invoice is reduced. Automatic."],
                  ["Crypto-signed audit trail on all calculations and reports", "NRC-ready documentation from day one — eliminates rework"],
                  ["Source code ownership stays with Kojie.works, always", "You license full access. The IP, architecture, and rights remain mine."],
                ] as [string, string][]).map(([heading, detail]) => (
                  <div key={heading} className="flex items-start gap-2.5">
                    <CheckCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-foreground leading-tight">{heading}</p>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">{detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* CTA buttons */}
            <div className="flex flex-col sm:flex-row gap-4">
              <a
                href="mailto:kojie@kojie.works?subject=Enterprise%20Transformation%20Partnership%20%E2%80%94%20Q2%202026&body=Hi%20Kojie%2C%0A%0AI%27d%20like%20to%20discuss%20the%20Enterprise%20Transformation%20Partnership.%0A%0ATeam%20size%3A%20%0ASeat%20tier%20of%20interest%3A%20%0AActive%20project%20or%20site%3A%20%0APrimary%20contact%3A%20"
                className="flex-1 py-4 rounded-xl font-bold text-center flex items-center justify-center gap-2 transition-opacity hover:opacity-90 text-[15px]"
                style={{ background: "#d4a843", color: "#0d0d0d" }}
              >
                <PhoneCall className="w-4 h-4" />
                Book a 30-min Partnership Call
              </a>
              <a
                href="mailto:kojie@kojie.works?subject=Enterprise%20Transformation%20Partnership%20%E2%80%94%20Q2%202026"
                className="flex-1 py-4 rounded-xl font-bold text-center flex items-center justify-center gap-2 border border-border text-foreground hover:border-primary/40 transition-colors text-sm"
              >
                <Mail className="w-4 h-4" />
                Email the Founder Directly
              </a>
            </div>

            {/* ROI guarantee */}
            <div className="flex items-start gap-4 px-5 py-4 rounded-xl" style={{ background: "rgba(0,204,160,0.05)", border: "1px solid rgba(0,204,160,0.15)" }}>
              <BadgeCheck className="w-6 h-6 text-primary shrink-0 mt-0.5" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                <strong className="text-foreground">30-day ROI guarantee.</strong> If your team doesn't recover at least the cost of your plan in consultant-equivalent time within the first 30 days, we refund 100% — no questions asked. Your data is yours. Your IP is safe. Ours is on the line, so we're motivated to deliver.
              </p>
            </div>

          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Verified AI Systems · Guardian Posse, LLC · Russellville, AR 72802 ·{" "}
          <a href="mailto:kojie@kojie.works" className="text-primary hover:underline">kojie@kojie.works</a>
        </p>
      </div>
    </div>
  );
}
