/** Synthetic test data only. No uploaded project records belong in these fixtures. */
import { gzipSync } from "node:zlib";
const FREE = 0xffffffff, END = 0xfffffffe;
export type CobraRow = Record<string, string>;
const programFields = ["PROGRAM", "SSD", "SFD", "STATUSDATE", "BAC", "BCWS", "BCWP", "ACWP", "EAC", "ADDRESS"];
const accountFields = ["CAWPID", "DESCRIP", "WP", "CA1", "CA2", "PSD", "PFD", "ASD", "AFD", "BAC", "BCWS", "BCWP", "ACWP", "EAC", "PC_COMP", "MANAGER"];
export const parent: CobraRow = {
  CAWPID: "CA-1", DESCRIP: "Synthetic account", WP: "", CA1: "1.1", CA2: "CLIN-1",
  PSD: "20250101", PFD: "20250103", ASD: "", AFD: "",
  BAC: "100", BCWS: "10", BCWP: "20", ACWP: "5", EAC: "110", PC_COMP: "20", MANAGER: "PRIVATE-MANAGER",
};
function integer(value: number): Buffer {
  const data = Buffer.alloc(4); data.writeInt32LE(value); return data;
}
function string(value: string): Buffer {
  const bytes = Buffer.from(value);
  let size = bytes.length;
  const prefix: number[] = [];
  do { prefix.push((size & 127) | (size > 127 ? 128 : 0)); size = Math.floor(size / 128); } while (size);
  return Buffer.concat([Buffer.from(prefix), bytes]);
}
function schema(columns: string[]): Buffer {
  return Buffer.concat([integer(columns.length), ...columns.flatMap((name) => [
    string(name), string("System.String"), string(""), integer(0), integer(0), integer(0), string(""),
  ])]);
}
export function encodeCobraTable(columns: string[], rows: CobraRow[]): Buffer {
  return gzipSync(Buffer.concat([integer(columns.length), ...columns.map(string),
    ...rows.flatMap((row) => columns.map((column) => string(row[column] ?? "")))]));
}
export function cobraFixture(options: { accounts?: CobraRow[]; program?: CobraRow[]; accountBytes?: Buffer } = {}): Buffer {
  const streams = [
    { name: "PROGRAM", bytes: schema(programFields) }, { name: "CAWP", bytes: schema(accountFields) },
    { name: "PROGRAM", bytes: encodeCobraTable(programFields, options.program ?? [{
      PROGRAM: "Synthetic project", SSD: "20250101", SFD: "20250105", STATUSDATE: "20250102",
      BAC: "100", BCWS: "10", BCWP: "20", ACWP: "5", EAC: "110", ADDRESS: "PRIVATE-ADDRESS",
    }]) },
    { name: "CAWP", bytes: options.accountBytes ?? encodeCobraTable(accountFields, options.accounts ?? [
      parent, { ...parent, CAWPID: "WP-1", WP: "WP-1", ACWP: "0" },
    ]) },
    { name: "ACL", bytes: Buffer.from("PRIVATE-CONFIGURATION-MUST-NOT-BE-DECODED") },
  ].map((entry) => ({ ...entry, start: END }));
  const miniFat: number[] = [];
  const miniChunks: Buffer[] = [];
  for (const stream of streams.filter((s) => s.bytes.length < 4096)) {
    stream.start = miniFat.length;
    const count = Math.ceil(stream.bytes.length / 64);
    for (let i = 0; i < count; i++) miniFat.push(i + 1 === count ? END : stream.start + i + 1);
    const padded = Buffer.alloc(count * 64); stream.bytes.copy(padded); miniChunks.push(padded);
  }
  const miniBytes = Buffer.concat(miniChunks);
  const sectors: Buffer[] = [Buffer.alloc(512), Buffer.alloc(512)];
  const fat = [1, END];
  function allocate(bytes: Buffer): number {
    if (!bytes.length) return END;
    const start = sectors.length, count = Math.ceil(bytes.length / 512);
    for (let i = 0; i < count; i++) {
      const sector = Buffer.alloc(512); bytes.subarray(i * 512, (i + 1) * 512).copy(sector);
      sectors.push(sector); fat.push(i + 1 === count ? END : start + i + 1);
    }
    return start;
  }
  const miniFatBytes = Buffer.alloc(Math.ceil(miniFat.length * 4 / 512) * 512, 0xff);
  miniFat.forEach((value, index) => miniFatBytes.writeUInt32LE(value, index * 4));
  const miniFatStart = allocate(miniFatBytes), rootStart = allocate(miniBytes);
  for (const stream of streams.filter((s) => s.bytes.length >= 4096)) stream.start = allocate(stream.bytes);
  const fatIndex = sectors.length;
  if (fatIndex >= 128) throw new Error("Synthetic fixture needs more than one FAT sector.");
  const fatBytes = Buffer.alloc(512, 0xff);
  fat.forEach((value, index) => fatBytes.writeUInt32LE(value, index * 4));
  fatBytes.writeUInt32LE(0xfffffffd, fatIndex * 4);
  sectors.push(fatBytes);
  const directory = Buffer.alloc(1024);
  function entry(index: number, name: string, type: number, start = END, size = 0, child = FREE, right = FREE) {
    const offset = index * 128, encodedName = Buffer.from(`${name}\0`, "utf16le");
    encodedName.copy(directory, offset);
    directory.writeUInt16LE(encodedName.length, offset + 64); directory[offset + 66] = type;
    directory.writeUInt32LE(FREE, offset + 68); directory.writeUInt32LE(right, offset + 72);
    directory.writeUInt32LE(child, offset + 76); directory.writeUInt32LE(start, offset + 116);
    directory.writeBigUInt64LE(BigInt(size), offset + 120);
  }
  entry(0, "Root Entry", 5, rootStart, miniBytes.length, 1);
  entry(1, "Schema", 1, END, 0, 3, 2);
  entry(2, "PROGRAM_1", 1, END, 0, 5);
  streams.forEach((stream, index) => entry(index + 3, stream.name, 2, stream.start, stream.bytes.length,
    FREE, index === 0 ? 4 : index === 2 ? 6 : index === 3 ? 7 : FREE));
  directory.subarray(0, 512).copy(sectors[0]); directory.subarray(512).copy(sectors[1]);
  const header = Buffer.alloc(512);
  Buffer.from("d0cf11e0a1b11ae1", "hex").copy(header);
  header.writeUInt16LE(3, 26); header.writeUInt16LE(0xfffe, 28);
  header.writeUInt16LE(9, 30); header.writeUInt16LE(6, 32);
  header.writeUInt32LE(1, 44); header.writeUInt32LE(0, 48); header.writeUInt32LE(4096, 56);
  header.writeUInt32LE(miniFatStart, 60); header.writeUInt32LE(miniFatBytes.length / 512, 64);
  header.writeUInt32LE(END, 68);
  for (let i = 0; i < 109; i++) header.writeUInt32LE(i === 0 ? fatIndex : FREE, 76 + i * 4);
  return Buffer.concat([header, ...sectors]);
}
