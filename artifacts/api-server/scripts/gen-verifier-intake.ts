/**
 * gen-verifier-intake.ts — inline the CANONICAL file-intake detector into the two
 * standalone offline verifiers so the three copies can never drift apart.
 *
 * WHY THIS EXISTS:
 *   The logic that decides what KIND of file an auditor dropped in (a bare bundle,
 *   a wrapped single-bundle envelope, or a multi-run audit pack) plus the two
 *   contract gates used to be hand-copied into THREE files. The standalone browser
 *   page (verify-bundle.html) and CLI (verify-bundle.mjs) must stay self-contained
 *   single files an auditor can run fully offline, so they cannot `import` a shared
 *   module at runtime. Instead this step INLINES the canonical block
 *   (verified-legal-ai/src/lib/bundleIntake.shared.js) — verbatim — into both
 *   files, between fixed BEGIN/END markers. The in-app shared lib
 *   (src/lib/bundleVerify.ts) is bundled, so it imports the canonical module
 *   directly. legalVerifyOfflineVerifierIntake.drift.test.ts fails loudly if
 *   either inlined copy drifts from the source.
 *
 * SELF-MAINTAINING:
 *   generateVerifierAssets() calls inlineIntakeDetector() BEFORE it reads + embeds
 *   the two verifier files, so the build prestep and post-merge setup refresh the
 *   inlined copies without a manual step. The drift test is the backstop.
 *
 * Run manually with: pnpm --filter @workspace/api-server run gen:verifier-assets
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ARTIFACT = resolve(HERE, "../../verified-legal-ai");

export const CANONICAL_SRC = resolve(ARTIFACT, "src/lib/bundleIntake.shared.js");
export const HTML_SRC = resolve(ARTIFACT, "public/verify-bundle.html");
export const MJS_SRC = resolve(ARTIFACT, "scripts/verify-bundle.mjs");

// Markers that bracket the authored block inside the canonical source.
const CANON_BEGIN = "// ── BEGIN CANONICAL FILE-INTAKE DETECTOR ──";
const CANON_END = "// ── END CANONICAL FILE-INTAKE DETECTOR ──";

// Markers that bracket the inlined block inside each generated verifier. The CLI
// (.mjs) carries them at column 0; the HTML carries the same lines indented to sit
// inside its <script> block (HTML_INDENT spaces).
export const INLINE_BEGIN =
  "// ── BEGIN GENERATED FILE-INTAKE DETECTOR — canonical: src/lib/bundleIntake.shared.js (run gen:verifier-assets) ──";
export const INLINE_END = "// ── END GENERATED FILE-INTAKE DETECTOR ──";
export const HTML_INDENT = "      ";

/**
 * Read the canonical intake block — the column-0 function declarations between the
 * canonical markers, with no `export` statement and no surrounding blank lines.
 */
export function readCanonicalBlock(): string {
  const src = readFileSync(CANONICAL_SRC, "utf8");
  const begin = src.indexOf(CANON_BEGIN);
  const end = src.indexOf(CANON_END);
  if (begin === -1 || end === -1 || end < begin) {
    throw new Error(`Could not locate the canonical intake markers in ${CANONICAL_SRC}`);
  }
  return src
    .slice(begin + CANON_BEGIN.length, end)
    .replace(/^\n+/, "")
    .replace(/\s+$/, "");
}

/** Render the canonical block as it must appear (inclusive of markers) in the HTML. */
export function renderHtmlBlock(block: string): string {
  const body = block
    .split("\n")
    .map((line) => (line.length === 0 ? "" : HTML_INDENT + line))
    .join("\n");
  return `${HTML_INDENT}${INLINE_BEGIN}\n${body}\n${HTML_INDENT}${INLINE_END}`;
}

/** Render the canonical block as it must appear (inclusive of markers) in the CLI .mjs. */
export function renderMjsBlock(block: string): string {
  return `${INLINE_BEGIN}\n${block}\n${INLINE_END}`;
}

/** Slice the inclusive [BEGIN..END] generated region out of an already-inlined file. */
export function extractGeneratedRegion(file: string, indent: string): string {
  const beginLine = indent + INLINE_BEGIN;
  const endLine = indent + INLINE_END;
  const begin = file.indexOf(beginLine);
  const end = file.indexOf(endLine);
  if (begin === -1 || end === -1 || end < begin) {
    throw new Error("Could not locate the generated file-intake markers in the verifier file.");
  }
  return file.slice(begin, end + endLine.length);
}

function replaceRegion(file: string, indent: string, replacement: string): string {
  const beginLine = indent + INLINE_BEGIN;
  const endLine = indent + INLINE_END;
  const begin = file.indexOf(beginLine);
  const end = file.indexOf(endLine);
  if (begin === -1 || end === -1 || end < begin) {
    throw new Error("Could not locate the generated file-intake markers to replace.");
  }
  return file.slice(0, begin) + replacement + file.slice(end + endLine.length);
}

/**
 * Inline the canonical block into verify-bundle.html and verify-bundle.mjs.
 * Idempotent: when a file already matches the canonical, it is left untouched.
 * Returns the (possibly unchanged) file contents so callers can hash/embed them.
 */
export function inlineIntakeDetector(): {
  html: string;
  mjs: string;
  changed: { html: boolean; mjs: boolean };
} {
  const block = readCanonicalBlock();

  const html = readFileSync(HTML_SRC, "utf8");
  const newHtml = replaceRegion(html, HTML_INDENT, renderHtmlBlock(block));
  const htmlChanged = newHtml !== html;
  if (htmlChanged) writeFileSync(HTML_SRC, newHtml, "utf8");

  const mjs = readFileSync(MJS_SRC, "utf8");
  const newMjs = replaceRegion(mjs, "", renderMjsBlock(block));
  const mjsChanged = newMjs !== mjs;
  if (mjsChanged) writeFileSync(MJS_SRC, newMjs, "utf8");

  return { html: newHtml, mjs: newMjs, changed: { html: htmlChanged, mjs: mjsChanged } };
}

// Run as a CLI when invoked directly.
if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  const res = inlineIntakeDetector();
  console.log(
    `Inlined canonical file-intake detector — html ${res.changed.html ? "updated" : "unchanged"}, mjs ${res.changed.mjs ? "updated" : "unchanged"}`,
  );
}
