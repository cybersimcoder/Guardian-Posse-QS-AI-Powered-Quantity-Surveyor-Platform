import crypto from "node:crypto";

export const PI_INSTALL_TOKEN_TTL_MS = 30 * 60 * 1000;

function tokenSecret(): string | null {
  return process.env.SESSION_SECRET ?? null;
}

export function makePiInstallerToken(target: string): { token: string; expiresAt: string } | null {
  const secret = tokenSecret();
  if (!secret) return null;
  const exp = Date.now() + PI_INSTALL_TOKEN_TTL_MS;
  const sig = crypto.createHmac("sha256", secret).update(`${target}:${exp}`).digest("hex");
  const token = Buffer.from(JSON.stringify({ target, exp, sig })).toString("base64url");
  return { token, expiresAt: new Date(exp).toISOString() };
}

export function validatePiInstallerToken(
  tokenStr: string,
  target: string,
): true | { error: string; status: number } {
  const secret = tokenSecret();
  if (!secret) return { error: "Script token signing is not configured on this server.", status: 503 };
  try {
    const parsed = JSON.parse(Buffer.from(tokenStr, "base64url").toString()) as {
      target?: string;
      exp?: number;
      sig?: string;
    };
    if (!parsed.target || !parsed.exp || !parsed.sig) {
      return { error: "Malformed install token.", status: 400 };
    }
    if (Date.now() > parsed.exp) {
      return { error: "Install token expired. Generate a new link from the Kojie portal.", status: 401 };
    }
    const expected = crypto.createHmac("sha256", secret)
      .update(`${parsed.target}:${parsed.exp}`)
      .digest("hex");
    if (!crypto.timingSafeEqual(Buffer.from(parsed.sig), Buffer.from(expected)) || parsed.target !== target) {
      return { error: "Invalid or mismatched install token.", status: 403 };
    }
    return true;
  } catch {
    return { error: "Malformed install token.", status: 400 };
  }
}