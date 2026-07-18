import { useEffect } from "react";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import CoreThesis from "@/components/CoreThesis";
import Pipeline from "@/components/Pipeline";
import VerificationSubsystem from "@/components/VerificationSubsystem";
import PcmChainStrip from "@/components/PcmChainStrip";
import PcmCapabilities from "@/components/PcmCapabilities";
import Footer from "@/components/Footer";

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
      </main>
      <Footer />
    </div>
  );
}
