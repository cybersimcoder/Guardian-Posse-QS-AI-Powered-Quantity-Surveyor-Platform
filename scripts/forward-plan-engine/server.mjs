#!/usr/bin/env node
// Dependency-light, loopback-only runtime for the Forward Plan Engine shell.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(process.env.FPE_ROOT || path.join(here,"..","public"));
const port=Number(process.env.FPE_PORT || 8790);
const calculatorUrl=process.env.CALCULATOR_RUNTIME_URL || "http://127.0.0.1:8787";
const apiUrl=process.env.FPE_API_URL || "";
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".jpg":"image/jpeg",".json":"application/json; charset=utf-8"};
function json(res,code,value){res.writeHead(code,{"content-type":"application/json; charset=utf-8","cache-control":"no-store"});res.end(JSON.stringify(value));}
function fileFor(urlPath){let p;try{p=decodeURIComponent(urlPath)}catch{return null}if(!p.startsWith("/")||p.includes("\0")||p.includes("\\")||p.split("/").includes(".."))return null;const f=path.resolve(root,"."+p);return f===root||f.startsWith(root+path.sep)?f:null}
function calculatorProof(done){const r=http.get(new URL("/__gp/health",calculatorUrl),{timeout:2000},res=>{let b="";res.on("data",x=>b+=x);res.on("end",()=>{try{const x=JSON.parse(b),pc=x.calculatorSubsets?.projectControls;if(res.statusCode===200&&x.status==="ok"&&pc?.count===18&&Array.isArray(pc.items)&&pc.items.length===18)return done({live:true,count:pc.count,items:pc.items});}catch{}done({live:false,reason:"Calculator Runtime did not prove its complete 18-item project-controls subset"});});});r.on("timeout",()=>r.destroy());r.on("error",()=>done({live:false,reason:"Calculator Runtime is unreachable"}));}
const expectedRoutes=["/forward-plan-engine/","/forward-plan-engine/projects","/forward-plan-engine/intelligence","/forward-plan-engine/baseline-studio"];
function shellProof(){return fs.existsSync(path.join(root,"index.html"))&&fs.existsSync(path.join(root,"assets"))&&fs.readdirSync(path.join(root,"assets")).some(x=>x.endsWith(".js"))}
http.createServer((req,res)=>{const pathname=new URL(req.url,"http://localhost").pathname;
 if(pathname==="/__gp/health") return calculatorProof(calculator=>json(res,200,{status:"ok",service:"forward-plan-engine",shellReady:shellProof(),calculatorRuntime:calculator,operationalState:apiUrl?"NOT_READY":"STAGED",reason:apiUrl?"API dependency configured; use readiness to prove it.":"Static shell is staged; FPE_API_URL is required before full operational READY."}));
 if(pathname==="/__gp/readiness") return calculatorProof(calculator=>{const shellReady=shellProof(); if(!shellReady||!calculator.live)return json(res,503,{state:"NOT_READY",shellReady,calculatorRuntime:calculator}); if(!apiUrl)return json(res,503,{state:"STAGED",shellReady,calculatorRuntime:calculator,reason:"Static shell and Calculator Runtime are ready, but no FPE_API_URL was configured for full operational state."}); const r=http.get(apiUrl,{timeout:2000},up=>json(res,up.statusCode>=200&&up.statusCode<400?200:503,{state:up.statusCode>=200&&up.statusCode<400?"READY":"NOT_READY",shellReady,calculatorRuntime:calculator,apiStatus:up.statusCode}));r.on("timeout",()=>r.destroy());r.on("error",()=>json(res,503,{state:"NOT_READY",shellReady,calculatorRuntime:calculator,reason:"Configured API dependency is unreachable"}));});
 if(pathname==="/__gp/smoke") return json(res,shellProof()?200:503,{shell:fs.existsSync(path.join(root,"index.html")),assets:fs.existsSync(path.join(root,"assets")),expectedRoutes,basePath:"/forward-plan-engine/"});
 const f=fileFor(pathname.replace(/^\/forward-plan-engine(?=\/|$)/,"")||"/"); if(!f)return json(res,400,{error:"invalid path"});const chosen=fs.existsSync(f)&&fs.statSync(f).isFile()?f:(path.extname(f)?null:path.join(root,"index.html"));if(!chosen)return json(res,404,{error:"not found"});fs.readFile(chosen,(e,b)=>e?json(res,404,{error:"not found"}):(res.writeHead(200,{"content-type":types[path.extname(chosen)]||"application/octet-stream","x-content-type-options":"nosniff"}),res.end(b)));
}).listen(port,"127.0.0.1",()=>console.log(`forward-plan-engine listening on 127.0.0.1:${port}`));