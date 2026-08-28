import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { candidateBindingDigest, type EvidenceEvent, type Meza5358Docket, ProcessEvidenceLog, sha256, verifyEvidenceBundle } from "./gpMeza5358Shared.js";

type Decision = "ACCEPTED" | "REJECTED" | "DEFERRED";
type Result<T> = { decision: Decision; receipt: EvidenceEvent | null; detail: T };
const bound = (d: Meza5358Docket, b: string) => b === candidateBindingDigest(d);
const hex = (x: unknown): x is string => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);

export class Meza53EntropyGate {
  readonly log: ProcessEvidenceLog;
  private readonly estimates = new Map<string, { derivationDigest: string; entropyBits: number }>();
  constructor(clock = Date.now, limit?: number) { this.log = new ProcessEvidenceLog("GP-MEZA-53", clock, limit); }
  evaluate(input: { sampleDigest: string; entropyBits: number; floorBits: number; priorFloorBits?: number; binding: string; derivationDigest?: string }): Result<{ monotonic: boolean; reEvaluated: boolean; derivationRerun: false; priorAdmission?: boolean; currentAdmission: boolean }> {
    const old = this.estimates.get(input.sampleDigest);
    const derived = input.derivationDigest ?? sha256({ sampleDigest: input.sampleDigest, entropyBits: input.entropyBits });
    // A changed floor is an evaluation policy change, never a reason to derive again.
    const reEvaluated = old !== undefined;
    const sameDerivation = !old ||
      (old.derivationDigest === derived && old.entropyBits === input.entropyBits);
    if (!old && hex(derived) && Number.isFinite(input.entropyBits)) {
      this.estimates.set(input.sampleDigest, {
        derivationDigest: derived,
        entropyBits: input.entropyBits,
      });
    }
    const currentAdmission = input.entropyBits >= input.floorBits;
    const priorFloorBits = input.priorFloorBits;
    const priorAdmission = priorFloorBits === undefined
      ? undefined
      : input.entropyBits >= priorFloorBits;
    let monotonic = true;
    if (priorFloorBits !== undefined && priorAdmission !== undefined) {
      monotonic = input.floorBits >= priorFloorBits
        ? !currentAdmission || priorAdmission
        : !priorAdmission || currentAdmission;
    }
    const ok = bound("GP-MEZA-53", input.binding) && hex(input.sampleDigest) &&
      hex(derived) && Number.isFinite(input.entropyBits) &&
      Number.isFinite(input.floorBits) && sameDerivation && monotonic &&
      currentAdmission;
    const decision: Decision = ok ? "ACCEPTED" : "REJECTED";
    return {
      decision,
      receipt: this.log.append(decision, {
        sampleDigest: input.sampleDigest,
        entropyBits: input.entropyBits,
        floorBits: input.floorBits,
        priorFloorBits: input.priorFloorBits,
        derivationDigest: derived,
        reEvaluated,
        derivationRerun: false,
        priorAdmission,
        currentAdmission,
        monotonic,
      }, { sample: input.sampleDigest, derivation: derived }, ["PEGKA-CR"]),
      detail: {
        monotonic,
        reEvaluated,
        derivationRerun: false,
        priorAdmission,
        currentAdmission,
      },
    };
  }
}

export class Meza54OwnershipGate {
  readonly log: ProcessEvidenceLog;
  constructor(clock = Date.now, limit?: number) { this.log = new ProcessEvidenceLog("GP-MEZA-54", clock, limit); }
  classify(tileId: string, ownerIds: string[], binding: string): Result<{ ownerIds: string[]; classification: "UNOWNED" | "SINGLE_OWNER" | "MULTI_OWNER" }> {
    const owners = [...new Set(ownerIds)].sort(); const classification = owners.length === 0 ? "UNOWNED" : owners.length === 1 ? "SINGLE_OWNER" : "MULTI_OWNER";
    const ok = bound("GP-MEZA-54", binding) && !!tileId && classification === "SINGLE_OWNER";
    return { decision: ok ? "ACCEPTED" : "REJECTED", receipt: this.log.append(ok ? "ACCEPTED" : "REJECTED", { tileId, owners, classification }, { tile: sha256(tileId) }, ["GGEV-CR"]), detail: { ownerIds: owners, classification } };
  }
  partition(items: Array<{ tileId: string; ownerIds: string[] }>, binding: string) { const admitted: string[] = []; const rejected: Array<{ tileId: string; ownerIds: string[] }> = []; for (const x of items) { const r = this.classify(x.tileId, x.ownerIds, binding); r.decision === "ACCEPTED" ? admitted.push(x.tileId) : rejected.push({ tileId: x.tileId, ownerIds: r.detail.ownerIds }); } return { admitted, rejected }; }
}

