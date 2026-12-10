import { CMMC_L2_PRACTICES, DOMAIN_ORDER } from "@/lib/cmmcL2Practices";
import EvidenceCollectionCenter from "./EvidenceCollectionCenter";

/**
 * Compatibility metadata only. Practice definitions are not operating evidence.
 * Keep the complete canonical baseline without the former hard-coded MET claims.
 */
export const FW = {
  id: "nist800171",
  name: "NIST SP 800-171 Rev 2 Evidence",
  version: "NIST SP 800-171 Rev 2 · 110 Practices",
  badgeLabel: "NIST 800-171 r2",
  accentColor: "#F59E0B",
  hubId: "nist800171-hub",
  description: "The 110-practice baseline is a collection and review guide, not a system assessment. Retained evidence must be evaluated for the selected system boundary.",
  families: DOMAIN_ORDER.map(domain => ({
    abbrev: domain,
    name: CMMC_L2_PRACTICES.find(practice => practice.domain === domain)?.domainName ?? domain,
    controls: CMMC_L2_PRACTICES.filter(practice => practice.domain === domain).map(practice => ({
      id: practice.ref,
      title: practice.requirement,
      status: "NOT_ASSESSED" as const,
      mechanism: "Implementation and operating evidence must be established for the selected system.",
      gpReceipt: "Not established",
      artifact: "Owner-scoped source evidence and independent review required.",
    })),
  })),
};

export default function Nist800171Evidence() {
  return <EvidenceCollectionCenter />;
}
