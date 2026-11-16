import { Activity, Database, FileText, Folder, ShieldCheck, CheckCircle2 } from "lucide-react";

/** Project-owned workflows belong in Nuclear navigation, not the Projects sidebar. */
export const PROJECT_NUCLEAR_TOOLS = [
  { name: "RWP", suffix: "/rwp", icon: ShieldCheck },
  { name: "ALARA", suffix: "/alara", icon: ShieldCheck },
  { name: "MARSSIM", suffix: "/marssim", icon: ShieldCheck },
  { name: "Air Monitoring", suffix: "/air-monitoring", icon: Activity },
  { name: "MARSAME", suffix: "/marsame", icon: ShieldCheck },
  { name: "Survey Plan", suffix: "/survey-plan", icon: FileText },
  { name: "Survey Units", suffix: "/survey-units", icon: Folder },
  { name: "FSSR", suffix: "/fssr", icon: FileText },
  { name: "Characterization", suffix: "/char-survey", icon: Activity },
  { name: "Waste Characterization", suffix: "/waste-char", icon: Database },
  { name: "LLRW Manifest", suffix: "/llrw-manifest", icon: FileText },
  { name: "Remediation", suffix: "/remediation-verify", icon: CheckCircle2 },
  { name: "Restricted Release", suffix: "/restricted-release", icon: ShieldCheck },
  { name: "Contingency Plan", suffix: "/contingency-plan", icon: FileText },
  { name: "Annual Report", suffix: "/rp-annual-report", icon: FileText },
] as const;

export function projectNuclearToolPath(suffix: string, location: string): string {
  const projectId = location.match(/^\/projects\/([^/]+)(?:\/|$)/)?.[1];
  return projectId ? `/projects/${projectId}${suffix}` : `/nuclear-project-tools${suffix}`;
}
