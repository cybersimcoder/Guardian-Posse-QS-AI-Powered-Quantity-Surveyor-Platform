import { useEffect } from "react";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import CoreThesis from "@/components/CoreThesis";
import Pipeline from "@/components/Pipeline";
import VerificationSubsystem from "@/components/VerificationSubsystem";
import Footer from "@/components/Footer";

export default function Home() {
  useEffect(() => {
    document.title = "Verified Legal AI | Guardian Posse";
    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) {
      metaDescription.setAttribute("content", "Verified Legal AI brings a chain of custody to legal reasoning. Every claim is traced to primary authority, and every citation is independently verified.");
    } else {
      const meta = document.createElement('meta');
      meta.name = "description";
      meta.content = "Verified Legal AI brings a chain of custody to legal reasoning. Every claim is traced to primary authority, and every citation is independently verified.";
      document.head.appendChild(meta);
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col w-full selection:bg-primary selection:text-primary-foreground">
      <Header />
      <main className="flex-1 w-full">
        <Hero />
        <CoreThesis />
        <Pipeline />
        <VerificationSubsystem />
      </main>
      <Footer />
    </div>
  );
}
