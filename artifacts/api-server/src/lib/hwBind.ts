/**
 * Hardware-binding guard — Option A IP protection.
 *
 * At install time the PI1 script reads the Pi's unique CPU serial, HMACs it
 * with KOJIE_API_KEY, and writes the result into .env.offline as HW_BIND_TOKEN.
 *
 * At every boot this module re-derives the HMAC and compares.  A mismatch means
 * the SD card was cloned to different hardware → process exits with a clear log.
 *
 * Safe on non-Pi hosts (dev Mac, Replit, CI):
 *   • HW_BIND_TOKEN not set  → skip (dev mode)
 *   • /proc/cpuinfo missing  → skip (not Linux / not a Pi)
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";

function readPiSerial(): string | null {
  try {
    const cpuinfo = readFileSync("/proc/cpuinfo", "utf8");
    const match = cpuinfo.match(/^Serial\s*:\s*([0-9a-f]+)/im);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

export function computeBindToken(serial: string, apiKey: string): string {
  return createHmac("sha256", apiKey).update(serial).digest("hex");
}

export function checkHardwareBinding(): void {
  const expected = process.env["HW_BIND_TOKEN"];

  // Not set → dev / non-Pi environment, skip silently
  if (!expected) return;

  const apiKey = process.env["KOJIE_API_KEY"] ?? "";
  if (!apiKey) {
    console.warn("[hw-bind] HW_BIND_TOKEN set but KOJIE_API_KEY missing — skipping check");
    return;
  }

  const serial = readPiSerial();
  if (!serial) {
    // /proc/cpuinfo unreadable or no Serial line (VM, container) — skip
    console.warn("[hw-bind] HW_BIND_TOKEN set but /proc/cpuinfo has no Serial — skipping check");
    return;
  }

  const actual = computeBindToken(serial, apiKey);

  let match = false;
  try {
    // Constant-time compare to prevent timing attacks
    match = timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
  } catch {
    match = false;
  }

  if (!match) {
    console.error("╔══════════════════════════════════════════════════════════╗");
    console.error("║  HARDWARE BINDING FAILED — Guardian Posse IP Protection  ║");
    console.error("║                                                          ║");
    console.error("║  This installation is licensed to a specific device.     ║");
    console.error("║  The hardware serial does not match the binding token.    ║");
    console.error("║  If you moved the SD card, re-run the install script.    ║");
    console.error("╚══════════════════════════════════════════════════════════╝");
    process.exit(1);
  }

  console.log(`[hw-bind] Hardware binding verified ✓  serial=${serial.slice(-8)}…`);
}
