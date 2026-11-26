import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { normalizeHubApiUrl } from "./hub-connection";
import { checkInventoryOffer } from "./spiderclaw-pi-inventory";
import { checkNetworkOffer, localNetworkApi } from "./spiderclaw-network-summary";

/** One process-local recipient identity; never replaces enrollment/relay keys.
 * Restart requires a newly approved handoff. No model or cloud call occurs. */
export class JacobFindingsReceiver {
  private keys = generateKeyPairSync("ed25519");
  private epoch = 0;
  private network?: { api: string; id: string; digest: string; payload: any };
  disconnect() {
    this.epoch++; this.network = undefined; this.keys = generateKeyPairSync("ed25519");
    return { status: "disconnected", detail: "Recipient key rotated; fresh approval required." };
  }
  async networkStatus() {
    const record = this.network, epoch = this.epoch;
    if (!record) return { status: "disconnected" };
    if (Date.parse(record.payload.expiresAt) <= Date.now()) { this.network = undefined; return { status: "expired" }; }
    try {
      const result = await this.exchange(record.api, record.id, "status", undefined, record.digest);
      if (epoch !== this.epoch || this.network !== record) return { status: "disconnected" };
      if (result.status !== "recipient-acknowledged" || result.payloadDigest !== record.digest ||
          result.handoffId !== record.id || result.workspaceScope !== record.payload.workspaceScope ||
          result.expiresAt !== record.payload.expiresAt) throw new Error("Network connection status invalid.");
      return { status: "connected", payload: record.payload };
    } catch (error) { if (this.network === record) this.network = undefined; throw error; }
  }
  private async exchange(api: string, handoffId: string, operation: string, disposition?: string, payloadDigest?: string) {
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
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!response.ok) throw new Error(data.error ?? "Jacob exchange denied.");
    return data;
  }
  identity() {
    return {
      publicKey: this.keys.publicKey.export({ type: "spki", format: "pem" }).toString(),
      fingerprint: createHash("sha256").update(this.keys.publicKey.export({ type: "spki", format: "der" })).digest("hex"),
      scope: "process-local SpiderClaw advisory recipient; not a device enrollment",
    };
  }
  async receive(base: string, handoffCode: string, directory: string, approved: boolean, networkScope?: string) {
    this.network = undefined;
    const epoch = ++this.epoch;
    const match = /^([0-9a-f-]{36})(?:\.([0-9a-f]{64}))?$/.exec(handoffCode);
    if (approved !== true || !match) throw new Error("Explicit approval and handoff ID or inventory code required.");
    const [, handoffId, approvedDigest] = match;
    const api = networkScope !== undefined ? localNetworkApi(base) : normalizeHubApiUrl(base);
    if (!api) throw new Error("Explicit Hub API URL required.");
    const exchange = (operation: string, disposition?: string, payloadDigest?: string) => this.exchange(api, handoffId, operation, disposition, payloadDigest);
    if (networkScope !== undefined && !approvedDigest) throw new Error("Exact network handoff code required.");
    const offered = await exchange("receive", undefined, approvedDigest);
    const fingerprint = this.identity().fingerprint;
    if (epoch !== this.epoch) throw new Error("Connection changed; fresh approval required.");
    const network = networkScope !== undefined;
    const payload = network ? checkNetworkOffer(offered, handoffId, approvedDigest!, fingerprint, networkScope, Date.now())
      : approvedDigest ? checkInventoryOffer(offered, handoffId, approvedDigest, fingerprint, Date.now()) : offered.payload;
    const inventory = !network && approvedDigest ? payload.inventory : undefined;
    const payloadFields = new Set(["schema", "handoffId", "ownerScope", "jobId", "baselineId", "baselineManifestDigest", "policy", "sourceReceiptDigest", "observedAt", "recipientFingerprint", "approvalId", "authority", "findings"]);
    if (!network && !inventory && (!payload || payload.schema !== "spiderclaw-jacob-findings/1" ||
        Object.keys(payload).some(k => !payloadFields.has(k)) ||
        payload.handoffId !== handoffId || payload.recipientFingerprint !== fingerprint ||
        payload.authority !== "advisory-only" || !Array.isArray(payload.findings) ||
        payload.findings.length < 1 || payload.findings.length > 3 ||
        createHash("sha256").update(JSON.stringify(payload)).digest("hex") !== offered.payloadDigest)) throw new Error("Unverified Jacob findings.");
    const allowed = ["artifactId", "expectedDigest", "actualDigest", "verification", "sourceRef"];
    for (const f of inventory || network ? [] : payload.findings) {
      if (Object.keys(f).some(k => !allowed.includes(k)) ||
          !["readonly-command", "networking-skills", "v2-executor"].includes(f.artifactId) ||
          f.sourceRef !== `${payload.baselineId}:${f.artifactId}` ||
          !["verified", "drift", "unavailable"].includes(f.verification) ||
          !/^[a-f0-9]{64}$/.test(f.expectedDigest) ||
          !(f.actualDigest === null || /^[a-f0-9]{64}$/.test(f.actualDigest))) throw new Error("Unsafe findings shape.");
    }
    const disposition = network ? "network-reviewed" : inventory ? "inventory-reviewed" : payload.findings.some((f: { verification: string }) => f.verification === "unavailable")
      ? "review-unavailable" : payload.findings.some((f: { verification: string }) => f.verification === "drift") ? "review-drift" : "no-drift-observed";
    // Persist before acknowledging receipt. This file is new custody, not v1 history.
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    const file = await fs.open(path.join(directory, `${network ? `network-${handoffId}` : inventory ? `inventory-${handoffId}` : `${handoffId}-${randomUUID()}`}.json`), "wx", 0o600)
      .catch(error => { if ((inventory || network) && error.code === "EEXIST") throw new Error("This handoff is already retained; duplicate not accepted."); throw error; });
    try { await file.writeFile(JSON.stringify({ payload, payloadDigest: offered.payloadDigest, disposition,
      ...(network ? { retention: "offered metadata retained; acknowledgement requires separate live Hub confirmation" } : {}) })); await file.sync(); }
    finally { await file.close(); }
    if (network) {
      const dir = await fs.open(directory, "r");
      try { await dir.sync(); } finally { await dir.close(); }
    }
    if (epoch !== this.epoch) throw new Error("Connection changed; retained historical offer only, not acknowledged.");
    const acknowledgement = await exchange("acknowledge", disposition, offered.payloadDigest);
    const ack = acknowledgement.acknowledgement;
    if (acknowledgement.status !== "recipient-acknowledged" || !ack ||
        ack.handoffId !== handoffId || ack.payloadDigest !== offered.payloadDigest ||
        ack.recipientFingerprint !== fingerprint ||
        ack.approvalId !== payload.approvalId || ack.response?.disposition !== disposition ||
        ack.response?.authority !== "advisory-only") throw new Error("Acknowledgement reply invalid; inspect the Hub's retained record.");
    if (epoch !== this.epoch) throw new Error("Connection changed; fresh approval required.");
    if (network) {
      this.network = { api, id: handoffId, digest: offered.payloadDigest, payload };
      // Recheck liveness and revocation after acknowledgement before displaying.
      const live = await this.networkStatus();
      if (live.status !== "connected" || epoch !== this.epoch) throw new Error("Network report no longer connected.");
      return { disposition, status: "recipient-acknowledged", network: payload };
    }
    return { disposition, status: acknowledgement.status, authority: "advisory-only", source: "Jacob local deterministic review",
      ...(inventory ? { inventory, workspaceScope: payload.workspaceScope } : { findings: payload.findings }) };
  }
}
