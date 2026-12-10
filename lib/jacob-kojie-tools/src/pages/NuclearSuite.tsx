import { Link } from "wouter";
import { motion } from "framer-motion";
import { 
  ShieldAlert, 
  Activity, 
  FileCheck, 
  Zap, 
  AlertTriangle,
  ServerOff,
  CheckCircle2,
  XCircle,
  ChevronRight,
  Loader2,
  CreditCard
} from "lucide-react";
import { useNuclearBilling } from "@/hooks/useNuclearBilling";
import { SignInButton, SignUpButton, useUser } from "@clerk/react";
import { NUCLEAR_SUITE_TOOLS } from "@/lib/nuclearSuiteCatalog";

const unavailableBillingView: Pick<ReturnType<typeof useNuclearBilling>,
  "isLoaded" | "isSignedIn" | "entitlement" | "checkoutLoading" | "portalLoading" | "plans" | "actionError"> = {
  isLoaded: true,
  isSignedIn: false,
  entitlement: { status: "inactive", plan: null },
  checkoutLoading: null,
  portalLoading: false,
  plans: [],
  actionError: null,
};

// The public catalogue must also render in local/no-provider deployments.
// Only the explicitly hosted branch may call Clerk-dependent hooks.
export default function NuclearSuite({ hostedAccountAvailable = false }: { hostedAccountAvailable?: boolean } = {}) {
  return hostedAccountAvailable ? <HostedNuclearSuite /> : <NuclearSuiteContent />;
}

function HostedNuclearSuite() {
  const { user } = useUser();
  const billing = useNuclearBilling();
  return <NuclearSuiteContent billing={billing} email={user?.primaryEmailAddress?.emailAddress} />;
}

