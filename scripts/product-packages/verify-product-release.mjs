#!/usr/bin/env node
import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path";
const root=path.resolve(process.argv[2]||"");const manifest=JSON.parse(fs.readFileSync(path.join(root,"release-manifest.json")));
if(manifest.schema!=="gp.standalone-release-manifest.v1")throw Error("invalid release manifest");
if(!Array.isArray(manifest.files)||new Set(manifest.files.map(x=>x.path)).size!==manifest.files.length)throw Error("duplicate or invalid manifest paths");
for(const item of manifest.files){if(!item||typeof item.path!=="string"||!item.path||item.path.includes("\\")||item.path.startsWith("/")||item.path.split("/").includes("..")||!/^[0-9a-f]{64}$/.test(item.sha256)||!Number.isSafeInteger(item.size)||item.size<0)throw Error("invalid manifest entry")}
const expected=new Map(manifest.files.map(x=>[x.path,x])); const seen=[];
function walk(dir){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const full=path.join(dir,ent.name);if(ent.isDirectory())walk(full);else if(ent.isFile())seen.push(path.relative(root,full).split(path.sep).join("/"));else throw Error(`non-regular release entry: ${full}`)}}
walk(root); const allowed=new Set([...expected.keys(),"release-manifest.json","sbom.spdx.json","release-signature.json"]);
if(seen.length!==allowed.size||seen.some(x=>!allowed.has(x)))throw Error("unexpected or missing release file");
for(const item of manifest.files){const file=path.resolve(root,item.path);const relative=path.relative(root,file);if(!relative||relative.startsWith(".."+path.sep)||path.isAbsolute(relative))throw Error("path escape");const bytes=fs.readFileSync(file);if(bytes.length!==item.size||crypto.createHash("sha256").update(bytes).digest("hex")!==item.sha256)throw Error(`mismatch ${item.path}`)}
const sbom=JSON.parse(fs.readFileSync(path.join(root,"sbom.spdx.json")));if(sbom.spdxVersion!=="SPDX-2.3"||sbom.files.length!==manifest.files.length)throw Error("SBOM mismatch");
for(const file of sbom.files){const item=expected.get(file.fileName);const sum=file.checksums?.find(x=>x.algorithm==="SHA256")?.checksumValue;if(!item||sum!==item.sha256)throw Error(`SBOM file mismatch: ${file.fileName}`)}console.log("verified");