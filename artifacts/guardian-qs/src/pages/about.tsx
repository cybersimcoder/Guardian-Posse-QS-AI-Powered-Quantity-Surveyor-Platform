import { useLocation } from "wouter";
import { AboutPage } from "./about-content";
import { PublicBrandNav } from "@/components/home/PublicBrandNav";

export default function About() {
  const [, nav] = useLocation();
  return <>
    <PublicBrandNav currentPath="/about" />
    <AboutPage activeProduct="guardian-qs" navInternal={(p) => nav(p)} />
  </>;
}
