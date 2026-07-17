/**
 * nucleusKeyProvisioner.ts
 *
 * Generates NUCLEUS^RTOS SDK credentials:
 *   - NUCLEUS_API_KEY  ("gp_live_<nonce>_<secret>") — shown once, hashed at rest
 *   - NUCLEUS_NPM_TOKEN ("npm_<nonce>_<secret>")     — shown once, hashed at rest
 *
 * Neither secret is ever stored.  Only the SHA-256 hash is persisted.
 */

import crypto from "node:crypto";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface NucleusKeyMaterial {
  keyId:          string;   // "npk_<8hex>" — public identifier stored in DB
  apiKey:         string;   // "gp_live_<8hex>_<32hex>" — shown ONCE, never stored
  apiKeyHash:     string;   // SHA-256(apiKey) — stored in DB
  npmToken:       string;   // "npm_<8hex>_<24hex>"      — shown ONCE, never stored
  npmTokenHash:   string;   // SHA-256(npmToken) — stored in DB
}

export interface NucleusEndpoints {
  vpsIn:  string;
  vpsPt:  string;
  vpsCo:  string;
}

// ── Production VPS³ endpoint constants ───────────────────────────────────────

export const NUCLEUS_ENDPOINTS: NucleusEndpoints = {
  vpsIn: process.env.VPS_IN_URL  ?? "https://api.kojie.works",
  vpsPt: process.env.VPS_PT_URL  ?? "https://api.otcomply.com",
  vpsCo: process.env.VPS_CO_URL  ?? "https://api.gpcybersecurity.com",
};

// ── Key generation ────────────────────────────────────────────────────────────

export function generateNucleusKey(): NucleusKeyMaterial {
  const nonce      = crypto.randomBytes(4).toString("hex");   // 8 hex
  const apiSecret  = crypto.randomBytes(16).toString("hex"); // 32 hex
  const npmSecret  = crypto.randomBytes(12).toString("hex"); // 24 hex

  const keyId      = `npk_${nonce}`;
  const apiKey     = `gp_live_${nonce}_${apiSecret}`;
  const npmToken   = `npm_${nonce}_${npmSecret}`;
  const apiKeyHash = sha256(apiKey);
  const npmTokenHash = sha256(npmToken);

  return { keyId, apiKey, apiKeyHash, npmToken, npmTokenHash };
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

// ── .env snippet generator ────────────────────────────────────────────────────

export interface EnvSnippetParams {
  apiKey:    string;
  npmToken:  string;
  endpoints: NucleusEndpoints;
}

export function generateEnvSnippet(p: EnvSnippetParams): string {
  return [
    `# NUCLEUS^RTOS SDK — generated ${new Date().toISOString()}`,
    `# ⚠ This key is shown ONCE. Store it in your secrets manager now.`,
    `#   Never commit this file to version control.`,
    ``,
    `NUCLEUS_API_KEY=${p.apiKey}`,
    `NUCLEUS_NPM_TOKEN=${p.npmToken}`,
    `VPS_IN_URL=${p.endpoints.vpsIn}`,
    `VPS_PT_URL=${p.endpoints.vpsPt}`,
    `VPS_CO_URL=${p.endpoints.vpsCo}`,
  ].join("\n");
}

// ── .npmrc snippet generator ─────────────────────────────────────────────────

export function generateNpmrc(npmToken: string): string {
  return [
    `# .npmrc — private Guardian Posse registry`,
    `# ⚠ Add to .gitignore. Never commit.`,
    `@guardian-posse:registry=https://npm.guardianposse.com`,
    `//npm.guardianposse.com/:_authToken=${npmToken}`,
  ].join("\n");
}
