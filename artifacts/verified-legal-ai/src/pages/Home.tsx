import { useEffect } from "react";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import CoreThesis from "@/components/CoreThesis";
import Pipeline from "@/components/Pipeline";
import VerificationSubsystem from "@/components/VerificationSubsystem";
import PcmChainStrip from "@/components/PcmChainStrip";
import PcmCapabilities from "@/components/PcmCapabilities";
import Footer from "@/components/Footer";
import { ZeroClawComplianceWidget } from "@/components/ZeroClawComplianceWidget";

export default function Home() {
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
        <section className="py-12 px-6 max-w-4xl mx-auto w-full">
          <div className="mb-4">
            <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400/80">
              FAM-ZC · GP-#138–#143
            </p>
            <h2 className="text-lg font-bold mt-1">ZeroClaw Compliance Chain</h2>
            <p className="text-sm text-white/50 mt-1">
              Live six-chain governance evidence — command provenance, threat intelligence, rules of engagement, and zero-trust decisions sealed into a unified receipt.
            </p>
          </div>
          <ZeroClawComplianceWidget />
        </section>
      </main>
      <Footer />
    </div>
  );
}
