/**
 * TobenSdkAdapter — NeurPacSdkMinimal adapter for Toben's codebook SDK
 *
 * THIS IS THE SWAP POINT.
 *
 * The NeurPacPCMOrchestrator takes any NeurPacSdkMinimal-compatible object
 * and layers all 12 PCM innovations on top.  Once Toben provides an SDK
 * (HTTP endpoint, WASM module, or native library), implement the three methods
 * below and every PCM innovation — wear oracle, phase coherence, evolution
 * engine, CRTA chain, etc. — works automatically with real codebooks.
 *
 * ┌─────────────────────────────────────────────────────────────────────────┐
 * │  TOBEN INTEGRATION CHECKLIST (3 things to fill in)                     │
 * │                                                                         │
 * │  1. encode(block): POST block.bytes to Toben's encode endpoint;         │
 * │     return the codebook codeword + CRTA tag.                            │
 * │                                                                         │
 * │  2. decode(codeword): POST codeword.bits + codebookId to Toben's        │
 * │     decode endpoint; return the reconstructed source block.             │
 * │                                                                         │
 * │  3. getCodebookId(): return the active codebook's identifier string     │
 * │     (e.g. "toben-c2-urban-v1").                                         │
 * │                                                                         │
 * │  Everything else — CRTA chain, PCM wear, evolution, norm binding,       │
 * │  PUF key, geodesic routing — is handled by NeurPacPCMOrchestrator.      │
 * └─────────────────────────────────────────────────────────────────────────┘
 *
 * Live mode activates when TOBEN_SDK_URL (Node env var) is set and Toben's
 * endpoint responds to a probe.  Otherwise the adapter runs in surrogate mode
 * using a deterministic hash-based codec so the full PCM pipeline stays hot
 * and testable without any external dependency.
 *
 * HONESTY NOTE:
 *   Surrogate mode is NOT Toben's codec.  Every metric produced in surrogate
 *   mode is illustrative of the pipeline, not a NeurPac performance claim.
 *   The mode badge ("LIVE / SURROGATE") must always be visible in the UI.
 */

import { bytesToHex } from "@workspace/verigate-contract";
import type { NeurPacSdkMinimal, NeurPacSourceBlock, NeurPacCodeword } from "./types.js";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export interface TobenAdapterConfig {
  /**
   * HTTP base URL of Toben's encode/decode service.
   * Required for live mode.  If absent or unreachable, falls back to surrogate.
   * Set via TOBEN_SDK_URL environment variable in production.
   *
   * TODO (Toben): provide this endpoint.
   * Expected contract:
   *   POST {endpoint}/encode  body: { bytes: hex, sensorId, timestampMs }
   *   POST {endpoint}/decode  body: { bits, codebookId, version, sequence, crtaTag }
   */
  endpoint?: string;

  /**
   * API key for the Toben service (if required).
   * Set via TOBEN_SDK_API_KEY environment variable — never hard-code.
   * TODO (Toben): confirm authentication scheme.
   */
  apiKey?: string;

  /**
   * Codebook identifier to request from Toben's service.
   * Examples: "toben-c2-urban-v1", "toben-c2-desert-v1"
   * TODO (Toben): confirm available codebook IDs.
   */
  codebookId?: string;

  /**
   * Codebook version string.
   * TODO (Toben): confirm versioning scheme.
   */
  codebookVersion?: number;

  /**
   * Timeout in ms for Toben endpoint calls.  Default: 2000 ms.
   * C2 latency budget is tight — keep this low.
   */
  timeoutMs?: number;
}

// ---------------------------------------------------------------------------
// Connection status (returned by TobenSdkAdapter.probe())
// ---------------------------------------------------------------------------

export interface TobenConnectionStatus {
  mode: "live" | "surrogate";
  live: boolean;
  codebookId: string;
  codebookVersion: number;
  endpointReachable: boolean;
  probedAtMs: number;
  reason?: string;  // why surrogate if live=false
}

