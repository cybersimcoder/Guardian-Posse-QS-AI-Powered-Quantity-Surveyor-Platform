import { useEffect, useState } from "react";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import CoreThesis from "@/components/CoreThesis";
import Pipeline from "@/components/Pipeline";
import VerificationSubsystem from "@/components/VerificationSubsystem";
import PcmChainStrip from "@/components/PcmChainStrip";
import PcmCapabilities from "@/components/PcmCapabilities";
import Footer from "@/components/Footer";
import { ZeroClawComplianceWidget } from "@/components/ZeroClawComplianceWidget";
import { TrainZeroClawModal } from "@/components/TrainZeroClawModal";
import { LiveVerifyModal } from "@/components/LiveVerifyModal";
import { AiGovernerShield } from "@/components/AiGovernerShield";
import { BookOpen, ShieldCheck, Zap, Lock, Activity } from "lucide-react";

export default function Home() {
  const [showTrain, setShowTrain] = useState(false);
  const [showLiveVerify, setShowLiveVerify] = useState(false);

  useEffect(() => {
    document.title = "Guardian Posse — Verified Legal AI | Chain of Custody for the Law";
    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) {
      metaDescription.setAttribute("content", "Every citation independently re-derived. Every run sealed into a sha256-chained receipt. SOC II · EU AI Act · NIST AI RMF · FDA 524B. 330+ filed innovations across legal AI, medical device security (FAM-CIED/CGM/BCI), and secure law infrastructure (FAM-SLI). BCIAI-CR: the first AI Medical Decision Receipt for implantable devices, rooted in the same VeriGate attestation layer as every legal run.");
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col w-full selection:bg-primary selection:text-primary-foreground">
      <Header />
      <main className="flex-1 w-full">
        <Hero />
        <PcmChainStrip />
        <CoreThesis />
        <Pipeline />
        <VerificationSubsystem />
        <PcmCapabilities />

        {/* AI Governer Shield */}
        <AiGovernerShield />

        {/* Live Verification CTA */}
        <section className="py-12 px-6 max-w-4xl mx-auto w-full">
          <div className="rounded-2xl border border-[var(--color-legal-green)]/20 overflow-hidden"
            style={{ background: "linear-gradient(135deg, hsl(var(--legal-green) / 0.04) 0%, hsl(var(--card) / .9) 60%)" }}>
            <div className="px-6 py-8 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center gap-6">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center"
                    style={{ background: "hsl(var(--legal-green) / 0.1)", border: "1px solid hsl(var(--legal-green) / 0.25)" }}>
                    <Activity className="w-3.5 h-3.5 text-[color:var(--color-legal-green)]" />
                  </div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[color:var(--color-legal-green)]">
                    Live Verification · See the Chain Run
                  </span>
                </div>
                <h2 className="text-xl font-serif font-medium text-white mb-2">
                  Watch four agents verify a legal question in real time.
                </h2>
                <p className="text-sm text-white/50 leading-relaxed max-w-lg">
                  Select a curated scenario, trigger the four-agent pipeline, and see the full receipt —
                  verdict, confidence, citations checked, LCRA chain head, and the sealed Merkle bundle root.
                  The verifier file hashes and gate contract are always public, no sign-in required.
                </p>
                <div className="flex flex-wrap gap-x-5 gap-y-1.5 mt-3 text-[10px] font-mono uppercase tracking-widest text-white/30">
                  <span className="flex items-center gap-1"><Lock className="w-2.5 h-2.5" /> Ed25519 signed verifiers</span>
                  <span className="flex items-center gap-1"><ShieldCheck className="w-2.5 h-2.5" /> Merkle bundle root per run</span>
                  <span className="flex items-center gap-1"><Zap className="w-2.5 h-2.5" /> Gate contract live</span>
                </div>
              </div>
              <button
                onClick={() => setShowLiveVerify(true)}
                className="shrink-0 inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-mono font-bold text-sm transition-all hover:-translate-y-0.5 active:scale-[0.99]"
                style={{
                  background: "hsl(var(--primary))",
                  border: "1px solid hsl(var(--legal-green) / 0.35)",
                  color: "hsl(var(--primary-foreground))",
                  boxShadow: "0 0 28px hsl(var(--legal-green) / 0.12)"
                }}>
                <Zap className="w-4 h-4" />
                See It Live →
              </button>
            </div>
          </div>
        </section>

        {/* SpiderClaw Compliance Chain + Training Hub */}
        <section className="py-12 px-6 max-w-4xl mx-auto w-full space-y-6">
          <div className="mb-2">
            <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-[color:var(--color-legal-green)]/80">
              FAM-ZC · GP-#138–#143
            </p>
            <h2 className="text-lg font-bold mt-1">SpiderClaw Compliance Chain</h2>
            <p className="text-sm text-white/50 mt-1">
              Live six-chain governance evidence — command provenance, threat intelligence, rules of engagement, and zero-trust decisions sealed into a unified receipt.
            </p>
          </div>
          <ZeroClawComplianceWidget />

          {/* Train SpiderClaw CTA */}
          <div className="rounded-xl border border-violet-500/20 bg-violet-950/10 p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <ShieldCheck className="w-4 h-4 text-violet-400" />
                <span className="text-sm font-mono font-bold text-violet-400 uppercase tracking-widest">
                  Train SpiderClaw — Legal AI + Talent Scout
                </span>
              </div>
              <p className="text-sm text-white/50 leading-relaxed">
                Submit ABA Model Rules, NIST AI RMF, EU AI Act, attorney-client privilege procedures,
                EEOC guidelines, FCRA, CCPA, and all CUI handling docs. Legal AI and Talent Scout both
                handle PII — complete regulatory coverage is required. Each submission is sealed with a
                PCM receipt into the SpiderClaw training chain.
              </p>
            </div>
            <button
              onClick={() => setShowTrain(true)}
              className="shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-violet-500/15 border border-violet-500/40 text-violet-300 font-mono font-bold text-sm hover:bg-violet-500/25 active:scale-[0.99] transition-all"
            >
              <BookOpen className="w-4 h-4" />
              Train SpiderClaw →
            </button>
          </div>
        </section>
      </main>
      <Footer />

      {showTrain && (
        <TrainZeroClawModal
          onClose={() => setShowTrain(false)}
          defaultVertical="legal"
        />
      )}

      {showLiveVerify && (
        <LiveVerifyModal onClose={() => setShowLiveVerify(false)} />
      )}
    </div>
  );
}
