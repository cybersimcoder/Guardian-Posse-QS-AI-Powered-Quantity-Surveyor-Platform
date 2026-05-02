import crypto from "crypto";

const DEV_FALLBACK_KEY = "fallback-dev-key-not-for-production-use";

function deriveKey(): Buffer {
  const raw = process.env.PLATFORM_ENCRYPTION_KEY;
  if (!raw) {
    // Fail-closed in production. In dev, allow the fallback so local boots work,
    // but log a loud warning so operators see the gap.
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "PLATFORM_ENCRYPTION_KEY is not set. Refusing to encrypt with the dev fallback key in production."
      );
    }
    console.warn(
      "[dbCrypto] PLATFORM_ENCRYPTION_KEY not set — using dev fallback key. DO NOT use in production."
    );
    return crypto.createHash("sha256").update(DEV_FALLBACK_KEY).digest();
  }
  return crypto.createHash("sha256").update(raw).digest();
}

export function encrypt(plaintext: string): string {
  const key = deriveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decrypt(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 3) throw new Error("Invalid ciphertext format");
  const [ivB64, authTagB64, encB64] = parts;
  const key = deriveKey();
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(authTagB64, "base64");
  const enc = Buffer.from(encB64, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}
