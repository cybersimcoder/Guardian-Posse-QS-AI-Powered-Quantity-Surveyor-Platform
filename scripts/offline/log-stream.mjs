#!/usr/bin/env node
// Bounded, single-writer log sink for Offline Edition launchd/services.
// Run mode:   node log-stream.mjs LOG_FILE -- COMMAND [ARG...]
// Append mode:node log-stream.mjs --append LOG_FILE   (reads stdin)
//
// Launchd continues to own stdout/stderr and points them at /dev/null; this
// process forwards child output to those descriptors while retaining a bounded
// private log. Rotation is safe because only this process owns the log fd.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const DEFAULT_MAX_BYTES = 1024 * 1024;
const DEFAULT_BACKUPS = 1;

function fail(message) {
  process.stderr.write(`[log-stream] ${message}\n`);
  process.exitCode = 1;
}

function parseOptions(args) {
  let maxBytes = DEFAULT_MAX_BYTES;
  let backups = DEFAULT_BACKUPS;
  while (args[0]?.startsWith("--")) {
    const option = args.shift();
    if (option === "--append") continue;
    if (option.startsWith("--max-bytes=")) maxBytes = Number(option.slice(12));
    else if (option.startsWith("--backups=")) backups = Number(option.slice(10));
    else throw new Error(`Unknown option: ${option}`);
  }
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 128) {
    throw new Error("--max-bytes must be an integer of at least 128");
  }
  if (!Number.isInteger(backups) || backups < 0 || backups > 3) {
    throw new Error("--backups must be an integer from 0 to 3");
  }
  return { maxBytes, backups };
}

function inspectRegularFile(file) {
  let st;
  try {
    st = fs.lstatSync(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error(`Refusing non-regular or symlink log path: ${file}`);
  }
  if (st.uid !== process.getuid() || st.nlink !== 1) {
    throw new Error(`Refusing log path with unexpected owner or hard links: ${file}`);
  }
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(fd);
    if (!opened.isFile() || opened.uid !== process.getuid() || opened.nlink !== 1 ||
        opened.dev !== st.dev || opened.ino !== st.ino) {
      throw new Error(`Refusing changed log path: ${file}`);
    }
    fs.fchmodSync(fd, 0o600);
    return opened;
  } finally {
    fs.closeSync(fd);
  }
}

function acquireLock(lockPath) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const fd = fs.openSync(lockPath, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY | (fs.constants.O_NOFOLLOW || 0), 0o600);
      const st = fs.fstatSync(fd);
      if (!st.isFile() || st.uid !== process.getuid() || st.nlink !== 1) {
        fs.closeSync(fd);
        throw new Error(`Refusing unsafe log lock: ${lockPath}`);
      }
      fs.writeSync(fd, `${process.pid}\n`);
      return { fd, dev: st.dev, ino: st.ino };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      let lockStat;
      try {
        lockStat = fs.lstatSync(lockPath);
      } catch (statError) {
        if (statError.code === "ENOENT") continue;
        throw statError;
      }
      if (lockStat.isSymbolicLink() || !lockStat.isFile() ||
          lockStat.uid !== process.getuid() || lockStat.nlink !== 1) {
        throw new Error(`Refusing unsafe existing log lock: ${lockPath}`);
      }
      const readFd = fs.openSync(lockPath, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
      let pidText;
      try {
        const opened = fs.fstatSync(readFd);
        if (opened.dev !== lockStat.dev || opened.ino !== lockStat.ino) continue;
        pidText = fs.readFileSync(readFd, "utf8").trim();
      } finally {
        fs.closeSync(readFd);
      }
      if (/^[1-9]\d*$/.test(pidText)) {
        try {
          process.kill(Number(pidText), 0);
          throw new Error(`Log writer ${pidText} is already active for ${lockPath}`);
        } catch (probeError) {
          if (probeError.message.startsWith("Log writer ")) throw probeError;
          if (probeError.code !== "ESRCH") throw probeError;
        }
      }
      const current = fs.lstatSync(lockPath);
      if (current.dev === lockStat.dev && current.ino === lockStat.ino &&
          current.uid === process.getuid() && current.nlink === 1) {
        fs.unlinkSync(lockPath);
      }
    }
  }
  throw new Error(`Could not acquire log lock: ${lockPath}`);
}

function releaseLock(lockPath, lock) {
  try {
    const st = fs.lstatSync(lockPath);
    if (st.isFile() && st.uid === process.getuid() && st.dev === lock.dev && st.ino === lock.ino) {
      fs.unlinkSync(lockPath);
    }
  } catch {}
  try { fs.closeSync(lock.fd); } catch {}
}