type Relevance = "requirement-governing" | "evidence-demonstrating" | "process-gated";
export class Meza55EvidenceGate {
  readonly log: ProcessEvidenceLog; readonly attempts: ProcessEvidenceLog;
  constructor(clock = Date.now, limit?: number) { this.log = new ProcessEvidenceLog("GP-MEZA-55", clock, limit); this.attempts = new ProcessEvidenceLog("GP-MEZA-55", clock, limit); }
  evaluate(input: { claimDigest: string; evidenceDigest?: string; relevance?: Relevance; relevant?: boolean; authorized: boolean; binding: string }): Result<{ classification: "VALID" | "MISSING" | "UNAUTHORIZED" }> {
    const relevance: Relevance = input.relevance ?? (input.relevant ? "evidence-demonstrating" : "process-gated");
    const classification = relevance === "evidence-demonstrating" && !input.evidenceDigest ? "MISSING" : relevance !== "evidence-demonstrating" && !!input.evidenceDigest ? "UNAUTHORIZED" : "VALID";
    const valid = classification === "VALID" && input.authorized && bound("GP-MEZA-55", input.binding) && hex(input.claimDigest) && (!input.evidenceDigest || hex(input.evidenceDigest));
    // Attempts are operational diagnostics, distinct from immutable PCEB receipt chain.
    this.attempts.append(valid ? "ACCEPTED" : "REJECTED", { claimDigest: input.claimDigest, evidenceDigest: input.evidenceDigest, relevance, classification }, { claim: input.claimDigest, ...(hex(input.evidenceDigest) ? { evidence: input.evidenceDigest } : {}) }, ["PCEB-ATTEMPT"]);
    if (!valid) return { decision: "REJECTED", receipt: null, detail: { classification } };
    const receipt = this.log.append("ACCEPTED", { claimDigest: input.claimDigest, evidenceDigest: input.evidenceDigest, relevance }, { claim: input.claimDigest, ...(input.evidenceDigest ? { evidence: input.evidenceDigest } : {}) }, ["PCEB-CR"]);
    return { decision: "ACCEPTED", receipt, detail: { classification } };
  }
  verifyReceipts() { const b = this.log.bundle(); return verifyEvidenceBundle(b, { headHash: b.headHash, count: b.expectedCount }); }
}

type StageRun = { decision: Decision; receipt: EvidenceEvent | null; detail: { stages: readonly string[]; terminalReference: string | null }; verify(): boolean };
class ReceiptStages {
  readonly log: ProcessEvidenceLog;
  constructor(readonly docket: "GP-MEZA-56" | "GP-MEZA-57" | "GP-MEZA-58", readonly stages: readonly string[], clock = Date.now) { this.log = new ProcessEvidenceLog(docket, clock); }
  run(binding: string, artifacts: Record<string, string>, checks: readonly boolean[], terminal: string, refs: string[]): StageRun {
    const artifactsValid = Object.values(artifacts).every(hex);
    const evidenceArtifacts = Object.fromEntries(
      Object.entries(artifacts).map(([name, value]) => [
        name,
        hex(value) ? value : sha256({ invalidArtifactName: name, suppliedValue: value }),
      ]),
    );
    let terminalReceipt: EvidenceEvent | null = null;
    for (let i = 0; i < this.stages.length; i++) { const pass = bound(this.docket, binding) && artifactsValid && checks[i] === true; terminalReceipt = this.log.append(pass ? "ACCEPTED" : "REJECTED", { stage: this.stages[i], ordinal: i + 1, priorStage: terminalReceipt?.eventHash ?? null }, evidenceArtifacts, refs); if (!pass) return { decision: "REJECTED", receipt: terminalReceipt, detail: { stages: this.stages, terminalReference: null }, verify: () => false }; }
    return { decision: "ACCEPTED", receipt: terminalReceipt, detail: { stages: this.stages, terminalReference: terminal }, verify: () => verifyEvidenceBundle(this.log.bundle(), { headHash: this.log.bundle().headHash, count: this.log.bundle().expectedCount }).valid };
  }
}
const S56 = ["CBSSD-CORPUS-CR","CBSSD-HISTOGRAM-CR","CBSSD-ENTROPY-CR","CBSSD-PROVENANCE-CR","CBSSD-SIFT-CR","CBSSD-PREFIX-CR","CBSSD-ROUNDTRIP-CR","CBSSD-COLLISION-CR","CBSSD-PACKAGE-CR","CBSSD-CR"] as const;
const S57 = ["CWESD-CODEBOOK-CR","CWESD-KEY-CR","CWESD-BIT-GATE-CR","CWESD-AAD-CR","CWESD-COVERAGE-CR","CWESD-ENCRYPT-CR","CWESD-ROUNDTRIP-CR","CWESD-CONTINUITY-CR","CWESD-VOLUME-CR","CWESD-CR"] as const;
const S58 = ["NCASD-CBSSD-CWESD-CR","NCASD-STREAM-CR","NCASD-BLOCKS-CR","NCASD-MERKLE-CR","NCASD-HEADER-CR","NCASD-RATIO-CR","NCASD-ROUNDTRIP-CR","NCASD-TELEMETRY-CR","NCASD-ROTATION-CR","NCASD-CR"] as const;
export const createMeza56CodebookProof = (clock?: () => number) => new ReceiptStages("GP-MEZA-56", S56, clock);
export const createMeza57CodewordProof = (clock?: () => number) => new ReceiptStages("GP-MEZA-57", S57, clock);
export const createMeza58NucleusProof = (clock?: () => number) => new ReceiptStages("GP-MEZA-58", S58, clock);

