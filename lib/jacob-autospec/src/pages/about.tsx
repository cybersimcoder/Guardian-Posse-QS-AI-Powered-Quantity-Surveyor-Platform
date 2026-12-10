import { useLocation } from "wouter";
import { AboutPage } from "./about-content";

export default function About() {
  const [, nav] = useLocation();
  return <AboutPage activeProduct="autospec" navInternal={(p) => nav(p)} />;
}
