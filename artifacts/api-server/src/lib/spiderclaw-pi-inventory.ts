export const PI_INVENTORY_SOURCE = "local-hub-verified-pi-telemetry";
export const PI_TARGETS = [
  { nodeId: "pi1-sovereign", label: "Pi 1 Sovereign", role: "sovereign" },
  { nodeId: "pi2-pentesting", label: "Pi 2 Pen Testing", role: "pentest" },
] as const;

// These exact routes authenticate local platform sessions themselves. No
// other SpiderClaw route or HTTP method inherits the Clerk exception.
export function isLocalPiInventoryPath(method: string, url: string) {
  const path = url.split("?")[0];
  const prefix = /^\/(?:api|api-server\/api)\/vgs\/spiderclaw-v2\/pi-inventory\//;
  if (!prefix.test(path)) return false;
  const action = path.replace(prefix, "");
  const id = "[0-9a-fA-F-]{36}";
  return (method === "POST" && (action === "preview" || new RegExp(`^${id}/recipient$`).test(action))) ||
    (method === "GET" && new RegExp(`^${id}/status$`).test(action));
}

export type PiInventoryRow = {
  node_id: string; key_id: string; role: unknown; receipt_hash: string | null;
  issued_at: Date | null; received_at: Date | null; verified_at: Date | null;
};

export function projectPiInventory(rows: PiInventoryRow[], hubId: string, now: number, freshnessMs: number) {
  return {
    source: PI_INVENTORY_SOURCE,
    hubId,
    capturedAt: new Date(now).toISOString(),
    observations: PI_TARGETS.map(target => {
      const candidates = rows.filter(row => row.node_id === target.nodeId);
      const row = candidates.length === 1 ? candidates[0] : undefined;
      const keyId = row && /^[A-Za-z0-9._:-]{1,128}$/.test(row.key_id) ? row.key_id : null;
      const issued = row?.issued_at?.getTime() ?? NaN;
      const received = row?.received_at?.getTime() ?? NaN;
      const verified = row?.verified_at?.getTime() ?? NaN;
      const valid = keyId && row?.role === target.role && /^[a-f0-9]{64}$/.test(row.receipt_hash ?? "") &&
        [issued, received, verified].every(time => Number.isFinite(time) && time <= now);
      const expires = Math.min(issued, received) + freshnessMs;
      return {
        ...target,
        identity: valid ? "verified-enrolled" : keyId && !row?.receipt_hash ? "enrolled-no-verified-receipt" : "not-verified",
        observation: valid ? {
          keyId,
          receiptHash: row!.receipt_hash!,
          issuedAt: new Date(issued).toISOString(),
          receivedAt: new Date(received).toISOString(),
          verifiedAt: new Date(verified).toISOString(),
          freshUntil: new Date(expires).toISOString(),
        } : null,
      };
    }),
  };
}

export type PiInventory = ReturnType<typeof projectPiInventory>;
