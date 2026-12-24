import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

/** Isabelle requires distinct session directories. Keep canonical theory paths/bytes intact. */
export function stageIsabelleSources(repoRoot: string, outputRoot = join(repoRoot, ".local", "isabelle-evaluations")) {
  const source = join(repoRoot, "formal");
  const files: string[] = [];
  function walk(dir: string) {
    for (const entry of readdirSync(dir).sort()) {
      const file = join(dir, entry), stat = lstatSync(file);
      if (stat.isSymbolicLink()) throw new Error("Symlinks are not accepted in proof source staging");
      if (stat.isDirectory()) walk(file);
      else if (stat.isFile() && (entry === "ROOT" || entry.endsWith(".thy"))) files.push(relative(source, file));
    }
  }
  walk(source);
  const hash = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
  const inputs = files.map(path => ({ path, sha256: hash(join(source, path)) }));
  mkdirSync(outputRoot, { recursive: true });
  const runDir = mkdtempSync(join(outputRoot, "kernel-"));
  const formalDir = join(runDir, "formal");
  for (const file of files) {
    const target = join(formalDir, file);
    mkdirSync(join(target, ".."), { recursive: true });
    copyFileSync(join(source, file), target);
  }
  // Sessions sharing formal/VeriGate get their own build-copy directory.
  const relocated: Array<[string, string[]]> = [
    ["VeriGate_Composition", ["AttestationAlgebra_Properties"]],
    ["PCM_Compositions", ["PCM_Compositions"]],
  ];
  let root = readFileSync(join(source, "ROOT"), "utf8");
  if (root.includes("session VeriGate_Streams ")) {
    relocated.push(["VeriGate_Streams", ["CrossStream_Properties", "SessionBoundary_Properties"]]);
  }
  for (const [session, theories] of relocated) {
    const declaration = `session ${session} in "VeriGate"`;
    if (root.split(declaration).length !== 2) throw new Error(`Unexpected ${session} session layout`);
    root = root.replace(declaration, `session ${session} in "${session}"`);
    mkdirSync(join(formalDir, session), { recursive: true });
    for (const theory of theories) {
      copyFileSync(join(source, "VeriGate", `${theory}.thy`), join(formalDir, session, `${theory}.thy`));
    }
  }
  writeFileSync(join(formalDir, "ROOT"), root);
  const inputManifestPath = join(runDir, "input-manifest.json");
  writeFileSync(inputManifestPath, JSON.stringify({
    schema: "gp.isabelle.source-staging.v1", inputs,
    stagedRootSha256: hash(join(formalDir, "ROOT")),
    scope: "Unsigned build-input record. Session-directory normalization only; theory bytes unchanged. No hardware attestation.",
  }, null, 2) + "\n");
  return {
    formalDir, inputManifestPath,
    assertUnchanged() {
      for (const input of inputs) {
        if (!existsSync(join(source, input.path)) || hash(join(source, input.path)) !== input.sha256 ||
            (input.path !== "ROOT" && hash(join(formalDir, input.path)) !== input.sha256)) {
          throw new Error(`Proof source changed during kernel verification: ${input.path}`);
        }
      }
      if (hash(join(formalDir, "ROOT")) !== createHash("sha256").update(root).digest("hex")) {
        throw new Error("Staged session definitions changed during kernel verification");
      }
      for (const [session, theories] of relocated) {
        for (const theory of theories) {
          if (hash(join(formalDir, session, `${theory}.thy`)) !== hash(join(source, "VeriGate", `${theory}.thy`))) {
            throw new Error("Staged composition theory changed during kernel verification");
          }
        }
      }
    },
  };
}
