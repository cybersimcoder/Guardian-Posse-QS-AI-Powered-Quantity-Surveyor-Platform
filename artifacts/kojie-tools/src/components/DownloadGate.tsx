import { useState, useCallback, useEffect, useRef, useContext } from "react";
import { Download, Printer, FileText, Shield, Star, ArrowRight, X, Loader2, CheckCircle2, PlayCircle } from "lucide-react";
import { isAdminEmail } from "@workspace/admin-emails";
import { KOJIE_TOOLS_UNIQUE_ROUTE_COUNT } from "@/lib/catalogInventory";
import { NUCLEAR_SUITE_PATHS } from "@/lib/nuclearSuiteCatalog";
import { useNuclearBilling } from "@/hooks/useNuclearBilling";
import { HostedAccountContext } from "@/lib/hostedAccountContext";

const BASE        = import.meta.env.BASE_URL ?? "/kojie-tools/";
const API_BASE    = import.meta.env.PROD ? "" : BASE.replace(/\/kojie-tools\/?$/, "/api-server");
const SESSION_KEY  = "kojie_user_email";
const INTENT_KEY   = "dl_gate_intent";
const INTENT_TTL   = 30 * 60 * 1000; // 30 min
const GQS_URL      = BASE.replace(/\/kojie-tools\/?$/, "/guardian-qs");
const CALENDLY     = "https://calendly.com/cpwe";

type Status = "idle" | "checking" | "allowed" | "blocked";

interface Intent {
  returnUrl: string;
  label: string;
  savedAt: number;
}

function saveIntent(label: string) {
  try {
    const intent: Intent = { returnUrl: window.location.href, label, savedAt: Date.now() };
    localStorage.setItem(INTENT_KEY, JSON.stringify(intent));
  } catch { /* non-fatal */ }
}

function clearIntent() {
  try { localStorage.removeItem(INTENT_KEY); } catch { /* non-fatal */ }
}

function loadIntent(): Intent | null {
  try {
    const raw = localStorage.getItem(INTENT_KEY);
    if (!raw) return null;
    const intent: Intent = JSON.parse(raw);
    if (Date.now() - intent.savedAt > INTENT_TTL) { clearIntent(); return null; }
    return intent;
  } catch { return null; }
}

async function checkSubscription(email: string): Promise<boolean> {
  if (isAdminEmail(email)) return true;
  try {
    const [subRes, trialRes] = await Promise.all([
      fetch(`${API_BASE}/api/stripe/subscription-status?email=${encodeURIComponent(email)}`),
      fetch(`${API_BASE}/api/auth/trial-status?email=${encodeURIComponent(email)}`),
    ]);
    const [subData, trialData] = await Promise.all([subRes.json(), trialRes.json()]);
    return !!(subData.active || trialData.trialActive);
  } catch { return false; }
}

interface DownloadGateProps {
  /** Called when the user is verified as a subscriber and clicks download. Defaults to window.print(). */
  onProceed?: () => void;
  children: React.ReactNode;
  className?: string;
  label?: string;
  /** Legacy alias for label — tool display name shown on the gate modal. */
  toolName?: string;
}

type NuclearAccess = Pick<ReturnType<typeof useNuclearBilling>, "isLoaded" | "isSignedIn" | "entitlement">;
const unavailableNuclearAccess: NuclearAccess = {
  isLoaded: true,
  isSignedIn: false,
  entitlement: { status: "inactive", plan: null },
};

export function DownloadGate(props: DownloadGateProps) {
  const hostedAccountAvailable = useContext(HostedAccountContext);
  // Preserve the installed edition without invoking a hosted hook first.
  if (import.meta.env.VITE_DESKTOP_OFFLINE === "true") return <>{props.children}</>;
  return hostedAccountAvailable
    ? <HostedDownloadGate {...props} />
    : <DownloadGateContent {...props} nuclearBilling={unavailableNuclearAccess} />;
}

function HostedDownloadGate(props: DownloadGateProps) {
  const nuclearBilling = useNuclearBilling();
  return <DownloadGateContent {...props} nuclearBilling={nuclearBilling} />;
}

