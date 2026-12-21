#!/usr/bin/env node
/**
 * Pi 2 Independent VeriGate Verifier (side-by-side service).
 *
 * Preserves Pi 2's Pen Testing Pi role, identity, keys, and ports untouched.
 * Runs on its own dedicated port (default 7440) and isolated state directory,
 * performing deterministic CRTA + NC2 restoration + Ed25519 verification over
 * Pi 1 -> Mac Hub envelopes and exposing a live Verification Posture UI/API.
 *
 * Zero external runtime dependencies (Node 20+ built-ins only).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CONTRACT_VERSION = "0.1.0";
export const VERIFIER_NAME = "pi2-verigate-verifier";

/** Deterministic sorted-key canonical JSON (matches lib/verigate-contract/src/canonical.ts). */
export function canonicalize(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalize(item)).join(",") + "]";
  }
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(",") + "}";
}

export function sha256Hex(textOrBuffer) {
  return crypto.createHash("sha256").update(textOrBuffer).digest("hex");
}

/** Exact CRTA codeword tag (matches lib/verigate-contract/src/crta.ts). */
export function computeCrtaTag(keyHex, input) {
  if (typeof keyHex !== "string" || !/^[0-9a-fA-F]+$/.test(keyHex) || keyHex.length < 16 || keyHex.length % 2 !== 0) {
    throw new Error("INVALID_CRTA_KEY_HEX");
  }
  const fields = {
    codebookId: input.codebookId,
    codebookVersion: input.codebookVersion,
    bits: input.bits,
    sequence: input.sequence,
  };
  if (input.prevTag !== undefined) {
    fields.prevTag = input.prevTag;
  }
  return crypto
    .createHmac("sha256", Buffer.from(keyHex, "hex"))
    .update(canonicalize(fields), "utf8")
    .digest("hex");
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (!/^[0-9a-fA-F]+$/.test(a) || !/^[0-9a-fA-F]+$/.test(b)) return false;
  if (a.length !== b.length || a.length % 2 !== 0) return false;
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  return crypto.timingSafeEqual(bufA, bufB);
}

function deriveVerdict(checks) {
  if (checks.some((c) => !c.passed && c.severity === "hard")) return "rejected";
  if (checks.some((c) => !c.passed && c.severity === "soft")) return "caveated";
  return "verified";
}

/**
 * Deterministic CRTA codeword + optional chain-binding check.
 * Fails closed on missing fields, bad key, or tag mismatch.
 */
export function verifyCrtaPayload(payload, crtaKeyHex) {
  const start = performance.now();
  const checks = [];
  const hasFields =
    payload &&
    typeof payload.codebookId === "string" &&
    payload.codebookId.length > 0 &&
    typeof payload.codebookVersion === "string" &&
    payload.codebookVersion.length > 0 &&
    typeof payload.bits === "string" &&
    payload.bits.length > 0 &&
    Number.isInteger(payload.sequence) &&
    payload.sequence >= 0 &&
    typeof payload.tag === "string";

  checks.push({
    checkId: "crta.structure",
    passed: Boolean(hasFields),
    severity: "hard",
    detail: hasFields ? "Required CRTA fields present." : "Missing or invalid CRTA payload fields.",
  });

  if (hasFields) {
    if (!crtaKeyHex) {
      checks.push({
        checkId: "codeword.roundtrip",
        passed: false,
        severity: "hard",
        detail: "CRTA shared key is not configured on this verifier (fail-closed).",
      });
    } else {
      const expected = computeCrtaTag(crtaKeyHex, {
        codebookId: payload.codebookId,
        codebookVersion: payload.codebookVersion,
        bits: payload.bits,
        sequence: payload.sequence,
        ...(payload.prevTag !== undefined ? { prevTag: payload.prevTag } : {}),
      });
      const matched = timingSafeHexEqual(expected, payload.tag);
      checks.push({
        checkId: payload.prevTag !== undefined ? "codeword.chain" : "codeword.roundtrip",
        passed: matched,
        severity: "hard",
        detail: matched
          ? payload.prevTag !== undefined
            ? "CRTA chain-bound HMAC matched."
            : "CRTA round-trip HMAC matched."
          : "CRTA HMAC mismatch (codebook drift, tampering, or wrong key).",
      });
    }
  }

  const verdict = deriveVerdict(checks);
  const latencyMicros = Math.round((performance.now() - start) * 1000);
  return {
    kind: "crta",
    verdict,
    checks,
    inputHash: sha256Hex(canonicalize(payload ?? {})),
    codebookVersion: typeof payload?.codebookVersion === "string" ? payload.codebookVersion : "unknown",
    ed25519Verified: null,
    latencyMicros,
  };
}

