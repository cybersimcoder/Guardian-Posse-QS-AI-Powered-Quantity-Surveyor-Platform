import { createHash, createPublicKey } from "node:crypto";

/** Shared protocol primitives; deliberately no router registration or database work. */
export const canonicalJson = (value: unknown): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value as Record<string, unknown>).sort().map(k => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`).join(",")}}`;
};
export const canonicalProjectScope = (projectId: number) => ({ tenantId: `project:${projectId}`, projectId });
export function canonicalEd25519PublicKey(publicKeyPem: string) {
  const normalized = publicKeyPem.replace(/\r\n/g, "\n");
  if (!/^-----BEGIN PUBLIC KEY-----\n[\s\S]+\n-----END PUBLIC KEY-----\n?$/.test(normalized)) throw new Error("public SPKI PEM required");
  if ((normalized.match(/-----BEGIN /g) ?? []).length !== 1 || (normalized.match(/-----END /g) ?? []).length !== 1) throw new Error("invalid PEM armor");
  const key = createPublicKey(normalized);
  if (key.asymmetricKeyType !== "ed25519") throw new Error("Ed25519 public key required");
  const canonicalPublicKeyPem = String(key.export({ type: "spki", format: "pem" }));
  return { canonicalPublicKeyPem, fingerprint: createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex") };
}