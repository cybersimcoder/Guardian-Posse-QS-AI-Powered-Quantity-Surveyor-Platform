/**
 * Independent browser verifier for Office Governance Demo runs.
 * Uses only WebCrypto. Fails closed: any malformed, changed, or unsupported
 * input yields ok=false. "unsupported" is never reported as valid.
 */

export const RECEIPT_DOMAIN = "gp.office-demo.receipt.v1\n";
export const GENESIS_HASH = "0".repeat(64);
export const EXPECTED_CASES = ["allowed", "denied", "expired"] as const;
export const EXPECTED_GRANT = {
  projectId: "demo-office",
  agentId: "office-assistant-demo",
  taskId: "office-summary",
  toolId: "office.document.inspect",
  action: "read",
} as const;

export type CheckStatus = "pass" | "fail";
export interface VerifyCheck { id: string; label: string; status: CheckStatus; detail?: string }
export interface ReceiptVerification {
  index: number;
  caseId: string;
  ok: boolean;
  checks: VerifyCheck[];
  payload: Record<string, unknown> | null;
}
export interface RunVerification {
  ok: boolean;
  unsupported: boolean;
  runChecks: VerifyCheck[];
  receipts: ReceiptVerification[];
  error?: string;
  verifiedAt: string;
}

type SubtleLike = Pick<SubtleCrypto, "digest" | "importKey" | "verify">;

const enc = new TextEncoder();

export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== "object") {
    if (typeof v === "number" && !Number.isFinite(v)) throw new Error("non-finite number");
    if (v === undefined) throw new Error("undefined value");
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return "[" + v.map(canonicalJson).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(o[k])).join(",") + "}";
}