/**
 * Deterministic Pi 1 (NC2 Encoder) -> Mac Hub (NC2 Decoder) envelope verification.
 * Checks exact digest & byte-length restoration, and verifies Ed25519 signature when
 * pinned publicKeyPem + signatureBase64 + signedPayload are supplied.
 */
export function verifyHubEnvelope(envelope, pinnedPublicKeyPem = null) {
  const start = performance.now();
  const checks = [];

  const hasCore =
    envelope &&
    typeof envelope.nodeId === "string" &&
    envelope.nodeId.length > 0 &&
    typeof envelope.originalSha256 === "string" &&
    /^[0-9a-f]{64}$/i.test(envelope.originalSha256) &&
    typeof envelope.restoredSha256 === "string" &&
    /^[0-9a-f]{64}$/i.test(envelope.restoredSha256) &&
    Number.isInteger(envelope.originalLength) &&
    envelope.originalLength >= 0 &&
    Number.isInteger(envelope.restoredLength) &&
    envelope.restoredLength >= 0;

  checks.push({
    checkId: "envelope.structure",
    passed: Boolean(hasCore),
    severity: "hard",
    detail: hasCore ? "Required NC2 restoration envelope fields present." : "Missing or malformed envelope fields.",
  });

  if (hasCore) {
    const digestMatch = timingSafeHexEqual(envelope.originalSha256.toLowerCase(), envelope.restoredSha256.toLowerCase());
    checks.push({
      checkId: "nc2.restored_digest",
      passed: digestMatch,
      severity: "hard",
      detail: digestMatch
        ? "Original Pi 1 SHA-256 matches Mac Hub restored SHA-256 exactly."
        : "Digest mismatch between Pi 1 original bytes and Hub restored bytes.",
    });

    const lengthMatch = envelope.originalLength === envelope.restoredLength;
    checks.push({
      checkId: "nc2.restored_length",
      passed: lengthMatch,
      severity: "hard",
      detail: lengthMatch
        ? `Exact byte length restored (${envelope.originalLength} bytes).`
        : `Byte length mismatch (original=${envelope.originalLength}, restored=${envelope.restoredLength}).`,
    });
  }

  let ed25519Verified = null;
  const pubKey = pinnedPublicKeyPem || (typeof envelope?.pinnedPublicKeyPem === "string" ? envelope.pinnedPublicKeyPem : null);
  if (envelope?.signatureBase64 || pubKey) {
    if (!pubKey || typeof envelope?.signatureBase64 !== "string" || envelope?.signedPayload === undefined) {
      ed25519Verified = false;
      checks.push({
        checkId: "ed25519.signature",
        passed: false,
        severity: "hard",
        detail: "Incomplete Ed25519 signature bundle (requires pinned public key, signatureBase64, and signedPayload).",
      });
    } else {
      try {
        const preimage =
          typeof envelope.signedPayload === "string"
            ? Buffer.from(envelope.signedPayload, "utf8")
            : Buffer.from(canonicalize(envelope.signedPayload), "utf8");
        const sigBuf = Buffer.from(envelope.signatureBase64, "base64");
        const ok = crypto.verify(null, preimage, pubKey, sigBuf);
        ed25519Verified = Boolean(ok);
        checks.push({
          checkId: "ed25519.signature",
          passed: ed25519Verified,
          severity: "hard",
          detail: ed25519Verified
            ? "Ed25519 signature verified against pinned public key."
            : "Ed25519 signature verification failed.",
        });
      } catch (err) {
        ed25519Verified = false;
        checks.push({
          checkId: "ed25519.signature",
          passed: false,
          severity: "hard",
          detail: `Ed25519 verification error: ${err instanceof Error ? err.message : "unknown"}`,
        });
      }
    }
  } else {
    checks.push({
      checkId: "ed25519.signature",
      passed: true,
      severity: "info",
      detail: "Unsigned restoration digest check only (does not prove sender identity without a pinned Ed25519 key).",
    });
  }

  const verdict = deriveVerdict(checks);
  const latencyMicros = Math.round((performance.now() - start) * 1000);
  return {
    kind: "nc2-envelope",
    verdict,
    checks,
    inputHash: sha256Hex(canonicalize(envelope ?? {})),
    codebookVersion: typeof envelope?.profile === "string" ? envelope.profile : "nc2-lz77-v2-binary",
    ed25519Verified,
    latencyMicros,
    nodeId: typeof envelope?.nodeId === "string" ? envelope.nodeId : "unknown",
  };
}

