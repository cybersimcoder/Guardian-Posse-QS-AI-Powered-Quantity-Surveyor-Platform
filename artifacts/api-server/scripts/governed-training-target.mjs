#!/usr/bin/env node
// Target-side enrollment utility. It never reads a private key except for an
// in-memory sign operation and never prints key material.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
const MLX="/usr/local/bin/mlx-lora-train", SB="/usr/bin/sandbox-exec";
const RUN_ROOT="/private/tmp/gp-governed-training";
const POLICY='(version 1)(deny default)(allow process*)(allow file-read* (subpath (param "RUN_DIR")) (subpath "/System") (subpath "/usr/lib") (subpath "/usr/local/lib") (literal "/usr/bin/sandbox-exec") (literal "/usr/local/bin/mlx-lora-train"))(allow file-write* (subpath (param "RUN_DIR")))(deny network*)';
const canonical=v=>v===null||typeof v!=="object"?JSON.stringify(v):Array.isArray(v)?`[${v.map(canonical).join(",")}]`:`{${Object.keys(v).sort().map(k=>`${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
const sha=b=>createHash("sha256").update(b).digest("hex");
const args=Object.fromEntries(process.argv.slice(2).map((v,i,a)=>v.startsWith("--")?[v.slice(2),a[i+1]??true]:["",""]));
if (args.help || !args.url || !args.target || !args.key) { console.log("Usage: governed-training-target --url URL --target ID --key PRIVATE_KEY_PATH --token BEARER [--verify-only RECEIPT_JSON]"); process.exit(args.help?0:2); }
const privateKey=createPrivateKey(await readFile(args.key)); const publicKey=createPublicKey(privateKey);
if (publicKey.asymmetricKeyType!=="ed25519") throw new Error("Ed25519 key required");
if (args["verify-only"]) { const r=JSON.parse(await readFile(args["verify-only"],"utf8")); if(!verify(null,Buffer.from(r.canonicalBytesBase64,"base64"),publicKey,Buffer.from(r.signatureBase64,"base64"))) throw new Error("Signature invalid"); console.log("signature valid"); process.exit(0); }
const headers={authorization:`Bearer ${args.token}`,"content-type":"application/json"};
const challenge=await fetch(`${args.url}/api/governed-training/targets/${encodeURIComponent(args.target)}/challenge`,{method:"POST",headers,body:JSON.stringify({publicKeyPem:publicKey.export({type:"spki",format:"pem"})})}).then(async r=>{if(!r.ok)throw new Error(await r.text());return r.json()});
const probe=spawnSync(SB,["-D",`RUN_DIR=${RUN_ROOT}`,"-p",POLICY,MLX,"--capability-probe","--mlx-lora-v1"],{stdio:"ignore",env:{PATH:"/usr/local/bin:/usr/bin:/bin",HOME:RUN_ROOT,TMPDIR:RUN_ROOT}});
if(probe.status!==0)throw new Error("fixed sandbox/MLX capability probe failed");
const now=new Date(), payload={schema:"governed-training.target-capability.v1",targetId:args.target,challengeHash:challenge.challengeHash,platform:"macos",architecture:"aarch64",mlxPath:MLX,mlxVersion:"mlx-lora-v1",mlxSha256:sha(await readFile(MLX)),sandboxPath:SB,sandboxSha256:sha(await readFile(SB)),sandboxPolicySha256:sha(POLICY),noEgress:true,issuedAt:now.toISOString(),expiresAt:new Date(now.getTime()+24*60*60_000).toISOString(),receiptVersion:Number(args.version??1)};
const raw=Buffer.from(canonical(payload)), body={payload,canonicalBytesBase64:raw.toString("base64"),signatureBase64:sign(null,raw,privateKey).toString("base64")};
const result=await fetch(`${args.url}/api/governed-training/targets/${encodeURIComponent(args.target)}/capability`,{method:"POST",headers,body:JSON.stringify(body)}).then(async r=>{if(!r.ok)throw new Error(await r.text());return r.json()});
console.log(JSON.stringify(result));