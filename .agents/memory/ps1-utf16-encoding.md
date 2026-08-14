---
name: PS1 UTF-16 encoding trap in tests
description: install-windows.ps1 and test-install-windows.ps1 are UTF-16 LE encoded; readFileSync with "utf8" silently garbles the content and breaks toContain() assertions.
---

PowerShell `.ps1` files in `scripts/offline/` are UTF-16 LE encoded (BOM present).

**Rule:** Never use `readFileSync(psFile, "utf8")` to check string content of a `.ps1` file in a vitest test — the byte pairs decode as garbage and `toContain()` always returns false without throwing.

**Why:** Node's `readFileSync(path, "utf8")` interprets each raw byte as a UTF-8 code unit. UTF-16 LE encodes every ASCII character as two bytes (e.g. `D` = `0x44 0x00`), so the result is interleaved nulls and partial characters — "DATABASE_URL" becomes unrecognizable.

**How to apply:** Use the `fileContains(path, string)` helper pattern:
```ts
function fileContains(filePath: string, search: string): boolean {
  try {
    execFileSync("grep", ["-q", search, filePath]);
    return true;
  } catch {
    return false;
  }
}
```
`grep` uses C locale byte-by-byte matching that finds ASCII patterns in UTF-16 LE (each ASCII char has the same byte at an even offset). This is encoding-agnostic for ASCII strings.

Applies to: `windowsInstallerSync.drift.test.ts` and any future test reading `.ps1` files from `scripts/offline/`.
