#!/usr/bin/env node
// Render staged assets only. Never contact the working API, cloud or Mac.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {hubApps} from "./check-full-hub-links.mjs";
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");

export async function check(records){
  records=path.resolve(records);
  const generated=path.join(repo,"generated-artifacts")+path.sep;
  if(!records.startsWith(generated)||fs.realpathSync(records)!==records)throw Error("INVALID_REHEARSAL_RECORDS");
  const build=JSON.parse(fs.readFileSync(path.join(records,"report.json")));
  if(build.status!=="FRONTEND_OFFLINE_BUILDS_COMPLETED_NOT_ACCEPTED"||
    JSON.stringify(build.frontends.map(app=>app.id).sort())!==JSON.stringify(hubApps.map(([id])=>id).sort()))
    throw Error("CURRENT_FRONTEND_INVENTORY_BUILDS_REQUIRED");
  const require=createRequire(import.meta.url);
  const playwright=require(require.resolve("playwright",{paths:[repo,path.join(repo,"node_modules/.pnpm")]}));
  let chromium;
  for(const dir of process.env.PATH.split(path.delimiter)){
    const candidate=path.join(dir,"chromium");
    try{fs.accessSync(candidate,fs.constants.X_OK);chromium=candidate;break;}catch{}
  }
  if(!chromium)throw Error("EXISTING_CHROMIUM_REQUIRED");
  const browser=await playwright.chromium.launch({executablePath:chromium,headless:true,args:["--no-sandbox"]});
  const results=[];
  try{
    for(const app of build.frontends){
      const root=path.join(records,"internal-source/artifacts",app.id,"dist/public");
      const server=http.createServer((req,res)=>{
        let name;
        try{name=decodeURIComponent(new URL(req.url,"http://localhost").pathname);}catch{res.writeHead(400);res.end();return;}
        if(name.startsWith("/api/")){res.writeHead(503,{"content-type":"application/json"});res.end('{"error":"REHEARSAL_API_NOT_STARTED"}');return;}
        if(!name.startsWith(app.basePath)){res.writeHead(404);res.end();return;}
        let file=path.resolve(root,name.slice(app.basePath.length)||"index.html");
        if(!file.startsWith(root+path.sep)){res.writeHead(404);res.end();return;}
        if(!fs.existsSync(file)&&!path.extname(file))file=path.join(root,"index.html");
        if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
        const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",
          ".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2"}[path.extname(file)]||"application/octet-stream";
        res.writeHead(200,{"content-type":mime});fs.createReadStream(file).pipe(res);
      });
      await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
      const origin="http://127.0.0.1:"+server.address().port;
      const context=await browser.newContext({serviceWorkers:"block"});
      let external=0,apiUnavailable=0,pageErrors=0,missingAssets=0;
      try{
        await context.route("**/*",route=>{
          const url=new URL(route.request().url());
          if(url.origin===origin)return route.continue();
          if(["127.0.0.1","localhost","[::1]"].includes(url.hostname))apiUnavailable++;
          else external++;
          return route.abort("blockedbyclient");
        });
        await context.routeWebSocket("**/*",socket=>socket.close());
        const page=await context.newPage();
        page.on("pageerror",()=>pageErrors++);
        page.on("response",r=>{if(r.status()===404&&r.url().startsWith(origin))missingAssets++;});
        const response=await page.goto(origin+app.basePath,{waitUntil:"domcontentloaded",timeout:20000});
        // Slides render in an owned same-origin iframe. The outer body's text
        // does not include that document, and its module load can finish later.
        await page.waitForFunction(()=>{
          const bodies=[document.body,...Array.from(document.querySelectorAll("iframe"))
            .map(frame=>frame.contentDocument?.body).filter(Boolean)];
          return bodies.some(body=>body.innerText.trim().length>50);
        },null,{timeout:7000}).catch(()=>{});
        let textLength=0;
        for(const frame of page.frames())
          textLength+=(await frame.locator("body").innerText({timeout:1000}).catch(()=>"")).trim().length;
        const rendered=response?.status()===200&&textLength>50&&pageErrors===0&&missingAssets===0;
        results.push({id:app.id,status:rendered?"RENDERED_API_WORKFLOWS_UNVERIFIED":"BOOT_FAILED",
          pageErrors,missingAssets,blockedExternalRequests:external,unavailableLocalApiRequests:apiUnavailable});
        await page.screenshot({path:path.join(records,"browser-"+app.id+".jpg"),type:"jpeg",quality:60});
      }finally{await context.close();await new Promise(resolve=>server.close(resolve));}
    }
  }finally{await browser.close();}
  const report={schema:"gp.offline-hub.browser-boot.v1",scope:"STAGED_ASSETS_WITH_ALL_NONTEST_NETWORK_REQUESTS_BLOCKED",
    results,actualOfflineApiStarted:false,localAccountWorkflows:"NOT_VERIFIED",crossAppNavigation:"NOT_VERIFIED",
    physicalAirGap:"NOT_VERIFIED",productionReady:false};
  fs.writeFileSync(path.join(records,"browser-boot.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx",mode:0o600});
  return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  check(process.argv[2]).then(report=>{console.log(JSON.stringify(report,null,2));
    if(report.results.some(r=>r.status==="BOOT_FAILED"))process.exitCode=1;
  }).catch(()=>{console.error("OFFLINE_BROWSER_BOOT_CHECK_STOPPED");process.exitCode=1;});
}
