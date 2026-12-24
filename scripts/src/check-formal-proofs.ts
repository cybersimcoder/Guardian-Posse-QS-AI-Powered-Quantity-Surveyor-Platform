/**
 * Formal-proof honesty gate.
 *
 * The Verified Legal AI product publicly claims that its compliance-bundle,
 * citation-attestation, and calibration constructions are "machine-checked" by
 * a sorry-free Isabelle/HOL proof. This gate guarantees that claim cannot
 * silently rot on a future edit. It does TWO things:
 *
 *   1. Source audit (always runs, no toolchain required): strips Isabelle
 *      comments + cartouches from each honesty-critical theory and fails if any
 *      `sorry` / `oops` proof-evasion command — or a `quick_and_dirty` toggle
 *      that would make `sorry` silent — survives. This is the fast gate that
 *      catches "someone replaced a real proof with sorry while still claiming
 *      machine-checked".
 *
 *   2. Kernel build (runs when `isabelle` is on PATH): builds the dedicated
 *      `LegalVerify_Compliance` session (formal/ROOT) and fails on any compile
 *      error or remaining `sorry` oracle. This is the deep gate that confirms
 *      the proofs actually type-check against the Isabelle kernel.
 *
 * Scope is deliberately the honesty-critical theories only — the LeapA/LeapB
 * research-frontier theories carry intentional `sorry` markers and are NOT
 * gated here (see formal/ROOT).
 *
 * Isabelle (~1.5–2 GB) is NOT pinned in this project's Nix environment — it was
 * removed to keep the deployment image under the 8 GiB Autoscale limit. The
 * kernel build is fail-closed by default when the toolchain is missing; the
 * project's `proofs:check` script opts into source-audit-only by exporting
 * `PROOFS_ALLOW_MISSING_ISABELLE=1`, which STILL loudly reports that the proofs
 * were not machine-checked in this environment. The `.thy` sources remain
 * published and machine-checkable by any standard Isabelle/HOL install, and the
 * source audit runs continuously so a `sorry` can never creep in unnoticed.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { stageIsabelleSources } from "./isabelle-source-staging.js";
import { runIsabelleProcess } from "./isabelle-process.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const FORMAL_DIR = join(REPO_ROOT, "formal");

/**
 * Isabelle sessions that contain ONLY the sorry-free, honesty-critical proofs.
 *   - LegalVerify_Compliance: the Verified Legal AI compliance constructions.
 *   - VeriGate_Trust:         the VeriGate Trust Score (VTS) combiner properties
 *                             (boundedness, monotonicity, severity-gating).
 * Both are gated together because the product publicly claims BOTH sets are
 * "machine-checked, sorry-free".
 */
const STRICT_KERNEL = process.env.GP_PROOFS_PCM_RTOS === "1";
const INCLUDE_PCM_RTOS = STRICT_KERNEL ||
  process.argv.includes("--include-rtos-pcm");
// Preserve the live source-audit interface without allowing it to bypass the
// explicitly requested four-session kernel gate.
const SOURCE_AUDIT_ONLY = process.argv.includes("--source-audit-only") && !STRICT_KERNEL;
const ISABELLE_BIN = process.env.ISABELLE_BIN || "isabelle";
const SESSIONS = ["LegalVerify_Compliance", "VeriGate_Trust",
  ...(INCLUDE_PCM_RTOS ? ["GPRTOS_Properties", "PCM_Compositions"] : []),
  ...(STRICT_KERNEL ? ["VeriGate_Composition", "VeriGate_Streams", "LeapB_Properties"] : [])];

/** Gated by proofs:kernel only; these may not declare global axioms. */
const EXTENDED_THEORIES = STRICT_KERNEL ? [
  "VeriGate/AttestationAlgebra_Properties.thy",
  "VeriGate/CrossStream_Properties.thy",
  "VeriGate/SessionBoundary_Properties.thy",
  ...readdirSync(join(FORMAL_DIR, "LeapB")).filter(f => f.endsWith(".thy")).sort().map(f => `LeapB/${f}`),
] : [];

