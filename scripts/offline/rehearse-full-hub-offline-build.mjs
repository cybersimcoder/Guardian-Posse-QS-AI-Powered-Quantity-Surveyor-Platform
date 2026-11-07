#!/usr/bin/env node
// Internal Linux staging rehearsal, not customer export or Mac installation.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {hubApps} from "./check-full-hub-links.mjs";

const sha=bytes=>crypto.createHash("sha256").update(bytes).digest("hex");
const REPO=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const SKIP=new Set(["node_modules","dist",".git",".local",".agents",".cache",".ssh",".aws",".gnupg",
  ".clerk",".vercel",".replit-artifact","target",
  "generated-artifacts","releases","attached_assets",".guardianposse",".gp-nucleus"]);
export function allowed(relative){
  const parts=relative.split(path.sep),name=parts.at(-1);
  return !parts.some(p=>SKIP.has(p)) &&
    name!==".npmrc" && name!==".pnpmfile.cjs" &&
    (!/^\.env(?:\.|$)/.test(name)||/\.(example|sample|template)$/.test(name)) &&
    !/\.(?:p12|pfx|key|keychain|tsbuildinfo|log)$/i.test(name) &&
    (!/\.pem$/i.test(name)||/(?:public|\.pub\.pem$)/i.test(name));
}
export function copyTree(source,destination,rows,relative=""){
  if(!allowed(relative))return;
  const info=fs.lstatSync(source);
  if(info.isSymbolicLink()){
    if(relative!=="artifacts/guardian-qs/public/kojie-tools" ||
      fs.readlinkSync(source)!=="../../kojie-tools/public")throw Error("UNREVIEWED_SOURCE_LINK");
    fs.symlinkSync("../../kojie-tools/public",destination);
    rows.push({path:relative,sha256:sha("../../kojie-tools/public"),type:"reviewed-relative-link"});return;
  }
  if(info.isDirectory()){
    fs.mkdirSync(destination,{recursive:true,mode:0o700});
    for(const entry of fs.readdirSync(source).sort())
      copyTree(path.join(source,entry),path.join(destination,entry),rows,path.join(relative,entry));
  }else if(info.isFile()){
    const bytes=fs.readFileSync(source);
    fs.writeFileSync(destination,bytes,{flag:"wx",mode:(info.mode&0o111)?0o700:0o600});
    rows.push({path:relative,sha256:sha(bytes),bytes:bytes.length});
  }else throw Error("SPECIAL_SOURCE_INPUT");
}
export function selectManager(searchPath){
  for(const dir of searchPath.split(path.delimiter).filter(Boolean)){
    const candidate=path.join(dir,"pnpm");
    try{fs.accessSync(candidate,fs.constants.X_OK);}catch{continue;}
    const real=fs.realpathSync(candidate);
    if(!fs.statSync(real).isFile())throw Error("PACKAGE_MANAGER_NOT_FILE");
    return /\.[cm]?js$/.test(real)?{command:process.execPath,prefix:[real]}:{command:real,prefix:[]};
  }
  throw Error("EXISTING_PACKAGE_MANAGER_UNAVAILABLE");
}
export function buildNetworkGuard(temp,networkLog){
  return `"use strict";
const net=require("node:net"),fs=require("node:fs"),dns=require("node:dns"),dgram=require("node:dgram");
function denied(){
 fs.appendFileSync(${JSON.stringify(networkLog)},JSON.stringify({event:"NODE_NETWORK_DENIED"})+"\\n");
 throw Object.assign(Error("REHEARSAL_NODE_NETWORK_DENIED"),{code:"ENETUNREACH"});
}
const original=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){
 const v=Array.isArray(args[0])?args[0][0]:args[0];
 const p=typeof v==="object"&&v?v.path:typeof v==="string"?v:null;
 if(p&&p.startsWith(${JSON.stringify(temp+path.sep)}))return original.apply(this,args);
 return denied();
};
for(const target of [dns,dns.promises,dns.Resolver.prototype,dns.promises.Resolver.prototype])
 for(const name of Object.getOwnPropertyNames(target))
  if(name==="lookup"||name==="lookupService"||name==="reverse"||name.startsWith("resolve"))
   if(typeof target[name]==="function")target[name]=denied;
dgram.createSocket=denied;
require("node:module").syncBuiltinESMExports();
`;
}
export function run({repo=REPO}={}){
  if(process.platform!=="linux"||process.getuid()===0)throw Error("LINUX_NONROOT_REHEARSAL_ONLY");
  const records=fs.mkdtempSync(path.join(repo,"generated-artifacts","offline-hub-rehearsal-"));
  fs.chmodSync(records,0o700);
  const stage=path.join(records,"internal-source"),temp=fs.mkdtempSync(path.join(os.tmpdir(),"gp-off-build-"));
  fs.mkdirSync(stage,{mode:0o700});
  const report={schema:"gp.offline-hub.build-rehearsal.v1",status:"STARTED",scope:"LINUX_CACHE_ASSISTED_SOURCE_BUILD",
    customerMedia:false,macTouched:false,existingDatabaseUsed:false,signing:"DEFERRED",productionReady:false,
    osAirGap:"NOT_VERIFIED",dependencyResolverDownloads:"DISABLED",sourceFiles:0,frontends:[],steps:[]};
  let step="source-snapshot";
  const write=()=>fs.writeFileSync(path.join(records,"report.json"),JSON.stringify(report,null,2)+"\n",{mode:0o600});
  try{
    const inputs=["package.json","pnpm-lock.yaml","pnpm-workspace.yaml","tsconfig.base.json",
      "tsconfig.json","config","formal","artifacts","lib","scripts","docs","native"];
    const rows=[];
    for(const name of inputs)copyTree(path.join(repo,name),path.join(stage,name),rows,name);
    fs.writeFileSync(path.join(records,"source-inventory.json"),JSON.stringify(rows)+"\n",{mode:0o600});
    report.sourceFiles=rows.length;report.sourceInventorySha256=sha(JSON.stringify(rows));
    step="select-package-manager";
    const manager=selectManager(process.env.PATH);
    const version=spawnSync(manager.command,[...manager.prefix,"--version"],{encoding:"utf8",timeout:10000,
      env:{PATH:process.env.PATH,HOME:path.join(records,"unused-tool-home"),COREPACK_ENABLE_NETWORK:"0"}});
    if(version.status!==0||version.stdout.trim()!=="10.26.1")throw Error("UNQUALIFIED_PACKAGE_MANAGER");
    report.packageManagerVersion=version.stdout.trim();
    const execute=(name,args,extra={})=>{
      step=name;
      const fd=fs.openSync(path.join(records,name+".log"),"wx",0o600),started=Date.now();
      try{
        const result=spawnSync(manager.command,[...manager.prefix,...args],{cwd:stage,env:{...env,...extra},detached:true,
          timeout:300000,killSignal:"SIGKILL",stdio:["ignore",fd,fd]});
        report.steps.push({name,passed:!result.error&&result.status===0,elapsedMs:Date.now()-started});
        if(result.error||result.status!==0){
          if(result.pid){
            try{process.kill(-result.pid,"SIGKILL");}catch(error){if(error.code!=="ESRCH")throw Error("BUILD_GROUP_EXIT_UNVERIFIED");}
            let absent=false;
            for(let n=0;n<20;n++){
              try{process.kill(-result.pid,0);}catch(error){if(error.code==="ESRCH"){absent=true;break;}}
              Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,50);
            }
            if(!absent)throw Error("BUILD_GROUP_EXIT_UNVERIFIED");
          }
          throw Error("STEP_FAILED");
        }
      }finally{fs.closeSync(fd);write();}
    };
    // The existing pnpm entry is reused; no tool is installed or activated.
    step="existing-package-cache";
    const store=spawnSync(manager.command,[...manager.prefix,"store","path"],{cwd:repo,encoding:"utf8",
      env:{PATH:process.env.PATH,HOME:os.homedir(),NPM_CONFIG_IGNORE_PNPMFILE:"true",
        ...(process.env.XDG_DATA_HOME?{XDG_DATA_HOME:process.env.XDG_DATA_HOME}:{}),
        ...(process.env.PNPM_HOME?{PNPM_HOME:process.env.PNPM_HOME}:{})},timeout:10000});
    if(store.status!==0)throw Error("EXISTING_STORE_UNAVAILABLE");
    const storePath=store.stdout.trim();
    if(!path.isAbsolute(storePath)||!fs.existsSync(storePath)||!fs.statSync(storePath).isDirectory())
      throw Error("EXISTING_STORE_UNAVAILABLE");
    const home=path.join(records,"build-home");fs.mkdirSync(home,{mode:0o700});
    for(const name of ["empty-user.npmrc","empty-global.npmrc"])
      fs.writeFileSync(path.join(home,name),"",{mode:0o600});
    const guard=path.join(records,"deny-node-network.cjs"),networkLog=path.join(records,"denied-node-network.jsonl");
    fs.writeFileSync(guard,buildNetworkGuard(temp,networkLog),{mode:0o600});
    const env={PATH:path.dirname(process.execPath)+":"+process.env.PATH+":/usr/bin:/bin",HOME:home,TMPDIR:temp,
      CI:"true",NODE_ENV:"production",LC_ALL:"C",LANG:"C",TZ:"UTC",
      COREPACK_ENABLE_NETWORK:"0",COREPACK_ENABLE_DOWNLOAD_PROMPT:"0",
      NPM_CONFIG_IGNORE_PNPMFILE:"true",NPM_CONFIG_IGNORE_SCRIPTS:"true",
      NPM_CONFIG_USERCONFIG:path.join(home,"empty-user.npmrc"),
      NPM_CONFIG_GLOBALCONFIG:path.join(home,"empty-global.npmrc"),
      NODE_OPTIONS:"--require="+guard,GP_AUTH_MODE:"local",VITE_GP_AUTH_MODE:"local",
      GP_LOCAL_OPERATOR_ACCESS:"loopback",VITE_GP_LOCAL_OPERATOR_ACCESS:"loopback",
      VITE_GP_GUARDIAN_PORT:"5173",VITE_GP_GUARDIAN_BASE_PATH:"/",VITE_LOCAL_HUB_API_PORT:"8080",
      VITE_CLERK_PUBLISHABLE_KEY:"",VITE_CLERK_PROXY_URL:"",VITE_POSTHOG_KEY:""};
    execute("frozen-offline-install",["install","--offline","--frozen-lockfile","--prod=false","--ignore-scripts",
      "--ignore-pnpmfile","--store-dir",storePath]);
    execute("sdk-build",["--filter","@guardian-posse/nucleus-sdk","run","build"]);
    for(const [id,port,base]of hubApps){
      execute("frontend-"+id,["--filter","@workspace/"+id,"run","build"],{BASE_PATH:base,PORT:String(port)});
      const output=path.join(stage,"artifacts",id,"dist/public");
      if(!fs.existsSync(path.join(output,"index.html")))throw Error("FRONTEND_OUTPUT_MISSING");
      const files=[];
      const visit=d=>{for(const item of fs.readdirSync(d,{withFileTypes:true})){
        const file=path.join(d,item.name);
        if(item.isSymbolicLink())throw Error("LINKED_BUILD_OUTPUT");
        if(item.isDirectory())visit(file);
        else if(item.isFile())files.push({path:path.relative(output,file),sha256:sha(fs.readFileSync(file))});
      }};
      visit(output);
      report.frontends.push({id,basePath:base,fileCount:files.length,artifactInventorySha256:sha(JSON.stringify(files))});
      fs.writeFileSync(path.join(records,"frontend-"+id+"-inventory.json"),JSON.stringify(files)+"\n",{mode:0o600});
    }
    step="workspace-source-recheck";
    for(const row of rows){
      const file=path.join(repo,row.path),bytes=row.type==="reviewed-relative-link"?
        fs.readlinkSync(file):fs.readFileSync(file);
      if(sha(bytes)!==row.sha256)throw Error("WORKSPACE_SOURCE_CHANGED_DURING_REHEARSAL");
    }
    report.workspaceSourceRecheck="PASS";
    report.status="TWELVE_FRONTEND_OFFLINE_BUILDS_COMPLETED_NOT_ACCEPTED";
  }catch(error){
    report.status="BLOCKED";report.failedStep=step;
    report.reason=/^[A-Z_]+$/.test(error.message)?error.message:"REHEARSAL_UNAVAILABLE";
  }finally{
    report.nodeNetworkGuard="STANDARD_NODE_APIS_ONLY_NOT_OS_EGRESS_ENFORCEMENT";
    report.records=path.relative(repo,records);
    fs.rmSync(temp,{recursive:true,force:true});write();
  }
  return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const report=run();console.log(JSON.stringify(report,null,2));
  if(report.status==="BLOCKED")process.exitCode=1;
}
