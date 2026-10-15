"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { build, render } = require("./render-mac-mini-local-enrollment-build.cjs");
const manifest = {
  schema:"gp.mac-nucleus.update-review.v1",
  cloneUrl:"https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git",
  reviewCommit:"a".repeat(40),reviewTree:"b".repeat(40),
  reviewFolder:"GuardianPosseHub-local-enrollment-review",
  files:["scripts/offline/build-isolated-mac-hub.cjs","scripts/offline/mac-isolated-build-source.cjs"]
    .map(path=>({path,mode:"100644",sha256:"c".repeat(64)})),
};
test("guide is one foreground invocation with exact pin, native profile and preserved keys", () => {
  const {command,script} = build(manifest);
  new Function("require","module","exports",script);
  assert.equal((command.match(/<<'GP_MINI_LOCAL_ENROLLMENT_BUILD'/g)||[]).length,1);
  assert.match(script,/Mac16,11/); assert.match(script,/v22\.23\.3/);
  assert.match(script,/native-local/); assert.match(script,/NODE_ENV:"test"/);
  assert.match(script,/10\.26\.1/); assert.match(script,/test:mac-nucleus-enrollment/);
  assert.match(script,/originalBuildReceiptUnchanged:true/);
  assert.doesNotMatch(script,/init-credential|launchctl|SIGTERM|enroll-local["']/);
  const html = render(manifest);
  const encoded = html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1];
  assert.equal(encoded.replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&amp;","&"),command);
  assert.match(html,/existing local administrator/);
});
test("cloud execution stops before native tools, source staging or build", {skip:process.platform==="darwin"}, () => {
  const result = spawnSync(process.execPath,["-e",build(manifest).script],{encoding:"utf8"});
  assert.equal(result.status,1);
  assert.deepEqual(JSON.parse(result.stdout),{
    status:"NATIVE_ENROLLMENT_BUILD_STOPPED",reason:"NATIVE_MAC_MINI_NODE_REQUIRED",
    preserveAllFolders:true,doNotRetry:true,installedFilesChanged:false,servicesChanged:false,productionReady:false,
  });
});