/**
 * Append-only hash-chained receipt ledger stored locally on Pi 2.
 * Re-verifies the full chain on demand so any disk tampering flips chainIntegrity to "fractured".
 */
export class ReceiptLedger {
  constructor(stateDir) {
    this.stateDir = stateDir;
    this.ledgerPath = path.join(stateDir, "receipts.jsonl");
    fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  }

  readAll() {
    if (!fs.existsSync(this.ledgerPath)) return [];
    const raw = fs.readFileSync(this.ledgerPath, "utf8").trim();
    if (!raw) return [];
    return raw.split("\n").map((line) => JSON.parse(line));
  }

  append(result) {
    const existing = this.readAll();
    const prevDigest = existing.length > 0 ? existing[existing.length - 1].digest : "GENESIS";
    const sequence = existing.length + 1;
    const unsigned = {
      receiptId: `vg-pi2-${Date.now().toString(36)}-${sequence}`,
      sequence,
      prevDigest,
      contractVersion: CONTRACT_VERSION,
      verifier: VERIFIER_NAME,
      kind: result.kind,
      nodeId: result.nodeId ?? null,
      inputHash: result.inputHash,
      codebookVersion: result.codebookVersion,
      verdict: result.verdict,
      ed25519Verified: result.ed25519Verified,
      latencyMicros: result.latencyMicros,
      checks: result.checks,
      issuedAt: new Date().toISOString(),
    };
    const receipt = {
      ...unsigned,
      digest: sha256Hex(canonicalize(unsigned)),
    };
    fs.appendFileSync(this.ledgerPath, JSON.stringify(receipt) + "\n", { mode: 0o600 });
    return receipt;
  }

  computePosture() {
    let receipts;
    try {
      receipts = this.readAll();
    } catch {
      return {
        contractVersion: CONTRACT_VERSION,
        verifier: VERIFIER_NAME,
        totalReceipts: 0,
        verified: 0,
        caveated: 0,
        rejected: 0,
        chainIntegrity: "fractured",
        chainBreakReason: "CORRUPT_JSONL_LEDGER",
        recentReceipts: [],
      };
    }

    let verified = 0;
    let caveated = 0;
    let rejected = 0;
    let prev = "GENESIS";
    let intact = true;
    let chainBreakReason = null;

    for (let i = 0; i < receipts.length; i += 1) {
      const r = receipts[i];
      if (r.verdict === "verified") verified += 1;
      else if (r.verdict === "caveated") caveated += 1;
      else rejected += 1;

      const { digest, ...unsigned } = r;
      const expectedDigest = sha256Hex(canonicalize(unsigned));
      if (r.prevDigest !== prev || r.sequence !== i + 1 || digest !== expectedDigest) {
        intact = false;
        chainBreakReason = `CHAIN_MISMATCH_AT_SEQUENCE_${i + 1}`;
      }
      prev = digest;
    }

    return {
      contractVersion: CONTRACT_VERSION,
      verifier: VERIFIER_NAME,
      totalReceipts: receipts.length,
      verified,
      caveated,
      rejected,
      chainIntegrity: receipts.length === 0 ? "empty" : intact ? "intact" : "fractured",
      chainBreakReason,
      recentReceipts: receipts.slice(-20).reverse(),
    };
  }
}

