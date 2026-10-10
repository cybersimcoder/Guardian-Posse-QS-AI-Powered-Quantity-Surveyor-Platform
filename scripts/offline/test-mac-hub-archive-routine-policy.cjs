"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const crypto = require("node:crypto"), { spawnSync } = require("node:child_process");
const policy = require("./mac-hub-archive-routine-policy.cjs");
const renderer = require("./render-mac-hub-archive-review.cjs");
const fn = (body, attrs = "", name = "private_guard") =>
  `CREATE FUNCTION public.${name}() RETURNS trigger LANGUAGE plpgsql ${attrs} AS $$${body}$$;`;
const trigger = (call = "public.private_guard()", extra = "") =>
  `CREATE TRIGGER private_trigger BEFORE UPDATE ON public.private_table FOR EACH ROW ${extra} EXECUTE FUNCTION ${call};`;
test("literal raises and trigger-context scalar reads match finite exception policy", () => {
  for (const body of ["BEGIN RAISE EXCEPTION 'private message'; END;",
    "BEGIN RAISE EXCEPTION 'private %', TG_TABLE_NAME; END;"])
    assert.equal(policy.bodyPolicy(body), "RAISE_EXCEPTION_ONLY");
});
test("direct NEW/OLD returns and explicitly qualified timestamps match finite syntax", () => {
  assert.equal(policy.bodyPolicy("BEGIN RETURN OLD; END;"), "RETURN_TRIGGER_ROW_ONLY");
  for (const expression of ["pg_catalog.now()", "CURRENT_TIMESTAMP"])
    assert.equal(policy.bodyPolicy(`BEGIN NEW.private_column := ${expression}; RETURN NEW; END;`),
      "TRIGGER_ROW_TIMESTAMP_ASSIGNMENT_ONLY");
});
test("dynamic SQL, initializer effects, unqualified calls and arbitrary expressions remain unclassified", () => {
  for (const body of ["BEGIN PERFORM private_call(); RETURN NEW; END;",
    "DECLARE v int := private_call(); BEGIN RETURN NEW; END;",
    "BEGIN EXECUTE 'private SQL'; RETURN NEW; END;",
    "BEGIN RAISE EXCEPTION '%', private_call(); END;",
    "BEGIN NEW.private_column := now(); RETURN NEW; END;",
    "BEGIN NEW.private_column := CURRENT_TIMESTAMP + private_call(); RETURN NEW; END;"])
    assert.equal(policy.bodyPolicy(body), "UNCLASSIFIED_PRIVATE_REVIEW_REQUIRED");
});
test("routine policy checks full supported header and binds trigger privately by ordinal", () => {
  const result = policy.analyze(fn("BEGIN RAISE EXCEPTION 'private message'; END;") + trigger());
  assert.equal(result.routines[0].restrictedRoutinePolicyMatched, true);
  assert.equal(result.triggers[0].routineOrdinal, 1);
  assert.equal(result.triggers[0].zeroArgumentRoutineCall, true);
  assert.equal(result.restoreApproval, "NOT_GRANTED");
  assert.equal(JSON.stringify(result).includes("private_guard"), false);
  assert.equal(JSON.stringify(result).includes("private_table"), false);
  assert.equal(JSON.stringify(result).includes("private message"), false);
});
test("definer, config, non-trigger signatures and other languages do not match restricted header", () => {
  for (const sql of [fn("BEGIN RETURN NEW; END;", "SECURITY DEFINER"),
    fn("BEGIN RETURN NEW; END;", "SET search_path TO public"),
    fn("BEGIN RETURN NEW; END;").replace("RETURNS trigger", "RETURNS void"),
    fn("BEGIN RETURN NEW; END;").replace("LANGUAGE plpgsql", "LANGUAGE sql"),
    fn("BEGIN RETURN NEW; END;").replace("private_guard()", "private_guard(x text)")])
    assert.equal(policy.analyze(sql).routines[0].restrictedRoutinePolicyMatched, false);
});
test("duplicate routine targets, supplied arguments and unknown targets remain unresolved", () => {
  const body = "BEGIN RETURN NEW; END;";
  for (const sql of [fn(body) + fn(body) + trigger(),
    fn(body) + trigger("public.private_guard('private-argument')"),
    fn(body) + trigger("public.unknown_guard()")])
    assert.equal(policy.analyze(sql).unresolvedTriggerTargetCount, 1);
});
test("WHEN conditions and actual trigger timing/events are not approved by target linking", () => {
  const result = policy.analyze(fn("BEGIN RETURN NEW; END;") + trigger(undefined, "WHEN (NEW.private_column > 0)"));
  assert.equal(result.triggers[0].whenExpressionRequiresPrivateReview, true);
  assert.equal(result.triggersWithWhenExpressions, 1);
  assert.equal(result.applicationOrArchiveSafety, "NOT_ESTABLISHED");
});
test("opaque string/comment text cannot introduce a fake executable routine or trigger", () => {
  const result = policy.analyze("-- CREATE TRIGGER private;\nSELECT 'CREATE FUNCTION private';");
  assert.equal(result.routineCount, 0); assert.equal(result.triggerCount, 0);
});
test("detailed self-contained command compiles and binds the already-retained archive without executing SQL", () => {
  const binding = require("../../exports/mac-hub/mac-hub-exact-archive-binding.json");
  const { command, sha256 } = renderer.build(binding, true);
  assert.equal(crypto.createHash("sha256").update(command).digest("hex"), sha256);
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(renderer.MARKER));
  const check = spawnSync(process.execPath, ["--check", "--input-type=commonjs"], { input: body, encoding: "utf8" });
  assert.equal(check.status, 0, check.stderr);
  if (process.platform !== "darwin") {
    const run = spawnSync(process.execPath, ["--input-type=commonjs"], { input: body, encoding: "utf8", timeout: 5000 });
    assert.equal(run.status, 1);
    assert.equal(JSON.parse(run.stdout).reason, "NATIVE_MAC_NODE22_USER_REQUIRED");
    assert.equal(run.stderr, "");
  }
});
test("detailed HTML Copy/fallback preserves the full additional policy command", async () => {
  const { createRequire } = require("node:module");
  const { JSDOM } = createRequire(process.cwd() + "/artifacts/guardian-qs/package.json")("jsdom");
  const binding = require("../../exports/mac-hub/mac-hub-exact-archive-binding.json");
  const dom = new JSDOM(renderer.render(binding, true), { runScripts: "dangerously", url: "https://local.example/" });
  let copied;
  Object.defineProperty(dom.window.navigator, "clipboard", { value: { writeText: async v => { copied = v; } } });
  dom.window.document.getElementById("copy").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(copied, renderer.build(binding, true).command);
  dom.window.navigator.clipboard.writeText = async () => { throw Error("denied"); };
  dom.window.document.getElementById("copy").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const box = dom.window.document.getElementById("command");
  assert.equal(box.selectionEnd - box.selectionStart, copied.length);
  dom.window.close();
});
