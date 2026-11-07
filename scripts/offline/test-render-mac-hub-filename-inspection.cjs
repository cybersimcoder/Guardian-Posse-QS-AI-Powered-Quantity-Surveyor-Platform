"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const {spawnSync}=require("node:child_process");
const renderer=require("./render-mac-hub-filename-inspection.cjs");
test("exact disabled command parses and cannot inspect or invoke Python",()=>{
  const b=renderer.build();
  assert.equal(b.armed,false);
  assert.equal(crypto.createHash("sha256").update(b.command).digest("hex"),b.commandSha256);
  assert.equal(spawnSync("/bin/bash",["-n"],{input:b.command,encoding:"utf8"}).status,0);
  const r=spawnSync("/bin/bash",[],{input:b.command,encoding:"utf8",timeout:3000,
    env:{HOME:"/nonexistent",PATH:"/nonexistent"}});
  assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,"");
  const value=JSON.parse(r.stdout);
  assert.equal(value.status,"PREPARATION_ONLY_NOT_ARMED");
  assert.equal(value.filenameInspectionExecuted,false);assert.equal(value.databaseConnections,0);
});
test("review document is self-contained, disabled and without executable controls",()=>{
  const html=renderer.render();
  assert.match(html,/NOT ARMED/);assert.match(html,/64 immediate entries/);
  assert(!/<script\b|<button\b|<[^>]+(?:src|href)=/i.test(html));
  assert.match(html,/&lt;&lt;&#39;GP_FILENAME_PREPARATION_ONLY&#39;/);
});
