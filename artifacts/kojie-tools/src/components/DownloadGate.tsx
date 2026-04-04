import { useState, useCallback } from "react";
import { Lock, Download, Printer, Star, FileText, Shield, ArrowRight, X, Loader2, CheckCircle2 } from "lucide-react";

const BASE       = import.meta.env.BASE_URL ?? "/kojie-tools/";
const API_BASE   = BASE.replace(/\/kojie-tools\/?$/, "/api-server");
const SESSION_KEY = "kojie_user_email";
const ADMIN_EMAILS = ["racollins@gmail.com", "kojie@kojie.works", "cpweaeo@gmail.com"];
const GQS_URL    = BASE.replace(/\/kojie-tools\/?$/, "/guardian-qs");
const CALENDLY   = "https://calendly.com/cpwe";

type Status = "idle" | "checking" | "allowed" | "blocked";

interface DownloadGateProps {
  onProceed: () => void;
  children: React.ReactNode;
  className?: string;
  label?: string;
}

export function DownloadGate({ onProceed, children, className, label = "Print / Export PDF" }: DownloadGateProps) {
  const [status, setStatus]   = useState<Status>("idle");
  const [showModal, setShowModal] = useState(false);

  const checkAndProceed = useCallback(async () => {
    const email = (() => { try { return localStorage.getItem(SESSION_KEY) ?? ""; } catch { return ""; } })();

    if (!email) {
      setShowModal(true);
      return;
    }

    if (ADMIN_EMAILS.includes(email.toLowerCase())) {
      onProceed();
      return;
    }

    setStatus("checking");
    try {
      const [subRes, trialRes] = await Promise.all([
        fetch(`${API_BASE}/api/stripe/subscription-status?email=${encodeURIComponent(email)}`),
        fetch(`${API_BASE}/api/auth/trial-status?email=${encodeURIComponent(email)}`),
      ]);
      const [subData, trialData] = await Promise.all([subRes.json(), trialRes.json()]);

      if (subData.active || trialData.trialActive) {
        setStatus("allowed");
        onProceed();
      } else {
        setStatus("blocked");
        setShowModal(true);
      }
    } catch {
      setStatus("blocked");
      setShowModal(true);
    }
  }, [onProceed]);

  return (
    <>
      <button onClick={checkAndProceed} className={className} disabled={status === "checking"}>
        {status === "checking"
          ? <><Loader2 className="w-4 h-4 animate-spin" /> Checking…</>
          : children}
      </button>

      {showModal && (
        <DownloadGateModal
          onClose={() => { setShowModal(false); setStatus("idle"); }}
          label={label}
        />
      )}
    </>
  );
}

function DownloadGateModal({ onClose, label }: { onClose: () => void; label: string }) {
  const isReport = label.toLowerCase().includes("print") || label.toLowerCase().includes("report");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)" }}
    >
      <div className="relative bg-[#0f1117] border border-orange-500/20 rounded-2xl shadow-2xl max-w-md w-full p-7">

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
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-orange-400/70 bg-orange-500/10 border border-orange-500/20 rounded px-2 py-0.5">
                Subscription Feature
              </span>
            </div>
            <h2 className="text-base font-bold text-white mt-0.5">
              {isReport ? "Download & Print Requires a Subscription" : "Export Requires a Subscription"}
            </h2>
          </div>
        </div>

        {/* Body */}
        <p className="text-sm text-zinc-400 mb-5 leading-relaxed">
          You can view and calculate everything for free. Downloading, printing, and exporting
          reports is reserved for subscribers so every document has a verified owner and
          full data lineage — a hard requirement for NRC and DOE submittals.
        </p>

        {/* Feature bullets */}
        <ul className="space-y-2.5 mb-6">
          {[
            { icon: FileText, text: "Print-ready PDF reports with PE stamp block" },
            { icon: Shield,   text: "Crypto-signed audit trail on every exported file" },
            { icon: Star,     text: "Full Guardian QS project suite included" },
          ].map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-2.5 text-sm text-zinc-300">
              <CheckCircle2 className="w-4 h-4 text-orange-400 shrink-0" />
              {text}
            </li>
          ))}
        </ul>

        {/* CTAs */}
        <div className="space-y-2.5">
          <a
            href={`${GQS_URL}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full bg-orange-500 hover:bg-orange-400 text-black font-bold py-3 rounded-xl transition-colors text-sm"
          >
            Start free trial — unlock downloads
            <ArrowRight className="w-4 h-4" />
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
          Already subscribed?{" "}
          <a
            href={`${GQS_URL}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-orange-400/70 hover:text-orange-300 underline transition-colors"
          >
            Sign in at guardian-qs
          </a>
        </p>
      </div>
    </div>
  );
}