// ---------------------------------------------------------------------------
// TobenSdkAdapter
// ---------------------------------------------------------------------------

export class TobenSdkAdapter implements NeurPacSdkMinimal {
  private _mode: "live" | "surrogate";
  private _codebookId: string;
  private _codebookVersion: number;
  private _endpoint: string | undefined;
  private _apiKey: string | undefined;
  private _timeoutMs: number;

  // Surrogate codec state — pure JS, no hardware
  private _surrogateSeq = 0;
  private _surrogateCodebook: string[];

  constructor(config: TobenAdapterConfig = {}) {
    const envUrl = typeof process !== "undefined"
      ? process.env["TOBEN_SDK_URL"]
      : undefined;
    const envKey = typeof process !== "undefined"
      ? process.env["TOBEN_SDK_API_KEY"]
      : undefined;

    this._endpoint  = config.endpoint ?? envUrl;
    this._apiKey    = config.apiKey ?? envKey;
    this._timeoutMs = config.timeoutMs ?? 2000;
    this._codebookId      = config.codebookId ?? (this._endpoint ? "toben-c2-live" : "surrogate-c2-v1");
    this._codebookVersion = config.codebookVersion ?? 1;

    // Live mode requires a configured endpoint
    this._mode = this._endpoint ? "live" : "surrogate";

    // Build a deterministic surrogate codebook (32 patterns × 16 hex chars)
    // Each entry is a fixed-point in the latent space seeded from its index.
    this._surrogateCodebook = Array.from({ length: 32 }, (_, i) =>
      // deterministic but varied: xor cascade across 8 bytes
      Array.from({ length: 8 }, (_, j) =>
        ((i * 37 + j * 13 + 0xA5) & 0xFF).toString(16).padStart(2, "0")
      ).join("")
    );
  }

  // ── NeurPacSdkMinimal interface ──────────────────────────────────────────

  /**
   * Encode a source block into a codeword.
   *
   * LIVE MODE:  calls POST {endpoint}/encode
   *   TODO (Toben): implement the encode endpoint.
   *   Request body:  { bytes: hex-string, sensorId, timestampMs }
   *   Response body: { bits, codebookId, codebookVersion, crtaTag, sequence }
   *
   * SURROGATE:  deterministic hash-based nearest-neighbour lookup.
   *   Not NeurPac — no performance claims.
   */
  async encode(block: NeurPacSourceBlock): Promise<NeurPacCodeword> {
    if (this._mode === "live" && this._endpoint) {
      return this._liveEncode(block);
    }
    return this._surrogateEncode(block);
  }

  /**
   * Decode a codeword back to a source block.
   *
   * LIVE MODE:  calls POST {endpoint}/decode
   *   TODO (Toben): implement the decode endpoint.
   *   Request body:  { bits, codebookId, version, sequence, crtaTag }
   *   Response body: { bytes: hex-string, sensorId, timestampMs }
   *
   * SURROGATE:  reverse lookup from the surrogate codebook.
   */
  async decode(codeword: NeurPacCodeword): Promise<NeurPacSourceBlock> {
    if (this._mode === "live" && this._endpoint) {
      return this._liveDecode(codeword);
    }
    return this._surrogateDecode(codeword);
  }

  /** Returns the active codebook identifier. */
  getCodebookId(): string {
    return this._codebookId;
  }

  /** Returns the active codebook version. */
  getCodebookVersion(): number {
    return this._codebookVersion;
  }

  // ── Mode / status ────────────────────────────────────────────────────────

  get mode(): "live" | "surrogate" {
    return this._mode;
  }

  get isLive(): boolean {
    return this._mode === "live";
  }

