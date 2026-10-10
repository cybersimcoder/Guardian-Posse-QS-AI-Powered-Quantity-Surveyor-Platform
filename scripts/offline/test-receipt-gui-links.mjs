import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { receiptGuiLinks, renderReceiptGuiLinks } from "./receipt-gui-links.mjs";
test("custom installed port and base path are retained without issuing acceptance", () => {
  const info = receiptGuiLinks({ guiPort: "6203", guiBasePath: "/guardian-qs/" });
  assert.ok(info.links.every(x => x.url.startsWith("http://127.0.0.1:6203/guardian-qs/")));
  assert.equal(info.receiverAccepted, false);
  assert.equal(info.modelPassed, false);
  assert.match(renderReceiptGuiLinks(info), /not started by this launcher/);
});
test("started Composer is discoverable, not accepted or host-qualified", () => {
  const info = receiptGuiLinks({ guiPort: 5173, composerStarted: true });
  assert.match(info.whiteLabel, /5182\/sovereign-wl-composer\/setup/);
  assert.match(renderReceiptGuiLinks(info), /No model passed or trained/);
  assert.equal(info.productionReady, false);
});
test("rejects invalid and URL-injecting ports and base paths", () => {
  for (const guiPort of ["0", "65536", "bad", "5173/path", "1e3"])
    assert.throws(() => receiptGuiLinks({ guiPort }));
  for (const guiBasePath of ["//host/", "/../", "/x?/", "/x", "/x\\y/"])
    assert.throws(() => receiptGuiLinks({ guiPort: 5173, guiBasePath }));
});
test("both maintained launchers report receipts; full launcher uses its actual base", () => {
  for (const file of ["start.sh", "start-hub-full.sh"])
    assert.match(readFileSync(new URL(file, import.meta.url), "utf8"), /receipt-gui-links\.mjs/);
  const full = readFileSync(new URL("start-hub-full.sh", import.meta.url), "utf8");
  assert.match(full, /BASE_PATH="\$GQS_BASE_PATH"/);
  assert.doesNotMatch(full, /:\$GQS_PORT\/guardian-qs\/site-command-center/);
});
