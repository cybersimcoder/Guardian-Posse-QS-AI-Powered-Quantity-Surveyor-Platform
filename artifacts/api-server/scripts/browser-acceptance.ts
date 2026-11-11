/**
 * Independent CLI, never imported by normal dev/start or production builds.
 * No DB/frontend/process launcher. Permission checks precede runtime imports.
 */
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import type { Server } from "node:http";
import { prepareBrowserAcceptance } from "../src/browserAcceptance.js";

export async function main() {
  const prepared = await prepareBrowserAcceptance();
  let server: Server;
  try { server = prepared.app.listen(prepared.config.port, prepared.config.bind); }
  catch (error) { await prepared.close(); throw error; }
  let stopping = false;
  const stop = async (exitCode: number) => {
    if (stopping) return;
    stopping = true;
    try {
      server.closeAllConnections();
      await new Promise<void>(done => server.close(() => done()));
      await prepared.close();
      process.exitCode = exitCode;
    } catch {
      console.error("[browser-acceptance] shutdown incomplete; inspect approved process ownership");
      process.exitCode = 1;
    }
  };
  server.once("error", () => { void stop(1); });
  server.once("listening", () => console.log(
    "[browser-acceptance] restricted listener active; local PCM sign-in acceptance remains BLOCKED",
  ));
  process.once("SIGINT", () => { void stop(0); });
  process.once("SIGTERM", () => { void stop(0); });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(() => {
    // Do not print raw DB, session, signing-key or request errors.
    console.error("[browser-acceptance] preparation refused; no readiness claim");
    process.exitCode = 1;
  });
}
