import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
test("native startup retains a private consolidated report without shutting down on failed qualification", () => {
  const source=fs.readFileSync(new URL("../start.sh",import.meta.url),"utf8");
  const start=source.indexOf("# Consolidated checks are observations");
  const end=source.indexOf('_SERVICE_PIDS=("$API_PID"',start);
  assert.ok(start>0 && end>start);
  const hook=source.slice(start,end);
  assert.match(hook,/hub-workflow\.mjs" verify/);
  assert.match(hook,/--root "\$REPO_ROOT"/);
  assert.match(hook,/--api-url "http:\/\/127\.0\.0\.1:\$\{PORT:-8080\}\/api"/);
  assert.match(hook,/--report "\$_WF_REPORT"/);
  assert.match(hook,/mkdir -p -m 700/);
  assert.doesNotMatch(hook,/\bkill\b|\bexit\b\s+\d|\bsudo\b|hub-workflow\.mjs" run/);
});
