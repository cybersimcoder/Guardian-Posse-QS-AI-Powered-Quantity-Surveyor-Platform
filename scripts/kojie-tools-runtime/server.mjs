import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const host = process.env.KOJIE_HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 8092);
const root = path.resolve(process.env.KOJIE_PUBLIC_DIR ?? new URL("../public/", import.meta.url).pathname);
if (host !== "127.0.0.1" && host !== "::1") throw new Error("KOJIE_HOST must remain loopback");
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be 1..65535");
const inventory = JSON.parse(await readFile(path.join(root, "kojie-tools-calculator-inventory.json"), "utf8"));
const items = Array.isArray(inventory.items) ? inventory.items : [];
const routeCount = new Set(items.map(item => item.route)).size;
if (routeCount !== 299) throw new Error(`Expected 299 unique calculator routes; received ${routeCount}`);
const types = { ".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".txt":"text/plain; charset=utf-8",".xml":"application/xml; charset=utf-8" };
const sendJson=(res,status,value)=>{const body=JSON.stringify(value);res.writeHead(status,{"content-type":"application/json; charset=utf-8","content-length":Buffer.byteLength(body),"cache-control":"no-store"});res.end(body)};
const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url??"/","http://localhost");
    if(url.pathname==="/health"||url.pathname==="/kojie-tools/health")return sendJson(res,200,{service:"kojie-tools-calculator-library",status:"ready",uniqueRoutes:routeCount,dependencyClassification:"unverified",backendCapabilitiesReady:false});
    if(url.pathname.startsWith("/api/"))return sendJson(res,503,{error:"Backend APIs are outside this standalone package.",dependencyClassification:"unverified"});
    if(req.method!=="GET"&&req.method!=="HEAD")return sendJson(res,405,{error:"method not allowed"});
    let rel=url.pathname.startsWith("/kojie-tools/")?url.pathname.slice(13):url.pathname==="/kojie-tools"?"":url.pathname.slice(1);
    try{rel=decodeURIComponent(rel)}catch{return sendJson(res,400,{error:"invalid path"})}
    if(rel.includes("\0")||rel.split("/").includes(".."))return sendJson(res,400,{error:"invalid path"});
    let file=path.resolve(root,rel||"index.html");
    if(!file.startsWith(root+path.sep))return sendJson(res,400,{error:"invalid path"});
    let info; try{info=await stat(file)}catch{}
    if(!info?.isFile()){file=path.join(root,"index.html");info=await stat(file)}
    const body=await readFile(file), ext=path.extname(file).toLowerCase(), hashed=/\/assets\/.+-[A-Za-z0-9_-]{8,}\./.test(file);
    res.writeHead(200,{"content-type":types[ext]??"application/octet-stream","content-length":body.length,"cache-control":hashed?"public, max-age=31536000, immutable":"no-store","x-content-type-options":"nosniff","content-security-policy":"default-src 'self'; script-src 'self' 'unsafe-inline' https://plausible.io; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://plausible.io"});
    res.end(req.method==="HEAD"?undefined:body);
  } catch(error) { console.error("[kojie-tools-runtime]",error instanceof Error?error.message:"request failed"); if(!res.headersSent)sendJson(res,500,{error:"request failed"}); }
});
server.listen(port,host,()=>console.log(`Kojie Tools Calculator Library listening on ${host}:${port}`));
for(const signal of ["SIGTERM","SIGINT"])process.on(signal,()=>server.close(()=>process.exit(0)));