function renderDashboardHtml(opts) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>VeriGate — Pi 2 Independent Verification Posture</title>
<style>
  body{font:15px/1.55 system-ui,-apple-system,sans-serif;color:#14202e;background:#f7f9fb;margin:0;padding:24px}
  .wrap{max-width:980px;margin:0 auto}
  .hdr{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #d5dfe9;padding-bottom:14px;margin-bottom:20px}
  .badge{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:.04em}
  .ok{background:#dff6ea;color:#0b5d34}.warn{background:#fff3d6;color:#7a4f00}.bad{background:#fde2e2;color:#8a1c1c}.muted{background:#e5ecf3;color:#33485c}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:14px;margin-bottom:22px}
  .card{background:#fff;border:1px solid #d9e2ec;border-radius:10px;padding:16px}
  .label{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#52667a}
  .val{font-size:28px;font-weight:700;margin-top:4px}
  table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #d9e2ec;border-radius:10px;overflow:hidden}
  th,td{padding:10px 12px;border-bottom:1px solid #e6edf4;text-align:left;font-size:13px}
  th{background:#eef3f8;font-weight:600}
  code{font-size:12px}
  .note{font-size:13px;color:#4a5e72;margin-top:12px}
</style></head><body><div class="wrap">
  <div class="hdr">
    <div>
      <h1 style="margin:0;font-size:22px">VeriGate — Pi 2 Verification Posture</h1>
      <div style="font-size:13px;color:#52667a">Side-by-side verifier (Pi 2 Pen Testing role preserved) · Contract v${CONTRACT_VERSION}</div>
    </div>
    <span id="chainBadge" class="badge muted">LOADING</span>
  </div>
  <div class="grid">
    <div class="card"><div class="label">Total Receipts</div><div id="total" class="val">0</div></div>
    <div class="card"><div class="label">Verified</div><div id="verified" class="val" style="color:#0b5d34">0</div></div>
    <div class="card"><div class="label">Caveated</div><div id="caveated" class="val" style="color:#7a4f00">0</div></div>
    <div class="card"><div class="label">Rejected</div><div id="rejected" class="val" style="color:#8a1c1c">0</div></div>
    <div class="card"><div class="label">Chain Integrity</div><div id="chain" class="val" style="font-size:20px">—</div></div>
  </div>
  <table><thead><tr><th>#</th><th>Receipt ID</th><th>Kind</th><th>Node</th><th>Verdict</th><th>Ed25519</th><th>Latency</th><th>Issued</th></tr></thead>
  <tbody id="rows"><tr><td colspan="8">Waiting for receipts…</td></tr></tbody></table>
  <p class="note">Polling <code>/api/posture</code> every 5s. Hub sync target: <code>${opts.hubUrl ? String(opts.hubUrl).replace(/[<>&"]/g, "") : "push-only (POST /api/verify/envelope or /api/verify/crta)"}</code>.</p>
</div>
<script>
async function refresh(){
  try{
    const r = await fetch('/api/posture');
    const d = await r.json();
    document.getElementById('total').textContent = d.totalReceipts;
    document.getElementById('verified').textContent = d.verified;
    document.getElementById('caveated').textContent = d.caveated;
    document.getElementById('rejected').textContent = d.rejected;
    document.getElementById('chain').textContent = d.chainIntegrity.toUpperCase();
    const b = document.getElementById('chainBadge');
    b.textContent = 'CHAIN: ' + d.chainIntegrity.toUpperCase();
    b.className = 'badge ' + (d.chainIntegrity === 'intact' ? 'ok' : d.chainIntegrity === 'fractured' ? 'bad' : 'muted');
    const tb = document.getElementById('rows');
    if(!d.recentReceipts.length){
      tb.innerHTML = '<tr><td colspan="8">No receipts verified yet.</td></tr>';
      return;
    }
    tb.innerHTML = d.recentReceipts.map(x => '<tr>'
      + '<td>' + x.sequence + '</td>'
      + '<td><code>' + x.receiptId + '</code></td>'
      + '<td>' + x.kind + '</td>'
      + '<td>' + (x.nodeId || '—') + '</td>'
      + '<td><span class="badge ' + (x.verdict==='verified'?'ok':x.verdict==='caveated'?'warn':'bad') + '">' + x.verdict + '</span></td>'
      + '<td>' + (x.ed25519Verified === null ? 'n/a' : x.ed25519Verified ? 'verified' : 'failed') + '</td>'
      + '<td>' + x.latencyMicros + ' µs</td>'
      + '<td>' + x.issuedAt + '</td>'
      + '</tr>').join('');
  }catch(_){}
}
refresh();
setInterval(refresh, 5000);
</script></body></html>`;
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

export function createVerifierServer(options = {}) {
  const stateDir = options.stateDir || "/var/lib/gp-pi2-verigate";
  const crtaKeyHex = options.crtaKeyHex || process.env.VERIGATE_CRTA_KEY_HEX || null;
  const pinnedPublicKeyPem = options.pinnedPublicKeyPem || null;
  const hubUrl = options.hubUrl || process.env.VERIGATE_HUB_URL || null;
  const ledger = new ReceiptLedger(stateDir);
  const startedAt = new Date().toISOString();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const sendJson = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body, null, 2));
    };

    try {
      if (req.method === "GET" && url.pathname === "/health") {
        return sendJson(200, {
          ok: true,
          verifier: VERIFIER_NAME,
          contractVersion: CONTRACT_VERSION,
          preservesPentestRole: true,
          crtaKeyConfigured: Boolean(crtaKeyHex),
          hubUrl,
          startedAt,
        });
      }

      if (req.method === "GET" && url.pathname === "/api/posture") {
        return sendJson(200, ledger.computePosture());
      }

      if (req.method === "GET" && url.pathname === "/") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(renderDashboardHtml({ hubUrl }));
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/verify/crta") {
        const body = await readJsonBody(req);
        const result = verifyCrtaPayload(body, crtaKeyHex);
        const receipt = ledger.append(result);
        return sendJson(result.verdict === "verified" ? 200 : 422, { receipt, posture: ledger.computePosture() });
      }

      if (req.method === "POST" && url.pathname === "/api/verify/envelope") {
        const body = await readJsonBody(req);
        const result = verifyHubEnvelope(body, pinnedPublicKeyPem);
        const receipt = ledger.append(result);
        return sendJson(result.verdict === "verified" ? 200 : 422, { receipt, posture: ledger.computePosture() });
      }

      return sendJson(404, { error: "NOT_FOUND" });
    } catch (err) {
      return sendJson(400, { error: err instanceof Error ? err.message : "BAD_REQUEST" });
    }
  });

  return { server, ledger };
}

function parseArgs(argv) {
  const opts = {
    bind: process.env.VERIGATE_BIND || "127.0.0.1",
    port: Number(process.env.VERIGATE_PORT || 7440),
    stateDir: process.env.VERIGATE_STATE_DIR || "/var/lib/gp-pi2-verigate",
    hubUrl: process.env.VERIGATE_HUB_URL || null,
    crtaKeyFile: process.env.VERIGATE_CRTA_KEY_FILE || null,
    pubKeyFile: process.env.VERIGATE_PI1_PUBKEY_FILE || null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--bind") opts.bind = argv[++i];
    else if (arg === "--port") opts.port = Number(argv[++i]);
    else if (arg === "--state-dir") opts.stateDir = argv[++i];
    else if (arg === "--hub-url") opts.hubUrl = argv[++i];
    else if (arg === "--crta-key-file") opts.crtaKeyFile = argv[++i];
    else if (arg === "--pi1-pubkey-file") opts.pubKeyFile = argv[++i];
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = parseArgs(process.argv.slice(2));
  const crtaKeyHex = opts.crtaKeyFile && fs.existsSync(opts.crtaKeyFile)
    ? fs.readFileSync(opts.crtaKeyFile, "utf8").trim()
    : process.env.VERIGATE_CRTA_KEY_HEX || null;
  const pinnedPublicKeyPem = opts.pubKeyFile && fs.existsSync(opts.pubKeyFile)
    ? fs.readFileSync(opts.pubKeyFile, "utf8")
    : null;

  const { server } = createVerifierServer({
    stateDir: opts.stateDir,
    crtaKeyHex,
    pinnedPublicKeyPem,
    hubUrl: opts.hubUrl,
  });

  server.listen(opts.port, opts.bind, () => {
    console.log(JSON.stringify({
      event: "pi2_verigate_verifier_listening",
      bind: opts.bind,
      port: opts.port,
      stateDir: opts.stateDir,
      hubUrl: opts.hubUrl,
      preservesPentestRole: true,
    }));
  });
}
