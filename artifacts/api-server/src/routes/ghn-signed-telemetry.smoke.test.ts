import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const routeSource = readFileSync(new URL("./kojie-hub.ts", import.meta.url), "utf8");
const ghnStart = routeSource.indexOf('target === "ghn-home-network"');
const ghnEnd = routeSource.indexOf('} else if (target ===', ghnStart + 1);
const ghnInstaller = routeSource.slice(ghnStart, ghnEnd === -1 ? undefined : ghnEnd);

describe("GHN installer signed telemetry", () => {
  it("issues and consumes a one-time enrollment token", () => {
    expect(ghnInstaller).toContain("pi_telemetry_bootstrap_tokens");
    expect(ghnInstaller).toContain("/api/telemetry/pi2/enroll");
    expect(ghnInstaller).toContain("Authorization: Bearer \\$ENROLLMENT_TOKEN");
    expect(ghnInstaller).toContain("no unsigned fallback was installed");
  });

  it("generates an Ed25519 identity and signs the canonical receipt", () => {
    expect(ghnInstaller).toContain("openssl genpkey -algorithm Ed25519");
    expect(ghnInstaller).toContain('"formatVersion": 1');
    expect(ghnInstaller).toContain('"prevReceiptHash": sys.argv[6]');
    expect(ghnInstaller).toContain('sort_keys=True, separators=(",", ":")');
    expect(ghnInstaller).toContain("openssl pkeyutl -sign -rawin");
  });

  it("advances durable chain state only after the Hub returns a verified receipt hash", () => {
    expect(ghnInstaller).toContain(".receipt.crtaHash // empty");
    expect(ghnInstaller).toContain('printf \'%s\\n\' "\\$EPOCH_SEQ" > "\\$EPOCH_FILE"');
    expect(ghnInstaller).toContain('printf \'%s\\n\' "\\$PREV_HASH" > "\\$HASH_FILE"');
  });
});