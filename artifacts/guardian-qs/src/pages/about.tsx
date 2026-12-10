import { useLocation } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import { AboutPage } from "./about-content";
import { CompanyNav } from "@workspace/brand-tokens/company-nav";

export default function About({ showNavigation = true }: { showNavigation?: boolean }) {
  const [, nav] = useLocation();
  return (
    <>
      <SiteMeta
        title="About | Guardian Posse Software"
        description="Software for nuclear waste management, DOE contractors and engineering teams. Reduce repeat work and keep records ready for review."
        path="/about"
        canonical="https://guardianposse.com/about"
      />
      {showNavigation && <CompanyNav base={import.meta.env.BASE_URL} current="/about" />}
      <AboutPage activeProduct="guardian-qs" navInternal={(p) => nav(p)} />
    </>
  );
}
