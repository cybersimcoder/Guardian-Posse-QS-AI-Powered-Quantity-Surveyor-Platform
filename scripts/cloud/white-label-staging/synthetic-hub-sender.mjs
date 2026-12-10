#!/usr/bin/env node
// Run only on the allowlisted rehearsal Mac. Never copy the state directory.
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const origin = "https://pilot-staging.guardianposse.com";
const endpoint = `${origin}/api/white-label-pilot/evidence`;
const workspace = "synthetic-staging";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
process.umask(0o077);

const [, , command, directory, phase, deployment] = process.argv;
const state = directory ? resolve(directory) : "";
const phases = ["initial", "replacement"];
const registeredPath = join(state, "public-registration.json");
const fail = message => { throw new Error(message); };
const privatePath = key => join(state, `${key}.private.pem`);
const projectionPath = key => join(state, `${key}.projection.json`);
const write = (path, value) => writeFileSync(path, value, { mode: 0o600, flag: "wx" });
const json = path => JSON.parse(readFileSync(path, "utf8"));
const checkState = () => {
  if (!state) fail("a private state directory is required");
  const st = lstatSync(state);
  if (!st.isDirectory() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o700) {
    fail("the state directory must be owned by this operator and mode 0700");
  }
};
const inspectPrivate = path => {
  const st = lstatSync(path);
  if (!st.isFile() || st.nlink !== 1 || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o600) {
    fail("unsafe synthetic sender file permissions");
  }
};
function preimage(deploymentId, p) {
  return JSON.stringify(["gp.white-label-pilot.evidence.v1", deploymentId, p.workspace,
    p.hubId, p.keyId, p.id, p.kind, p.outcome, p.observedAt]);
}
function signProjection(phase, deployment, fields) {
  const bytes = preimage(deployment, fields);
  return { ...fields, signature: sign(null, Buffer.from(bytes), readFileSync(privatePath(phase))).toString("base64url") };
}
async function send(body, expected) {
  const response = await fetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body, redirect: "error", signal: AbortSignal.timeout(12_000),
  });
  await response.body?.cancel();
  console.log(`WL_SYNTHETIC_HUB_HTTP_STATUS=${response.status}`);
  if (String(response.status) !== expected) process.exitCode = 1;
}

try {
  if (command === "init" && state && !phase) {
    mkdirSync(state, { mode: 0o700 });
    checkState();
    const hubId = `synthetic-${randomUUID()}`;
    const keys = Object.fromEntries(phases.map(key => {
      const { publicKey, privateKey } = generateKeyPairSync("ed25519", {
        publicKeyEncoding: { type: "spki", format: "pem" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
      });
      write(privatePath(key), privateKey);
      return [key, { keyId: randomUUID(), publicKey, fingerprint: sha(publicKey) }];
    }));
    const registration = { hubId, keys };
    write(registeredPath, JSON.stringify(registration) + "\n");
    console.log(JSON.stringify(registration));
  } else if (command === "prepare" && phases.includes(phase) && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(deployment ?? "")) {
    checkState();
    inspectPrivate(registeredPath);
    inspectPrivate(privatePath(phase));
    const registration = json(registeredPath);
    const fields = {
      id: randomUUID(), workspace, hubId: registration.hubId,
      keyId: registration.keys[phase].keyId, kind: "installation-observation",
      outcome: "reported", observedAt: new Date().toISOString(),
    };
    const bytes = preimage(deployment, fields);
    const projection = signProjection(phase, deployment, fields);
    write(projectionPath(phase), JSON.stringify(projection) + "\n");
    // Only this digest and these non-sensitive fields go to the authority custodian.
    console.log(JSON.stringify({ deploymentId: deployment, ...fields, digest: sha(bytes) }));
  } else if (command === "send" && phases.includes(phase) && ["201", "403", "409"].includes(deployment)) {
    checkState();
    inspectPrivate(projectionPath(phase));
    await send(readFileSync(projectionPath(phase)), deployment);
  } else if (command === "probe-retired" && phases.includes(phase) && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(deployment ?? "")) {
    checkState();
    inspectPrivate(privatePath(phase));
    inspectPrivate(projectionPath(phase));
    const { signature: _signature, ...old } = json(projectionPath(phase));
    const fresh = { ...old, id: randomUUID(), observedAt: new Date().toISOString() };
    await send(JSON.stringify(signProjection(phase, deployment, fresh)), "403");
  } else {
    fail("usage: init DIR | prepare DIR PHASE DEPLOYMENT_UUID | send DIR PHASE 201|403|409 | probe-retired DIR PHASE DEPLOYMENT_UUID");
  }
} catch (error) {
  console.error(`STOP: ${error.code ?? error.message}`);
  process.exitCode = 1;
}
