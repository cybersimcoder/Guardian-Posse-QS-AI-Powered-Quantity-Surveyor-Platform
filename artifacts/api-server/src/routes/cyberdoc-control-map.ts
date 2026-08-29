export type CyberControlStatus = "evidence-found" | "gap-indicated";

export interface CyberControlMapping {
  framework: "IEC 62443" | "NIST SP 800-82";
  controlId: string;
  title: string;
  status: CyberControlStatus;
  confidence: "high" | "medium";
  evidence: string;
  basis: string;
}

export interface CyberPostureDocument {
  documentType: "Cybersecurity Posture Document";
  version: "1.0";
  generatedAt: string;
  sourceDocument: {
    docId: string;
    docName: string;
    fingerprint: string;
  };
  frameworks: string[];
  controlMappings: CyberControlMapping[];
  coverage: {
    mappedControls: number;
    evidenceFound: number;
    gapsIndicated: number;
    frameworksCovered: number;
  };
  limitations: string[];
}

interface ControlRule {
  framework: CyberControlMapping["framework"];
  controlId: string;
  title: string;
  keywords: RegExp;
}

const CONTROL_RULES: ControlRule[] = [
  { framework: "IEC 62443", controlId: "SR-1.1", title: "Human User Identification & Authentication", keywords: /human\s+user|user\s+identif|user\s+authenticat|unique\s+(?:user\s+)?identif|password/i },
  { framework: "IEC 62443", controlId: "SR-2.1", title: "Authorization Enforcement", keywords: /access\s+control|authoriz|least\s+privilege|role[-\s]based\s+access/i },
  { framework: "IEC 62443", controlId: "SR-2.8", title: "Auditable Events", keywords: /audit\s+(?:log|event|record)|event\s+log|logging/i },
  { framework: "IEC 62443", controlId: "SR-3.1", title: "Communication Integrity", keywords: /communication\s+integrity|transmission|tls|encrypted?|cryptograph/i },
  { framework: "IEC 62443", controlId: "SR-5.1", title: "Network Segmentation", keywords: /network\s+segment|zone|conduit|firewall|boundary/i },
  { framework: "IEC 62443", controlId: "SR-6.2", title: "Continuous Monitoring", keywords: /continuous\s+monitor|security\s+monitor|intrusion\s+detection|detect\s+(?:attack|unauthori)/i },
  { framework: "NIST SP 800-82", controlId: "AC-2", title: "Account Management", keywords: /account\s+management|user\s+account|account\s+(?:creation|removal|review)/i },
  { framework: "NIST SP 800-82", controlId: "AC-3", title: "Access Enforcement", keywords: /access\s+control|access\s+enforce|authoriz|least\s+privilege|role[-\s]based\s+access/i },
  { framework: "NIST SP 800-82", controlId: "AU-2", title: "Audit Events", keywords: /audit\s+(?:log|event|record)|event\s+log|logging/i },
  { framework: "NIST SP 800-82", controlId: "CM-2", title: "Baseline Configuration", keywords: /baseline\s+config|configuration\s+management|configuration\s+change|hardening/i },
  { framework: "NIST SP 800-82", controlId: "IR-4", title: "Incident Handling", keywords: /incident\s+(?:handling|response|report)|breach\s+response|security\s+incident/i },
  { framework: "NIST SP 800-82", controlId: "RA-5", title: "Vulnerability Scanning", keywords: /vulnerabilit(?:y|ies)\s+(?:scan|assessment)|security\s+assessment|penetration\s+test|patch\s+management/i },
  { framework: "NIST SP 800-82", controlId: "SC-7", title: "Boundary Protection", keywords: /boundary\s+protection|network\s+segment|zone|conduit|firewall/i },
  { framework: "NIST SP 800-82", controlId: "SI-4", title: "System Monitoring", keywords: /continuous\s+monitor|security\s+monitor|intrusion\s+detection|detect\s+(?:attack|unauthori)/i },
];

const GAP_SIGNAL = /\b(?:gap|missing|未|non[-\s]?compliant|noncompliant|failed|failure|not\s+implemented|without|lack(?:s|ing)?|未実装)\b/i;

function evidenceSnippet(text: string, matchIndex: number): string {
  const start = Math.max(0, matchIndex - 80);
  return text.slice(start, start + 220).replace(/\s+/g, " ").trim();
}

function containingStatement(text: string, matchIndex: number): string {
  const before = text.slice(0, matchIndex);
  const after = text.slice(matchIndex);
  const priorBoundary = Math.max(before.lastIndexOf("."), before.lastIndexOf(";"), before.lastIndexOf("\n"));
  const nextOffsets = [after.indexOf("."), after.indexOf(";"), after.indexOf("\n")].filter(i => i >= 0);
  const nextBoundary = nextOffsets.length > 0 ? matchIndex + Math.min(...nextOffsets) + 1 : text.length;
  return text.slice(priorBoundary + 1, nextBoundary);
}

export function mapCyberDocumentToControls(text: string): CyberControlMapping[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  const mappings: CyberControlMapping[] = [];

  for (const rule of CONTROL_RULES) {
    const match = cleaned.match(rule.keywords);
    if (!match || match.index == null) continue;

    const matchedStatement = containingStatement(cleaned, match.index);
    const explicitId = new RegExp(`\\b${rule.controlId.replace("-", "[-\\s]?")}\\b`, "i").test(cleaned);
    mappings.push({
      framework: rule.framework,
      controlId: rule.controlId,
      title: rule.title,
      status: GAP_SIGNAL.test(matchedStatement) ? "gap-indicated" : "evidence-found",
      confidence: explicitId ? "high" : "medium",
      evidence: evidenceSnippet(cleaned, match.index),
      basis: explicitId ? `Explicit ${rule.controlId} reference` : `Keyword evidence: ${match[0]}`,
    });
  }

  return mappings;
}

export function buildCyberPostureDocument(args: {
  docId: string;
  docName: string;
  fingerprint: string;
  submittedAt: string;
  text: string;
}): CyberPostureDocument {
  const controlMappings = mapCyberDocumentToControls(args.text);
  const evidenceFound = controlMappings.filter(m => m.status === "evidence-found").length;
  const gapsIndicated = controlMappings.filter(m => m.status === "gap-indicated").length;
  const frameworks = [...new Set(controlMappings.map(m => m.framework))];

  return {
    documentType: "Cybersecurity Posture Document",
    version: "1.0",
    generatedAt: args.submittedAt,
    sourceDocument: {
      docId: args.docId,
      docName: args.docName,
      fingerprint: args.fingerprint,
    },
    frameworks,
    controlMappings,
    coverage: {
      mappedControls: controlMappings.length,
      evidenceFound,
      gapsIndicated,
      frameworksCovered: frameworks.length,
    },
    limitations: [
      "A mapping is an evidence signal, not a determination of compliance.",
      "Control status requires reviewer validation against the complete source document and current framework publication.",
      "Unmatched controls are not assessed by this document.",
    ],
  };
}