import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Worker threads must not depend on Electron's main-process ASAR filesystem
// patch or resolve packages inside app.asar. Bundle the parser and its JS deps.
await build({
  entryPoints: [path.join(root, "src-main/spreadsheet-parser.ts")],
  outfile: path.join(root, "dist/spreadsheet-parser-worker.cjs"),
  bundle: true, platform: "node", format: "cjs", target: "node20",
  // @aws-sdk/client-s3 is an optional runtime require inside unzipper@0.12.5.
  external: ["@aws-sdk/client-s3"],
  legalComments: "inline", sourcemap: false,
});
