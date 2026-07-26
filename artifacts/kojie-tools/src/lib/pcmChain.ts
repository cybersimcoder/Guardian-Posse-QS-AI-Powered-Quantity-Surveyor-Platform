export interface PcmEvent {
  id: string;
  tag: string;
  fullTag: string;
  chainHead: string;
  label: string;
  timestamp: number;
  delta: number;
}

export async function initChainKey(): Promise<CryptoKey> {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  return crypto.subtle.importKey(
    "raw", raw,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

export async function mintTag(
  key: CryptoKey,
  prevFullTag: string,
  label: string,
  ts: number,
): Promise<{ tag: string; fullTag: string; chainHead: string }> {
  const msg = `${prevFullTag}|${label}|${ts}`;
  const encoded = new TextEncoder().encode(msg);
  const sig = await crypto.subtle.sign("HMAC", key, encoded);
  const fullTag = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const tag = fullTag.slice(0, 8);

  const headBuf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(fullTag),
  );
  const chainHead = Array.from(new Uint8Array(headBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 8);

  return { tag, fullTag, chainHead };
}
