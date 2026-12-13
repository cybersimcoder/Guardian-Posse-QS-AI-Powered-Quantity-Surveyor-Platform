import { closeSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { FileOfflineEventQueueStore } from "./offlineEventQueue.js";
import { TelemetryMirror, mirrorDestination, type MirrorIdentity, type TelemetryMirrorConfig } from "./telemetryMirror.js";

type StartSequence = { heartbeat: number; receipt: number };
type Metadata = { version: 1; destination: string; nodeId: string; credentialId: string; journalDirectory: string; maxEvents: number; startSequence?: StartSequence };

function validStartSequence(value: unknown): boolean {
  if (value === undefined) return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  if (keys.some(key => key !== "heartbeat" && key !== "receipt")) return false;
  const seq = value as Record<string, unknown>;
  return Number.isSafeInteger(seq.heartbeat) && (seq.heartbeat as number) >= 0 &&
    Number.isSafeInteger(seq.receipt) && (seq.receipt as number) >= 0;
}

function privatePath(file: string, directory = false, maxBytes = 65536): void {
  const stat = lstatSync(file);
  if (stat.isSymbolicLink() || !(directory ? stat.isDirectory() : stat.isFile()) ||
      (stat.mode & 0o077) || (process.getuid && stat.uid !== process.getuid()) ||
      (!directory && stat.size > maxBytes))
    throw Error("Mirror file/directory must be a same-user private regular path");
}

function metadata(file: string, identity: MirrorIdentity): Metadata {
  privatePath(file);
  const value = JSON.parse(readFileSync(file, "utf8"));
  const allowed = ["version", "destination", "nodeId", "credentialId", "journalDirectory", "maxEvents", "startSequence"];
  if (!value || Object.keys(value).some(key => !allowed.includes(key)) || value.version !== 1 ||
      value.nodeId !== identity.nodeId || value.credentialId !== identity.credentialId ||
      typeof value.journalDirectory !== "string" || !isAbsolute(value.journalDirectory) ||
      resolve(value.journalDirectory) !== value.journalDirectory ||
      !Number.isSafeInteger(value.maxEvents ?? 1000) || (value.maxEvents ?? 1000) < 1 || (value.maxEvents ?? 1000) > 10000 ||
      !validStartSequence(value.startSequence))
    throw Error("Mirror metadata must bind the existing node/credential to a new absolute journal directory");
  const parent = dirname(value.journalDirectory);
  privatePath(parent, true);
  if (realpathSync(parent) !== parent) throw Error("Mirror parent directory may not be redirected through a symlink");
  return { ...value, destination: mirrorDestination(value.destination), maxEvents: value.maxEvents ?? 1000 };
}

function lock(directory: string): () => void {
  const file = join(directory, "writer.lock");
  const token = `${process.pid}:${randomUUID()}`;
  const fd = openSync(file, "wx", 0o600);
  try { writeFileSync(fd, token); } finally { closeSync(fd); }
  return () => {
    privatePath(file);
    if (readFileSync(file, "utf8") !== token) throw Error("Mirror lock ownership changed");
    unlinkSync(file);
  };
}

function configuration(meta: Metadata): TelemetryMirrorConfig {
  privatePath(meta.journalDirectory, true);
  if (realpathSync(meta.journalDirectory) !== meta.journalDirectory) throw Error("Mirror directory is redirected");
  const keyFile = join(meta.journalDirectory, "queue.key");
  const journalFile = join(meta.journalDirectory, "events.enc");
  privatePath(keyFile);
  privatePath(journalFile, false, 32 * 1024 * 1024);
  const key = readFileSync(keyFile, "utf8").trim();
  if (!/^[a-f0-9]{64}$/.test(key)) throw Error("Invalid mirror queue encryption key");
  return { destination: meta.destination, key: Buffer.from(key, "hex"),
    store: new FileOfflineEventQueueStore(journalFile), maxEvents: meta.maxEvents };
}

/** Preparation reuses the existing signing identity and creates only a new queue key. */
export async function prepareTelemetryMirror(file: string, identity: MirrorIdentity): Promise<void> {
  const meta = metadata(file, identity);
  mkdirSync(meta.journalDirectory, { mode: 0o700 }); // Exclusive: never mkdir -p / overwrite.
  const release = lock(meta.journalDirectory);
  try {
    const key = randomBytes(32);
    const fd = openSync(join(meta.journalDirectory, "queue.key"), "wx", 0o600);
    try { writeFileSync(fd, `${key.toString("hex")}\n`); fsyncSync(fd); } finally { closeSync(fd); }
    const mirror = new TelemetryMirror({ destination: meta.destination, key,
      store: new FileOfflineEventQueueStore(join(meta.journalDirectory, "events.enc")), maxEvents: meta.maxEvents }, identity);
    await mirror.initialize();
  } finally { release(); }
}

/** Caller must close the publisher before releasing the exclusive writer lock. */
export async function openTelemetryMirror(file: string, identity: MirrorIdentity) {
  const meta = metadata(file, identity);
  privatePath(meta.journalDirectory, true);
  const release = lock(meta.journalDirectory);
  try {
    const config = configuration(meta);
    await new TelemetryMirror(config, identity).open();
    return { config, release };
  } catch (error) { release(); throw error; }
}
