export const MESSENGER_URL = "https://post-quantum-messnger.replit.app";

export interface BridgeReceipt {
  receiptId: string;
  title: string;
  tag: string;
  ts: string;
}

export function buildInviteBundle(roomId: string, roomUrl: string): string {
  const now = new Date().toISOString();
  return [
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "GP™ SECURE MEET — Invitation",
    `Room: ${roomId}`,
    `Join: ${roomUrl}`,
    `Issued: ${now}`,
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "Non-CUI link-access meeting; share only with intended participants.",
    "Participant identity, PQC media protection and signed governance receipts are not verified.",
    "Copying an invitation is not proof of recipient delivery.",
  ].join("\n");
}

export function buildReceiptBundle(
  roomId: string,
  receipts: BridgeReceipt[],
  sealedRec?: { tag: string; duration: string } | null,
): string {
  const now = new Date().toISOString();
  const lines: string[] = [
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "GP™ SECURE MEET — Receipt Chain",
    `Room: ${roomId}`,
    `Exported: ${now}`,
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
  ];
  for (const r of receipts) {
    lines.push(`${r.receiptId.padEnd(12)} ${r.tag.slice(0, 16)}…  ${r.title}`);
  }
  if (sealedRec) {
    lines.push(`RCRK-CR      ${sealedRec.tag.slice(0, 16)}…  Recording sealed (${sealedRec.duration})`);
  }
  lines.push("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  lines.push("VeriGate × Guardian Posse™");
  return lines.join("\n");
}

export function buildDemoBundle(capability: string, tag: string, fields: { label: string; value: string }[]): string {
  const now = new Date().toISOString();
  const lines: string[] = [
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    `GP™ SECURE COMMS — ${capability}`,
    `Sealed: ${now}`,
    `Tag: ${tag}`,
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
  ];
  for (const f of fields) {
    lines.push(`${f.label}: ${f.value}`);
  }
  lines.push("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  lines.push("VeriGate × Guardian Posse™");
  return lines.join("\n");
}

export async function openWithBundle(bundle: string): Promise<"copied" | "failed"> {
  try {
    await navigator.clipboard.writeText(bundle);
    window.open(MESSENGER_URL, "_blank", "noopener,noreferrer");
    return "copied";
  } catch {
    window.open(MESSENGER_URL, "_blank", "noopener,noreferrer");
    return "failed";
  }
}

export const OT_COMPLY_URL = "https://ot-comply.replit.app";

export function buildOtComplyRelayBundle(
  facilityId: string,
  tag: string,
  msg: string,
  timestamp: string,
): string {
  return [
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "GP™ NUCLEUS → OT COMPLY — Relay Receipt Chain",
    `Facility: ${facilityId}`,
    `Exported: ${timestamp}`,
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    `OTSC-CR  ${tag}  SDK Channel Receipt`,
    msg
      .split(" · ")
      .filter(s => s.includes("-CR"))
      .map(s => `         ${s.trim()}`)
      .join("\n"),
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "Standards: NRC 10 CFR 73.54 · CMMC L2 · IEC 62443-3-3 · NERC CIP-007",
    "VeriGate × Guardian Posse™ × OT Comply",
  ].filter(Boolean).join("\n");
}

export function buildOtComplyIntelBundle(
  receipts: Record<string, { tag: string; desc?: string; overall?: number; driftScore?: number }>,
  riskScore?: number,
  summary?: string,
): string {
  const now = new Date().toISOString();
  const lines: string[] = [
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "GP™ NUCLEUS INTELLIGENCE — Evidence Bundle",
    `Exported: ${now}`,
    riskScore !== undefined ? `Risk Score: ${riskScore}/100` : null,
    summary ? `Summary: ${summary.slice(0, 120)}…` : null,
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
  ].filter(Boolean) as string[];
  for (const [code, r] of Object.entries(receipts)) {
    lines.push(`${code.padEnd(12)} ${r.tag.slice(0, 16)}…  ${r.desc ?? ""}`);
  }
  lines.push("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  lines.push("Standards: NIST AI RMF · IEC 62443 · EU AI Act · NRC 10 CFR 73.54");
  lines.push("VeriGate × Guardian Posse™ × OT Comply");
  return lines.join("\n");
}

export async function openOtComplyWithBundle(bundle: string): Promise<"copied" | "failed"> {
  try {
    await navigator.clipboard.writeText(bundle);
    window.open(OT_COMPLY_URL, "_blank", "noopener,noreferrer");
    return "copied";
  } catch {
    window.open(OT_COMPLY_URL, "_blank", "noopener,noreferrer");
    return "failed";
  }
}

export const GP_CYBER_URL = "https://ai-comic-art.replit.app";

export function buildGpCyberBundle(
  source: string,
  context: string,
  tags?: string[],
  standards?: string,
): string {
  const now = new Date().toISOString();
  const lines: string[] = [
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "GP™ NUCLEUS → GP CYBERSECURITY — Evidence Bundle",
    `Source: ${source}`,
    `Exported: ${now}`,
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    `VPS(CO): gpcybersecurity.com · Compliance Node`,
    `Context: ${context}`,
  ];
  if (tags && tags.length > 0) {
    lines.push(`Chain receipts: ${tags.join(" · ")}`);
  }
  lines.push("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  lines.push(standards ?? "Standards: CMMC L2 · NIST AI RMF · EU AI Act · NRC 10 CFR 73.54 · IEC 62443");
  lines.push("VeriGate × Guardian Posse™ × GP Cybersecurity");
  return lines.join("\n");
}

export async function openGpCyberWithBundle(bundle: string): Promise<"copied" | "failed"> {
  try {
    await navigator.clipboard.writeText(bundle);
    window.open(GP_CYBER_URL, "_blank", "noopener,noreferrer");
    return "copied";
  } catch {
    window.open(GP_CYBER_URL, "_blank", "noopener,noreferrer");
    return "failed";
  }
}

export const GP_GOVERNER_URL = "https://ai-comic-art.replit.app";

export function buildGpGovernerBundle(
  source: string,
  context: string,
  agents?: string[],
  receipts?: string[],
  standards?: string,
): string {
  const now = new Date().toISOString();
  const lines: string[] = [
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "GP™ GOVERNER → GP CYBERSECURITY — Hive Mind Council Bundle",
    `Source: ${source}`,
    `Exported: ${now}`,
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    `Intelligence Layer: GP Cybersecurity Hive Mind · 12 Agents · One Shared Context`,
    `Context: ${context}`,
  ];
  if (agents && agents.length > 0) {
    lines.push(`Agents activated: ${agents.join(" · ")}`);
  }
  if (receipts && receipts.length > 0) {
    lines.push(`Governance receipts: ${receipts.join(" · ")}`);
  }
  lines.push("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  lines.push(standards ?? "Standards: CMMC L2 · NIST AI RMF · NIST 800-171 · SOC 2 · EU AI Act · NRC 10 CFR 73.54");
  lines.push("GP Governer™ × Guardian Posse Hive Mind × GP Cybersecurity");
  return lines.join("\n");
}

export async function openGpGovernerWithBundle(bundle: string): Promise<"copied" | "failed"> {
  try {
    await navigator.clipboard.writeText(bundle);
    window.open(GP_GOVERNER_URL, "_blank", "noopener,noreferrer");
    return "copied";
  } catch {
    window.open(GP_GOVERNER_URL, "_blank", "noopener,noreferrer");
    return "failed";
  }
}
