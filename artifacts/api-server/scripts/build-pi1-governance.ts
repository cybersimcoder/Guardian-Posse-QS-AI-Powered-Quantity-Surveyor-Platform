import { build } from "esbuild";
import { cp, mkdir } from "node:fs/promises";
import path from "node:path";

/** Package portable source, not cloud-host binaries or operator credentials. */
export async function buildPi1Governance(workspaceRoot: string, destination: string) {
  await mkdir(destination, { recursive: true });
  await build({
    entryPoints: [path.join(workspaceRoot, "lib/verigate-edge/src/cli.ts")],
    outfile: path.join(destination, "verigate.mjs"),
    platform: "node",
    target: "node20",
    format: "esm",
    bundle: true,
  });
  await cp(path.join(workspaceRoot, "scripts/spiderclaw-pi/qualify-pi1-governance.mjs"),
    path.join(destination, "qualify.mjs"));
  await cp(path.join(workspaceRoot, "scripts/spiderclaw-pi/PI1-VERIGATE-RTOS.md"),
    path.join(destination, "README.md"));
  for (const relative of [
    "Makefile", "FreeRTOSConfig.h", "README.md", "include", "src", "demo", "service",
  ]) {
    const dest = path.join(destination, "native/gp-rtos-harness", relative);
    await mkdir(path.dirname(dest), { recursive: true });
    await cp(path.join(workspaceRoot, "native/gp-rtos-harness", relative), dest, { recursive: true });
  }
  for (const relative of [
    "tasks.c", "queue.c", "list.c", "LICENSE.md", "include", "portable/ThirdParty/GCC/Posix",
  ]) {
    const dest = path.join(destination, "native/vendor/freertos-kernel", relative);
    await mkdir(path.dirname(dest), { recursive: true });
    await cp(path.join(workspaceRoot, "native/vendor/freertos-kernel", relative), dest, { recursive: true });
  }
}
