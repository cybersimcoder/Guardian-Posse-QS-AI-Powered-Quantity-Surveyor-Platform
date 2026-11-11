import test from "node:test";
import assert from "node:assert/strict";
import {gatewayInventory} from "./gateway.mjs";

function fixture(two=true) {
  const names=two?["eth0","enx123","wlan0"]:["eth0","wlan0"];
  const calls=[];
  const data=[
    names.map(ifname=>({ifname,link_type:"ether",operstate:"UP",address:"PRIVATE_MAC_MUST_NOT_LEAK"})),
    names.map(ifname=>({ifname,addr_info:[{family:"inet",local:"192.0.2.10",prefixlen:24}],ssid:"PRIVATE_SSID_MUST_NOT_LEAK"})),
    [{dst:"default",dev:"eth0",gateway:"192.0.2.1",extra:"PRIVATE_EXTRA_MUST_NOT_LEAK"}]
  ];
  return {calls,options:{platform:"linux",arch:"arm64",
    run:(program,args)=>{calls.push({program,args});return {ok:true,stdout:JSON.stringify(data[calls.length-1])};},
    exists:file=>file.endsWith("/device") || file.includes("/wlan0/wireless"),
    readSysfs:file=>file.endsWith("/type")?"1":"1"}};
}
test("two wired candidates produce sanitized observations, never routing approval",()=>{
  const f=fixture(),report=gatewayInventory(f.options);
  assert.equal(report.status,"OBSERVED");
  assert.equal(report.wiredCandidateCount,2);
  assert.equal(report.ready,false);
  assert.equal(report.topologyApproved,false);
  assert.equal(report.recoveryVerified,false);
  assert.equal(report.routingChangesAuthorized,false);
  assert.deepEqual(report.mutations,[]);
  assert.equal(report.interfaces.find(i=>i.name==="wlan0").wiredCandidate,false);
  assert.ok(!JSON.stringify(report).includes("PRIVATE_"));
  assert.deepEqual(f.calls.map(c=>c.program),["ip","ip","ip"]);
  assert.ok(f.calls.every(c=>c.args.includes("show") && !c.args.some(a=>["add","set","replace","delete","flush"].includes(a))));
});
test("one Ethernet adapter leaves the two-sided topology unestablished",()=>{
  const report=gatewayInventory(fixture(false).options);
  assert.equal(report.wiredCandidateCount,1);
  assert.equal(report.code,"TWO_SIDED_WIRED_PATH_NOT_ESTABLISHED");
  assert.equal(report.ready,false);
});
test("wrong hardware performs no native commands",()=>{
  let calls=0;
  const report=gatewayInventory({platform:"linux",arch:"x64",run:()=>{calls++;}});
  assert.equal(report.status,"NOT_RUN");
  assert.equal(calls,0);
});
test("missing tools, malformed JSON and unsafe interface names remain blocked",()=>{
  for(const run of [
    ()=>({ok:false,stdout:""}),
    ()=>({ok:true,stdout:"not-json"}),
    ()=>({ok:true,stdout:JSON.stringify([{ifname:"../../private"}])})
  ]) {
    const report=gatewayInventory({platform:"linux",arch:"arm64",run});
    assert.equal(report.status,"BLOCKED");
    assert.equal(report.ready,false);
  }
});