class BoundedLog {
  constructor(file, maxBytes, backups) {
    this.file = path.resolve(file);
    this.dir = path.dirname(this.file);
    this.maxBytes = maxBytes;
    this.backups = backups;
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const dirStat = fs.lstatSync(this.dir);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory() || dirStat.uid !== process.getuid()) {
      throw new Error(`Refusing unsafe log directory: ${this.dir}`);
    }
    fs.chmodSync(this.dir, 0o700);
    this.lockPath = `${this.file}.lock`;
    this.lock = acquireLock(this.lockPath);
    this.fd = null;
    this.size = 0;
    try {
      this.openActive();
      for (let i = 1; i <= this.backups; i++) inspectRegularFile(`${this.file}.${i}`);
    } catch (error) {
      this.close();
      throw error;
    }
  }

  openActive() {
    const flags = fs.constants.O_CREAT | fs.constants.O_WRONLY | fs.constants.O_APPEND | (fs.constants.O_NOFOLLOW || 0);
    this.fd = fs.openSync(this.file, flags, 0o600);
    const st = fs.fstatSync(this.fd);
    if (!st.isFile() || st.uid !== process.getuid() || st.nlink !== 1) {
      fs.closeSync(this.fd);
      this.fd = null;
      throw new Error(`Refusing unsafe active log: ${this.file}`);
    }
    fs.fchmodSync(this.fd, 0o600);
    this.size = st.size;
  }

  rotate() {
    if (this.fd !== null) {
      fs.closeSync(this.fd);
      this.fd = null;
    }
    inspectRegularFile(this.file);
    for (let i = 1; i <= this.backups; i++) inspectRegularFile(`${this.file}.${i}`);
    if (this.backups > 0) {
      const oldest = `${this.file}.${this.backups}`;
      if (inspectRegularFile(oldest)) fs.unlinkSync(oldest);
      for (let i = this.backups - 1; i >= 1; i--) {
        const from = `${this.file}.${i}`;
        if (inspectRegularFile(from)) fs.renameSync(from, `${this.file}.${i + 1}`);
      }
      if (inspectRegularFile(this.file)) fs.renameSync(this.file, `${this.file}.1`);
    } else if (inspectRegularFile(this.file)) {
      fs.unlinkSync(this.file);
    }
    this.openActive();
  }

  write(data) {
    const input = Buffer.isBuffer(data) ? data : Buffer.from(data);
    let offset = 0;
    while (offset < input.length) {
      if (this.size >= this.maxBytes) this.rotate();
      const count = Math.min(this.maxBytes - this.size, input.length - offset);
      const slice = input.subarray(offset, offset + count);
      fs.writeSync(this.fd, slice);
      this.size += count;
      offset += count;
    }
  }

  close() {
    if (this.fd !== null) {
      try { fs.closeSync(this.fd); } catch {}
      this.fd = null;
    }
    if (this.lock) {
      releaseLock(this.lockPath, this.lock);
      this.lock = null;
    }
  }
}

async function main(args) {
  const appendMode = args.includes("--append");
  const { maxBytes, backups } = parseOptions(args);
  args = args.filter((arg) => arg !== "--append");
  const logFile = args.shift();
  if (!logFile) throw new Error("A log file path is required");
  const sink = new BoundedLog(logFile, maxBytes, backups);
  try {
    if (appendMode) {
      for await (const chunk of process.stdin) {
        sink.write(chunk);
        process.stdout.write(chunk);
      }
      return;
    }

    if (args.shift() !== "--" || !args.length) {
      throw new Error("Expected -- COMMAND [ARG...]");
    }
    const child = spawn(args[0], args.slice(1), { stdio: ["inherit", "pipe", "pipe"] });
    const forward = (source, output) => source.on("data", (chunk) => {
      try {
        sink.write(chunk);
        if (!output.write(chunk)) {
          source.pause();
          output.once("drain", () => source.resume());
        }
      } catch (error) {
        fail(error.message);
        child.kill("SIGTERM");
      }
    });
    forward(child.stdout, process.stdout);
    forward(child.stderr, process.stderr);
    const propagate = (signal) => {
      if (child.exitCode === null && child.signalCode === null) child.kill(signal);
    };
    const signals = ["SIGTERM", "SIGINT", "SIGHUP", "SIGUSR1"];
    const handlers = new Map(signals.map((signal) => {
      const handler = () => propagate(signal);
      process.on(signal, handler);
      return [signal, handler];
    }));
    const exitCode = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code, signal) => {
        resolve(code ?? (signal ? 128 + (os.constants.signals[signal] || 0) : 1));
      });
    });
    for (const [signal, handler] of handlers) process.off(signal, handler);
    if (process.exitCode === undefined) process.exitCode = exitCode;
  } finally {
    sink.close();
  }
}

main(process.argv.slice(2)).catch((error) => fail(error.message));