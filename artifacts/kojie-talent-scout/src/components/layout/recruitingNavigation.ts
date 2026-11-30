import { Users, Brain, GitBranch, Briefcase, Phone, Sparkles, Archive, ShieldCheck, Package, Sunrise, ClipboardCheck, ListChecks, UsersRound, Search } from "lucide-react";

/** Existing destinations only. Server authorization remains authoritative. */
export function recruitingNavigation(isAdmin: boolean) {
  const sections = [
    { section: "Today", items: [{ href: "/app/morning-brief", label: "Morning Brief", icon: Sunrise }] },
    { section: "Find & Prepare", items: [
      { href: "/jobs", label: "Job Board", icon: Briefcase },
      { href: "/app/scouts", label: "Scouts", icon: Users },
      { href: "/app/vault", label: "Resume Vault", icon: Archive },
      { href: "/app/employees", label: "Staffed", icon: UsersRound },
    ] },
    { section: "Engage & Advance", items: [
      { href: "/app/mood-boards", label: "Mood Boards", icon: Sparkles },
      { href: "/app/candidate-packs", label: "Presentation Packs", icon: Package },
      { href: "/app/reviews", label: "Draft Reviews", icon: ClipboardCheck },
      { href: "/app/calls", label: "Calls", icon: Phone },
      { href: "/app/pipeline", label: "Pipeline", icon: GitBranch },
      { href: "/app/feedback", label: "Learning", icon: Brain },
    ] },
    { section: "Explore Tools", items: [
      { href: "/app/scorecard", label: "Scorecard", icon: ListChecks },
      { href: "/app/finder", label: "Lead Finder", icon: Search },
    ] },
  ];
  if (isAdmin) sections.push({ section: "Operations", items: [
    { href: "/app/readiness", label: "Readiness", icon: ListChecks },
    { href: "/app/compliance-brief", label: "Compliance", icon: ShieldCheck },
    { href: "/app/spiderclaw", label: "SpiderClaw AI", icon: Brain },
    { href: "/app/spiderclaw-ops", label: "SpiderClaw Operations", icon: ShieldCheck },
    { href: "/app/spiderclaw-posture", label: "SpiderClaw Posture", icon: ShieldCheck },
    { href: "/app/spiderclaw-pipeline", label: "SpiderClaw Pipeline", icon: GitBranch },
    { href: "/app/spiderclaw-deploy", label: "SpiderClaw Deployment", icon: Package },
    { href: "/app/risk-register", label: "AI Risk Register", icon: ListChecks },
  ] });
  return sections;
}
