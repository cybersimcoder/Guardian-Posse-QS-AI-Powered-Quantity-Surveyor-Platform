// Reviewed fixed probe. Not a proof, toolchain substitute or arbitrary-code runner.
"use strict";
const fs = require("node:fs");
const net = require("node:net");
const hidden = ["/work", "/home", "/tmp", "/proc/1/root/work"].every(p => !fs.existsSync(p));
let readOnly = false;
try { fs.appendFileSync("/runner/probe.cjs", "\n// read-only canary"); }
catch (error) { readOnly = error.code === "EROFS"; }
const socket = net.connect({ host: "192.0.2.1", port: 443 });
let done = false;
function finish(networkDenied) {
  if (done) return;
  done = true;
  socket.destroy();
  console.log(JSON.stringify({
    schema: "gp.boundary-probe.v1",
    privateHostHidden: hidden,
    networkDenied,
    sourceReadOnly: readOnly,
    nodeVersion: process.version,
    kernelChecked: false,
    nativeRtosDispatch: false,
  }));
  process.exitCode = hidden && networkDenied && readOnly ? 0 : 1;
}
socket.once("error", error => finish(error.code === "ENETUNREACH"));
socket.once("connect", () => finish(false));
socket.setTimeout(500, () => finish(false)); // Timeout is NOT proof of isolation.