function DownloadGateContent({ onProceed, children, className, label, toolName, nuclearBilling }: DownloadGateProps & { nuclearBilling: NuclearAccess }) {
  const handleProceed = onProceed ?? (() => window.print());
  label = label ?? (toolName ? `Print / Export — ${toolName}` : "Print / Export PDF");
  const currentPath = window.location.pathname.replace(/^\/kojie-tools/, "");
  const isNuclearTool = NUCLEAR_SUITE_PATHS.has(currentPath);
  const [status, setStatus]     = useState<Status>("idle");
  const [showModal, setShowModal] = useState(false);
  const [autoTriggered, setAutoTriggered] = useState(false);
  const onProceedRef = useRef(handleProceed);
  onProceedRef.current = handleProceed;

  // On mount: check if the user just returned from Guardian QS signup
  // with a pending download intent that matches this page
  useEffect(() => {
    if (isNuclearTool) return;
    const intent = loadIntent();
    if (!intent) return;
    if (intent.returnUrl !== window.location.href) return; // wrong page

    const email = (() => { try { return localStorage.getItem(SESSION_KEY) ?? ""; } catch { return ""; } })();
    if (!email) return;

    // Silently check subscription and auto-trigger if valid
    setStatus("checking");
    setAutoTriggered(true);
    checkSubscription(email).then(valid => {
      if (valid) {
        clearIntent();
        setStatus("allowed");
        // Small delay so the page is fully rendered before printing/downloading
        setTimeout(() => onProceedRef.current(), 600);
      } else {
        setStatus("blocked");
        setAutoTriggered(false);
      }
    });
  }, [isNuclearTool]);

  useEffect(() => {
    if (isNuclearTool && nuclearBilling.isLoaded && status === "checking") {
      setStatus("idle");
    }
  }, [isNuclearTool, nuclearBilling.isLoaded, status]);

  const checkAndProceed = useCallback(async () => {
    if (isNuclearTool) {
      if (!nuclearBilling.isLoaded) {
        setStatus("checking");
        return;
      }
      const active = nuclearBilling.entitlement.status === "active" ||
        nuclearBilling.entitlement.status === "trialing";
      if (nuclearBilling.isSignedIn && active) {
        setStatus("allowed");
        onProceedRef.current();
      } else {
        setStatus("blocked");
        saveIntent(label);
        setShowModal(true);
      }
      return;
    }
    const email = (() => { try { return localStorage.getItem(SESSION_KEY) ?? ""; } catch { return ""; } })();

    if (!email) {
      saveIntent(label);
      setShowModal(true);
      return;
    }

    setStatus("checking");
    const valid = await checkSubscription(email);
    if (valid) {
      setStatus("allowed");
      onProceedRef.current();
    } else {
      setStatus("blocked");
      saveIntent(label);
      setShowModal(true);
    }
  }, [isNuclearTool, label, nuclearBilling.entitlement.status, nuclearBilling.isLoaded, nuclearBilling.isSignedIn]);

  // Desktop / offline build: skip the subscription gate entirely.
  // The installed edition is the entitlement and never requires a network check.
  if (import.meta.env.VITE_DESKTOP_OFFLINE === "true") {
    return <>{children}</>;
  }

  // Auto-trigger banner: brief "Resuming your download…" message
  if (autoTriggered && status === "checking") {
    return (
      <div className="flex items-center gap-2 text-sm text-orange-300/80">
        <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
        <span>Resuming your download…</span>
      </div>
    );
  }

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={checkAndProceed}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); checkAndProceed(); } }}
        className={className}
        aria-disabled={status === "checking"}
        style={status === "checking" ? { pointerEvents: "none", opacity: 0.6 } : undefined}
      >
        {status === "checking"
          ? <><Loader2 className="w-4 h-4 animate-spin inline-block" />&nbsp;Checking…</>
          : children}
      </div>

      {showModal && (
        <DownloadGateModal
          label={label}
          nuclear={isNuclearTool}
          onClose={() => { setShowModal(false); setStatus("idle"); }}
        />
      )}
    </>
  );
}

