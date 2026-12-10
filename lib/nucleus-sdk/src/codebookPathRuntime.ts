import fs from "node:fs";
import path from "node:path";
import type { Application, Request, Response } from "express";
import { encodeFull, decodeFull } from "./fastCodec.js";
import { seal, open, bytesDigest, digest, type Signed } from "./pathCProtocol.js";
import { claim, writeOnce, identity, rootFor, boundedResponse, type Context } from "./pathCRuntime.js";
import {
  authorizeCodebook, checkCodebookSource, codebookRuntimeDigest, verifyCodebookEvidence,
  readCodebookFile, validTransferId, type CodebookAdmission, type CodebookSource,
  type CodebookAck, type CodebookTerminal, type CodebookBundle,
} from "./codebookPathProtocol.js";

function payload(value: unknown, bound: number): Buffer {
  if (typeof value !== "string" || value.length > Math.ceil(bound / 3) * 4 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw Error("PAYLOAD_BOUND");
  const bytes = Buffer.from(value, "base64");
  if (!bytes.length || bytes.length > bound || bytes.toString("base64") !== value) throw Error("PAYLOAD_BOUND");
  return bytes;
}
function failed(folder: string | undefined) {
  if (folder) {
    try { writeOnce(folder, "failure.json", { disposition: "FAILED_OR_INTERRUPTED", at: Date.now() }); }
    catch { /* Never overwrite previous evidence. */ }
  }
}

/**
 * Versioned extension of Path C. Mounted behind the field server's existing auth.
 * Only exact operator-approved input is accepted; it does not capture networks.
 */
export function mountCodebookPath(app: Application, context: Context) {
  let stateDirectory: string | undefined;
  const config = () => {
    const c = context.config();
    if (stateDirectory && stateDirectory !== c.stateDirectory) throw Error("STATE_RELOCATION_REQUIRES_REVIEW");
    identity(c, context); rootFor(c); stateDirectory = c.stateDirectory;
    return c;
  };
  if (!context.apiToken) throw Error("PATH_C_FIELD_AUTH_REQUIRED");
  config();
  const runtime = codebookRuntimeDigest();
  if (context.mode === "decoder") app.post("/path-c/codebook/receive", (req: Request, res: Response) => {
    let folder: string | undefined, restored: Buffer | undefined;
    try {
      const c = config(), signed = req.body.admission as Signed<CodebookAdmission>;
      const { admission: a, entries } = authorizeCodebook(signed, c, Date.now());
      if (a.receiverRuntime !== runtime) throw Error("RECEIVER_RUNTIME");
      const source = req.body.source as Signed<CodebookSource>;
      const s = open(source, c.sourcePublicKey);
      checkCodebookSource(a, digest(signed), s, Date.now());
      const encoded = payload(req.body.compressed, a.maxEncodedBytes);
      if (encoded.length !== s.encodedBytes || bytesDigest(encoded) !== s.encodedHash) throw Error("ENCODED_HASH");
      // Full's decoder accepts legacy frames elsewhere; this contract accepts v2 only.
      if (encoded.subarray(0, 4).toString("hex") !== "4e434632") throw Error("FULL_V2_REQUIRED");
      folder = claim(c, "codebook-receiver", a.id);
      writeOnce(folder, "source.json", { admission: signed, source });
      restored = decodeFull(entries, encoded, { maxOutputBytes: a.inputBytes });
      if (restored.length !== a.inputBytes || bytesDigest(restored) !== a.inputHash) throw Error("RESTORATION");
      const current = config();
      authorizeCodebook(signed, current, Date.now());
      open(source, current.sourcePublicKey);
      const acknowledgement = seal<CodebookAck>({
        schema: "gp.path-c.codebook.ack.v2", id: a.id, admissionHash: digest(signed),
        sourceHash: digest(source), node: current.receiverNode, runtime,
        codebookArtifactDigest: a.codebookArtifactDigest,
        restoredHash: bytesDigest(restored), restoredBytes: restored.length,
        verifiedAt: Date.now(), method: "full-v2-decode-sha256-and-length", disposition: "COMPLETED",
      }, context.privateKey);
      writeOnce(folder, "acknowledgement.json", acknowledgement);
      res.json(acknowledgement);
    } catch { failed(folder); res.status(409).json({ error: "CODEBOOK_RECEIVE_DENIED_OR_FAILED" }); }
    finally { restored?.fill(0); }
  });

  if (context.mode === "encoder") app.post("/path-c/codebook/transfer", async (req: Request, res: Response) => {
    let folder: string | undefined, input: Buffer | undefined, lock: string | undefined;
    try {
      const c = config(), signed = req.body.admission as Signed<CodebookAdmission>;
      const { admission: a, entries } = authorizeCodebook(signed, c, Date.now());
      if (a.sourceRuntime !== runtime || Object.keys(req.body).some(k => !["admission", "input"].includes(k))) throw Error("SOURCE_RUNTIME_OR_FIELDS");
      const url = new URL(c.codebookReceiverUrl ?? "");
      if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        url.pathname !== "/path-c/codebook/receive") throw Error("AUTHENTICATED_HTTPS_RECEIVER_REQUIRED");
      input = payload(req.body.input, a.inputBytes);
      if (input.length !== a.inputBytes || bytesDigest(input) !== a.inputHash) throw Error("APPROVED_INPUT_MISMATCH");
      const candidateLock = path.join(rootFor(c), ".codebook-transfer-lock");
      fs.mkdirSync(candidateLock, { mode: 0o700 }); lock = candidateLock;
      folder = claim(c, "codebook-source", a.id);
      writeOnce(folder, "admission.json", signed);
      const encoded = encodeFull(entries, input);
      const bytes = Buffer.from(encoded.packed);
      if (bytes.length > a.maxEncodedBytes) throw Error("ENCODED_BOUND");
      const source = seal<CodebookSource>({
        schema: "gp.path-c.codebook.source.v2", id: a.id, admissionHash: digest(signed),
        node: c.sourceNode, runtime, profile: a.profile, workloadId: a.workloadId,
        codebookArtifactDigest: a.codebookArtifactDigest,
        inputHash: bytesDigest(input), inputBytes: input.length, encodedHash: bytesDigest(bytes),
        encodedBytes: bytes.length, encodedAt: Date.now(),
      }, context.privateKey);
      writeOnce(folder, "source.json", source);
      authorizeCodebook(signed, config(), Date.now());
      const response = await (context.send ?? fetch)(url, {
        method: "POST", redirect: "error", headers: { "content-type": "application/json", authorization: `Bearer ${context.apiToken}` },
        body: JSON.stringify({ admission: signed, source, compressed: bytes.toString("base64") }),
        signal: AbortSignal.timeout(Math.max(1, Math.min(30000, a.expiresAt - Date.now()))),
      });
      const acknowledgement = (await boundedResponse(response)).data as Signed<CodebookAck>;
      const terminal = seal<CodebookTerminal>({
        schema: "gp.path-c.codebook.terminal.v2", id: a.id, admissionHash: digest(signed),
        sourceHash: digest(source), acknowledgementHash: digest(acknowledgement),
        disposition: "COMPLETED", completedAt: Date.now(),
      }, context.privateKey);
      const bundle: CodebookBundle = { admission: signed, source, acknowledgement, terminal };
      const verification = verifyCodebookEvidence(bundle, config());
      if (!verification.verified) throw Error("RECEIVER_VERIFICATION_FAILED");
      writeOnce(folder, "evidence.json", bundle);
      res.json({ bundle, verification });
    } catch { failed(folder); res.status(409).json({ error: "CODEBOOK_TRANSFER_DENIED_OR_FAILED" }); }
    finally { input?.fill(0); if (lock) fs.rmdirSync(lock); }
  });

  app.get("/path-c/codebook/evidence/:id", (req: Request, res: Response) => {
    try {
      const c = config(), id = req.params.id;
      if (!validTransferId(id)) throw Error("ID");
      const role = context.mode === "encoder" ? "source" : "receiver";
      const folder = path.join(rootFor(c), `codebook-${role}-${id}`);
      const read = (name: string) => JSON.parse(readCodebookFile(path.join(folder, name)).toString("utf8"));
      if (role === "source" && fs.existsSync(path.join(folder, "evidence.json"))) {
        const bundle = read("evidence.json") as CodebookBundle;
        res.json({ bundle, verification: verifyCodebookEvidence(bundle, c) });
      } else {
        res.status(409).json({ status: "INCOMPLETE", terminalVerified: false,
          reason: "Receiver acknowledgement alone is not a complete verified transfer.",
          ...(role === "receiver" ? { ...read("source.json"),
            acknowledgement: fs.existsSync(path.join(folder, "acknowledgement.json")) ? read("acknowledgement.json") : null } : {}) });
      }
    } catch { res.status(404).json({ error: "CODEBOOK_EVIDENCE_UNAVAILABLE" }); }
  });
}