export function base64ToBytes(b64: string): Uint8Array {
  if (typeof b64 !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 !== 0) {
    throw new Error("invalid base64");
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function toHex(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(subtle: SubtleLike, data: Uint8Array): Promise<string> {
  return toHex(await subtle.digest("SHA-256", data as BufferSource));
}

const isHex64 = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function getSubtle(): SubtleLike | null {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  return c && c.subtle ? c.subtle : null;
}

function fail(error: string, unsupported = false, runChecks: VerifyCheck[] = []): RunVerification {
  return { ok: false, unsupported, runChecks, receipts: [], error, verifiedAt: new Date().toISOString() };
}

export async function verifyOfficeDemoRun(run: unknown, subtleArg?: SubtleLike | null): Promise<RunVerification> {
  try {
    const subtle = subtleArg === undefined ? getSubtle() : subtleArg;
    if (!subtle) return fail("WebCrypto is not available in this browser. Signatures were NOT verified.", true);
    if (!isObj(run)) return fail("Run is not an object.");
    if (run.schema !== "gp.office-demo.run.v1" || run.mode !== "sandbox-qualification")
      return fail("Unsupported demonstration schema or mode.");
    const { runId, publicKeySpkiBase64, keyFingerprint, receipts, mode } = run;
    if (typeof runId !== "string" || !runId) return fail("Missing runId.");
    if (typeof publicKeySpkiBase64 !== "string") return fail("Missing public key.");
    if (typeof keyFingerprint !== "string") return fail("Missing key fingerprint.");
    if (!Array.isArray(receipts)) return fail("Receipts are not a list.");

    const runChecks: VerifyCheck[] = [];
    const push = (arr: VerifyCheck[], id: string, label: string, ok: boolean, detail?: string) =>
      arr.push({ id, label, status: ok ? "pass" : "fail", detail });

    let spki: Uint8Array;
    try { spki = base64ToBytes(publicKeySpkiBase64); } catch { return fail("Public key is not valid base64."); }

    const fp = await sha256Hex(subtle, spki);
    const claimedFp = keyFingerprint.toLowerCase().replace(/^sha256:/, "");
    push(runChecks, "fingerprint", "Key fingerprint = SHA-256(SPKI)", fp === claimedFp, fp);

    let key: CryptoKey;
    try {
      key = await subtle.importKey("spki", spki as BufferSource, { name: "Ed25519" }, false, ["verify"]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const unsupported = /not supported|unrecognized|NotSupported|algorithm/i.test(msg) || (e as { name?: string })?.name === "NotSupportedError";
      return fail(unsupported
        ? "This browser cannot verify Ed25519 signatures. Nothing was marked valid."
        : "Public key could not be imported as Ed25519 SPKI.", unsupported, runChecks);
    }

    push(runChecks, "count", "Exactly 3 receipts", receipts.length === 3, `${receipts.length} found`);
    const order = receipts.map((r) => (isObj(r) ? r.caseId : undefined));
    push(runChecks, "order", "Order is allowed, denied, expired",
      receipts.length === 3 && EXPECTED_CASES.every((c, i) => order[i] === c), order.join(", "));

    const out: ReceiptVerification[] = [];
    let prevHash = GENESIS_HASH;
    for (let i = 0; i < receipts.length; i++) {
      const r = receipts[i];
      const checks: VerifyCheck[] = [];
      const p = (id: string, label: string, ok: boolean, detail?: string) => push(checks, id, label, ok, detail);
      if (!isObj(r)) {
        p("shape", "Receipt is an object", false);
        out.push({ index: i, caseId: "?", ok: false, checks, payload: null });
        prevHash = "invalid";
        continue;
      }
      const caseId = String(r.caseId);
      let payload: Record<string, unknown> | null = null;
      const payloadJson = r.payloadJson;
      if (typeof payloadJson !== "string") {
        p("parse", "Signed payload parses as JSON", false);
      } else {
        try {
          const parsed: unknown = JSON.parse(payloadJson);
          if (isObj(parsed)) payload = parsed;
        } catch { /* handled below */ }
        p("parse", "Signed payload parses as JSON object", !!payload);
        if (payload) p("canonical", "Payload is exact canonical JSON", canonicalJson(payload) === payloadJson);

        let sigOk = false;
        try {
          const sig = base64ToBytes(String(r.signatureBase64));
          sigOk = await subtle.verify({ name: "Ed25519" }, key, sig as BufferSource, enc.encode(RECEIPT_DOMAIN + payloadJson) as BufferSource);
        } catch { sigOk = false; }
        p("signature", "Ed25519 signature valid (demo key)", sigOk);

        const h = await sha256Hex(subtle, enc.encode(payloadJson));
        p("hash", "receiptHash = SHA-256(payloadJson)", isHex64(r.receiptHash) && h === r.receiptHash, h);
      }

      p("chain", "predecessorHash links to previous receipt", isHex64(r.predecessorHash) && r.predecessorHash === prevHash,
        i === 0 ? "genesis (64 zeroes)" : undefined);

      p("case", `Position ${i + 1} is ${EXPECTED_CASES[i] ?? "n/a"}`, caseId === EXPECTED_CASES[i]);

      if (payload) {
        const pl = payload;
        p("payload-chain", "Signed predecessorHash matches", pl.predecessorHash === r.predecessorHash);
        p("sequence", `Signed sequence = ${i + 1}`, pl.sequence === i + 1);
        p("runId", "Signed runId matches run", pl.runId === runId);
        p("mode", "Signed mode matches run", pl.mode === mode);
        p("schema", "Signed receipt schema matches", pl.schema === "gp.office-demo.receipt.v1");
        const fields = ["caseId", "decision", "reason", "resourceId", "bytesRead", "gateOpenCalls"] as const;
        const mismatched = fields.filter((f) => pl[f] !== r[f]);
        p("summary", "Displayed summary matches signed payload", mismatched.length === 0,
          mismatched.length ? `mismatch: ${mismatched.join(", ")}` : undefined);
        p("decision", "Decision equals case", pl.decision === pl.caseId);
        if (caseId !== "allowed") {
          p("zero", "No bytes read and zero gate opens", pl.bytesRead === 0 && pl.gateOpenCalls === 0 && pl.sourceSha256 === null);
        } else {
          p("read", "Bounded bytes read and one gate open", Number.isSafeInteger(pl.bytesRead) && (pl.bytesRead as number) > 0 &&
            (pl.bytesRead as number) <= 65536 && pl.gateOpenCalls === 1 &&
            isHex64(pl.sourceSha256) && isObj(pl.request) && pl.sourceSha256 === pl.request.resourceSha256);
        }
        const g = pl.grant;
        const grantOk = isObj(g)
          && Array.isArray(g.resourceIds)
          && (Object.keys(EXPECTED_GRANT) as (keyof typeof EXPECTED_GRANT)[]).every((k) => g[k] === EXPECTED_GRANT[k])
          && g.resourceIds.length === 1 && g.resourceIds[0] === "team-memo"
          && Number.isSafeInteger(g.issuedAt) && Number.isSafeInteger(g.expiresAt)
          && pl.taskId === g.taskId && pl.toolId === g.toolId && pl.action === g.action;
        p("grant", "Signed grant scope is demo-office / office-summary / read", grantOk);
        p("runCreatedAt", "Signed runCreatedAt matches run createdAt", typeof run.createdAt === "string" && pl.runCreatedAt === run.createdAt);
        let reqOk = false, polOk = false;
        try {
          reqOk = pl.request !== undefined && isHex64(pl.requestDigest) && (await sha256Hex(subtle, enc.encode(canonicalJson(pl.request)))) === pl.requestDigest;
          polOk = pl.policy !== undefined && isHex64(pl.policyDigest) && (await sha256Hex(subtle, enc.encode(canonicalJson(pl.policy)))) === pl.policyDigest;
        } catch { /* fail closed */ }
        p("requestDigest", "requestDigest = SHA-256(canonical request)", reqOk);
        p("policyDigest", "policyDigest = SHA-256(canonical policy)", polOk);
      }

      out.push({ index: i, caseId, ok: checks.every((c) => c.status === "pass"), checks, payload });
      prevHash = typeof r.receiptHash === "string" ? r.receiptHash : "invalid";
    }

    const ok = runChecks.every((c) => c.status === "pass") && out.length === 3 && out.every((r) => r.ok);
    return { ok, unsupported: false, runChecks, receipts: out, verifiedAt: new Date().toISOString() };
  } catch (e) {
    return fail(`Verification error: ${e instanceof Error ? e.message : String(e)}`);
  }
}
