import fs from "node:fs";
import { isIP } from "node:net";
import { command } from "./probes.mjs";

const interfaceName = value => typeof value === "string" && value !== "." && value !== ".." && /^[A-Za-z0-9_.:@-]{1,32}$/.test(value);
const ipv4Cidr = value => {
  if (typeof value !== "string") return false;
  const [ip, prefix, extra] = value.split("/");
  return isIP(ip) === 4 && extra === undefined && (prefix === undefined || /^\d{1,2}$/.test(prefix) && +prefix <= 32);
};
const read = file => {
  try {
    const fd = fs.openSync(file,"r");
    try { const bytes=Buffer.alloc(64);return bytes.subarray(0,fs.readSync(fd,bytes,0,64,0)).toString("utf8").trim(); }
    finally {fs.closeSync(fd);}
  } catch {return null;}
};

/** Local OS inventory only: no packets sent, neighbor discovery, forwarding or firewall writes. */
export function gatewayInventory({platform=process.platform,arch=process.arch,run=command,
  exists=fs.existsSync,readSysfs=read,now=Date.now()}={}) {
  const base={schema:"gp.pi1.gateway-inventory.v1",capturedAt:new Date(now).toISOString(),
    evidenceScope:"LOCAL_OS_NAMESPACE_OBSERVATION_NOT_NODE_ATTESTATION",ready:false,routingChangesAuthorized:false,mutations:[],
    limitations:["Sequential non-atomic observations.","No cable, VLAN trunk, bypass, recovery or enforcement verification.",
      "Two adapter candidates do not establish an approved inline topology.","IPv6 routes and enforcement are not observed by this inventory.",
      "No MAC addresses, SSIDs, credentials, neighbors or packet payloads collected."]};
  if(platform!=="linux" || arch!=="arm64") return {...base,status:"NOT_RUN",code:"COLLECT_ON_NATIVE_ARM64_PI1"};
  try {
    const arrays=[
      ["-j","-d","link","show"],
      ["-j","-4","address","show"],
      ["-j","-4","route","show","table","main"]
    ].map(args=>{
      const result=run("ip",args,undefined);
      if(!result.ok || Buffer.byteLength(result.stdout)>131072) throw Error();
      const value=JSON.parse(result.stdout);
      if(!Array.isArray(value) || value.length>256) throw Error();
      return value;
    });
    const [links,addresses,routes]=arrays;
    if(!links.length || links.some(link=>!interfaceName(link.ifname))) throw Error();
    const interfaces=links.filter(link=>link.ifname!=="lo").map(link=>{
      const name=link.ifname, sys=`/sys/class/net/${name}`;
      const wireless=exists(`${sys}/wireless`);
      const kind=link.linkinfo?.info_kind;
      const wiredCandidate=link.link_type==="ether" && !wireless && !kind && exists(`${sys}/device`) && readSysfs(`${sys}/type`)==="1";
      const carrier=readSysfs(`${sys}/carrier`);
      const ipv4=[];
      for(const record of addresses.filter(row=>row.ifname===name)) {
        if(!Array.isArray(record.addr_info)) throw Error();
        for(const address of record.addr_info) {
          if(address.family!=="inet") continue;
          if(isIP(address.local)!==4 || !Number.isInteger(address.prefixlen) || address.prefixlen<0 || address.prefixlen>32) throw Error();
          ipv4.push(`${address.local}/${address.prefixlen}`);
        }
      }
      return {name,wiredCandidate,wireless,carrier:carrier==="1"?"present":carrier==="0"?"absent":"unknown",
        operstate:["UP","DOWN","UNKNOWN","DORMANT","LOWERLAYERDOWN","NOTPRESENT","TESTING"].includes(link.operstate)?link.operstate:"unspecified",
        ipv4};
    });
    const mainRoutes=routes.map(route=>{
      if(!interfaceName(route.dev) || !(route.dst==="default" || ipv4Cidr(route.dst)) ||
        route.gateway!==undefined && isIP(route.gateway)!==4) throw Error();
      return {destination:route.dst,interface:route.dev,...(route.gateway?{gateway:route.gateway}:{})};
    });
    const wiredCandidateCount=interfaces.filter(link=>link.wiredCandidate).length;
    return {...base,status:"OBSERVED",code:wiredCandidateCount>=2?"TWO_WIRED_CANDIDATES_OBSERVED":"TWO_SIDED_WIRED_PATH_NOT_ESTABLISHED",
      interfaces,mainRoutes,wiredCandidateCount,topologyApproved:false,recoveryVerified:false,forwardingEnabledByCollector:false};
  } catch {
    return {...base,status:"BLOCKED",code:"LOCAL_IPROUTE2_INVENTORY_UNAVAILABLE_OR_UNSUPPORTED"};
  }
}
