// ─── Minimal, zero-dependency ZIP writer (STORE / no compression) ─────────────
//
// Builds a valid .zip archive in memory from a handful of small in-memory files.
// We intentionally use the STORE method (no compression): the audit-pack payload
// is tiny (a JSON document plus two short verifier files), correctness matters
// far more than a few saved kilobytes, and STORE keeps this writer dependency-free
// and trivially auditable. Filenames are written UTF-8 (general-purpose bit 11).
//
// This exists so the audit-pack download can ship the offline verifier files
// (verify-bundle.html + verify-bundle.mjs) INSIDE the same archive as the pack
// JSON — making the "verify entirely offline, with zero repo access" promise real
// for an outside regulator.

import { Buffer } from "node:buffer";

// Standard CRC-32 (IEEE 802.3, polynomial 0xEDB88320) — the checksum every ZIP
// entry header carries. Table-driven so it stays correct on any Node version.
const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Encode a Date into DOS time/date fields (2-second resolution). */
function toDos(d: Date): { dosTime: number; dosDate: number } {
  const year = d.getFullYear();
  const dosDate =
    year < 1980 ? 0x21 : (((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate());
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  return { dosTime, dosDate };
}

export interface ZipEntry {
  /** Archive-relative file name (forward slashes). */
  name: string;
  /** File contents — UTF-8 encoded when a string. */
  data: Buffer | string;
}

/**
 * Assemble a valid ZIP archive (STORE method) from the given entries. The byte
 * layout is the classic [local headers + data] · [central directory] · [EOCD].
 */
export function createZip(entries: ZipEntry[], opts: { date?: Date } = {}): Buffer {
  const { dosTime, dosDate } = toDos(opts.date ?? new Date());
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const dataBuf = typeof entry.data === "string" ? Buffer.from(entry.data, "utf8") : entry.data;
    const crc = crc32(dataBuf);
    const size = dataBuf.length;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); // local file header signature
    local.writeUInt16LE(20, 4); // version needed to extract (2.0)
    local.writeUInt16LE(0x0800, 6); // general purpose flags: UTF-8 names
    local.writeUInt16LE(0, 8); // compression method: store
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(size, 18); // compressed size (== uncompressed for store)
    local.writeUInt32LE(size, 22); // uncompressed size
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28); // extra field length
    localChunks.push(local, nameBuf, dataBuf);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); // central directory header signature
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed to extract
    central.writeUInt16LE(0x0800, 8); // general purpose flags: UTF-8 names
    central.writeUInt16LE(0, 10); // compression method: store
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(size, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30); // extra field length
    central.writeUInt16LE(0, 32); // file comment length
    central.writeUInt16LE(0, 34); // disk number start
    central.writeUInt16LE(0, 36); // internal file attributes
    central.writeUInt32LE(0, 38); // external file attributes
    central.writeUInt32LE(offset, 42); // relative offset of local header
    centralChunks.push(central, nameBuf);

    offset += local.length + nameBuf.length + dataBuf.length;
  }

  const localBuf = Buffer.concat(localChunks);
  const centralBuf = Buffer.concat(centralChunks);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // end of central directory signature
  eocd.writeUInt16LE(0, 4); // number of this disk
  eocd.writeUInt16LE(0, 6); // disk with start of central directory
  eocd.writeUInt16LE(entries.length, 8); // entries on this disk
  eocd.writeUInt16LE(entries.length, 10); // total entries
  eocd.writeUInt32LE(centralBuf.length, 12); // central directory size
  eocd.writeUInt32LE(localBuf.length, 16); // central directory offset
  eocd.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([localBuf, centralBuf, eocd]);
}