/** Theory files (relative to formal/) the product claims are machine-checked. */
const HONESTY_THEORIES = [
  "LegalVerify/LCRA_Properties.thy",
  "LegalVerify/Calibration_Properties.thy",
  "LegalVerify/Compliance_Bundle_Properties.thy",
  "LegalVerify/Assurance_Case_Properties.thy",
  "LegalVerify/Calibration_Certification.thy",
  "VeriGate/VTS_Properties.thy",
  ...(INCLUDE_PCM_RTOS ? ["GPRTOS/TaskDeadline_Properties.thy",
    "GPRTOS/EpochSeal_Properties.thy", "GPRTOS/RtosChain_Properties.thy",
    "VeriGate/PCM_Compositions.thy"] : []),
  ...EXTENDED_THEORIES,
];

type Finding = { file: string; message: string };

const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const DIM = "\x1b[2m";
const BOLD = "\x1b[1m";
const RESET = "\x1b[0m";

/**
 * Remove Isabelle comments `(* ... *)` (nestable) and text cartouches
 * `‹ ... ›` / `\<open> ... \<close>` so that prose mentions of the word
 * "sorry" (e.g. "No sorry in this file") never trip the token scan. Returns a
 * length-preserving string where stripped regions are blanked to spaces, so
 * line numbers stay accurate.
 */
function stripCommentsAndCartouches(src: string): string {
  const out = src.split("");
  const n = src.length;
  let i = 0;
  let commentDepth = 0;
  let cartoucheDepth = 0;

  const blank = (idx: number) => {
    if (out[idx] !== "\n") out[idx] = " ";
  };

  while (i < n) {
    const two = src.slice(i, i + 2);
    const openCart = src.slice(i, i + 7); // \<open>
    const closeCart = src.slice(i, i + 8); // \<close>

    if (commentDepth === 0 && cartoucheDepth === 0 && two === "(*") {
      commentDepth = 1;
      blank(i);
      blank(i + 1);
      i += 2;
      continue;
    }
    if (commentDepth > 0) {
      if (two === "(*") {
        commentDepth++;
        blank(i);
        blank(i + 1);
        i += 2;
        continue;
      }
      if (two === "*)") {
        commentDepth--;
        blank(i);
        blank(i + 1);
        i += 2;
        continue;
      }
      blank(i);
      i++;
      continue;
    }

    // Cartouches (only when not in a comment).
    if (src[i] === "\u2039" /* ‹ */ || openCart === "\\<open>") {
      cartoucheDepth++;
      const step = openCart === "\\<open>" ? 7 : 1;
      for (let k = 0; k < step; k++) blank(i + k);
      i += step;
      continue;
    }
    if (cartoucheDepth > 0) {
      if (src[i] === "\u203a" /* › */ || closeCart === "\\<close>") {
        cartoucheDepth--;
        const step = closeCart === "\\<close>" ? 8 : 1;
        for (let k = 0; k < step; k++) blank(i + k);
        i += step;
        continue;
      }
      blank(i);
      i++;
      continue;
    }

    i++;
  }
  return out.join("");
}

/** Report every line a whole-word token appears on (1-indexed). */
function findToken(code: string, token: string): number[] {
  const re = new RegExp(`\\b${token}\\b`, "g");
  const lines: number[] = [];
  code.split("\n").forEach((line, idx) => {
    if (re.test(line)) lines.push(idx + 1);
    re.lastIndex = 0;
  });
  return lines;
}

function auditSource(): Finding[] {
  const findings: Finding[] = [];
  for (const rel of HONESTY_THEORIES) {
    const abs = join(FORMAL_DIR, rel);
    let raw: string;
    try {
      raw = readFileSync(abs, "utf8");
    } catch {
      findings.push({ file: rel, message: "theory file is missing" });
      continue;
    }

    // Structural sanity — a truncated/empty theory must not pass silently.
    if (!/^\s*theory\s+\S+/m.test(raw))
      findings.push({ file: rel, message: "no `theory` header found" });
    if (!/^\s*begin\b/m.test(raw))
      findings.push({ file: rel, message: "no `begin` keyword found" });
    if (!/\bend\b\s*$/.test(raw.trimEnd()))
      findings.push({ file: rel, message: "does not end with `end`" });

    const code = stripCommentsAndCartouches(raw);

    for (const token of ["sorry", "oops"]) {
      const lines = findToken(code, token);
      if (lines.length)
        findings.push({
          file: rel,
          message: `proof-evasion command \`${token}\` at line(s) ${lines.join(", ")}`,
        });
    }
    // An inconsistent global axiom would make every later theorem vacuous.
    if (EXTENDED_THEORIES.includes(rel) && /^\s*(axiomatization|axioms)\b/m.test(code))
      findings.push({ file: rel, message: "global axiom declared; use a locale assumption" });

    // A quick_and_dirty toggle inside a theory would make `sorry` build clean.
    if (/\bquick_and_dirty\b/.test(code))
      findings.push({
        file: rel,
        message: "`quick_and_dirty` toggle present — would let `sorry` build silently",
      });
  }
  return findings;
}

