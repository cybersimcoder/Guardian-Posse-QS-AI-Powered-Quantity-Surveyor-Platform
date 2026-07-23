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
    "Sealed with ML-KEM-768 + ML-DSA-65",
    "CILS-CR · MLLS-CR · FAM-CI GP-#820 · FAM-ML GP-#800",
    "VeriGate × Guardian Posse™",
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
