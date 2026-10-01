import crypto from "node:crypto";
import fs from "node:fs";

// Archives can exceed a gigabyte. Hash in bounded chunks rather than loading
// each archive into the release checker process alongside the built runtime.
export function sha256File(file) {
  const fd = fs.openSync(file, "r");
  try {
    const before = fs.fstatSync(fd);
    if (!before.isFile()) throw new Error(`Digest input is not a regular file: ${file}`);
    const hash = crypto.createHash("sha256");
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    let read;
    let total = 0;
    while ((read = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, read));
      total += read;
    }
    const after = fs.fstatSync(fd);
    const current = fs.statSync(file);
    if (total !== before.size || before.size !== after.size
      || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs
      || before.ino !== current.ino || before.dev !== current.dev) {
      throw new Error(`Digest input changed while being read: ${file}`);
    }
    return hash.digest("hex");
  } finally {
    fs.closeSync(fd);
  }
}