function isabelleAvailable(): boolean {
  const r = spawnSync(ISABELLE_BIN, ["version"], { encoding: "utf8", timeout: 30_000 });
  if (r.status === 0 && INCLUDE_PCM_RTOS && r.stdout.trim() !== "Isabelle2024") {
    console.error("The PCM/RTOS kernel gate requires Isabelle2024; configured executable reported another version.");
    return false;
  }
  return r.status === 0;
}

// The honesty theories use Isabelle's native UTF-8 symbols (e.g. `⇒`). Under a
// non-UTF-8 locale (the validation runner defaults to C), the JVM that drives
// `isabelle build` picks an ASCII default charset and the inner lexer reads
// those multi-byte symbols byte-by-byte, failing with "Inner lexical error".
// Pin a UTF-8 locale (en_US.UTF-8 is present on the image; C.UTF-8 is not always
// a recognized name and silently falls back to C) AND force the JVM file
// encoding so the gate is locale-independent.
const JAVA_OPTS = [process.env.ISABELLE_TOOL_JAVA_OPTIONS ?? "", "-Dfile.encoding=UTF-8", "-Dsun.jnu.encoding=UTF-8"]
  .join(" ")
  .trim();
const UTF8_ENV = {
  ...process.env,
  LANG: "en_US.UTF-8",
  LC_ALL: "en_US.UTF-8",
  LC_CTYPE: "en_US.UTF-8",
  ISABELLE_TOOL_JAVA_OPTIONS: JAVA_OPTS,
};

