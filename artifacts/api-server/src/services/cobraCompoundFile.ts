/** Native, read-only equivalent of scripts/fpe-backup/cfb.py. No database restore or source execution. */
const FREE = 0xffffffff;
const END = 0xfffffffe;
const SPECIAL = 0xfffffffa;
const LIMIT = 50 * 1024 * 1024;
type Entry = { name: string; type: number; left: number; right: number; child: number; start: number; size: number };

export class CobraCompoundFile {
  private readonly sectorSize: number;
  private readonly fat: number[] = [];
  private readonly miniFat: number[];
  private readonly mini: Buffer;
  private readonly entries: Entry[] = [];
  readonly streams = new Map<string, Entry>();

  constructor(private readonly data: Buffer) {
    if (data.length > LIMIT) throw new Error("Cobra backup exceeds the 50 MiB upload limit.");
    if (data.length < 512 || !data.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex"))) {
      throw new Error("Not a Cobra compound-file backup. SQL Server .bak files are not supported; export a Cobra .bkcp backup.");
    }
    if (data.readUInt16LE(28) !== 0xfffe) throw new Error("Unsupported compound-file byte order.");
    this.sectorSize = 2 ** data.readUInt16LE(30);
    if (![512, 4096].includes(this.sectorSize) || 2 ** data.readUInt16LE(32) !== 64) {
      throw new Error("Unsupported compound-file sector size.");
    }
    const difat = Array.from({ length: 109 }, (_, i) => data.readUInt32LE(76 + i * 4));
    let next = data.readUInt32LE(68);
    const seen = new Set<number>();
    const difatCount = data.readUInt32LE(72);
    if (difatCount > data.length / this.sectorSize) throw new Error("Invalid DIFAT count.");
    for (let i = 0; i < difatCount; i++) {
      if (seen.has(next)) throw new Error("Cyclic DIFAT.");
      seen.add(next);
      const entries = this.words(this.sector(next));
      difat.push(...entries.slice(0, -1));
      next = entries[entries.length - 1];
    }
    const fatSectors = difat.filter((i) => i < SPECIAL);
    if (fatSectors.length !== data.readUInt32LE(44) || fatSectors.length > data.length / this.sectorSize ||
        new Set(fatSectors).size !== fatSectors.length) throw new Error("FAT count mismatch.");
    for (const index of fatSectors) this.fat.push(...this.words(this.sector(index)));
    const directory = this.chain(data.readUInt32LE(48), this.fat);
    if (!directory.length || directory.length % 128) throw new Error("Invalid compound-file directory.");
    for (let offset = 0; offset < directory.length; offset += 128) {
      const entry = directory.subarray(offset, offset + 128);
      const length = entry.readUInt16LE(64);
      if (length > 64 || length % 2) throw new Error("Invalid directory name.");
      const size = Number(entry.readBigUInt64LE(120));
      if (!Number.isSafeInteger(size) || size > LIMIT) throw new Error("Invalid stream size.");
      this.entries.push({
        name: entry.subarray(0, Math.max(0, length - 2)).toString("utf16le"), type: entry[66],
        left: entry.readUInt32LE(68), right: entry.readUInt32LE(72), child: entry.readUInt32LE(76),
        start: entry.readUInt32LE(116), size,
      });
    }
    const root = this.entries[0];
    if (root.type !== 5) throw new Error("Missing root storage.");
    const mini = this.chain(root.start, this.fat);
    if (root.size > mini.length) throw new Error("Truncated root stream.");
    this.mini = mini.subarray(0, root.size);
    this.miniFat = this.words(this.chain(data.readUInt32LE(60), this.fat));
    this.walk(root.child, "", new Set(), 0);
  }

  private words(data: Buffer): number[] {
    if (data.length % 4) throw new Error("Invalid allocation table.");
    return Array.from({ length: data.length / 4 }, (_, i) => data.readUInt32LE(i * 4));
  }
  private sector(index: number): Buffer {
    const start = (index + 1) * this.sectorSize;
    if (index >= SPECIAL || start + this.sectorSize > this.data.length) throw new Error("Sector outside file.");
    return this.data.subarray(start, start + this.sectorSize);
  }
  private chain(index: number, table: number[], mini = false): Buffer {
    const seen = new Set<number>();
    const chunks: Buffer[] = [];
    let size = 0;
    while (index < SPECIAL) {
      if (seen.has(index) || index >= table.length) throw new Error("Cyclic or out-of-bounds sector chain.");
      seen.add(index);
      const chunk = mini ? this.mini.subarray(index * 64, index * 64 + 64) : this.sector(index);
      if (mini && chunk.length !== 64) throw new Error("Mini sector outside root stream.");
      size += chunk.length;
      if (size > LIMIT) throw new Error("Stream exceeds inspection limit.");
      chunks.push(chunk);
      index = table[index];
    }
    if (index !== END && index !== FREE) throw new Error("Invalid chain termination.");
    return Buffer.concat(chunks, size);
  }
  private walk(index: number, prefix: string, seen: Set<number>, depth: number): void {
    if (index === FREE) return;
    if (depth > 100 || seen.has(index) || index >= this.entries.length) throw new Error("Invalid directory tree.");
    seen.add(index);
    const entry = this.entries[index];
    this.walk(entry.left, prefix, seen, depth + 1);
    const name = prefix + entry.name;
    if (entry.type === 1) this.walk(entry.child, `${name}/`, seen, depth + 1);
    else if (entry.type === 2) {
      if (this.streams.has(name)) throw new Error("Duplicate stream name.");
      this.streams.set(name, entry);
    } else throw new Error("Unexpected directory entry.");
    this.walk(entry.right, prefix, seen, depth + 1);
  }
  read(name: string): Buffer {
    const entry = this.streams.get(name);
    if (!entry) throw new Error(`Missing Cobra stream: ${name}.`);
    const mini = entry.size < 4096;
    const result = this.chain(entry.start, mini ? this.miniFat : this.fat, mini);
    if (entry.size > result.length) throw new Error("Truncated stream.");
    return result.subarray(0, entry.size);
  }
}
