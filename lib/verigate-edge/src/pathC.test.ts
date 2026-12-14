import { describe, expect, it } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { seal, digest, type Admission, type SourceEvidence, type Acknowledgement, type Terminal } from "@guardian-posse/nucleus-sdk/path-c";
import { verifyPathC } from "@workspace/verigate-edge/server";

function fixture(expiresAfterMs=60000) {
  const pair=()=>{const k=generateKeyPairSync("ed25519");return {private:k.privateKey,
    public:k.publicKey.export({type:"spki",format:"pem"}).toString()};};
  const operator=pair(),source=pair(),receiver=pair(), now=Date.now();
  const admission=seal<Admission>({schema:"gp.path-c.admission.v1",id:"verigate_fixture_001",
    owner:"fixture-owner",workspace:"fixture-workspace",sourceNode:"pi",receiverNode:"hub",
    sourceInterface:"fixture0",mirrorScope:"synthetic scope only",notBefore:now-1000,expiresAt:now+expiresAfterMs,
    maxSeconds:60,maxBytes:8388608,profile:"nc2-lz77-v2-binary",sourceRuntime:"a".repeat(64),
    receiverRuntime:"b".repeat(64)},operator.private);
  const encoded=seal<SourceEvidence>({schema:"gp.path-c.source.v1",id:admission.body.id,
    admissionHash:digest(admission),node:"pi",runtime:admission.body.sourceRuntime,profile:admission.body.profile,
    strategy:"packed",codebookArtifactDigest:null,inputHash:"c".repeat(64),inputBytes:1000,
    encodedHash:"d".repeat(64),encodedBytes:100,startedAt:now-500,capturedAt:now-300,
    capture:{sourceInterface:"fixture0",stop:"time-limit",fidelity:"UNQUALIFIED"}},source.private);
  const ack=seal<Acknowledgement>({schema:"gp.path-c.ack.v1",id:admission.body.id,admissionHash:digest(admission),
    sourceHash:digest(encoded),node:"hub",runtime:admission.body.receiverRuntime,restoredHash:encoded.body.inputHash,
    restoredBytes:1000,verifiedAt:now-200,method:"sha256-and-length",disposition:"COMPLETED"},receiver.private);
  const terminal=seal<Terminal>({schema:"gp.path-c.terminal.v1",id:admission.body.id,
    admissionHash:digest(admission),sourceHash:digest(encoded),acknowledgementHash:digest(ack),
    completedAt:now-100,disposition:"COMPLETED",transport:{requestJsonBytes:2000,
      acknowledgementJsonBytes:500,wireBytes:null}},source.private);
  return {now,bundle:{admission,source:encoded,acknowledgement:ack,terminal},
    keys:{operator,source,receiver},
    trust:{operatorPublicKey:operator.public,sourcePublicKey:source.public,receiverPublicKey:receiver.public,
      owner:"fixture-owner",workspace:"fixture-workspace",sourceNode:"pi",receiverNode:"hub",
      activeAdmissionHashes:[digest(admission)]}};
}
describe("VeriGate Path C",()=>{
  it("checks independent pins and two-ended terminal without claiming wire savings or hardware acceptance",()=>{
    const f=fixture(),result=verifyPathC(f.bundle,f.trust);
    expect(result.verified).toBe(true);expect(result.nativeHardwareQualified).toBe(false);
    expect(result.wireSavingsVerified).toBe(false);
    const revoked=verifyPathC(f.bundle,{...f.trust,activeAdmissionHashes:[]});
    expect(revoked.verdict).toBe("HARD_FAIL");
    expect(revoked.checks[0].detail).toContain("ADMISSION_OR_SIGNATURE");
    expect(revoked.checks[0].detail).toContain("exactByteMatch=unverified");
    expect(verifyPathC({...f.bundle,acknowledgement:null as any},f.trust).verified).toBe(false);
  });
  it("reports TIMESTAMP_ORDER with exactByteMatch true and inverted fields/ms on clock-skewed bundles",()=>{
    const f=fixture();
    const resignAck=(patch: Partial<Acknowledgement>)=>{
      const acknowledgement=seal<Acknowledgement>({...f.bundle.acknowledgement.body,...patch},f.keys.receiver.private);
      const terminal=seal<Terminal>({...f.bundle.terminal.body,acknowledgementHash:digest(acknowledgement)},f.keys.source.private);
      return {...f.bundle,acknowledgement,terminal};
    };

    const receiverAhead=verifyPathC(resignAck({verifiedAt:f.bundle.terminal.body.completedAt+33}),f.trust);
    expect(receiverAhead.verified).toBe(false);
    expect(receiverAhead.verdict).toBe("HARD_FAIL");
    expect(receiverAhead.reason).toBe("TIMESTAMP_ORDER");
    expect(receiverAhead.exactByteMatch).toBe(true);
    expect(receiverAhead.timestampOrder).toMatchObject({
      earlier:"acknowledgement.verifiedAt",
      later:"terminal.completedAt",
      inversionMs:33,
    });
    expect(receiverAhead.checks[0].passed).toBe(false);
    expect(receiverAhead.checks[0].severity).toBe("hard");
    expect(receiverAhead.checks[0].detail).toContain("TIMESTAMP_ORDER");
    expect(receiverAhead.checks[0].detail).toContain("exactByteMatch=true");
    expect(receiverAhead.checks[0].detail).toContain("terminal.completedAt");
    expect(receiverAhead.checks[0].detail).toContain("acknowledgement.verifiedAt");
    expect(receiverAhead.checks[0].detail).toContain("33 ms");

    const receiverBehind=verifyPathC(resignAck({verifiedAt:f.bundle.source.body.capturedAt-47}),f.trust);
    expect(receiverBehind.verified).toBe(false);
    expect(receiverBehind.reason).toBe("TIMESTAMP_ORDER");
    expect(receiverBehind.exactByteMatch).toBe(true);
    expect(receiverBehind.checks[0].detail).toContain("TIMESTAMP_ORDER");
    expect(receiverBehind.checks[0].detail).toContain("exactByteMatch=true");
    expect(receiverBehind.checks[0].detail).toContain("acknowledgement.verifiedAt");
    expect(receiverBehind.checks[0].detail).toContain("source.capturedAt");
    expect(receiverBehind.checks[0].detail).toContain("47 ms");

    const byteMismatch=verifyPathC(resignAck({restoredHash:"0".repeat(64)}),f.trust);
    expect(byteMismatch.verified).toBe(false);
    expect(byteMismatch.reason).toBe("EXACT_BYTE_MISMATCH");
    expect(byteMismatch.exactByteMatch).toBe(false);
    expect(byteMismatch.checks[0].detail).toContain("EXACT_BYTE_MISMATCH");
    expect(byteMismatch.checks[0].detail).toContain("exactByteMatch=false");
  });
  it("reports FRESHNESS with exactByteMatch=true when completedAt is stale within the admission window",()=>{
    const f=fixture(240_000);
    const stale=verifyPathC(f.bundle,f.trust,f.now+130_000);
    expect(stale.verified).toBe(false);
    expect(stale.verdict).toBe("HARD_FAIL");
    expect(stale.reason).toBe("FRESHNESS");
    expect(stale.exactByteMatch).toBe(true);
    expect(stale.checks[0].passed).toBe(false);
    expect(stale.checks[0].severity).toBe("hard");
    expect(stale.checks[0].detail).toContain("FRESHNESS");
    expect(stale.checks[0].detail).toContain("exactByteMatch=true");
  });
  it("reports BINDING with the reported exactByteMatch status when record bindings fail",()=>{
    const f=fixture();
    const resignAck=(patch: Partial<Acknowledgement>)=>{
      const acknowledgement=seal<Acknowledgement>({...f.bundle.acknowledgement.body,...patch},f.keys.receiver.private);
      const terminal=seal<Terminal>({...f.bundle.terminal.body,acknowledgementHash:digest(acknowledgement)},f.keys.source.private);
      return {...f.bundle,acknowledgement,terminal};
    };

    const bindingWithMatch=verifyPathC(resignAck({runtime:"f".repeat(64)}),f.trust);
    expect(bindingWithMatch.verified).toBe(false);
    expect(bindingWithMatch.verdict).toBe("HARD_FAIL");
    expect(bindingWithMatch.reason).toBe("BINDING");
    expect(bindingWithMatch.exactByteMatch).toBe(true);
    expect(bindingWithMatch.checks[0].passed).toBe(false);
    expect(bindingWithMatch.checks[0].severity).toBe("hard");
    expect(bindingWithMatch.checks[0].detail).toContain("BINDING");
    expect(bindingWithMatch.checks[0].detail).toContain("exactByteMatch=true");

    const bindingWithMismatch=verifyPathC(resignAck({runtime:"f".repeat(64),restoredHash:"0".repeat(64)}),f.trust);
    expect(bindingWithMismatch.verified).toBe(false);
    expect(bindingWithMismatch.verdict).toBe("HARD_FAIL");
    expect(bindingWithMismatch.reason).toBe("BINDING");
    expect(bindingWithMismatch.exactByteMatch).toBe(false);
    expect(bindingWithMismatch.checks[0].passed).toBe(false);
    expect(bindingWithMismatch.checks[0].severity).toBe("hard");
    expect(bindingWithMismatch.checks[0].detail).toContain("BINDING");
    expect(bindingWithMismatch.checks[0].detail).toContain("exactByteMatch=false");
  });
  it("CLI re-verifies retained metadata after a new process and returns nonzero on tamper",()=>{
    const f=fixture(),dir=fs.mkdtempSync(path.join(os.tmpdir(),"vg-path-c-"));
    try {
      const bundle=path.join(dir,"bundle.json"),trust=path.join(dir,"trust.json");
      fs.writeFileSync(bundle,JSON.stringify(f.bundle),{mode:0o600});
      fs.writeFileSync(trust,JSON.stringify(f.trust),{mode:0o600});
      const run=()=>spawnSync(process.execPath,["--import","tsx","src/cli.ts","path-c",bundle,trust],
        {cwd:process.cwd(),encoding:"utf8",timeout:20000});
      const first=run();expect(first.status,first.stderr).toBe(0);
      expect(JSON.parse(first.stdout).verifier).toBe("VeriGate-Path-C-v1");
      f.bundle.source.body.inputBytes++;
      fs.writeFileSync(bundle,JSON.stringify(f.bundle));
      const second=run();expect(second.status,second.stderr).toBe(2);
      expect(JSON.parse(second.stdout).verified).toBe(false);
    } finally {fs.rmSync(dir,{recursive:true,force:true});}
  });
});
