import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicalTargetReceiptBytes, SANDBOX_POLICY_HASH, verifyTargetReceiptSignature } from "./governedTrainingTargetReceipt.js";
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
function receipt(overrides: Record<string, unknown> = {}) {
  return { schema:"governed-training.target-capability.v1",targetId:"target-1",challengeHash:"a".repeat(64),platform:"macos",architecture:"aarch64",
    mlxPath:"/usr/local/bin/mlx-lora-train",mlxVersion:"mlx-lora-v1",mlxSha256:"b".repeat(64),sandboxPath:"/usr/bin/sandbox-exec",
    sandboxSha256:"c".repeat(64),sandboxPolicySha256:SANDBOX_POLICY_HASH,noEgress:true,issuedAt:new Date().toISOString(),
    expiresAt:new Date(Date.now()+60_000).toISOString(),receiptVersion:1,...overrides } as any;
}
describe("signed target capability receipt",()=>{
  it("verifies exact canonical Ed25519 bytes",()=>{const p=receipt(), raw=canonicalTargetReceiptBytes(p);expect(verifyTargetReceiptSignature(p,raw.toString("base64"),sign(null,raw,privateKey).toString("base64"),publicKey.export({type:"spki",format:"pem"}).toString()).targetId).toBe("target-1")});
  it("rejects tamper, noncanonical bytes, expiry, platform and policy changes",()=>{
    const p=receipt(),raw=canonicalTargetReceiptBytes(p),sig=sign(null,raw,privateKey).toString("base64"),pem=publicKey.export({type:"spki",format:"pem"}).toString();
    expect(()=>verifyTargetReceiptSignature({...p,mlxVersion:"changed"},raw.toString("base64"),sig,pem)).toThrow();
    expect(()=>verifyTargetReceiptSignature(p,Buffer.from("{}").toString("base64"),sig,pem)).toThrow("noncanonical");
    expect(()=>verifyTargetReceiptSignature(receipt({expiresAt:new Date(0).toISOString()}),raw.toString("base64"),sig,pem)).toThrow();
    expect(()=>verifyTargetReceiptSignature(receipt({platform:"linux"}),raw.toString("base64"),sig,pem)).toThrow();
    expect(()=>verifyTargetReceiptSignature(receipt({sandboxPolicySha256:"0".repeat(64)}),raw.toString("base64"),sig,pem)).toThrow();
  });
});