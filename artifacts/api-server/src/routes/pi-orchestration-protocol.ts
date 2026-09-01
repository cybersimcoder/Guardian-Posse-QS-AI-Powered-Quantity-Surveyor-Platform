import crypto from "node:crypto";
import { z } from "zod";

export const OPERATION_SCHEMAS = {
  "status.collect": z.object({}).strict(),
  "diagnostic.run": z.object({
    diagnostic: z.enum(["disk", "memory", "network", "services"]),
  }).strict(),
  "telemetry.flush": z.object({}).strict(),
  "config.validate": z.object({}).strict(),
  "agent.restart": z.object({
    service: z.enum(["gp-field-agent", "gp-relay-agent", "spiderclaw"]),
  }).strict(),
  "package.verify": z.object({ manifestPath: z.string().startsWith("/opt/guardian-posse/").max(240) }).strict(),
  "model.inventory": z.object({}).strict(),
  "model.warm": z.object({ model: z.string().regex(/^[a-zA-Z0-9_.:/-]{1,120}$/) }).strict(),
} as const;

export type PiOperation = keyof typeof OPERATION_SCHEMAS;

export interface PiCommandEnvelope {
  version: "gp.pi-command.v1";
  commandId: string;
  nodeId: string;
  sequence: number;
  operation: PiOperation;
  parameters: Record<string, unknown>;
  issuedAt: string;
  expiresAt: string;
  approvalReference: string;
  proposalHash: string | null;
}

export function parseOperation(operation: unknown, parameters: unknown) {
  if (typeof operation !== "string" || !(operation in OPERATION_SCHEMAS)) {
    throw new Error("operation_not_allowed");
  }
  const typed = operation as PiOperation;
  return { operation: typed, parameters: OPERATION_SCHEMAS[typed].parse(parameters ?? {}) };
}

export function canonicalCommand(command: PiCommandEnvelope): string {
  return JSON.stringify({
    approvalReference: command.approvalReference,
    commandId: command.commandId,
    expiresAt: command.expiresAt,
    issuedAt: command.issuedAt,
    nodeId: command.nodeId,
    operation: command.operation,
    parameters: command.parameters,
    proposalHash: command.proposalHash,
    sequence: command.sequence,
    version: command.version,
  });
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function credentialKey(): Buffer {
  const root = process.env.PLATFORM_ENCRYPTION_KEY;
  if (!root) throw new Error("PLATFORM_ENCRYPTION_KEY is required for Pi orchestration");
  return crypto.createHash("sha256").update(root).digest();
}

export function createNodeCredential(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function encryptNodeCredential(credential: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", credentialKey(), iv);
  const encrypted = Buffer.concat([cipher.update(credential, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(part => part.toString("base64url")).join(".");
}

export function decryptNodeCredential(value: string): string {
  const [iv, tag, encrypted] = value.split(".").map(part => Buffer.from(part, "base64url"));
  if (!iv || !tag || !encrypted) throw new Error("invalid_node_credential_ciphertext");
  const decipher = crypto.createDecipheriv("aes-256-gcm", credentialKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

export function signCommand(command: PiCommandEnvelope, credential: string): string {
  return crypto.createHmac("sha256", credential).update(canonicalCommand(command)).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}