#!/usr/bin/env node
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { nativeHost, safePath, controlLocation, processRows, fail } from "./api-component/native.mjs";

export function parseControlArgs(args) {
  const [action, ...rest] = args;
  if (!["status", "plan", "restart", "activate"].includes(action)) fail("CHOOSE_API_STATUS_PLAN_RESTART_OR_ACTIVATE");
  const result = { action };
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (flag === "--confirm-api-interruption") {
      if (result.confirm) fail("DUPLICATE_API_CONTROL_ARGUMENT");
      result.confirm = "API_ONLY_INTERRUPTION";
      continue;
    }
    if (flag === "--confirm-no-active-work") {
      if (result.confirmJobs) fail("DUPLICATE_API_CONTROL_ARGUMENT");
      result.confirmJobs = "NO_ACTIVE_WORK_ATTESTED";
      continue;
    }
    const key = ({ "--root": "root", "--plan-id": "planId", "--entry": "entry", "--sha256": "sha256" })[flag];
    if (!key || result[key] !== undefined || !rest[i + 1] || rest[i + 1].startsWith("--"))
      fail("EXPLICIT_API_CONTROL_ARGUMENTS_REQUIRED");
    result[key] = rest[++i];
  }
  if (!result.root || !path.isAbsolute(result.root)) fail("EXPLICIT_API_ROOT_REQUIRED");
  const mutation = ["restart", "activate"].includes(action);
  if (mutation && (result.confirm !== "API_ONLY_INTERRUPTION" || result.confirmJobs !== "NO_ACTIVE_WORK_ATTESTED" ||
      !/^[a-f0-9]{64}$/.test(result.planId ?? "")))
    fail("PINNED_PLAN_AND_API_INTERRUPTION_CONFIRMATION_REQUIRED");
  if (action === "activate" && (!result.entry || !/^[a-f0-9]{64}$/.test(result.sha256 ?? "")))
    fail("PINNED_COMPILED_API_REQUIRED");
  if (action !== "activate" && (result.entry || result.sha256) ||
      !mutation && (result.confirm || result.confirmJobs || result.planId)) fail("CONTRADICTORY_API_CONTROL_ARGUMENTS");
  return result;
}

export async function requestControl(options) {
  nativeHost();
  const root = safePath(options.root, "directory");
  let location;
  try { location = controlLocation(root); }
  catch (e) {
    if (e.code === "ENOENT") fail("API_COMPONENT_CONTROLLER_NOT_INSTALLED");
    throw e;
  }
  let record;
  try {
    safePath(location.lease, "directory");
    safePath(location.record);
    if (fs.statSync(location.record).size > 8192 || fs.statSync(location.record).mode & 0o077)
      fail("PRIVATE_MANAGER_RECORD_REQUIRED");
    record = JSON.parse(fs.readFileSync(location.record, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") fail("API_COMPONENT_CONTROLLER_NOT_INSTALLED");
    throw e;
  }
  if (record.schema !== "gp.api-component.manager.v1" || record.root !== root ||
      typeof record.epoch !== "string") fail("API_MANAGER_ROOT_BINDING_MISMATCH");
  const live = processRows().find(row => row.pid === record.identity?.pid);
  if (!live || live.birth !== record.identity.birth || live.uid !== process.getuid() || live.state.startsWith("Z"))
    fail("API_MANAGER_IDENTITY_NOT_VERIFIED");
  const socketStat = fs.lstatSync(location.socket);
  if (!socketStat.isSocket() || socketStat.uid !== process.getuid() || socketStat.mode & 0o077)
    fail("PRIVATE_API_CONTROL_SOCKET_REQUIRED");
  const message = { action: ["plan", "status"].includes(options.action) ? "status" : options.action,
    epoch: record.epoch };
  if (message.action !== "status") {
    Object.assign(message, { planId: options.planId, confirm: options.confirm, confirmJobs: options.confirmJobs });
    if (message.action === "activate")
      message.candidate = { kind: "compiled", entry: options.entry, sha256: options.sha256 };
  }
  return await new Promise((resolve, reject) => {
    const socket = net.createConnection(location.socket);
    const timer = setTimeout(() => socket.destroy(Object.assign(Error("API_CONTROL_TIMEOUT"), { code: "API_CONTROL_TIMEOUT" })), 75000);
    let text = "", bytes = 0;
    socket.on("connect", () => socket.write(JSON.stringify(message) + "\n"));
    socket.on("data", data => {
      bytes += data.length;
      if (bytes > 16384) socket.destroy(Error("API_CONTROL_RESPONSE_TOO_LARGE"));
      else text += data.toString("utf8");
    });
    socket.on("error", reject);
    socket.on("close", () => {
      clearTimeout(timer);
      try { resolve(JSON.parse(text)); } catch { reject(Error("API_CONTROL_RESPONSE_INVALID")); }
    });
  });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await requestControl(parseControlArgs(process.argv.slice(2)));
    console.log(JSON.stringify(result));
    if (!result.ok || result.outcome === "ROLLED_BACK") process.exitCode = 1;
  } catch (e) {
    const code = /^[A-Z][A-Z0-9_]{0,100}$/.test(e.code ?? e.message) ? e.code ?? e.message : "API_CONTROL_REFUSED";
    console.log(JSON.stringify({ ok: false, error: code, operationOutcome: "NOT_CONFIRMED" }));
    process.exitCode = 1;
  }
}
