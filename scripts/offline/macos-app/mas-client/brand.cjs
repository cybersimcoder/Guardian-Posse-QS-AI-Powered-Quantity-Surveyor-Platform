"use strict";
/**
 * Mac App Store client — white-label brand.
 *
 * One codebase, many brands. Every customer-visible name, the hosted address
 * and the accent color come from a single brand file:
 *   - brands/<id>.json        source brands (one per white-label customer)
 *   - mas-client/brand.json   the ACTIVE brand that gets packaged
 *
 * `node mas-build.mjs --brand <id>` copies the chosen brand into place, runs
 * the App Store gate, and builds with that brand's app ID and product name.
 * The client code itself never changes per customer.
 *
 * Pure Node (no Electron) so it can be tested directly.
 */
const fs = require("node:fs");
const path = require("node:path");

const LEGACY_APP_IDS = Object.freeze(["works.kojie.guardian-posse-offline"]);
const BRAND_FIELDS = Object.freeze(["id", "productName", "companyName", "assistantName", "appId", "hostedUrl", "accentColor", "signInOrigins"]);
const MAX_SIGN_IN_ORIGINS = 5;

/**
 * Optional list of extra origins that HOSTED sign-in passes through as
 * top-level navigations (for example a social identity provider and the
 * auth service's OAuth callback). Each entry must be an exact https origin:
 * no path, port, credentials, query, fragment or wildcard. Everything else
 * still opens in the user's browser.
 */
function signInOriginReasons(value, hostedUrl) {
  const reasons = [];
  if (!Array.isArray(value)) return ["signInOrigins must be a list of https:// origins."];
  if (value.length > MAX_SIGN_IN_ORIGINS) reasons.push(`signInOrigins may list at most ${MAX_SIGN_IN_ORIGINS} origins.`);
  let hostedOrigin = null;
  try { hostedOrigin = new URL(hostedUrl).origin; } catch { /* reported with hostedUrl */ }
  const seen = new Set();
  for (const entry of value) {
    let url;
    try { url = typeof entry === "string" ? new URL(entry) : null; } catch { url = null; }
    if (!url || entry !== url.origin) {
      reasons.push(`signInOrigins entry ${JSON.stringify(entry)} must be an exact origin such as https://accounts.example.com (no path or trailing slash).`);
      continue;
    }
    if (url.protocol !== "https:") reasons.push(`signInOrigins entry ${entry} must use https://.`);
    if (url.port) reasons.push(`signInOrigins entry ${entry} must not name a port.`);
    const labels = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
    if (!labels.test(url.hostname) || url.hostname === "localhost") {
      reasons.push(`signInOrigins entry ${entry} must be a public domain name.`);
    }
    if (entry === hostedOrigin) reasons.push(`signInOrigins entry ${entry} is the hosted address itself; list only other origins.`);
    if (seen.has(entry)) reasons.push(`signInOrigins lists ${entry} more than once.`);
    seen.add(entry);
  }
  return reasons;
}

/** Validate a brand object. Returns { ok: true, brand } or { ok: false, reasons: [...] } in plain English. */
function validateBrand(input) {
  const reasons = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, reasons: ["The brand file must be a JSON object."] };
  for (const key of Object.keys(input)) {
    if (!BRAND_FIELDS.includes(key)) reasons.push(`Unknown brand field: ${key}.`);
  }
  const text = (key, max) => {
    const value = input[key];
    if (typeof value !== "string" || !value.trim()) { reasons.push(`${key} is required.`); return; }
    if (value.length > max) reasons.push(`${key} must be ${max} characters or fewer.`);
    if (/[<>]/.test(value)) reasons.push(`${key} must not contain < or >.`);
  };
  if (typeof input.id !== "string" || !/^[a-z0-9][a-z0-9-]{1,40}$/.test(input.id)) reasons.push("id must be lowercase letters, numbers and dashes.");
  // Apple shows at most 30 characters for an App Store name.
  text("productName", 30);
  text("companyName", 60);
  text("assistantName", 30);
  if (typeof input.appId !== "string" || !/^[a-z0-9-]+(\.[a-z0-9-]+){2,}$/i.test(input.appId)) {
    reasons.push("appId must be a reverse-domain bundle ID, for example com.customer.jacob-client.");
  } else if (LEGACY_APP_IDS.includes(input.appId)) {
    reasons.push("appId must differ from the direct-download Hub app.");
  }
  try {
    const url = new URL(input.hostedUrl);
    if (url.protocol !== "https:") reasons.push("hostedUrl must use https://.");
    if (url.username || url.password || url.search || url.hash) reasons.push("hostedUrl must not contain credentials, a query or a fragment.");
    if (!url.pathname.endsWith("/")) reasons.push("hostedUrl must end with /.");
  } catch {
    reasons.push("hostedUrl must be a complete https:// address.");
  }
  if (typeof input.accentColor !== "string" || !/^#[0-9a-f]{6}$/i.test(input.accentColor)) reasons.push("accentColor must be a 6-digit hex color such as #00c8a0.");
  if (input.signInOrigins !== undefined) reasons.push(...signInOriginReasons(input.signInOrigins, input.hostedUrl));
  if (reasons.length) return { ok: false, reasons };
  const brand = { ...input, signInOrigins: Object.freeze([...(input.signInOrigins ?? [])]) };
  return { ok: true, brand: Object.freeze(brand) };
}

/** Read and validate a brand file. Throws with every problem listed when invalid. */
function readBrandFile(file) {
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(file, "utf8")); } catch (error) {
    throw new Error(`Brand file ${file} could not be read: ${error.message}`);
  }
  const result = validateBrand(parsed);
  if (!result.ok) throw new Error(`Brand file ${file} is not valid:\n - ${result.reasons.join("\n - ")}`);
  return result.brand;
}

/** The active packaged brand. */
function activeBrand() {
  return readBrandFile(path.join(__dirname, "brand.json"));
}

module.exports = { BRAND_FIELDS, MAX_SIGN_IN_ORIGINS, LEGACY_APP_IDS, validateBrand, readBrandFile, activeBrand };