  /**
   * Probe the configured endpoint and return a detailed connection status.
   * Call this on startup to surface the mode badge in the UI.
   *
   * If no endpoint is configured, returns surrogate immediately.
   * If the endpoint is configured but unreachable, falls back to surrogate
   * and records the reason.
   */
  async probe(): Promise<TobenConnectionStatus> {
    const base: TobenConnectionStatus = {
      mode:               "surrogate",
      live:               false,
      codebookId:         this._codebookId,
      codebookVersion:    this._codebookVersion,
      endpointReachable:  false,
      probedAtMs:         Date.now(),
    };

    if (!this._endpoint) {
      return { ...base, reason: "TOBEN_SDK_URL not set — running in surrogate mode" };
    }

    try {
      const ac = new AbortController();
      const t  = setTimeout(() => ac.abort(), this._timeoutMs);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (this._apiKey) headers["Authorization"] = `Bearer ${this._apiKey}`;

      // TODO (Toben): expose a /health or /ping endpoint.
      const r = await fetch(`${this._endpoint}/health`, { signal: ac.signal, headers });
      clearTimeout(t);

      if (r.ok) {
        this._mode        = "live";
        this._codebookId  = "toben-c2-live";
        return { ...base, mode: "live", live: true, endpointReachable: true, codebookId: "toben-c2-live" };
      }
      return { ...base, reason: `endpoint /health returned HTTP ${r.status}` };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ...base, reason: `endpoint unreachable: ${msg}` };
    }
  }

  // ── Live mode helpers ────────────────────────────────────────────────────

  private async _liveEncode(block: NeurPacSourceBlock): Promise<NeurPacCodeword> {
    const ac = new AbortController();
    const t  = setTimeout(() => ac.abort(), this._timeoutMs);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (this._apiKey) headers["Authorization"] = `Bearer ${this._apiKey}`;

      const resp = await fetch(`${this._endpoint}/encode`, {
        method:  "POST",
        headers,
        signal:  ac.signal,
        body: JSON.stringify({
          bytes:       bytesToHex(block.bytes),
          sensorId:    block.sensorId,
          timestampMs: block.timestampMs,
          seq:         this._surrogateSeq,
        }),
      });
      clearTimeout(t);

      if (!resp.ok) {
        console.warn(`[TobenSdkAdapter] encode HTTP ${resp.status} — falling back to surrogate`);
        return this._surrogateEncode(block);
      }

      // TODO (Toben): if your response field names differ from the contract
      // below, adjust the mapping here:
      const json = await resp.json() as {
        bits: string; codebookId: string; version: number;
        sequence: number; crtaTag: string;
      };
      return {
        bits:       json.bits,
        codebookId: json.codebookId,
        version:    json.version,
        sequence:   json.sequence,
        crtaTag:    json.crtaTag,
      };
    } catch (err: unknown) {
      clearTimeout(t);
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[TobenSdkAdapter] encode error (${msg}) — falling back to surrogate`);
      return this._surrogateEncode(block);
    }
  }

  private async _liveDecode(codeword: NeurPacCodeword): Promise<NeurPacSourceBlock> {
    const ac = new AbortController();
    const t  = setTimeout(() => ac.abort(), this._timeoutMs);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (this._apiKey) headers["Authorization"] = `Bearer ${this._apiKey}`;

      const resp = await fetch(`${this._endpoint}/decode`, {
        method:  "POST",
        headers,
        signal:  ac.signal,
        body: JSON.stringify({
          bits:       codeword.bits,
          codebookId: codeword.codebookId,
          version:    codeword.version,
          sequence:   codeword.sequence,
          crtaTag:    codeword.crtaTag,
        }),
      });
      clearTimeout(t);

      if (!resp.ok) {
        console.warn(`[TobenSdkAdapter] decode HTTP ${resp.status} — falling back to surrogate`);
        return this._surrogateDecode(codeword);
      }

      // TODO (Toben): if your response field names differ from the contract
      // below, adjust the mapping here:
      const json = await resp.json() as {
        bytes: string; sensorId: string; timestampMs: number;
      };
      const hexStr = json.bytes ?? "";
      const bytes  = new Uint8Array(hexStr.length / 2);
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(hexStr.slice(i * 2, i * 2 + 2), 16);
      }
      return { bytes, sensorId: json.sensorId, timestampMs: json.timestampMs };
    } catch (err: unknown) {
      clearTimeout(t);
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[TobenSdkAdapter] decode error (${msg}) — falling back to surrogate`);
      return this._surrogateDecode(codeword);
    }
  }

  // ── Surrogate helpers ────────────────────────────────────────────────────

  private async _surrogateEncode(block: NeurPacSourceBlock): Promise<NeurPacCodeword> {
    // Nearest-neighbour lookup in the surrogate codebook via Hamming distance
    const bw  = hammingWeightSurrogate(block.bytes);
    const idx = (bw + block.bytes.length) % this._surrogateCodebook.length;
    // Codeword is 5 bits: index mod 32, encoded as hex
    const bits = (idx & 0x1F).toString(16).padStart(2, "0");
    const seq  = ++this._surrogateSeq;

    // Derive a CRTA tag (simplified — full PCM-VI/IV layering done by orchestrator)
    const material = JSON.stringify({ codebookId: this._codebookId, bits, seq });
    const crtaTag  = simpleSha256Hex(material);

    return {
      bits,
      codebookId:  this._codebookId,
      version:     this._codebookVersion,
      sequence:    seq,
      crtaTag,
    };
  }

  private async _surrogateDecode(codeword: NeurPacCodeword): Promise<NeurPacSourceBlock> {
    const idx = parseInt(codeword.bits, 16) % this._surrogateCodebook.length;
    const pattern = this._surrogateCodebook[idx];
    // Reconstruct as 8-byte block from the codebook pattern
    const bytes = new Uint8Array(8);
    for (let i = 0; i < 8; i++) {
      bytes[i] = parseInt(pattern.slice(i * 2, i * 2 + 2), 16);
    }
    return {
      bytes,
      sensorId:    "surrogate-decoder",
      timestampMs: Date.now(),
    };
  }
}