async function runIsabelleBuild(): Promise<{ ok: boolean; output: string }> {
  try {
    const staged = stageIsabelleSources(REPO_ROOT);
    console.log(`   Proof input record: ${staged.inputManifestPath}`);
    const result = await runIsabelleProcess(
      ISABELLE_BIN,
      ["build", "-j", "1", "-d", staged.formalDir, "-o", "threads=1", "-o", "quick_and_dirty=false", ...SESSIONS],
      FORMAL_DIR, UTF8_ENV,
    );
    staged.assertUnchanged();
    const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}\n${result.error?.message ?? ""}`.trim();
    // Even on a zero exit, a `sorry` shows up as a skipped/oracle proof.
    const tainted = /Skipped proofs|oracle|contains unfinished/i.test(output);
    const ok = result.status === 0 && !result.signal && !result.error && !tainted;
    const recordDir = dirname(staged.inputManifestPath);
    const sha256 = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
    writeFileSync(join(recordDir, "kernel-build.log"), output, { flag: "wx", mode: 0o600 });
    writeFileSync(join(recordDir, "kernel-result.json"), JSON.stringify({
      schema: "gp.isabelle.kernel-result.v1", verdict: ok ? "KERNEL_PASS" : "KERNEL_FAIL",
      sessions: SESSIONS, executable: ISABELLE_BIN, hostPlatform: process.platform, hostArch: process.arch,
      exitCode: result.status, signal: result.signal, taintedOutput: tainted,
      inputManifestSha256: sha256(readFileSync(staged.inputManifestPath)), buildLogSha256: sha256(output),
      signature: "UNSIGNED", hardwareAcceptance: "NOT_VERIFIED", productionReadiness: "NOT_ASSERTED",
      scope: "Selected modeled statements only. Not all patent claims, cryptographic hardness, native device qualification or hardware-rooted enforcement.",
    }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    console.log(`   Kernel result record: ${join(recordDir, "kernel-result.json")}`);
    return { ok, output };
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string };
    return { ok: false, output: `${err.stdout ?? ""}\n${err.stderr ?? ""}\n${e instanceof Error ? e.message : "Kernel build failed"}`.trim() };
  }
}

async function main(): Promise<void> {
  console.log(`${BOLD}Formal-proof honesty gate${RESET}`);
  console.log(
    `${DIM}Sessions ${SESSIONS.join(", ")} — ${HONESTY_THEORIES.length} honesty-critical theories${RESET}\n`,
  );

  const findings = auditSource();

  console.log(`${BOLD}1. Source audit (sorry/oops/structure)${RESET}`);
  if (findings.length) {
    for (const f of findings) console.log(`   ${RED}✗${RESET} ${f.file}: ${f.message}`);
  } else {
    for (const t of HONESTY_THEORIES) console.log(`   ${GREEN}✓${RESET} ${t}`);
  }

  console.log(`\n${BOLD}2. Isabelle kernel build${RESET}`);
  let buildFailed = false;
  let kernelSkipped = false;
  if (SOURCE_AUDIT_ONLY) {
    kernelSkipped = true;
    console.log(`   ${YELLOW}Kernel SKIPPED: explicit source-audit-only mode; no Isabelle invocation.${RESET}`);
  } else if (!isabelleAvailable()) {
    // A green source audit only proves the absence of `sorry` tokens, not that
    // the proofs actually type-check. The default is therefore fail-closed: a
    // missing toolchain is an error, NOT a silent pass.
    //
    // Isabelle (~1.5–2 GB) was removed from this project's Nix environment to
    // keep the deployment image under the 8 GiB limit, so the project's own
    // `proofs:check` opts into source-audit-only via PROOFS_ALLOW_MISSING_ISABELLE.
    // Even then we stay LOUD and never report the proofs as machine-checked here.
    if (!INCLUDE_PCM_RTOS && process.env.PROOFS_ALLOW_MISSING_ISABELLE === "1") {
      kernelSkipped = true;
      console.log(
        `   ${YELLOW}⚠${RESET} \`isabelle\` not on PATH — kernel machine-check ${BOLD}SKIPPED${RESET}.`,
      );
      console.log(
        `   ${DIM}Isabelle was removed from this environment to keep the deployment image\n` +
          `   under the 8 GiB limit. The ${HONESTY_THEORIES.length} published .thy files remain sorry-free\n` +
          `   (audit above) and machine-checkable by any standard Isabelle/HOL install:\n` +
          `   Use a verified native toolchain via ISABELLE_BIN and run\n` +
          `   \`pnpm --filter @workspace/scripts run proofs:kernel\`.${RESET}`,
      );
    } else {
      buildFailed = true;
      console.log(
        `   ${RED}✗${RESET} The configured Isabelle executable is unavailable or unsupported — cannot machine-check the proofs.`,
      );
      console.log(
        `   ${DIM}Pre-stage a verified native Isabelle2024 and set ISABELLE_BIN.\n` +
          `   The strict PCM/RTOS gate never accepts a source-only substitute.${RESET}`,
      );
    }
  } else {
    const { ok, output } = await runIsabelleBuild();
    if (ok) {
      console.log(
        `   ${GREEN}✓${RESET} ${SESSIONS.join(" + ")} built clean (no errors, no sorry oracle)`,
      );
    } else {
      buildFailed = true;
      console.log(
        `   ${RED}✗${RESET} ${SESSIONS.join(" / ")} build failed or left an unfinished proof:`,
      );
      console.log(
        output
          .split("\n")
          .map((l) => `      ${l}`)
          .join("\n"),
      );
    }
  }

  console.log("");
  if (findings.length || buildFailed) {
    console.log(
      `${RED}${BOLD}FAILED${RESET} — the "machine-checked, sorry-free" claim is NOT currently honest. Fix the proofs above before shipping.`,
    );
    process.exit(1);
  }
  if (kernelSkipped) {
    console.log(
      `${YELLOW}${BOLD}PASSED (source-audit only)${RESET} — proofs are sorry-free and structurally ` +
        `intact; kernel machine-check SKIPPED (${SOURCE_AUDIT_ONLY ? "explicit audit-only request" : "Isabelle not installed"}). Published .thy files ` +
        `remain machine-checkable.`,
    );
    return;
  }
  console.log(`${GREEN}${BOLD}PASSED${RESET} — compliance proofs are sorry-free and machine-checked.`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
