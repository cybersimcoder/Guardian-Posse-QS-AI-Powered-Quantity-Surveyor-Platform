import crypto from "node:crypto";

export type NativeIngressBinding = {
  schema: "lsoa.native-ingress.v1"; sourceId: string; sourceKind: "text" | "file";
  sourceHash: string; inputBytes: number; expiresAt: number;
};
/** Optional legacy requests stay legacy. Only this exact binding can declare native ingress. */
export function parseNativeIngress(value: unknown, data: string, now = Date.now()): NativeIngressBinding | null {
  if (value === undefined) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid native ingress binding.");
  const binding = value as NativeIngressBinding;
  const keys = ["schema", "sourceId", "sourceKind", "sourceHash", "inputBytes", "expiresAt"];
  if (Object.keys(binding).length !== keys.length || Object.keys(binding).some(key => !keys.includes(key))
    || binding.schema !== "lsoa.native-ingress.v1"
    || typeof binding.sourceId !== "string"
    || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(binding.sourceId)
    || !["text", "file"].includes(binding.sourceKind)
    || binding.inputBytes !== Buffer.byteLength(data, "utf8")
    || binding.inputBytes < 1 || binding.inputBytes > 256 * 1024
    || binding.sourceHash !== crypto.createHash("sha256").update(data, "utf8").digest("hex")
    || !Number.isSafeInteger(binding.expiresAt) || binding.expiresAt <= now || binding.expiresAt > now + 10 * 60_000)
    throw new Error("Native ingress must bind fresh approval and the exact UTF-8 source bytes.");
  return binding;
}
