import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, realpathSync, mkdirSync, copyFileSync, rmSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "deploy/pdf-tools");
const run = (tool, args) => execFileSync(tool, args, { encoding: "utf8", timeout: 20000 });
const names = ["pdftotext", "pdfinfo", "pdftoppm", "tesseract"];
rmSync(out, { recursive: true, force: true });
for (const dir of ["bin", "lib", "native", "share/tessdata"]) mkdirSync(path.join(out, dir), { recursive: true });
function copyLibrary(source) {
  const destination = path.join(out, "lib", path.basename(source));
  if (existsSync(destination)) {
    const hash = p => createHash("sha256").update(readFileSync(p)).digest("hex");
    if (hash(source) !== hash(destination)) throw Error("Incompatible PDF-tool shared libraries: " + path.basename(source));
  } else copyFileSync(source, destination);
}
for (const name of names) {
  let binary = realpathSync(run("/bin/sh", ["-c", 'command -v "$1"', "sh", name]).trim());
  if (name === "tesseract") {
    const languages = run(binary, ["--list-langs"]);
    const data = languages.match(/^List of available languages in "([^"]+)"/m)?.[1];
    if (!data || !/^eng$/m.test(languages)) throw Error("English OCR data unavailable");
    for (const language of ["eng", "osd"]) {
      const source = path.join(data, language + ".traineddata");
      if (existsSync(source)) copyFileSync(source, path.join(out, "share/tessdata", language + ".traineddata"));
    }
    // Nix's Tesseract entrypoint is a data-path wrapper, not an ELF executable.
    const header = readFileSync(binary);
    if (header.subarray(0, 2).toString() === "#!") {
      const target = header.toString().match(/^exec "(\/nix\/store\/[^"]+\/bin\/tesseract)"\s/m)?.[1];
      if (!target) throw Error("Unsupported Tesseract wrapper");
      binary = realpathSync(target);
    }
  }
  if (readFileSync(binary).subarray(0, 4).toString("hex") !== "7f454c46")
    throw Error("PDF tool is not an ELF executable: " + name);
  const linked = run("ldd", [binary]);
  if (linked.includes("not found")) throw Error("PDF-tool dependency unavailable: " + name);
  const libraries = [...linked.matchAll(/(?:=>\s+|^\s*)(\/[^\s]+)/gm)].map(m => m[1]);
  const loader = libraries.find(p => /\/ld-linux-x86-64\.so\.2$/.test(p));
  if (!loader) throw Error("PDF-tool loader unavailable: " + name);
  libraries.forEach(copyLibrary);
  copyFileSync(binary, path.join(out, "native", name));
  writeFileSync(path.join(out, "bin", name), `#!/bin/sh
set -eu
HERE="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
export TESSDATA_PREFIX="$HERE/share/tessdata"
exec "$HERE/lib/ld-linux-x86-64.so.2" --library-path "$HERE/lib" "$HERE/native/${name}" "$@"
`, { mode: 0o755 });
}
for (const name of names) run(path.join(out, "bin", name), [name === "tesseract" ? "--version" : "-v"]);
console.log("[deploy] packaged self-contained PDF/OCR tools and English OCR data");