// ---------------------------------------------------------------------------
// Minimal surrogate helpers (no node:crypto — deterministic string hash)
// ---------------------------------------------------------------------------

function hammingWeightSurrogate(b: Uint8Array): number {
  let w = 0;
  for (const byte of b) { let x = byte; while (x) { w += x & 1; x >>>= 1; } }
  return w;
}

/** FNV-1a 32-bit → zero-padded 8-char hex string (not cryptographic; for surrogate only) */
function simpleSha256Hex(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (Math.imul(h, 0x01000193) >>> 0);
  }
  // Extend to 64 chars by repeating the round with different seeds
  const rounds = Array.from({ length: 8 }, (_, i) => {
    let r = h ^ (i * 0x9e3779b9);
    for (let j = 0; j < s.length; j++) { r ^= s.charCodeAt(j) + i; r = (Math.imul(r, 0x01000193) >>> 0); }
    return (r >>> 0).toString(16).padStart(8, "0");
  });
  return rounds.join("");
}

// ---------------------------------------------------------------------------
// Factory helpers
// ---------------------------------------------------------------------------

/**
 * createTobenC2Adapter — creates a C2-tuned adapter.
 *
 * Reads TOBEN_SDK_URL and TOBEN_SDK_API_KEY from environment.
 * Call `.probe()` immediately after construction to determine live vs. surrogate.
 *
 * Usage (server-side):
 *   const sdk  = createTobenC2Adapter();
 *   const stat = await sdk.probe();
 *   const orch = createSurrogateOrchestrator(sdk);
 *   // ... use orch.encode(block) in your route handler
 */
export function createTobenC2Adapter(overrides: Partial<TobenAdapterConfig> = {}): TobenSdkAdapter {
  return new TobenSdkAdapter({
    codebookId:      "toben-c2-v1",
    codebookVersion: 1,
    timeoutMs:       2000,
    ...overrides,
  });
}
