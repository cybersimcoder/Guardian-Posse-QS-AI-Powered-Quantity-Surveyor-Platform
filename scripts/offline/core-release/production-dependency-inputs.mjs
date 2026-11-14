// Bounded data-only reads for the private production dependency producer.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
export const insist = (value, reason) => { if (!value) throw Error(reason); };
export const within = (root, item) => item === root || item.startsWith(root + path.sep);
export const LIMIT = { entries: 100000, file: 512 * 1024 ** 2, total: 2 * 1024 ** 3 };
export function relative(name) {
  insist(typeof name === "string" && name.length < 1024 && !path.isAbsolute(name) &&
    !/[\\\x00-\x1f\x7f]/.test(name) && name.split("/").length <= 64 &&
    name.split("/").every(p => p && p !== "." && p !== ".."), "UNSAFE_RELATIVE_PATH");
  return name;
}
export function directory(name) {
  insist(typeof name === "string" && path.isAbsolute(name), "ABSOLUTE_DIRECTORY_REQUIRED");
  const st = fs.lstatSync(name);
  insist(st.isDirectory() && !st.isSymbolicLink() && fs.realpathSync(name) === name &&
    [0, process.getuid()].includes(st.uid) && !(st.mode & 0o7022), "UNSAFE_DIRECTORY");
  return name;
}
export function read(file, maximum = LIMIT.file) {
  directory(path.dirname(file));
  const before = fs.lstatSync(file);
  insist(before.isFile() && !before.isSymbolicLink() && [0, process.getuid()].includes(before.uid) &&
    !(before.mode & 0o7022) && before.size <= maximum, "UNSAFE_REGULAR_FILE");
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const opened = fs.fstatSync(fd);
    insist(opened.dev === before.dev && opened.ino === before.ino, "INPUT_REPLACED");
    const bytes = Buffer.alloc(before.size);
    for (let offset = 0; offset < bytes.length;) {
      const count = fs.readSync(fd, bytes, offset, bytes.length - offset);
      insist(count > 0, "INPUT_TRUNCATED"); offset += count;
    }
    const after = fs.fstatSync(fd), current = fs.lstatSync(file);
    insist([after, current].every(s => s.dev === before.dev && s.ino === before.ino &&
      s.size === before.size && s.mtimeMs === before.mtimeMs && s.ctimeMs === before.ctimeMs &&
      s.mode === before.mode), "INPUT_DRIFT");
    return { bytes, mode: before.mode & 0o111 ? 0o755 : 0o644, sha256: hash(bytes) };
  } finally { fs.closeSync(fd); }
}
export function json(file, pin, maximum = 32 * 1024 ** 2) {
  insist(/^[a-f0-9]{64}$/.test(pin ?? ""), "EXTERNAL_INPUT_HASH_REQUIRED");
  const item = read(file, maximum);
  insist(item.sha256 === pin, "INPUT_HASH_MISMATCH");
  return { value: JSON.parse(item.bytes), sha256: item.sha256 };
}
export function inventory(root) {
  directory(root);
  const files = [], names = new Set();
  let count = 0, bytes = 0;
  function walk(parent, prefix = "") {
    for (const name of fs.readdirSync(parent).sort()) {
      const rel = relative(prefix + name), file = path.join(root, rel);
      insist(++count <= LIMIT.entries, "TREE_ENTRY_LIMIT");
      const folded = rel.normalize("NFC").toLowerCase();
      insist(!names.has(folded), "TREE_NAME_COLLISION"); names.add(folded);
      insist(!rel.split("/").some(p => /^(?:\.git|\.ssh|\.aws|\.gnupg|\.env(?:\..*)?)$/i.test(p)) &&
        !/\.(?:p12|pfx|keychain(?:-db)?)$/i.test(rel), "PRIVATE_TREE_INPUT_REFUSED");
      const st = fs.lstatSync(file);
      insist(!st.isSymbolicLink(), "TREE_LINK_REFUSED");
      if (st.isDirectory()) { directory(file); walk(file, rel + "/"); }
      else {
        const item = read(file); bytes += item.bytes.length;
        const privateHeader = new RegExp(["-----BEGIN ", "(?:[A-Z0-9]+ )*", "PRIVATE KEY-----"].join(""));
        insist(!privateHeader.test(item.bytes.toString("latin1")), "PRIVATE_KEY_CONTENT_REFUSED");
        insist(bytes <= LIMIT.total, "TREE_BYTE_LIMIT");
        files.push({ path: rel, size: item.bytes.length, sha256: item.sha256, mode: item.mode });
      }
    }
  }
  walk(root);
  return { files, bytes };
}
export function copyRows(input, output, rows) {
  directory(input);
  for (const row of rows) {
    const rel = relative(row.path), item = read(path.join(input, rel));
    insist(item.sha256 === row.sha256 && item.bytes.length === row.size && item.mode === row.mode,
      "COPY_INPUT_DRIFT");
    const target = path.join(output, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    fs.writeFileSync(target, item.bytes, { flag: "wx", mode: row.mode });
    fs.chmodSync(target, row.mode);
  }
}
export function toolReview(root, file, pin) {
  const review = json(file, pin).value;
  insist(review.schema === "gp.pnpm-tool-review.v1" && review.version === "10.26.1" &&
    review.entry === "bin/pnpm.cjs" && Array.isArray(review.files), "PNPM_TOOL_REVIEW_REQUIRED");
  const actual = inventory(root);
  insist(JSON.stringify(actual.files) === JSON.stringify(review.files), "PNPM_TOOL_INVENTORY_MISMATCH");
  const pkg = JSON.parse(read(path.join(root, "package.json"), 2 * 1024 ** 2).bytes);
  insist(pkg.name === "pnpm" && pkg.version === "10.26.1" &&
    actual.files.some(f => f.path === review.entry), "PINNED_PNPM_PACKAGE_REQUIRED");
  return { ...actual, entry: review.entry, reviewSha256: pin };
}
export function inspectTool(root) {
  const result = inventory(root);
  return { schema: "gp.pnpm-tool-review-proposal.v1", version: "10.26.1",
    entry: "bin/pnpm.cjs", files: result.files, inputApproval: "NOT_GRANTED" };
}
