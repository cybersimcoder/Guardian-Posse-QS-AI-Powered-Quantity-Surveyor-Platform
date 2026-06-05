/**
 * CLI: write an external head anchor for the enclave security stream.
 *
 * Run via `pnpm --filter @workspace/api-server run enclave:anchor`. The operator
 * runs this on a schedule (and/or before/after sensitive windows). For the
 * anchor to actually defeat tail truncation it must be written to an append-only
 * / off-box / WORM location — set ENCLAVE_AUDIT_ANCHOR_DIR accordingly. See the
 * honesty boundary in lib/audit-anchor.ts.
 */
import { writeChainAnchor, anchorDir } from "../lib/audit-anchor.js";
import { securityStream } from "./securityEvents.js";

const stream = securityStream();
try {
  const anchor = await writeChainAnchor(stream);
  console.log(
    `[enclave-anchor] anchored "${stream}" head id=${anchor.headId} count=${anchor.count} at ${anchor.anchoredAt}\n` +
      `  store: ${anchorDir()} (must be append-only/off-box to be sound).`,
  );
} catch (err: any) {
  console.error(`[enclave-anchor] failed: ${err?.message}`);
  process.exitCode = 1;
}
