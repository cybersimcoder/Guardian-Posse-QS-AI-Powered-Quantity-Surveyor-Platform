import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { normalizeHubApiUrl } from "./hub-connection";
import { checkInventoryOffer } from "./spiderclaw-pi-inventory";

/** One process-local recipient identity; never replaces enrollment/relay keys.
 * Restart requires a newly approved handoff. No model or cloud call occurs. */
export class JacobFindingsReceiver {
  private keys = generateKeyPairSync("ed25519");
  identity() {
    return {
      publicKey: this.keys.publicKey.export({ type: "spki", format: "pem" }).toString(),
      fingerprint: createHash("sha256").update(this.keys.publicKey.export({ type: "spki", format: "der" })).digest("hex"),
      scope: "process-local SpiderClaw advisory recipient; not a device enrollment",
    };
  }
  async receive(base: string, handoffCode: string, directory: string, approved: boolean) {
    const match = /^([0-9a-f-]{36})(?:\.([0-9a-f]{64}))?$/.exec(handoffCode);
    if (approved !== true || !match) throw new Error("Explicit approval and handoff ID or inventory code required.");
    const [, handoffId, approvedDigest] = match;
    const api = normalizeHubApiUrl(base);
    if (!api) throw new Error("Explicit Hub API URL required.");
    const exchange = async (operation: string, disposition?: string, payloadDigest?: string) => {
      const request = { handoffId, nonce: randomUUID(), timestamp: Date.now(), operation, disposition, payloadDigest };
      const preimage = JSON.stringify({ schema: "spiderclaw-jacob-request/1", ...request, disposition: disposition ?? null, payloadDigest: payloadDigest ?? null });
      const signature = sign(null, Buffer.from(preimage), this.keys.privateKey).toString("base64");
      const response = await fetch(`${api}/vgs/spiderclaw-v2/jacob/exchange`, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000),
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...request, signature }),
      });
      if (!response.body) throw new Error("Missing Jacob response.");
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = []; let size = 0;
      try {
        while (true) {
          const next = await reader.read(); if (next.done) break;
          size += next.value.length;
          if (size > 32768) { await reader.cancel(); throw new Error("Oversized Jacob response."); }
          chunks.push(next.value);
        }
      } finally { reader.releaseLock(); }
      const text = Buffer.concat(chunks).toString("utf8");
      const data = JSON.parse(text);
      if (!response.ok) throw new Error(data.error ?? "Jacob exchange denied.");
      return data;
    };
    const offered = await exchange("receive", undefined, approvedDigest);
    const fingerprint = this.identity().fingerprint;
    const payload = approvedDigest ? checkInventoryOffer(offered, handoffId, approvedDigest, fingerprint, Date.now()) : offered.payload;
    const inventory = approvedDigest ? payload.inventory : undefined;
    const payloadFields = new Set(["schema", "handoffId", "ownerScope", "jobId", "baselineId", "baselineManifestDigest", "policy", "sourceReceiptDigest", "observedAt", "recipientFingerprint", "approvalId", "authority", "findings"]);
    if (!inventory && (!payload || payload.schema !== "spiderclaw-jacob-findings/1" ||
        Object.keys(payload).some(k => !payloadFields.has(k)) ||
        payload.handoffId !== handoffId || payload.recipientFingerprint !== fingerprint ||
        payload.authority !== "advisory-only" || !Array.isArray(payload.findings) ||
        payload.findings.length < 1 || payload.findings.length > 3 ||
        createHash("sha256").update(JSON.stringify(payload)).digest("hex") !== offered.payloadDigest)) throw new Error("Unverified Jacob findings.");
    const allowed = ["artifactId", "expectedDigest", "actualDigest", "verification", "sourceRef"];
    for (const f of inventory ? [] : payload.findings) {
      if (Object.keys(f).some(k => !allowed.includes(k)) ||
          !["readonly-command", "networking-skills", "v2-executor"].includes(f.artifactId) ||
          f.sourceRef !== `${payload.baselineId}:${f.artifactId}` ||
          !["verified", "drift", "unavailable"].includes(f.verification) ||
          !/^[a-f0-9]{64}$/.test(f.expectedDigest) ||
          !(f.actualDigest === null || /^[a-f0-9]{64}$/.test(f.actualDigest))) throw new Error("Unsafe findings shape.");
    }
    const disposition = inventory ? "inventory-reviewed" : payload.findings.some((f: { verification: string }) => f.verification === "unavailable")
      ? "review-unavailable" : payload.findings.some((f: { verification: string }) => f.verification === "drift") ? "review-drift" : "no-drift-observed";
    // Persist before acknowledging receipt. This file is new custody, not v1 history.
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    const file = await fs.open(path.join(directory, `${inventory ? `inventory-${handoffId}` : `${handoffId}-${randomUUID()}`}.json`), "wx", 0o600)
      .catch(error => { if (inventory && error.code === "EEXIST") throw new Error("This inventory is already retained; duplicate not accepted."); throw error; });
    try { await file.writeFile(JSON.stringify({ payload, payloadDigest: offered.payloadDigest, disposition })); await file.sync(); }
    finally { await file.close(); }
    const acknowledgement = await exchange("acknowledge", disposition, offered.payloadDigest);
    const ack = acknowledgement.acknowledgement;
    if (acknowledgement.status !== "recipient-acknowledged" || !ack ||
        ack.handoffId !== handoffId || ack.payloadDigest !== offered.payloadDigest ||
        ack.recipientFingerprint !== fingerprint ||
        ack.approvalId !== payload.approvalId || ack.response?.disposition !== disposition ||
        ack.response?.authority !== "advisory-only") throw new Error("Acknowledgement reply invalid; inspect the Hub's retained record.");
    return { disposition, status: acknowledgement.status, authority: "advisory-only", source: "Jacob local deterministic review",
      ...(inventory ? { inventory, workspaceScope: payload.workspaceScope } : { findings: payload.findings }) };
  }
}
