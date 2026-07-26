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
import { AiGovernerShield } from "@/components/AiGovernerShield";
import { BookOpen, ShieldCheck } from "lucide-react";

export default function Home() {
  const [showTrain, setShowTrain] = useState(false);

  useEffect(() => {
    document.title = "Guardian Posse — Verified Legal AI | Chain of Custody for the Law";
    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) {
      metaDescription.setAttribute("content", "Every citation independently re-derived. Every run sealed into a sha256-chained receipt. SOC II · EU AI Act · NIST AI RMF. A Guardian Posse system — 500+ filed innovations. Backed by FAM-LX, FAM-LP, FAM-LE — 12 filed innovations covering legal AI execution authority, attorney-client privilege preservation, and evidence chain of custody.");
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

        {/* SpiderClaw Compliance Chain + Training Hub */}
        <section className="py-12 px-6 max-w-4xl mx-auto w-full space-y-6">
          <div className="mb-2">
            <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400/80">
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
    </div>
  );
}
