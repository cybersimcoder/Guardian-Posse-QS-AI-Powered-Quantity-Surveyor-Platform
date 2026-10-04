import fs from "node:fs";
import { pathToFileURL } from "node:url";

const fields = ["version", "commandId", "nodeId", "sequence", "operation", "parameters",
  "issuedAt", "expiresAt", "approvalReference", "proposalHash"];
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const uuid = value => typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const emptyOperations = new Set(["status.collect", "telemetry.flush", "config.validate", "model.inventory"]);

// This validates a Hub approval binding, NOT the human's identity by itself.
// The agent must additionally verify the envelope HMAC and obtain live Hub
// acceptance before effects. Only authenticated explicit approval may queue work.
export function validateApprovedCommand(command, nodeId, now = Date.now(), { retained = false } = {}) {
  if (!object(command) || fields.some(key => !Object.hasOwn(command, key)) ||
      Object.keys(command).some(key => !fields.includes(key)) ||
      command.version !== "gp.pi-command.v1" || !uuid(command.commandId) ||
      command.nodeId !== nodeId || !Number.isSafeInteger(command.sequence) ||
      command.sequence < 1 || !object(command.parameters)) throw new Error("invalid_command");
  if (typeof command.approvalReference !== "string" ||
      !/^GP-PI-APR-[A-F0-9]{64}$/.test(command.approvalReference))
    throw new Error("explicit_approval_binding_required");
  if (command.proposalHash !== null &&
      !(typeof command.proposalHash === "string" && /^[a-f0-9]{64}$/i.test(command.proposalHash)))
    throw new Error("invalid_proposal_binding");
  const issued = typeof command.issuedAt === "string" ? Date.parse(command.issuedAt) : NaN;
  const expires = typeof command.expiresAt === "string" ? Date.parse(command.expiresAt) : NaN;
  if (!Number.isFinite(issued) || !Number.isFinite(expires) ||
      issued > now || (!retained && expires <= now) || expires <= issued || expires - issued > 3600_000)
    throw new Error("invalid_command_window");
  const p = command.parameters;
  const keys = Object.keys(p);
  let valid = emptyOperations.has(command.operation) && keys.length === 0;
  if (command.operation === "diagnostic.run")
    valid = keys.length === 1 && ["disk", "memory", "network", "services"].includes(p.diagnostic);
  if (command.operation === "agent.restart")
    valid = keys.length === 1 && ["gp-field-agent", "gp-relay-agent", "spiderclaw"].includes(p.service);
  if (command.operation === "model.warm")
    valid = keys.length === 1 && typeof p.model === "string" && /^[a-zA-Z0-9_.:/-]{1,120}$/.test(p.model);
  if (command.operation === "package.verify") {
    valid = keys.length === 1 && typeof p.manifestPath === "string" &&
      p.manifestPath.startsWith("/opt/guardian-posse/") && p.manifestPath.length <= 240 &&
      !p.manifestPath.split("/").some(part => part === ".." || part === ".");
  }
  if (!valid) throw new Error("operation_or_parameters_not_allowed");
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const input = fs.readFileSync(0, "utf8");
    if (input.length > 16_384) throw new Error("oversized_command");
    validateApprovedCommand(JSON.parse(input), process.argv[2], Date.now(), { retained: process.argv[3] === "--retained" });
  } catch {
    process.stderr.write("Command denied: valid target, approval binding, window and allowlisted parameters required.\n");
    process.exitCode = 1;
  }
}