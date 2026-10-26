import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

// Deadline covers headers AND body consumption. No redirects or raw response logging.
export async function jsonRead(url, { send = fetch, headers = {}, timeout = 8000 } = {}) {
  const controller = new AbortController();
  let timer, reader;
  const work = (async () => {
    const response = await send(url, { method:"GET", redirect:"error", signal:controller.signal,
      headers:{ Accept:"application/json", "Cache-Control":"no-cache", ...headers } });
    if (!response.ok) { await response.body?.cancel(); return { ok:false, httpStatus:response.status, code:response.status === 401 || response.status === 403 ? "AUTHORIZATION_REQUIRED" : response.status >= 500 ? "SERVER_ERROR" : "ROUTE_UNAVAILABLE" }; }
    if (!response.headers.get("content-type")?.toLowerCase().includes("application/json")) throw Error();
    reader = response.body?.getReader();
    if (!reader) throw Error();
    const chunks = []; let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 131072) throw Error();
      chunks.push(Buffer.from(value));
    }
    return { ok:true, httpStatus:response.status, data:JSON.parse(Buffer.concat(chunks).toString("utf8")) };
  })();
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(Error()); }, timeout); });
  try { return await Promise.race([work, deadline]); }
  catch { return { ok:false, code:"UNREACHABLE_TIMEOUT_OR_INVALID_JSON" }; }
  finally { clearTimeout(timer); controller.abort(); void reader?.cancel().catch(() => {}); }
}

export function command(program, args, cwd) {
  const result = spawnSync(program, args, { cwd, encoding:"utf8", timeout:6000, maxBuffer:131072, stdio:["ignore","pipe","pipe"] });
  return { ok:result.status === 0 && !result.error, stdout:result.stdout || "",
    noMatch:result.status === 1 && !result.error && !result.stdout && !result.stderr };
}
export function macListener(root, port, run = command) {
  const result = run("/usr/sbin/lsof", ["-nP","-iTCP:"+port,"-sTCP:LISTEN","-Fpu"], root);
  if (!result.ok) return { observed:false, bindingVerified:false, portVacant:result.noMatch === true, reason:result.noMatch ? "NO_LISTENER_OBSERVED" : "LISTENER_NOT_OBSERVABLE" };
  const pids = [...new Set(result.stdout.split("\n").filter(s => /^p\d+$/.test(s)).map(s => s.slice(1)))];
  const owners = result.stdout.split("\n").filter(s => /^u\d+$/.test(s)).map(s => +s.slice(1));
  if (pids.length !== 1 || owners.length !== 1 || owners[0] !== process.getuid?.()) return { observed:true, bindingVerified:false, reason:"LISTENER_NOT_UNIQUELY_OWNED" };
  const location = run("/usr/sbin/lsof", ["-a","-p",pids[0],"-d","cwd","-Fn"], root);
  const cwd = location.stdout.split("\n").find(s => s.startsWith("n"))?.slice(1);
  if (!location.ok || !cwd || !fs.existsSync(cwd)) return { observed:true, bindingVerified:false, reason:"RUNTIME_DIRECTORY_UNKNOWN" };
  const relative = path.relative(fs.realpathSync(root), fs.realpathSync(cwd));
  const matches = relative === "" || relative === path.join("artifacts","api-server");
  return { observed:true, bindingVerified:matches, reason:matches ? "SELECTED_ROOT_CWD_MATCHES" : "ANOTHER_RUNTIME_DIRECTORY",
    loadedEntrypointVerified:false, note:"Working-directory observation is not loaded-code, release, process-environment or authority verification." };
}

export function fleetChecks(data, bindings, now = Date.now(), roles = ["pi1","pi2"]) {
  const results = [];
  const base = data?.evidenceClass === "hub_accepted_signed_telemetry" &&
    data?.hub?.source === "local_hub_verified_receipt_database" &&
    typeof data?.hub?.hubId === "string" && Array.isArray(data?.nodes);
  const freshness = data?.freshnessSeconds;
  const captured = Date.parse(data?.capturedAt);
  const envelopeFresh = Number.isFinite(captured) && captured <= now + 30000 && now - captured <= 60000;
  if (!roles.length || roles.some(role => !["pi1","pi2"].includes(role))) throw Error("INVALID_REQUIRED_FLEET_ROLES");
  const distinct = roles.every(role => typeof bindings[role] === "string" && bindings[role].length > 0) &&
    new Set(roles.map(role => bindings[role])).size === roles.length;
  for (const role of roles) {
    const node = Array.isArray(data?.nodes) ? data.nodes.find(n => n.nodeId === bindings[role]) : undefined;
    const issued = Date.parse(node?.lastIssuedAt), received = Date.parse(node?.lastReceivedAt), verified = Date.parse(node?.lastVerifiedAt);
    const live = base && envelopeFresh && distinct && Number.isFinite(freshness) && freshness > 0 && freshness <= 3600 &&
      node?.ownership === "scoped" && typeof node.keyId === "string" &&
      /^[a-f0-9]{64}$/i.test(node?.receiptHash || "") && Number.isSafeInteger(node.epochSeq) && node.epochSeq >= 0 &&
      [issued,received,verified].every(time => Number.isFinite(time) && time <= now + 30000 && now - time <= freshness * 1000);
    results.push({ id:`${role}-signed-presence`, status:live ? "PASSED" : "BLOCKED",
      code:!distinct ? "DISTINCT_APPROVED_NODE_BINDINGS_REQUIRED" : live ? "FRESH_OWNER_SCOPED_HUB_RECEIPT" : "MISSING_STALE_OR_UNSCOPED_RECEIPT",
      detail:"Existing role binding only. No enrollment, LAN adjacency, physical identity, campaign authority or action-chain acceptance is inferred." });
  }
  return results;
}
