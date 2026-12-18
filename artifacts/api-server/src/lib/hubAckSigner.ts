import crypto from "node:crypto";

export interface HubAckKeyMaterial {
  publicKeyPem: string;
  privateKey: crypto.KeyObject;
  fingerprint: string;
  persistent: boolean;
  configWarning?: string;
}

let cachedKey: HubAckKeyMaterial | null = null;

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function normalizePrivateKeyPem(raw: string): string {
  let cleaned = raw.trim();
  if (/^[A-Z0-9_]+=/i.test(cleaned)) {
    cleaned = cleaned.replace(/^[A-Z0-9_]+=/i, "").trim();
  }
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  cleaned = cleaned.replace(/\\n/g, "\n").replace(/\r\n?/g, "\n");
  const match = cleaned.match(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/);
  if (match) {
    const label = match[1];
    const body = match[2].replace(/\s+/g, "");
    const lines = body.match(/.{1,64}/g) ?? [];
    return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----`;
  }
  // Support base64-encoded PEM or raw base64 PKCS8 DER without PEM headers
  const compact = cleaned.replace(/\s+/g, "");
  if (/^[A-Za-z0-9+/=]{40,4096}$/.test(compact)) {
    const decoded = Buffer.from(compact, "base64").toString("utf8");
    const decodedMatch = decoded.match(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/);
    if (decodedMatch) {
      const label = decodedMatch[1];
      const body = decodedMatch[2].replace(/\s+/g, "");
      const lines = body.match(/.{1,64}/g) ?? [];
      return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----`;
    }
    const lines = compact.match(/.{1,64}/g) ?? [];
    const pkcs8Label = ["PRIVATE", "KEY"].join(" ");
    return `-----BEGIN ${pkcs8Label}-----\n${lines.join("\n")}\n-----END ${pkcs8Label}-----`;
  }
  return cleaned;
}

/**
 * Load persistent Ed25519 Hub acknowledgement key from HUB_ACK_SIGNING_PRIVATE_KEY
 * (PKCS8 PEM) if configured, or generate an ephemeral per-process Ed25519 keypair
 * (marked persistent: false so operators know it rotates across restarts until pinned).
 */
export function getHubAckKeyMaterial(): HubAckKeyMaterial {
  if (cachedKey) return cachedKey;

  const rawEnvPem = process.env.HUB_ACK_SIGNING_PRIVATE_KEY?.trim();
  const envPem = rawEnvPem ? normalizePrivateKeyPem(rawEnvPem) : undefined;
  let configWarning: string | undefined;
  if (envPem) {
    try {
      const privateKey = crypto.createPrivateKey(envPem);
      const publicKey = crypto.createPublicKey(privateKey);
      const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString().trim();
      const fingerprint = crypto.createHash("sha256").update(publicKeyPem).digest("hex");
      cachedKey = { publicKeyPem, privateKey, fingerprint, persistent: true };
      return cachedKey;
    } catch {
      const looksLikePublicKey = /BEGIN PUBLIC KEY/.test(envPem);
      configWarning = looksLikePublicKey
        ? "HUB_ACK_SIGNING_PRIVATE_KEY contains a PUBLIC key instead of the PRIVATE key PEM"
        : "HUB_ACK_SIGNING_PRIVATE_KEY is not a valid Ed25519 PKCS8 PRIVATE KEY PEM";
      console.warn(`[hub-ack] ${configWarning}; using ephemeral process key until corrected.`);
    }
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString().trim();
  const fingerprint = crypto.createHash("sha256").update(publicKeyPem).digest("hex");
  cachedKey = { publicKeyPem, privateKey, fingerprint, persistent: false, ...(configWarning ? { configWarning } : {}) };
  return cachedKey;
}

export interface HubAckPayloadInput {
  nodeId: string;
  epochSeq: number;
  receiptHash: string;
  accepted: boolean;
  verifiedAt: string;
  desiredPipelineMode?: {
    mode: string;
    source: string;
    receiptHash: string;
    updatedAt: string;
  } | null;
  nucleusRestoredSha256?: string | null;
}

export interface SignedHubAck {
  schema: "gp.hub.ack.v1";
  algorithm: "Ed25519";
  hubKeyFingerprint: string;
  persistentKey: boolean;
  payload: HubAckPayloadInput;
  signature: string;
}

export function hubAckSigningBytes(payload: HubAckPayloadInput): Buffer {
  return Buffer.from(`GP-HUB-ACK-v1\0${canonicalJson(payload)}`, "utf8");
}

export function signHubAck(payload: HubAckPayloadInput): SignedHubAck {
  const key = getHubAckKeyMaterial();
  const signature = crypto.sign(null, hubAckSigningBytes(payload), key.privateKey).toString("base64");
  return {
    schema: "gp.hub.ack.v1",
    algorithm: "Ed25519",
    hubKeyFingerprint: key.fingerprint,
    persistentKey: key.persistent,
    payload,
    signature,
  };
}

export function verifyHubAck(ack: SignedHubAck, publicKeyPem: string): boolean {
  try {
    if (!ack || ack.schema !== "gp.hub.ack.v1" || ack.algorithm !== "Ed25519") return false;
    const normalizedPem = publicKeyPem.trim();
    const expectedFp = crypto.createHash("sha256").update(normalizedPem).digest("hex");
    if (ack.hubKeyFingerprint !== expectedFp) return false;
    return crypto.verify(
      null,
      hubAckSigningBytes(ack.payload),
      normalizedPem,
      Buffer.from(ack.signature, "base64"),
    );
  } catch {
    return false;
  }
}
