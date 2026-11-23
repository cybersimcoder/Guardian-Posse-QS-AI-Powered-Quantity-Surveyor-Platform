import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { decrypt, encrypt } from "./dbCrypto.js";

let ready: Promise<void> | undefined;
async function ensureStore() {
  if (!process.env.PLATFORM_ENCRYPTION_KEY?.trim()) throw new Error("Relay encryption authority unavailable.");
  ready ??= pool.query(`CREATE TABLE IF NOT EXISTS gp_relay_credential_custody (
    binding_hash text PRIMARY KEY, envelope text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`).then(() => {}).catch(error => { ready = undefined; throw error; });
  await ready;
}
const bindingHash = (origin: string, relayId: string) =>
  createHash("sha256").update(JSON.stringify(["gp-relay-credential/1", origin, relayId])).digest("hex");

export function decodeRelayCredential(envelope: string, origin: string, relayId: string): string {
  if (!process.env.PLATFORM_ENCRYPTION_KEY?.trim()) throw new Error("Relay encryption authority unavailable.");
  const retained = JSON.parse(decrypt(envelope));
  if (retained.version !== 1 || retained.origin !== origin || retained.relayId !== relayId ||
      typeof retained.credential !== "string" || !retained.credential || retained.credential.length > 16384) {
    throw new Error("Retained relay credential binding rejected.");
  }
  return retained.credential;
}
export function encodeRelayCredential(origin: string, relayId: string, credential: string): string {
  if (!process.env.PLATFORM_ENCRYPTION_KEY?.trim() || !relayId || !credential || credential.length > 16384 ||
      new URL(origin).origin !== origin || !origin.startsWith("https://")) throw new Error("Relay custody configuration rejected.");
  return encrypt(JSON.stringify({ version: 1, origin, relayId, credential }));
}
export async function readDatabaseRelayCredential(origin: string, relayId: string): Promise<string | null> {
  await ensureStore();
  const result = await pool.query<{ envelope: string }>(
    "SELECT envelope FROM gp_relay_credential_custody WHERE binding_hash=$1", [bindingHash(origin, relayId)]);
  return result.rows[0] ? decodeRelayCredential(result.rows[0].envelope, origin, relayId) : null;
}
export async function writeDatabaseRelayCredential(origin: string, relayId: string, credential: string): Promise<void> {
  const envelope = encodeRelayCredential(origin, relayId, credential);
  await ensureStore();
  const result = await pool.query<{ envelope: string }>(
    `INSERT INTO gp_relay_credential_custody(binding_hash,envelope) VALUES($1,$2)
     ON CONFLICT(binding_hash) DO UPDATE SET envelope=excluded.envelope,updated_at=now()
     RETURNING envelope`, [bindingHash(origin, relayId), envelope]);
  if (decodeRelayCredential(result.rows[0].envelope, origin, relayId) !== credential) throw new Error("Relay custody readback failed.");
}