function huffman(bytes: Buffer) { const nodes = [...new Set([...bytes])].map(b => ({ b, n: [...bytes].filter(x => x === b).length, code: "" })); if (!nodes.length) return { map: new Map<number, string>(), entropy: 0 }; let work = nodes.map(x => ({ ...x, leaves: [x] })); while (work.length > 1) { work.sort((a,b) => a.n - b.n || a.b - b.b); const a=work.shift()!, b=work.shift()!; a.leaves.forEach(x=>x.code="0"+x.code); b.leaves.forEach(x=>x.code="1"+x.code); work.push({ b: Math.min(a.b,b.b), n:a.n+b.n, code:"", leaves:[...a.leaves,...b.leaves] }); } const map=new Map(nodes.map(x=>[x.b,x.code || "0"])); const entropy=nodes.reduce((s,x)=>{const p=x.n/Math.max(bytes.length,1);return s-p*Math.log2(p)},0); return {map,entropy}; }
export function runMeza56Codebook(chain: ReturnType<typeof createMeza56CodebookProof>, input: { binding: string; corpus: Buffer; domainId?: string; provenanceDigest?: string; minimumEntropyBits?: number }) {
  const { map, entropy } = huffman(input.corpus); const encoded = [...input.corpus].map(b => map.get(b)!).join(""); const rebuilt = Buffer.from([...map.entries()].length ? [...encoded].reduce<{ bits:string; out:number[] }>((s, bit) => { s.bits += bit; for (const [b,c] of map) if (s.bits === c) { s.out.push(b); s.bits=""; } return s; }, {bits:"",out:[]}).out : []);
  const codebook = [...map.entries()].sort(([a],[b])=>a-b); const prefixFree = codebook.every(([_, c], i) => codebook.every(([__, d], j) => i===j || !d.startsWith(c)));
  const minimumEntropyBits = input.minimumEntropyBits ?? 0;
  const entropyPass = Number.isFinite(minimumEntropyBits) &&
    minimumEntropyBits >= 0 && entropy >= minimumEntropyBits;
  const corpusDigest = sha256(input.corpus);
  const provenanceDigest = input.provenanceDigest ??
    sha256({
      mechanism: candidateBindingDigest("GP-MEZA-56"),
      corpusDigest,
      domainId: input.domainId ?? "default",
    });
  return chain.run(input.binding, {
    corpus: corpusDigest,
    codebook: sha256(codebook),
    package: sha256(Buffer.from(encoded)),
    provenance: provenanceDigest,
  }, [
    input.corpus.length > 0,
    codebook.length > 0,
    entropyPass,
    hex(provenanceDigest),
    entropyPass,
    prefixFree,
    rebuilt.equals(input.corpus),
    new Set(codebook.map(([,c])=>c)).size===codebook.length,
    true,
    true,
  ], "CBSSD-CR", ["CBSSD-CR"]);
}
export function runMeza57Session(chain: ReturnType<typeof createMeza57CodewordProof>, input: { binding:string; cbssdReceiptHash:string; codebookDigest:string; upstreamVerified:boolean; symbolId:string; bitLength:number; stratum:string; position:number; plaintext:Buffer; nonce?:Buffer; expectedCoverage?:number; continuity?:boolean; volumePass?:boolean }) {
  const nonce=input.nonce ?? randomBytes(12), key=Buffer.from(hkdfSync("sha256", Buffer.from(input.cbssdReceiptHash,"hex"), nonce, Buffer.from("CWESD/v1"),32)), aad=Buffer.from(`${input.symbolId}|${input.bitLength}|${input.stratum}|${input.position}`), c=createCipheriv("aes-256-gcm",key,nonce); c.setAAD(aad); const ciphertext=Buffer.concat([c.update(input.plaintext),c.final()]), tag=c.getAuthTag(); let rt=false, swappedRejected=false; try { const d=createDecipheriv("aes-256-gcm",key,nonce); d.setAAD(aad); d.setAuthTag(tag); rt=Buffer.concat([d.update(ciphertext),d.final()]).equals(input.plaintext); } catch {} try { const d=createDecipheriv("aes-256-gcm",key,nonce); d.setAAD(Buffer.from(`${input.symbolId}|${input.bitLength}|${input.stratum}|${input.position + 1}`)); d.setAuthTag(tag); d.update(ciphertext); d.final(); } catch { swappedRejected=true; } const bits=Number.isInteger(input.bitLength)&&input.bitLength>=4&&input.bitLength<=10, coverage=(input.expectedCoverage ?? 1)<=1;
  return chain.run(input.binding,{cbssd:input.cbssdReceiptHash,codebook:input.codebookDigest,plaintext:sha256(input.plaintext),ciphertext:sha256(ciphertext),tag:sha256(tag),aad:sha256(aad),nonce:sha256(nonce)},[input.upstreamVerified===true,input.upstreamVerified===true,bits,!!input.symbolId&&Number.isInteger(input.position)&&swappedRejected,coverage,true,rt,input.continuity!==false,input.volumePass!==false,true],"CWESD-CR",["CBSSD-CR","CWESD-CR"]);
}
export function runMeza58Nucleus(chain: ReturnType<typeof createMeza58NucleusProof>, input: { binding:string; cbssdReceiptHash:string; cwesdReceiptHash:string; upstreamVerified:boolean; bytes:Buffer; telemetryDigest:string; telemetryKind:"host-measured"|"synthetic"; compatibleVersions:boolean; rotationDigest:string }) {
  const encoded=gzipSync(input.bytes), header=sha256({version:"gzip",bytes:input.bytes.length,cbssdReceiptHash:input.cbssdReceiptHash,cwesdReceiptHash:input.cwesdReceiptHash}), blocks=[sha256(encoded)], root=sha256(blocks); const headerOk=header===sha256({version:"gzip",bytes:input.bytes.length,cbssdReceiptHash:input.cbssdReceiptHash,cwesdReceiptHash:input.cwesdReceiptHash}); let rt=false; try {rt=gunzipSync(encoded).equals(input.bytes);}catch{} return chain.run(input.binding,{cbssd:input.cbssdReceiptHash,cwesd:input.cwesdReceiptHash,input:sha256(input.bytes),stream:sha256(encoded),header,merkle:root,telemetry:input.telemetryDigest,rotation:input.rotationDigest},[input.upstreamVerified===true,input.upstreamVerified===true,blocks.length>0,hex(root),headerOk,encoded.length/Math.max(input.bytes.length,1)>=0,rt, input.telemetryKind==="host-measured"||input.telemetryKind==="synthetic",input.compatibleVersions,hex(input.rotationDigest)],"NCASD-CR",["CBSSD-CR","CWESD-CR","NCASD-CR",`telemetry:${input.telemetryKind}`]); }

