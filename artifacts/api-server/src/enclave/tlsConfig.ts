import fs from "node:fs";
import type { ServerOptions } from "node:https";

type Env = NodeJS.ProcessEnv;

const PATH_KEYS = [
  "CUI_TLS_CERT_PATH",
  "CUI_TLS_KEY_PATH",
  "CUI_TLS_CLIENT_CA_PATH",
] as const;

const PEM_KEYS = [
  "CUI_TLS_CERT_PEM",
  "CUI_TLS_KEY_PEM",
  "CUI_TLS_CLIENT_CA_PEM",
] as const;

function present(env: Env, key: string): boolean {
  return Boolean(env[key]?.trim());
}

function requireCompleteMode(env: Env, keys: readonly string[], label: string): void {
  const populated = keys.filter(key => present(env, key));
  if (populated.length > 0 && populated.length !== keys.length) {
    const missing = keys.filter(key => !present(env, key));
    throw new Error(`CUI mutual TLS ${label} configuration is incomplete; missing ${missing.join(", ")}`);
  }
}

function assertPem(label: string, value: string, marker: string): Buffer {
  if (!value.includes(`-----BEGIN ${marker}-----`) || !value.includes(`-----END ${marker}-----`)) {
    throw new Error(`CUI mutual TLS ${label} is not a valid PEM envelope`);
  }
  return Buffer.from(value);
}

export function loadCuiTlsConfig(env: Env = process.env): ServerOptions | null {
  requireCompleteMode(env, PATH_KEYS, "path");
  requireCompleteMode(env, PEM_KEYS, "secret");

  const pathMode = PATH_KEYS.every(key => present(env, key));
  const pemMode = PEM_KEYS.every(key => present(env, key));
  if (pathMode && pemMode) {
    throw new Error("CUI mutual TLS must use either PEM secrets or file paths, never both");
  }
  if (!pathMode && !pemMode) return null;

  const cert = pemMode
    ? assertPem("server certificate", env.CUI_TLS_CERT_PEM!, "CERTIFICATE")
    : fs.readFileSync(env.CUI_TLS_CERT_PATH!);
  const key = pemMode
    ? assertPem("server private key", env.CUI_TLS_KEY_PEM!, "PRIVATE KEY")
    : fs.readFileSync(env.CUI_TLS_KEY_PATH!);
  const ca = pemMode
    ? assertPem("client CA certificate", env.CUI_TLS_CLIENT_CA_PEM!, "CERTIFICATE")
    : fs.readFileSync(env.CUI_TLS_CLIENT_CA_PATH!);

  return {
    cert,
    key,
    ca,
    requestCert: true,
    rejectUnauthorized: true,
    minVersion: "TLSv1.2",
  };
}

export function isCuiTlsConfigured(env: Env = process.env): boolean {
  return (
    PATH_KEYS.every(key => present(env, key)) ||
    PEM_KEYS.every(key => present(env, key))
  );
}

export function parseCuiUiOrigins(
  raw: string | undefined,
  nodeEnv = process.env.NODE_ENV,
): Set<string> {
  const origins = new Set<string>();
  for (const value of (raw ?? "").split(",").map(item => item.trim()).filter(Boolean)) {
    if (value === "*") throw new Error("CUI_UI_ORIGINS cannot contain a wildcard");
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error(`CUI_UI_ORIGINS contains an invalid origin: ${value}`);
    }
    if (url.origin !== value || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      throw new Error(`CUI_UI_ORIGINS must contain exact origins without paths: ${value}`);
    }
    const isLocalDevelopment =
      nodeEnv !== "production" &&
      url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1");
    if (url.protocol !== "https:" && !isLocalDevelopment) {
      throw new Error(`CUI_UI_ORIGINS requires HTTPS outside local development: ${value}`);
    }
    origins.add(url.origin);
  }
  return origins;
}