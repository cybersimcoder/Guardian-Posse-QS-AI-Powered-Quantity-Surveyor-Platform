/** Duplicate-aware JSON parsing. No eval, provider or I/O capability. */
import type { RequestHandler } from "express";
import { localPrincipal, rejectLocal } from "./localAccountAuthority.js";

export function parseStrictJson(text: string, maxBytes = 16384, maxDepth = 24): unknown {
  if (Buffer.byteLength(text) > maxBytes) throw Error("request_too_large");
  let i = 0;
  const ws = () => { while (/\s/.test(text[i] ?? "") && i < text.length) i++; };
  function string(): string {
    const start = i++;
    while (i < text.length) {
      if (text[i] === "\\") { i += 2; continue; }
      if (text[i++] === '"') return JSON.parse(text.slice(start, i));
    }
    throw Error("request_invalid");
  }
  function value(depth: number): void {
    if (depth > maxDepth) throw Error("request_invalid");
    ws();
    if (text[i] === '"') { string(); return; }
    if (text[i] === "{" || text[i] === "[") {
      const object = text[i++] === "{", end = object ? "}" : "]", keys = new Set<string>();
      ws(); if (text[i] === end) { i++; return; }
      while (i < text.length) {
        if (object) {
          ws(); if (text[i] !== '"') throw Error("request_invalid");
          const key = string();
          if (keys.has(key)) throw Error("duplicate_property");
          keys.add(key); ws(); if (text[i++] !== ":") throw Error("request_invalid");
        }
        value(depth + 1); ws();
        if (text[i] === end) { i++; return; }
        if (text[i++] !== ",") throw Error("request_invalid");
      }
      throw Error("request_invalid");
    }
    const literal = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(i));
    if (!literal) throw Error("request_invalid");
    i += literal[0].length;
  }
  value(0); ws(); if (i !== text.length) throw Error("request_invalid");
  return JSON.parse(text);
}
const authorityFields = new Set([
  "approverId", "approver", "approverEmail", "approverRole", "actor", "role", "isAdmin",
  "principal", "authority", "authorityStamp", "scope", "checkedAt", "consumptionState",
  "policyVersion", "receipt", "requesterId", "verifiedEmail", "verifiedIsAdmin",
]);
export const localRequestGate: RequestHandler = (req, res, next) => {
  if (!localPrincipal(req)) return void rejectLocal(req, res, "local_session_unusable");
  if (["x-user-email", "x-admin", "x-is-admin", "x-principal", "x-verified-email"].some(k => req.headers[k] !== undefined))
    return void rejectLocal(req, res, "client_authority_forbidden");
  if (req.method !== "POST") { next(); return; }
  try { req.body = parseStrictJson(typeof req.body === "string" ? req.body : ""); }
  catch (error) {
    rejectLocal(req, res, error instanceof Error && error.message === "request_too_large"
      ? "request_too_large" : "request_invalid"); return;
  }
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body))
    return void rejectLocal(req, res, "request_invalid");
  const keys = Object.keys(req.body);
  if (keys.some(k => authorityFields.has(k))) return void rejectLocal(req, res, "client_authority_forbidden");
  const path = req.originalUrl.split("?")[0];
  const allowed = path === "/api/governance-actions/approve" ? ["actionId"]
    : path === "/api/pcm-roundtrip-sandbox/jobs" ? ["inputBase64"]
    : path.endsWith("/authorize") ? ["approvalReference"] : [];
  if (keys.some(k => !allowed.includes(k)) || keys.length !== allowed.length ||
      keys.some(k => typeof req.body[k] !== "string"))
    return void rejectLocal(req, res, "request_invalid");
  next();
};
