import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { digest, privateDirectory, sha } from "./common.mjs";

/** New binary only; no installer, service activation or diagnostic replacement. */
export function buildAdmitted({ stateRoot, authorityPublicKey, policyDigest, output, opensslInclude, opensslLib }) {
  if (process.platform !== "linux") throw Error("linux_qualification_only");
  privateDirectory(stateRoot);
  digest(policyDigest);
  if (authorityPublicKey.type !== "public" || authorityPublicKey.asymmetricKeyType !== "ed25519")
    throw Error("pinned_ed25519_authority_required");
  const pub = authorityPublicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("hex");
  for (const p of [stateRoot, output, opensslInclude, opensslLib]) {
    if (!path.isAbsolute(p) || !/^[A-Za-z0-9_./-]+$/.test(p) || path.resolve(p) !== p)
      throw Error("literal_absolute_build_paths_required");
  }
  // Exclusive output creation, with no dependency download or global changes.
  fs.mkdirSync(output, { mode: 0o700 });
  const header = `#define GP_NATIVE_PUBLIC_HEX "${pub}"\n#define GP_NATIVE_POLICY_HEX "${policyDigest}"\n#define GP_NATIVE_STATE_ROOT "${stateRoot}"\n`;
  fs.writeFileSync(path.join(output, "gp_native_admission_config.h"), header, { mode: 0o600, flag: "wx" });
  const root = fileURLToPath(new URL("../../../native/gp-rtos-harness/", import.meta.url));
  const kernel = path.resolve(root, "../vendor/freertos-kernel");
  const port = path.join(kernel, "portable/ThirdParty/GCC/Posix");
  const binary = path.join(output, "gp_rtos_admitted_service");
  const sources = ["src/gp_nc2.c", "src/gp_sha256.c", "src/gp_native_admission.c",
    "service/gp_rtos_service.c"].map(p => path.join(root, p));
  sources.push(...["tasks.c", "queue.c", "list.c"].map(p => path.join(kernel, p)),
    path.join(port, "port.c"), path.join(port, "utils/wait_for_event.c"));
  const args = ["-std=gnu11", "-O2", "-Wall", "-Wextra", "-Werror", "-pthread",
    "-DGP_RTOS_NATIVE_ADMISSION", ...[output, root, path.join(root, "include"), path.join(kernel, "include"),
      port, path.join(port, "utils"), opensslInclude].flatMap(p => ["-I", p]),
    ...sources, "-L", opensslLib, `-Wl,-rpath,${opensslLib}`, "-lcrypto", "-o", binary];
  const result = spawnSync("cc", args, { encoding: "utf8", timeout: 60_000, maxBuffer: 65536 });
  if (result.error || result.status !== 0) throw Error(`native_build_failed:${result.stderr?.slice(0, 4000)}`);
  return { binary, binaryDigest: sha(fs.readFileSync(binary)), authorityPublicHex: pub,
    stateRoot, policyDigest, profile: "gp.pcm.native-checklist.nc2-posix.v1",
    hardwareQualified: false, productionReady: false };
}