function DownloadGateModal({ onClose, label, nuclear }: { onClose: () => void; label: string; nuclear: boolean }) {
  const isReport = label.toLowerCase().includes("print") || label.toLowerCase().includes("report");

  // Build the GQS signup URL with returnTo so the user lands back here after signup
  const returnTo  = encodeURIComponent(window.location.href);
  const signupUrl = `${GQS_URL}?returnTo=${returnTo}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.78)", backdropFilter: "blur(4px)" }}
    >
      <div className="relative bg-background border border-orange-500/20 rounded-2xl shadow-2xl max-w-md w-full p-7">

        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Icon + badge */}
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center shrink-0">
            {isReport ? <Printer className="w-5 h-5 text-orange-400" /> : <Download className="w-5 h-5 text-orange-400" />}
          </div>
          <div>
            <span className="text-[13px] font-mono font-bold uppercase tracking-widest text-orange-400/70 bg-orange-500/10 border border-orange-500/20 rounded px-2 py-0.5">
               {nuclear ? "Nuclear Suite Pro" : "Subscription Feature"}
            </span>
            <h2 className="text-base font-bold text-white mt-1">
              {isReport ? "Print & Export Requires a Subscription" : "Export Requires a Subscription"}
            </h2>
          </div>
        </div>

        {/* Body */}
        <p className="text-sm text-zinc-400 mb-5 leading-relaxed">
          You can use all {KOJIE_TOOLS_UNIQUE_ROUTE_COUNT} catalog tools for calculations. Print and export
          workflows are paid features. Generated reports are working records for qualified professional review;
          they are not PE certifications or NRC/DOE approvals.
        </p>

        {/* Return hint */}
        <div className="bg-orange-500/5 border border-orange-500/15 rounded-xl px-4 py-3 mb-5 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
          <p className="text-xs text-orange-200/80 leading-relaxed">
             Your calculator inputs remain on this device while you sign in or select a plan.
          </p>
        </div>

        {/* Feature bullets */}
        <ul className="space-y-2 mb-6">
          {[
             { icon: FileText, text: "Print / Save PDF working reports" },
             { icon: Shield,   text: "Calculation version and reference-review status" },
             { icon: Star,     text: nuclear ? "Nuclear Suite Pro billing at $49 monthly or $499 annually" : "Subscription access to professional export features" },
          ].map(({ text }) => (
            <li key={text} className="flex items-center gap-2.5 text-sm text-zinc-300">
              <CheckCircle2 className="w-4 h-4 text-orange-400 shrink-0" />
              {text}
            </li>
          ))}
        </ul>

        {/* Primary CTA — same tab so returnTo redirect works */}
        <div className="space-y-2.5">
           <a
             href={nuclear ? `${BASE}nuclear-suite` : signupUrl}
            className="flex items-center justify-center gap-2 w-full bg-orange-500 hover:bg-orange-400 text-black font-bold py-3 rounded-xl transition-colors text-sm"
          >
             {nuclear ? "View Nuclear Suite plans" : "Sign in to continue"}
            <ArrowRight className="w-4 h-4" />
          </a>
          {/* Live demo bypass — drops the visitor straight into Guardian QS
              with the ?demo=1 session flag (see PaywallGate "DEMO BYPASS").
              No signup, no email — lets them tour the full UI before paying. */}
          <a
            href={`${GQS_URL}/?demo=1`}
            className="group flex items-center justify-center gap-2 w-full bg-transparent border border-orange-500/30 hover:bg-orange-500/10 text-orange-300 font-medium py-2.5 rounded-xl transition-colors text-sm"
          >
            <PlayCircle className="w-4 h-4" />
            Go to live demo — tour Guardian QS, no signup
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </a>
          <a
            href={CALENDLY}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full bg-transparent border border-zinc-700 hover:border-orange-500/40 text-zinc-300 hover:text-orange-300 font-medium py-2.5 rounded-xl transition-colors text-sm"
          >
            Book a 15-min demo with Kojie
          </a>
        </div>

        {/* Already subscribed */}
        <p className="text-center text-xs text-zinc-600 mt-4">
          Already have an account?{" "}
          <a
            href={signupUrl}
            className="text-orange-400/70 hover:text-orange-300 underline transition-colors"
          >
            Sign in at guardian-qs
          </a>
        </p>
      </div>
    </div>
  );
}
