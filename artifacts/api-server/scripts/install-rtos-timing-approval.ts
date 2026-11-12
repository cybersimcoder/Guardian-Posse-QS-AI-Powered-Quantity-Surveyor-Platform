// Local operator tool. Reads public approval/key files only; never handles a
// signing private key or grants execution authority.
import fs from "node:fs";
import { pool } from "@workspace/db";
import { initializeRtosTimingSchema, installTimingApproval } from "../src/services/rtosTimingAdmission.js";
const [approvalPath, publicKeyPath, pinnedAuthorityFingerprint, confirmation] = process.argv.slice(2);
try {
  if (!approvalPath || !publicKeyPath || !/^[a-f0-9]{64}$/.test(pinnedAuthorityFingerprint ?? "") ||
      confirmation !== "--install-independently-approved-source")
    throw new Error("approval JSON, authority PUBLIC key, out-of-band fingerprint and explicit installation flag required");
  const approval = fs.readFileSync(approvalPath);
  const key = fs.readFileSync(publicKeyPath);
  if (approval.length > 16384 || key.length > 1024) throw new Error("Public approval input too large");
  await initializeRtosTimingSchema(pool);
  await installTimingApproval(pool, JSON.parse(approval.toString("utf8")), key.toString("utf8"), pinnedAuthorityFingerprint);
  process.stdout.write("Signed timing-source approval installed. No device run or hardware qualification performed.\n");
} catch {
  process.stderr.write("Timing-source approval rejected. No raw approval, keys or database errors printed.\n");
  process.exitCode = 1;
} finally { await pool.end(); }