function NuclearSuiteContent({ billing, email }: { billing?: ReturnType<typeof useNuclearBilling>; email?: string }) {
  const { 
    isLoaded, 
    isSignedIn, 
    entitlement, 
    checkoutLoading, 
    portalLoading,
    plans,
    actionError,
  } = billing ?? unavailableBillingView;
  const returnUrl = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/nuclear-suite`;

  const isPro = entitlement.status === "active" || entitlement.status === "trialing";
  const monthlyAvailable = plans.some((plan) => plan.recurring?.interval === "month");
  const annualAvailable = plans.some((plan) => plan.recurring?.interval === "year");

  return (
    <div className="min-h-[100dvh] bg-[#0c0e12] text-zinc-300 font-sans selection:bg-amber-500/30">
      {/* Heavy Industrial Header */}
      <header className="border-b border-zinc-800/80 bg-[#07080a] relative overflow-hidden">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#18181b_1px,transparent_1px),linear-gradient(to_bottom,#18181b_1px,transparent_1px)] bg-[size:4rem_4rem] opacity-20 pointer-events-none" />
        <div className="absolute top-0 right-0 w-[800px] h-full bg-[radial-gradient(ellipse_at_center,rgba(251,191,36,0.08)_0%,transparent_70%)] pointer-events-none" />
        
        <div className="max-w-7xl mx-auto px-6 py-16 relative z-10">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
              <Activity className="w-5 h-5 text-amber-500" />
            </div>
            <span className="text-sm font-mono font-bold tracking-widest text-amber-500 uppercase">
              Professional Workspace
            </span>
          </div>
          
          <h1 className="text-4xl md:text-6xl font-bold text-white tracking-tight mb-4" style={{ fontFamily: 'var(--font-display)' }}>
            Kojie Nuclear Calculator Suite
          </h1>
          
          <p className="text-lg md:text-xl text-zinc-400 max-w-2xl leading-relaxed">
            Field-ready, precise calculation engines for radiation protection, MARSSIM/FSS, and nuclear decommissioning practitioners. 
          </p>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
        
        {/* Left Column: Account & Billing & Offline Info */}
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="lg:col-span-4 space-y-6"
        >
          
          {/* Entitlement & Billing Card */}
          <div className="bg-[#12141a] border border-zinc-800 rounded-xl overflow-hidden shadow-xl shadow-black/50 relative">
            <div className="h-1 w-full bg-zinc-800 flex">
              <div className={`h-full transition-all duration-1000 ${isPro ? 'bg-amber-500 w-full' : 'bg-zinc-600 w-1/3'}`} />
            </div>
            
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-white">License Status</h2>
                {isLoaded ? (
                  isPro ? (
                    <span className="px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/30 text-amber-500 text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Active
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded bg-zinc-800 border border-zinc-700 text-zinc-400 text-xs font-mono font-bold uppercase tracking-wider">
                      Inactive
                    </span>
                  )
                ) : (
                  <span className="px-2.5 py-1 rounded bg-zinc-800/50 border border-zinc-700/50 text-zinc-500 text-xs font-mono uppercase animate-pulse">
                    Checking...
                  </span>
                )}
              </div>

              {!billing ? (
                <div className="space-y-4">
                  <p className="text-sm text-zinc-400">
                    The calculator catalogue is available without a hosted account.
                    Nuclear Suite sign-in and billing are not configured for this deployment.
                    No subscription access has been granted.
                  </p>
                  <a href="/account/email" className="text-sm text-amber-400 underline">
                    Guardian QS sign-in settings
                  </a>
                </div>
              ) : !isLoaded ? (
                <div className="flex items-center gap-3 py-8 text-zinc-500 justify-center">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span className="text-sm font-mono">Authenticating...</span>
                </div>
              ) : !isSignedIn ? (
                <div className="space-y-4">
                  <p className="text-sm text-zinc-400">
                    Sign in to manage your Nuclear Suite subscription and access professional features.
                  </p>
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <SignInButton mode="modal" fallbackRedirectUrl={returnUrl}>
                      <button className="w-full py-2.5 px-4 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-semibold transition-colors border border-zinc-700">
                        Sign In
                      </button>
                    </SignInButton>
                    <SignUpButton mode="modal" fallbackRedirectUrl={returnUrl}>
                      <button className="w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-amber-950 text-sm font-bold transition-colors shadow-[0_0_15px_rgba(245,158,11,0.2)]">
                        Register
                      </button>
                    </SignUpButton>
                  </div>
                </div>
              ) : isPro ? (
                <div className="space-y-6">
                  <div className="bg-[#181a22] rounded-lg p-4 border border-zinc-800/80">
                    <div className="text-xs text-zinc-500 font-mono mb-1 uppercase tracking-widest">Account</div>
                    <div className="text-sm text-zinc-200 font-medium truncate">{email}</div>
                    
                    <div className="text-xs text-zinc-500 font-mono mt-4 mb-1 uppercase tracking-widest">Plan</div>
                    <div className="text-sm text-zinc-200 font-medium capitalize">{entitlement.plan} Billing</div>
                  </div>
                  
                  <button 
                    onClick={billing.openPortal}
                    disabled={portalLoading}
                    className="w-full py-2.5 px-4 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-semibold transition-colors border border-zinc-700 flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {portalLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4 text-zinc-400" />}
                    Manage Billing & Receipts
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="bg-[#181a22] rounded-lg p-4 border border-zinc-800/80">
                    <div className="text-xs text-zinc-500 font-mono mb-1 uppercase tracking-widest">Account</div>
                    <div className="text-sm text-zinc-200 font-medium truncate">{email}</div>
                  </div>

                  <div className="space-y-3 pt-2">
                    <button 
                      onClick={() => billing.checkout("monthly")}
                     disabled={checkoutLoading !== null || !monthlyAvailable}
                      className="w-full flex items-center justify-between p-4 rounded-lg bg-[#181a22] border border-zinc-700 hover:border-amber-500/50 hover:bg-[#1c1e26] transition-colors group disabled:opacity-50"
                    >
                      <div className="text-left">
                        <div className="text-sm font-bold text-white group-hover:text-amber-500 transition-colors">Monthly</div>
                        <div className="text-xs text-zinc-500 mt-0.5">Pay as you go</div>
                      </div>
                      <div className="text-right flex items-center gap-3">
                        <div className="text-lg font-bold text-white">$49<span className="text-xs text-zinc-500 font-normal">/mo</span></div>
                        {checkoutLoading === "monthly" ? <Loader2 className="w-4 h-4 animate-spin text-amber-500" /> : <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-amber-500 transition-colors" />}
                      </div>
                    </button>

                    <button 
                      onClick={() => billing.checkout("annual")}
                     disabled={checkoutLoading !== null || !annualAvailable}
                      className="w-full flex items-center justify-between p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 hover:border-amber-500/60 transition-colors group disabled:opacity-50 relative overflow-hidden"
                    >
                      <div className="absolute top-0 right-0 px-2 py-0.5 bg-amber-500 text-amber-950 text-[9px] font-bold uppercase tracking-wider rounded-bl-lg">Save 15%</div>
                      <div className="text-left">
                        <div className="text-sm font-bold text-amber-500">Annual</div>
                        <div className="text-xs text-amber-500/60 mt-0.5">Billed yearly</div>
                      </div>
                      <div className="text-right flex items-center gap-3">
                        <div className="text-lg font-bold text-amber-500">$499<span className="text-xs text-amber-500/60 font-normal">/yr</span></div>
                        {checkoutLoading === "annual" ? <Loader2 className="w-4 h-4 animate-spin text-amber-500" /> : <ChevronRight className="w-4 h-4 text-amber-500/60 group-hover:text-amber-500 transition-colors" />}
                      </div>
                    </button>
                  </div>
                   {plans.length === 0 && (
                     <p className="text-xs text-amber-300/80">
                       Checkout is not configured yet. No payment will be attempted.
                     </p>
                   )}
                   {actionError && <p role="alert" className="text-xs text-red-300">{actionError}</p>}
                </div>
              )}
            </div>
          </div>

          {/* Offline Edition Panel */}
          <div className="bg-[#12141a] border border-zinc-800 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4 text-zinc-100">
              <ServerOff className="w-5 h-5 text-zinc-400" />
              <h3 className="font-bold">Offline Edition</h3>
            </div>
            
            <p className="text-sm text-zinc-400 mb-5 leading-relaxed">
              Designed for air-gapped field operations and secure networks. The offline build runs the curated calculation engines and their training guidance locally.
            </p>

            <div className="space-y-2.5 mb-6">
              <div className="flex items-start gap-2.5 text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                <span className="text-zinc-300">MARSSIM Multi-RoC WRS, Sign Test, DCGL, sample-size, scan, and elevated-measurement tools</span>
              </div>
              <div className="flex items-start gap-2.5 text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                <span className="text-zinc-300">Editable site inputs plus Print / Save PDF calculation and audit reporting</span>
              </div>
              <div className="flex items-start gap-2.5 text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                <span className="text-zinc-300">MARSAME equipment and material records with user-controlled criteria evaluation</span>
              </div>
              <div className="flex items-start gap-2.5 text-sm">
                <XCircle className="w-4 h-4 text-red-500/70 mt-0.5 shrink-0" />
                <span className="text-zinc-500">Cloud saves & synchronization</span>
              </div>
              <div className="flex items-start gap-2.5 text-sm">
                <XCircle className="w-4 h-4 text-red-500/70 mt-0.5 shrink-0" />
                <span className="text-zinc-500">Billing checks & receipts online</span>
              </div>
            </div>

            <div className="p-3 bg-zinc-900/50 rounded border border-zinc-800">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="text-[11px] text-zinc-400 leading-snug">
                  <span className="text-zinc-300 font-bold block mb-1">Integrity Status</span>
                  Calculations are decision support. A passing MARSAME result is not authorization to release material. We do not claim PE, NRC, DOE, or regulator approval, nor provide cryptographic signatures.
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Right Column: Catalog Grid */}
        <div className="lg:col-span-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-amber-500" />
              Curated Tools
            </h2>
            <div className="text-xs font-mono text-zinc-500 uppercase tracking-widest">
               {NUCLEAR_SUITE_TOOLS.length} Modules
            </div>
          </div>

          <motion.div 
            initial="hidden"
            animate="visible"
            variants={{
              hidden: { opacity: 0 },
              visible: {
                opacity: 1,
                transition: { staggerChildren: 0.03 }
              }
            }}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
             {NUCLEAR_SUITE_TOOLS.map((tool) => {
               return (
                <motion.div 
                  key={tool.path}
                  variants={{
                    hidden: { opacity: 0, y: 10 },
                    visible: { opacity: 1, y: 0 }
                  }}
                  className="relative group"
                >
                  <Link 
                    href={tool.path}
                     className="block h-full p-4 rounded-xl border transition-all duration-200 bg-[#181a22] border-zinc-800 hover:border-amber-500/40 hover:bg-[#1c1e26] hover:-translate-y-0.5 shadow-sm hover:shadow-xl hover:shadow-amber-500/5"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="px-2 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/50 text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                        {tool.category}
                      </div>
                       <span className="text-[9px] font-mono uppercase tracking-wider text-amber-400/80">Reference review pending</span>
                    </div>
                    
                     <h3 className="font-bold mb-1.5 text-zinc-200 group-hover:text-amber-400 transition-colors">
                      {tool.label}
                    </h3>
                    
                    <p className="text-xs text-zinc-500 leading-relaxed pr-4">
                      {tool.desc}
                    </p>
                     <div className="mt-3 text-[9px] font-mono uppercase tracking-wider text-zinc-600">
                       Available · Catalog v1
                     </div>
                  </Link>
                </motion.div>
              )
            })}
          </motion.div>
        </div>

      </main>
    </div>
  );
}
