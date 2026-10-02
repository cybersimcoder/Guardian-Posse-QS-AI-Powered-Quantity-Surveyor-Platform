/**
 * Explicit local qualification launcher. Does not install, enroll, generate keys,
 * select customer documents, call a LAN receiver, or activate the normal API.
 */
import { constants } from "node:fs";
import { open, realpath } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { z } from "zod";
import { NativeDocumentBridge } from "../src/services/guardianNativeBridge/bridge.js";
import { createNativeQualificationReceiver } from "../src/services/guardianNativeBridge/receiver.js";
import { commandSchema, type NativeCommand, type NativeAuthority } from "../src/services/guardianNativeBridge/protocol.js";

async function privateFile(filename: string) {
  if (!isAbsolute(filename) || await realpath(filename) !== filename) throw Error("private canonical absolute file required");
  const handle = await open(filename, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.nlink !== 1 || info.uid !== process.getuid?.() || info.mode & 0o077 || info.size > 65536) {
      throw Error("private service-owned bounded file required");
    }
    return await handle.readFile("utf8");
  } finally { await handle.close(); }
}
const configSchema = z.object({
  mode: z.literal("qualification"), projectId: z.number().int().positive(), hubId: z.string().min(1).max(120),
  fixtureRoot: z.string(), journalDirectory: z.string(), catalogFile: z.string(),
  issuerPublicKeyFile: z.string(), receiptPublicKeyFile: z.string(), receiptPrivateKeyFile: z.string(),
  nodes: z.array(z.object({
    agentId: commandSchema.shape.agentId, nodeKeyId: commandSchema.shape.nodeKeyId,
    publicKeyFile: z.string(), enrollmentEvidenceDigest: commandSchema.shape.policyDigest,
  }).strict()).min(1).max(100),
  authorityDirectory: z.string(), pythonPath: z.string(), workerPath: z.string(), supervisorPath: z.string(),
  port: z.number().int().min(1024).max(65535),
}).strict();

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 1 || args.length > 2 || (args[1] && args[1] !== "--recover-dead-lock")) {
    throw Error("usage: guardian-native-bridge.ts <private-config-file> [--recover-dead-lock]");
  }
  const config = configSchema.parse(JSON.parse(await privateFile(args[0])));
  if (![config.fixtureRoot, config.journalDirectory, config.authorityDirectory, config.pythonPath,
    config.workerPath, config.supervisorPath].every(isAbsolute)) throw Error("absolute native configuration paths required");
  const nodePins = await Promise.all(config.nodes.map(async node => ({
    ...node, publicKey: await privateFile(node.publicKeyFile),
  })));
  const bridge = await NativeDocumentBridge.create({
    projectId: config.projectId, hubId: config.hubId, root: config.fixtureRoot,
    catalog: JSON.parse(await privateFile(config.catalogFile)),
    issuerPublicKey: await privateFile(config.issuerPublicKeyFile),
    receiptPrivateKey: await privateFile(config.receiptPrivateKeyFile),
    receiptPublicKey: await privateFile(config.receiptPublicKeyFile), nodePins,
    journalDirectory: config.journalDirectory, python: config.pythonPath,
    workerPath: config.workerPath, supervisorPath: config.supervisorPath,
    recoverDeadLock: args[1] === "--recover-dead-lock",
    authority: async (command: NativeCommand, phase: NativeAuthority["phase"]) =>
      JSON.parse(await privateFile(`${config.authorityDirectory}/${command.commandId}.${phase}.json`)),
  });
  const server = createNativeQualificationReceiver(bridge);
  server.requestTimeout = 3000; server.headersTimeout = 3000;
  server.listen(config.port, "127.0.0.1", () =>
    console.log(`Native document qualification receiver listening on loopback port ${config.port}; live admission BLOCKED.`));
  let closing = false;
  const close = async (exitCode = 0) => {
    if (closing) return;
    closing = true; server.close();
    try { await bridge.close(); process.exit(exitCode); } catch { process.exit(1); }
  };
  process.once("SIGTERM", () => { void close(); });
  process.once("SIGINT", () => { void close(); });
  server.once("error", () => { void close(1); });
}
main().catch(() => { console.error("Native qualification startup rejected; verify private configuration, key pins and journal integrity."); process.exitCode = 1; });