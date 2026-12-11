import fs from "node:fs";
import path from "node:path";
import { createPublicKey, type KeyObject } from "node:crypto";
import type { Application, Request, Response } from "express";
import { encodeNC2, decodeNC2, NC2_PROFILE, nc2RuntimeDigest } from "./nc2Binary.js";
import { capturePathC, type CaptureResult } from "./pathCCapture.js";
import type { CodebookTrust } from "./codebookPathProtocol.js";
import {
  authorize, bytesDigest, digest, seal, open, verifyPathCEvidence,
  type Signed, type Admission, type SourceEvidence, type Acknowledgement, type Terminal,
  type EvidenceBundle, type Trust, type PathCVerificationDiagnostic,
} from "./pathCProtocol.js";

export interface PathCConfig extends Trust, CodebookTrust {
  stateDirectory: string;
  /** Only source role uses this HTTPS URL. No redirects or loopback exposure. */
  receiverUrl?: string;
  codebookReceiverUrl?: string;
}
export interface Context {
  mode: "encoder" | "decoder"; nodeId: string; privateKey: string | KeyObject;
  apiToken: string; config: () => PathCConfig;
  capture?: (a: Admission, signal?: AbortSignal) => Promise<CaptureResult>;
  send?: typeof fetch; // In-process test injection only; never accepted from policy JSON.
}
export function loadPathCConfig(file: string): PathCConfig {
  const st=fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.size > 65536 || st.uid !== process.getuid?.() || (st.mode & 0o022)) throw Error("CONFIG_OWNERSHIP");
  return JSON.parse(fs.readFileSync(file,"utf8"));
}
export function rootFor(c: PathCConfig) {
  if (!path.isAbsolute(c.stateDirectory)) throw Error("ABSOLUTE_STATE_REQUIRED");
  fs.mkdirSync(c.stateDirectory,{recursive:true,mode:0o700});
  const st=fs.lstatSync(c.stateDirectory);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid?.() || (st.mode & 0o077)) throw Error("PRIVATE_STATE_REQUIRED");
  return c.stateDirectory;
}
export function writeOnce(root: string, name: string, data: unknown) {
  const fd=fs.openSync(path.join(root,name),"wx",0o600);
  try { fs.writeFileSync(fd,JSON.stringify(data)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  const directory=fs.openSync(root,"r");
  try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
}
function writeBytesOnce(root: string, name: string, bytes: Buffer) {
  const fd=fs.openSync(path.join(root,name),"wx",0o600);
  try { fs.writeFileSync(fd,bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  const directory=fs.openSync(root,"r");
  try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
}
function readPrivateRegular(file: string, maxBytes: number): Buffer {
  const st=fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.size < 1 || st.size > maxBytes ||
      st.uid !== process.getuid?.() || (st.mode & 0o077)) throw Error("UNSAFE_PRIVATE_FILE");
  const fd=fs.openSync(file,fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try { return fs.readFileSync(fd); } finally { fs.closeSync(fd); }
}
export function claim(c: PathCConfig, role: string, id: string) {
  const folder=path.join(rootFor(c),`${role}-${id}`);
  // Atomic persistent one-use claim. A crash leaves a visible gap, never a retryable capture.
  fs.mkdirSync(folder,{mode:0o700});
  const directory=fs.openSync(rootFor(c),"r");
  try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
  return folder;
}
export function identity(c: PathCConfig, context: Context) {
  const pub=createPublicKey(context.privateKey).export({type:"spki",format:"pem"});
  const expected=createPublicKey(context.mode === "encoder" ? c.sourcePublicKey : c.receiverPublicKey).export({type:"spki",format:"pem"});
  if (pub !== expected || context.nodeId !== (context.mode === "encoder" ? c.sourceNode : c.receiverNode)) throw Error("NODE_IDENTITY");
}
export async function boundedResponse(response: globalThis.Response): Promise<{data: unknown; bytes: number}> {
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json") || !response.body) throw Error("RECEIVER_RESPONSE");
  const chunks: Buffer[]=[]; let count=0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    count+=chunk.length;
    if (count > 32768) { await response.body.cancel().catch(()=>{}); throw Error("ACK_TOO_LARGE"); }
    chunks.push(Buffer.from(chunk));
  }
  return {data:JSON.parse(Buffer.concat(chunks).toString("utf8")),bytes:count};
}
/** Adds opt-in routes to the maintained field process; does not create a listener. */
export function mountPathC(app: Application, context: Context) {
  let stateDirectory: string | undefined;
  const config=() => {
    const c=context.config();
    if (stateDirectory && c.stateDirectory !== stateDirectory) throw Error("STATE_RELOCATION_REQUIRES_REVIEW");
    identity(c,context); rootFor(c); stateDirectory=c.stateDirectory; return c;
  };
  if (!context.apiToken) throw Error("PATH_C_FIELD_AUTH_REQUIRED");
  config(); // Fail startup on mismatched key/role or unsafe custody.
  if (context.mode === "decoder") app.post("/path-c/receive",async(req: Request,res: Response)=>{
    let folder: string | undefined;
    let restored: Buffer | undefined;
    try {
      const c=config(), a=authorize(req.body.admission,c,Date.now());
      if (a.receiverRuntime !== nc2RuntimeDigest()) throw Error("RECEIVER_RUNTIME");
      const signedSource=req.body.source as Signed<SourceEvidence>;
      const source=open(signedSource,c.sourcePublicKey);
      if (source.schema !== "gp.path-c.source.v1" || source.id !== a.id ||
        source.admissionHash !== digest(req.body.admission) || source.node !== a.sourceNode ||
        source.runtime !== a.sourceRuntime || source.profile !== NC2_PROFILE ||
        !Number.isInteger(source.inputBytes) || source.inputBytes < 1 || source.inputBytes > a.maxBytes ||
        !Number.isFinite(source.startedAt) || !Number.isFinite(source.capturedAt) ||
        source.startedAt < a.notBefore || source.capturedAt < source.startedAt ||
        source.capturedAt-source.startedAt > a.maxSeconds*1000+1000 || source.capturedAt > Date.now() ||
        source.capture.sourceInterface !== a.sourceInterface) throw Error("SOURCE_BINDING");
      const encodedText=req.body.compressed;
      if (typeof encodedText !== "string" || encodedText.length > Math.ceil(a.maxBytes/3)*4 ||
          !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encodedText)) throw Error("ENCODED_BOUND");
      const encoded=Buffer.from(encodedText,"base64");
      if (encoded.length < 1 || encoded.length > a.maxBytes || encoded.length !== source.encodedBytes ||
        bytesDigest(encoded) !== source.encodedHash) throw Error("ENCODED_HASH");
      folder=claim(c,"receiver",a.id);
      writeOnce(folder,"source.json",{admission:req.body.admission,source:signedSource});
      restored=decodeNC2(encoded,source.strategy,source.inputBytes);
      if (restored.length !== source.inputBytes || bytesDigest(restored) !== source.inputHash) throw Error("RESTORATION");
      const current=config();
      authorize(req.body.admission,current,Date.now()); // Revocation/expiry after decode.
      open(signedSource,current.sourcePublicKey);
      const acknowledgement=seal<Acknowledgement>({
        schema:"gp.path-c.ack.v1",id:a.id,admissionHash:digest(req.body.admission),
        sourceHash:digest(signedSource),node:c.receiverNode,runtime:nc2RuntimeDigest(),
        restoredHash:bytesDigest(restored),restoredBytes:restored.length,
        verifiedAt:Date.now(),method:"sha256-and-length",disposition:"COMPLETED",
      },context.privateKey);
      writeOnce(folder,"acknowledgement.json",acknowledgement);
      res.json(acknowledgement);
    } catch {
      if (folder) { try { writeOnce(folder,"failure.json",{disposition:"FAILED",at:Date.now()}); } catch { /* preserve existing evidence */ } }
      res.status(409).json({error:"PATH_C_RECEIVE_DENIED_OR_FAILED"});
    } finally { restored?.fill(0); }
  });
  if (context.mode === "encoder") app.post("/path-c/capture",async(req: Request,res: Response)=>{
    let folder: string | undefined, captureLock: string | undefined, input: Buffer | undefined;
    let encodedForRetry: Buffer | undefined, completed = false;
    let diagnostic: PathCVerificationDiagnostic | undefined;
    try {
      const c=config(), admission=req.body.admission as Signed<Admission>;
      const a=authorize(admission,c,Date.now());
      // Reject caller-provided payloads: this operation always captures on the source.
      if (Object.keys(req.body).some(k=>k!=="admission") || a.sourceRuntime !== nc2RuntimeDigest()) throw Error("CAPTURE_BINDING");
      const url=new URL(c.receiverUrl ?? "");
      if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search ||
          url.pathname !== "/path-c/receive") throw Error("AUTHENTICATED_HTTPS_RECEIVER_REQUIRED");
      const lock=path.join(rootFor(c),".capture-lock");
      fs.mkdirSync(lock,{mode:0o700}); captureLock=lock;
      folder=claim(c,"source",a.id);
      writeOnce(folder,"admission.json",admission);
      const startedAt=Date.now();
      const stop=new AbortController();
      const watch=setInterval(()=>{
        try { authorize(admission,config(),Date.now()); } catch { stop.abort(); }
      },250);
      let result: CaptureResult;
      try { result=await (context.capture ?? capturePathC)(a,stop.signal); input=result.bytes; }
      finally { clearInterval(watch); }
      if (stop.signal.aborted) throw Error("CAPTURE_AUTHORITY_REVOKED");
      authorize(admission,config(),Date.now());
      if (!input.length || input.length > a.maxBytes || Date.now()-startedAt > a.maxSeconds*1000+1000) throw Error("CAPTURE_BOUND");
      const capturedAt=Date.now(), encoded=encodeNC2(input);
      const source=seal<SourceEvidence>({
        schema:"gp.path-c.source.v1",id:a.id,admissionHash:digest(admission),node:c.sourceNode,
        runtime:nc2RuntimeDigest(),profile:NC2_PROFILE,strategy:encoded.strategy,codebookArtifactDigest:null,
        inputHash:bytesDigest(input),inputBytes:input.length,encodedHash:bytesDigest(encoded.bytes),
        encodedBytes:encoded.bytes.length,startedAt,capturedAt,capture:result.capture,
      },context.privateKey);
      writeOnce(folder,"source.json",source);
      encodedForRetry=encoded.bytes;
      const request=JSON.stringify({admission,source,compressed:encoded.bytes.toString("base64")});
      const timeout=Math.min(30000,a.expiresAt-Date.now());
      if (timeout <= 0) throw Error("EXPIRED");
      authorize(admission,config(),Date.now());
      const response=await (context.send ?? fetch)(url,{method:"POST",redirect:"error",
        headers:{"content-type":"application/json",authorization:`Bearer ${context.apiToken}`},
        body:request,signal:AbortSignal.timeout(timeout)});
      const ack=await boundedResponse(response);
      const acknowledgement=ack.data as Signed<Acknowledgement>;
      // Bind terminal only after independently checking the pinned receiver signature.
      open(acknowledgement,c.receiverPublicKey);
      const terminal=seal<Terminal>({schema:"gp.path-c.terminal.v1",id:a.id,
        admissionHash:digest(admission),sourceHash:digest(source),acknowledgementHash:digest(acknowledgement),
        disposition:"COMPLETED",completedAt:Date.now(),transport:{
          requestJsonBytes:Buffer.byteLength(request),acknowledgementJsonBytes:ack.bytes,wireBytes:null,
        }},context.privateKey);
      const bundle: EvidenceBundle={admission,source,acknowledgement,terminal};
      const verification=verifyPathCEvidence(bundle,config());
      if (!verification.verified) {
        diagnostic={reason:verification.reason,exactByteMatch:verification.exactByteMatch,
          timestampOrder:verification.timestampOrder};
        throw Error("TWO_ENDED_VERIFICATION_FAILED");
      }
      writeOnce(folder,"evidence.json",bundle);
      completed=true;
      res.json({bundle,verification});
    } catch {
      if (folder) {
        if (!completed && encodedForRetry) {
          // Retain only the already-encoded bytes for bounded same-input outage resend; never raw input.
          try { writeBytesOnce(folder,"pending-compressed.bin",encodedForRetry); } catch { /* immutable */ }
        }
        try { writeOnce(folder,"failure.json",{disposition:"FAILED_OR_INTERRUPTED",at:Date.now(),
          ...(diagnostic ? {verification:diagnostic} : {})}); } catch { /* immutable */ }
      }
      res.status(409).json({error:"PATH_C_CAPTURE_DENIED_OR_FAILED",...(diagnostic ? {verification:diagnostic} : {})});
    } finally {
      input?.fill(0);
      if (captureLock) fs.rmdirSync(captureLock);
    }
  });
  if (context.mode === "encoder") app.post("/path-c/resend/:id",async(req: Request,res: Response)=>{
    let resendLock: string | undefined;
    let diagnostic: PathCVerificationDiagnostic | undefined;
    try {
      const c=config(), id=req.params.id;
      if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)) throw Error("ID");
      const url=new URL(c.receiverUrl ?? "");
      if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search ||
          url.pathname !== "/path-c/receive") throw Error("AUTHENTICATED_HTTPS_RECEIVER_REQUIRED");
      const folder=path.join(rootFor(c),`source-${id}`);
      const st=fs.lstatSync(folder);
      if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid?.() || (st.mode & 0o077)) throw Error("UNSAFE_SOURCE_FOLDER");
      if (fs.existsSync(path.join(folder,"evidence.json"))) throw Error("ALREADY_COMPLETED");
      const lock=path.join(folder,".resend-lock");
      fs.mkdirSync(lock,{mode:0o700}); resendLock=lock;
      const admission=JSON.parse(readPrivateRegular(path.join(folder,"admission.json"),65536).toString("utf8")) as Signed<Admission>;
      const a=authorize(admission,c,Date.now());
      if (a.id !== id || a.sourceRuntime !== nc2RuntimeDigest()) throw Error("RESEND_ADMISSION_BINDING");
      const source=JSON.parse(readPrivateRegular(path.join(folder,"source.json"),65536).toString("utf8")) as Signed<SourceEvidence>;
      const sourceBody=open(source,c.sourcePublicKey);
      if (sourceBody.schema !== "gp.path-c.source.v1" || sourceBody.id !== a.id ||
          sourceBody.admissionHash !== digest(admission) || sourceBody.node !== c.sourceNode ||
          sourceBody.runtime !== nc2RuntimeDigest()) throw Error("RESEND_SOURCE_BINDING");
      const pendingPath=path.join(folder,"pending-compressed.bin");
      const pending=readPrivateRegular(pendingPath,a.maxBytes);
      if (pending.length !== sourceBody.encodedBytes || bytesDigest(pending) !== sourceBody.encodedHash) throw Error("RESEND_BYTES_MISMATCH");
      const request=JSON.stringify({admission,source,compressed:pending.toString("base64")});
      const timeout=Math.min(30000,a.expiresAt-Date.now());
      if (timeout <= 0) throw Error("EXPIRED");
      authorize(admission,config(),Date.now());
      const response=await (context.send ?? fetch)(url,{method:"POST",redirect:"error",
        headers:{"content-type":"application/json",authorization:`Bearer ${context.apiToken}`},
        body:request,signal:AbortSignal.timeout(timeout)});
      const ack=await boundedResponse(response);
      const acknowledgement=ack.data as Signed<Acknowledgement>;
      open(acknowledgement,c.receiverPublicKey);
      const terminal=seal<Terminal>({schema:"gp.path-c.terminal.v1",id:a.id,
        admissionHash:digest(admission),sourceHash:digest(source),acknowledgementHash:digest(acknowledgement),
        disposition:"COMPLETED",completedAt:Date.now(),transport:{
          requestJsonBytes:Buffer.byteLength(request),acknowledgementJsonBytes:ack.bytes,wireBytes:null,
        }},context.privateKey);
      const bundle: EvidenceBundle={admission,source,acknowledgement,terminal};
      const verification=verifyPathCEvidence(bundle,config());
      if (!verification.verified) {
        diagnostic={reason:verification.reason,exactByteMatch:verification.exactByteMatch,
          timestampOrder:verification.timestampOrder};
        throw Error("TWO_ENDED_VERIFICATION_FAILED");
      }
      writeOnce(folder,"evidence.json",bundle);
      try { fs.unlinkSync(pendingPath); } catch { /* already removed */ }
      res.json({bundle,verification,recoveredFromOutage:true});
    } catch {
      res.status(409).json({error:"PATH_C_RESEND_DENIED_OR_FAILED",...(diagnostic ? {verification:diagnostic} : {})});
    } finally {
      if (resendLock) fs.rmdirSync(resendLock);
    }
  });
  app.get("/path-c/evidence/:id",(req: Request,res: Response)=>{
    try {
      const c=config(), id=req.params.id;
      if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)) throw Error("ID");
      const role=context.mode === "encoder" ? "source" : "receiver";
      const folder=path.join(rootFor(c),`${role}-${id}`);
      const read=(name: string) => JSON.parse(fs.readFileSync(path.join(folder,name),"utf8"));
      if (role === "source" && fs.existsSync(path.join(folder,"evidence.json"))) {
        const bundle=read("evidence.json") as EvidenceBundle;
        res.json({bundle,verification:verifyPathCEvidence(bundle,c)}); return;
      }
      res.status(409).json({id,status:"INCOMPLETE",terminalVerified:false,
        ...(role === "receiver" ? {source:read("source.json"),
          acknowledgement:fs.existsSync(path.join(folder,"acknowledgement.json")) ? read("acknowledgement.json") : null} : {}),
        reason:"Retained receiver acknowledgement alone is not the complete terminal bundle."});
    } catch { res.status(404).json({error:"PATH_C_EVIDENCE_UNAVAILABLE"}); }
  });
}
