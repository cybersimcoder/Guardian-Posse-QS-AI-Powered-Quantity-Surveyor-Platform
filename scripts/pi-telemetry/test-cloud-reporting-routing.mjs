import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectCloudReportingRouting } from "./check-cloud-reporting-routing.mjs";

test("public checks send no credentials or writes and never claim migrated devices", async () => {
  let count=0;
  const result=await inspectCloudReportingRouting(async(url,options)=>{
    count++;
    assert.equal(options.method,"GET");
    assert.equal(options.redirect,"manual");
    assert.equal(options.credentials,"omit");
    assert.equal(options.headers,undefined);
    assert.equal(options.body,undefined);
    return new Response("",{status:url.endsWith("/healthz")?200:401});
  });
  assert.equal(count,9);
  assert.equal(result.publicRoutingPassed,true);
  assert.equal(result.migrationStatus,"NOT_READY");
  assert.equal(result.authenticatedDeviceAdmission,"NOT_VERIFIED");
  assert.equal(result.installedDevicesChanged,0);
});
test("redirects, unexpected successful protected reads and TLS/network failures fail routing", async () => {
  for(const mode of ["redirect","public-protected","network"]){
    const result=await inspectCloudReportingRouting(async(url)=>{
      if(mode==="network")throw new Error("private peer failure");
      return new Response("",{status:mode==="redirect"?302:200});
    });
    assert.equal(result.publicRoutingPassed,false);
    assert.equal(result.migrationStatus,"NOT_READY");
    assert.ok(!JSON.stringify(result).includes("private peer failure"));
  }
});
