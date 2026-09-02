/**
 * NucleusClient — sends heartbeats + CRTA receipts to the hosted Nucleus API.
 *
 * Raw data never leaves the VPS. Only:
 *   - Heartbeat events (mode, nodeId, uptime, session stats)
 *   - CRTA chain receipts (sessionId, chainHead, blockCount, compressionRatio)
 * are sent to Nucleus. The compressed payload and sessionKey stay on-node.
 */

export interface NucleusClientConfig {
  nucleusApiUrl:       string;     // e.g. https://your-server.replit.app/api-server
  nodeId:              string;
  nodeLabel:           string;
  mode:                "encoder" | "decoder";
  platformToken?:      string;
  heartbeatIntervalMs: number;
}

export interface HeartbeatPayload {
  nodeId:          string;
  nodeLabel:       string;
  mode:            "encoder" | "decoder";
  ts:              string;
  uptimeMs:        number;
  sessionsTotal:   number;
  blocksTotal:     number;
  lastChainHead?:  string;
}

export interface ReceiptPayload {
  type:             string;   // "ENCODER-CRTA" | "DECODER-VERIFY"
  nodeId:           string;
  sessionId:        string;
  chainHead:        string;
  blockCount:       number;
  originalBytes:    number;
  compressionRatio?: number;
  chainValid?:      boolean;
  failedBlocks?:    string[];
  codebookArtifactDigest?: string | null;
  ts:               string;
}

export class NucleusClient {
  private cfg: NucleusClientConfig;
  private startMs: number;
  private sessionsTotal  = 0;
  private blocksTotal    = 0;
  private lastChainHead?: string;
  private timer?: ReturnType<typeof setInterval>;

  constructor(cfg: NucleusClientConfig) {
    this.cfg     = cfg;
    this.startMs = Date.now();
  }

  start(): void {
    if (this.timer) return;
    void this.sendHeartbeat();
    this.timer = setInterval(() => { void this.sendHeartbeat(); }, this.cfg.heartbeatIntervalMs);
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = undefined; }
  }

  recordSession(blockCount: number, chainHead: string): void {
    this.sessionsTotal += 1;
    this.blocksTotal   += blockCount;
    this.lastChainHead  = chainHead;
  }

  async sendHeartbeat(): Promise<void> {
    const payload: HeartbeatPayload = {
      nodeId:         this.cfg.nodeId,
      nodeLabel:      this.cfg.nodeLabel,
      mode:           this.cfg.mode,
      ts:             new Date().toISOString(),
      uptimeMs:       Date.now() - this.startMs,
      sessionsTotal:  this.sessionsTotal,
      blocksTotal:    this.blocksTotal,
      lastChainHead:  this.lastChainHead,
    };
    try {
      await fetch(`${this.cfg.nucleusApiUrl}/api/nucleus/field/heartbeat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(this.cfg.platformToken ? { "x-platform-token": this.cfg.platformToken } : {}),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8_000),
      });
    } catch { /* non-fatal — field nodes may be intermittently connected */ }
  }

  async sendReceipt(receipt: Omit<ReceiptPayload, "nodeId" | "ts">): Promise<void> {
    const payload: ReceiptPayload = { ...receipt, nodeId: this.cfg.nodeId, ts: new Date().toISOString() };
    try {
      await fetch(`${this.cfg.nucleusApiUrl}/api/nucleus/field/receipt`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(this.cfg.platformToken ? { "x-platform-token": this.cfg.platformToken } : {}),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8_000),
      });
    } catch { /* non-fatal */ }
  }
}
