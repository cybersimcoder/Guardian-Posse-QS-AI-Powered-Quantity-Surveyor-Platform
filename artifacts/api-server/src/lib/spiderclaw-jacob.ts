import { createHash, createPublicKey, verify } from "node:crypto";
import { z } from "zod";

export const jacobRequest = z.object({
  handoffId: z.string().uuid(),
  nonce: z.string().uuid(),
  timestamp: z.number().int(),
  operation: z.enum(["receive", "acknowledge", "status"]),
  disposition: z.enum(["no-drift-observed", "review-drift", "review-unavailable", "inventory-reviewed", "network-reviewed"]).optional(),
  payloadDigest: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  signature: z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/).max(128),
}).strict();
export type JacobRequest = z.infer<typeof jacobRequest>;
export type JacobConnection = {
  publicKey: string; fingerprint: string; approvedAt: string; approvalId: string;
  credentialDigest: string | null; revokedAt?: string;
  nonces: string[]; payloadDigest?: string; acknowledgedAt?: string;
  response?: { source: "Jacob local deterministic review"; authority: "advisory-only"; disposition: string };
};
export function jacobKey(pem: string) {
  if (pem.length > 1024 || !pem.startsWith("-----BEGIN PUBLIC KEY-----") || pem.includes("PRIVATE")) throw new Error("Invalid Jacob public key.");
  const key = createPublicKey(pem);
  if (key.asymmetricKeyType !== "ed25519") throw new Error("Jacob requires an Ed25519 public key.");
  const publicKey = key.export({ type: "spki", format: "pem" }).toString();
  return { publicKey, fingerprint: createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex") };
}
export function jacobPreimage(input: Omit<JacobRequest, "signature">) {
  return JSON.stringify({
    schema: "spiderclaw-jacob-request/1", handoffId: input.handoffId,
    nonce: input.nonce, timestamp: input.timestamp, operation: input.operation,
    disposition: input.disposition ?? null, payloadDigest: input.payloadDigest ?? null,
  });
}
export function verifyJacob(input: JacobRequest, connection: JacobConnection, now: number) {
  return Math.abs(now - input.timestamp) <= 60_000 &&
    !connection.nonces.includes(input.nonce) &&
    verify(null, Buffer.from(jacobPreimage(input)), connection.publicKey, Buffer.from(input.signature, "base64"));
}
