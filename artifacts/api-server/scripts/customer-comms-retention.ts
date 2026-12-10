import { purgeExpiredComms } from "../src/services/customerCommsStore.js";
import { logger } from "../src/lib/logger.js";
import { pool } from "@workspace/db";

try {
  logger.info(await purgeExpiredComms(), "Customer communications retention sweep completed");
} catch {
  logger.error("Customer communications retention sweep failed; content access still checks expiry");
  process.exitCode = 1;
} finally { await pool.end(); }