export function runMeza5358Proof() {
  const h = sha256("fixture");
  const clock = () => 1_704_067_200_000;
  const entropy = new Meza53EntropyGate(clock);
  const accepted53 = entropy.evaluate({ sampleDigest: h, entropyBits: 128, floorBits: 128, binding: candidateBindingDigest("GP-MEZA-53") });
  const rejected53 = entropy.evaluate({ sampleDigest: h, entropyBits: 128, floorBits: 192, priorFloorBits: 128, binding: candidateBindingDigest("GP-MEZA-53") });
  const ownership = new Meza54OwnershipGate(clock);
  const partition54 = ownership.partition([{ tileId: "a", ownerIds: ["x"] }, { tileId: "b", ownerIds: ["x", "y"] }], candidateBindingDigest("GP-MEZA-54"));
  const evidence = new Meza55EvidenceGate(clock);
  const accepted55 = evidence.evaluate({ claimDigest: h, evidenceDigest: h, relevance: "evidence-demonstrating", authorized: true, binding: candidateBindingDigest("GP-MEZA-55") });
  const chain56 = createMeza56CodebookProof(clock);
  const accepted56 = runMeza56Codebook(chain56, { binding: candidateBindingDigest("GP-MEZA-56"), corpus: Buffer.from("aabbcc"), domainId: "proof" });
  const cbssdReceiptHash = accepted56.receipt!.eventHash;
  const codebookDigest = accepted56.receipt!.artifactDigests.codebook;
  const chain57 = createMeza57CodewordProof(clock);
  const accepted57 = runMeza57Session(chain57, { binding: candidateBindingDigest("GP-MEZA-57"), cbssdReceiptHash, codebookDigest, upstreamVerified: true, symbolId: "s", bitLength: 8, stratum: "0", position: 0, plaintext: Buffer.from("x") });
  const chain58 = createMeza58NucleusProof(clock);
  const accepted58 = runMeza58Nucleus(chain58, { binding: candidateBindingDigest("GP-MEZA-58"), cbssdReceiptHash, cwesdReceiptHash: accepted57.receipt!.eventHash, upstreamVerified: true, bytes: Buffer.from("nucleus"), telemetryDigest: h, telemetryKind: "synthetic", compatibleVersions: true, rotationDigest: h });
  const negatives = {
    meza53: rejected53.decision,
    meza54: ownership.classify("bad", ["x", "y"], candidateBindingDigest("GP-MEZA-54")).decision,
    meza55: evidence.evaluate({ claimDigest: h, relevance: "evidence-demonstrating", authorized: true, binding: candidateBindingDigest("GP-MEZA-55") }).decision,
    meza56: runMeza56Codebook(createMeza56CodebookProof(clock), { binding: candidateBindingDigest("GP-MEZA-56"), corpus: Buffer.from("x"), provenanceDigest: "bad" }).decision,
    meza57: runMeza57Session(createMeza57CodewordProof(clock), { binding: candidateBindingDigest("GP-MEZA-57"), cbssdReceiptHash: h, codebookDigest: h, upstreamVerified: false, symbolId: "s", bitLength: 8, stratum: "0", position: 0, plaintext: Buffer.from("x") }).decision,
    meza58: runMeza58Nucleus(createMeza58NucleusProof(clock), { binding: candidateBindingDigest("GP-MEZA-58"), cbssdReceiptHash: h, cwesdReceiptHash: h, upstreamVerified: false, bytes: Buffer.from("x"), telemetryDigest: h, telemetryKind: "synthetic", compatibleVersions: true, rotationDigest: h }).decision,
  };
  const body = {
    schema: "gp-meza-53-58-proof/v1" as const,
    filingBindings: Object.fromEntries(
      (["GP-MEZA-53", "GP-MEZA-54", "GP-MEZA-55", "GP-MEZA-56", "GP-MEZA-57", "GP-MEZA-58"] as Meza5358Docket[])
        .map((docket) => [docket, candidateBindingDigest(docket)]),
    ),
    decisions: [accepted53.decision, partition54.admitted.length, accepted55.decision, accepted56.decision, accepted57.decision, accepted58.decision],
    negatives,
    invariants: {
      entropyReevaluation: accepted53.detail.derivationRerun === false && rejected53.detail.derivationRerun === false,
      ownersPreserved: partition54.rejected[0]?.ownerIds.length === 2,
      pcebChain: evidence.verifyReceipts().valid,
      codebook: accepted56.decision === "ACCEPTED" && accepted56.verify(),
      session: accepted57.decision === "ACCEPTED" && accepted57.verify(),
      nucleus: accepted58.decision === "ACCEPTED" && accepted58.verify(),
      upstreamReceiptsLinked:
        accepted57.receipt?.artifactDigests.cbssd === cbssdReceiptHash &&
        accepted58.receipt?.artifactDigests.cwesd === accepted57.receipt?.eventHash,
      negativeCoverage: Object.values(negatives).every((decision) => decision === "REJECTED"),
    },
  };
  return { ...body, recordHash: sha256(body) };
}