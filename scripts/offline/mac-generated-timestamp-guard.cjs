"use strict";
// Only these two compiler metadata inputs contain a known volatile UTC timestamp.
// No reserialization, whitespace normalization, or broader generated-file exception.
const PATHS = new Set([
  "artifacts/guardianposse-grid/src/data/oscalExport.generated.json",
  "artifacts/guardianposse-grid/src/data/whitepaperSource.generated.json",
]);
function isTimestampOnlyGeneratedChange(file, before, after) {
  if (!PATHS.has(file) || !Buffer.isBuffer(before) || !Buffer.isBuffer(after) ||
      before.length > 8192 || after.length > 8192) return false;
  function normalize(bytes) {
    const text = bytes.toString("utf8");
    if (!Buffer.from(text, "utf8").equals(bytes)) return null;
    const matches = [...text.matchAll(/"generatedAt": "(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)"/g)];
    if (matches.length !== 1) return null;
    const match = matches[0], stamp = match[1];
    try {
      if (JSON.parse(text)?.generatedAt !== stamp ||
          new Date(stamp).toISOString() !== stamp.replace(/Z$/, ".000Z")) return null;
    } catch { return null; }
    // Replace only the literal timestamp value, leaving every other byte intact.
    const offset = match.index + '"generatedAt": "'.length;
    return text.slice(0, offset) + "<UTC_GENERATION_TIMESTAMP>" + text.slice(offset + stamp.length);
  }
  const old = normalize(before), next = normalize(after);
  return old !== null && next !== null && old === next;
}
module.exports = { isTimestampOnlyGeneratedChange, isGeneratedTimestampPath: file => PATHS.has(file) };
