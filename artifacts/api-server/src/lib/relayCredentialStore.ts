import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { closeSync, constants, existsSync, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync, readSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

type Binding = { origin: string; relayId: string };
type Envelope = Binding & { schema: "gp-relay-credential/1"; iv: string; tag: string; ciphertext: string };
const aad = (binding: Binding) => Buffer.from(JSON.stringify({
  schema: "gp-relay-credential/1", origin: binding.origin, relayId: binding.relayId,
}));

/** Existing credentials only. The caller supplies an independently managed
 * encryption key; there is no development fallback or identity provisioning. */
export class RelayCredentialStore {
  constructor(private directory: string, private key: Buffer, private binding: Binding) {
    if (key.length !== 32 || !path.isAbsolute(directory)) throw new Error("Invalid relay credential storage configuration.");
    const origin = new URL(binding.origin);
    if (origin.protocol !== "https:" || origin.origin !== binding.origin || !binding.relayId || binding.relayId.length > 256) {
      throw new Error("Invalid relay credential binding.");
    }
  }
  private file() { return path.join(this.directory, "credential.json"); }
  private checkDirectory() {
    const stat = lstatSync(this.directory);
    if (!stat.isDirectory() || stat.isSymbolicLink() || (stat.mode & 0o077)) throw new Error("Relay credential directory must be private and regular.");
  }
  read(): string | null {
    if (!existsSync(this.directory)) return null;
    this.checkDirectory();
    if (!existsSync(this.file())) return null;
    const fd = openSync(this.file(), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat = fstatSync(fd);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 65536 || (stat.mode & 0o077)) throw new Error("Unsafe relay credential file.");
      const bytes = Buffer.alloc(65537);
      const size = readSync(fd, bytes, 0, bytes.length, 0);
      if (size > 65536) throw new Error("Oversized relay credential file.");
      const envelope = JSON.parse(bytes.subarray(0, size).toString("utf8")) as Envelope;
      if (envelope.schema !== "gp-relay-credential/1" || envelope.origin !== this.binding.origin || envelope.relayId !== this.binding.relayId) {
        throw new Error("Relay credential binding mismatch.");
      }
      const iv = Buffer.from(envelope.iv, "base64"), tag = Buffer.from(envelope.tag, "base64");
      if (iv.length !== 12 || tag.length !== 16) throw new Error("Invalid relay credential envelope.");
      const decipher = createDecipheriv("aes-256-gcm", this.key, iv);
      decipher.setAAD(aad(this.binding)); decipher.setAuthTag(tag);
      const credential = Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, "base64")), decipher.final()]).toString("utf8");
      if (!credential || Buffer.byteLength(credential) > 16384) throw new Error("Invalid retained relay credential.");
      return credential;
    } finally { closeSync(fd); }
  }
  write(credential: string): void {
    if (!credential || Buffer.byteLength(credential) > 16384) throw new Error("Invalid relay credential.");
    mkdirSync(this.directory, { recursive: true, mode: 0o700 }); this.checkDirectory();
    const lock = path.join(this.directory, "credential.lock");
    const lockFd = openSync(lock, "wx", 0o600);
    const temporary = path.join(this.directory, `${randomUUID()}.tmp`);
    try {
      const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", this.key, iv);
      cipher.setAAD(aad(this.binding));
      const ciphertext = Buffer.concat([cipher.update(credential, "utf8"), cipher.final()]);
      const envelope: Envelope = { schema: "gp-relay-credential/1", ...this.binding, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), ciphertext: ciphertext.toString("base64") };
      const fd = openSync(temporary, "wx", 0o600);
      try { writeFileSync(fd, JSON.stringify(envelope)); fsyncSync(fd); } finally { closeSync(fd); }
      renameSync(temporary, this.file());
      const dirFd = openSync(this.directory, "r");
      try { fsyncSync(dirFd); } finally { closeSync(dirFd); }
      if (this.read() !== credential) throw new Error("Relay credential persistence verification failed.");
    } finally {
      if (existsSync(temporary)) unlinkSync(temporary);
      closeSync(lockFd); unlinkSync(lock);
    }
  }
}
