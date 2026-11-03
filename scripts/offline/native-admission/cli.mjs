import fs from "node:fs";
import path from "node:path";
import { createPrivateKey, createPublicKey } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { NativePcm, requestJob } from "./pcm.mjs";
import { buildAdmitted } from "./build.mjs";
import { hash, readPrivate, privateDirectory, exact } from "./common.mjs";
import { checklistHtml } from "./checklist.mjs";
import { receiverCall } from "./transport.mjs";
import { NativeVeriGateReceiver } from "./receiver.mjs";

export async function main(args) {
  if (process.platform !== "linux" || Number(process.versions.node.split(".")[0]) < 22)
    throw Error("linux_node22_required");
  const command = args.shift(), options = {};
  for (let i = 0; i < args.length; i += 2) {
    const k = args[i], v = args[i + 1];
    if (!["--config", "--observation", "--request", "--output", "--job", "--scan", "--input"].includes(k) ||
        !v || options[k]) throw Error("invalid_arguments");
    options[k] = v;
  }
  const allowed = {
    build: ["--config", "--output"],
    prepare: ["--config", "--observation", "--request", "--output"],
    approve: ["--config", "--job", "--scan"], run: ["--config", "--job", "--input"],
    deliver: ["--config", "--job"], verify: ["--config", "--job"],
    revoke: ["--config", "--job"], reconcile: ["--config", "--job"], status: ["--config", "--job"],
  };
  if (!allowed[command] || Object.keys(options).sort().join() !== allowed[command].sort().join())
    throw Error("invalid_command_contract");
  const c = JSON.parse(readPrivate(path.resolve(options["--config"]), 32768).toString());
  exact(c, ["root", "nativeRoot", "binary", "binaryDigest", "policyDigest", "authorityPublicPem",
    "authorityPrivateKeyFile", "sourcePublicPem", "sourcePrivateKeyFile", "reviewerId", "observationPublicPem",
    "requestPublicPem", "receiverPublicPem", "receiverConfigFile", "opensslInclude", "opensslLib", "workspace", "node"]);
  const authorityPublicKey = createPublicKey(c.authorityPublicPem);
  if (command === "build") return buildAdmitted({ stateRoot: c.nativeRoot, authorityPublicKey,
    policyDigest: c.policyDigest, output: path.resolve(options["--output"]),
    opensslInclude: c.opensslInclude, opensslLib: c.opensslLib });
  privateDirectory(c.root); privateDirectory(c.nativeRoot);
  const sourcePublicKey = createPublicKey(c.sourcePublicPem);
  const pcm = new NativePcm({ ...c, authorityPublicKey, sourcePublicKey,
    authorityKey: ["approve", "run"].includes(command) ?
      createPrivateKey(readPrivate(c.authorityPrivateKeyFile, 16384)) : undefined,
    sourceKey: command === "run" ? createPrivateKey(readPrivate(c.sourcePrivateKeyFile, 16384)) : undefined });
  try {
    const id = options["--job"];
    if (command === "prepare") {
      const result = requestJob({ observation: JSON.parse(readPrivate(path.resolve(options["--observation"])).toString()),
        boundedRequest: JSON.parse(readPrivate(path.resolve(options["--request"])).toString()),
        observationKey: createPublicKey(c.observationPublicPem), requestKey: createPublicKey(c.requestPublicPem),
        target: { workspace: c.workspace, node: c.node, binaryDigest: c.binaryDigest, policyDigest: c.policyDigest } });
      const out = path.resolve(options["--output"]);
      fs.mkdirSync(out, { mode: 0o700 });
      pcm.request(result.job);
      fs.writeFileSync(path.join(out, "authority-checklist.html"), checklistHtml(result.job), { mode: 0o600, flag: "wx" });
      fs.writeFileSync(path.join(out, "job.json"), JSON.stringify(result.job, null, 2), { mode: 0o600, flag: "wx" });
      fs.writeFileSync(path.join(out, "input.bin"), result.input, { mode: 0o600, flag: "wx" });
      return { status: "AWAITING_PRINTED_SIGNATURE", jobId: result.job.id, jobDigest: hash(result.job), productionReady: false };
    }
    if (command === "approve") {
      if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error("interactive_local_signature_review_required");
      const row = pcm.row(id);
      if (!row || row.state !== "REQUESTED") throw Error("job_not_approvable");
      const jobDigest = hash(JSON.parse(row.job));
      const prompt = createInterface({ input: process.stdin, output: process.stdout });
      try {
        const typed = await prompt.question(`Compare the SIGNED PRINTED CHECKLIST with this job digest:\n${jobDigest}\nType that exact digest: `);
        if (typed !== jobDigest) throw Error("signed_scope_confirmation_missing");
        const statement = "I inspected the printed checklist signature and exact job scope";
        if (await prompt.question(`Type "${statement}": `) !== statement) throw Error("signature_review_missing");
        const approval = pcm.registerChecklist(id, path.resolve(options["--scan"]), statement);
        return { status: "SIGNED_CHECKLIST_RETAINED", jobId: id, approvalDigest: hash(approval), productionReady: false };
      } finally { prompt.close(); }
    }
    if (command === "run") {
      const controller = new AbortController(), stop = () => controller.abort();
      process.once("SIGINT", stop); process.once("SIGTERM", stop);
      try {
        await pcm.execute(id, readPrivate(path.resolve(options["--input"]), 4096), { signal: controller.signal });
        return { status: "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING", jobId: id, productionReady: false };
      } finally { process.removeListener("SIGINT", stop); process.removeListener("SIGTERM", stop); }
    }
    if (command === "revoke") { pcm.revoke(id); return { status: "REVOKED", jobId: id }; }
    if (command === "reconcile") { pcm.reconcile(id); return { status: "INTERRUPTED_UNKNOWN_NO_RETRY", jobId: id }; }
    if (command === "status") {
      const r = pcm.row(id);
      if (!r) throw Error("job_missing");
      return { jobId: id, state: r.state, revoked: !!r.revoked, receiverAcknowledged: !!r.ack, productionReady: false };
    }
    const receiverPublicKey = createPublicKey(c.receiverPublicPem);
    if (command === "verify") {
      const rc = JSON.parse(readPrivate(c.receiverConfigFile, 16384).toString());
      if (rc.receiverPublicPem !== c.receiverPublicPem || rc.authorityPublicPem !== c.authorityPublicPem ||
          rc.sourcePublicPem !== c.sourcePublicPem) throw Error("offline_trust_pin_mismatch");
      const reader = new NativeVeriGateReceiver({ ...rc, authorityPublicKey, sourcePublicKey,
        receiverPublicKey, readOnly: true });
      try {
        return await pcm.deliver(id, async () => { throw Error("verification_is_readback_only"); },
          async e => reader.readback(e), receiverPublicKey);
      } finally { reader.close(); }
    }
    return await pcm.deliver(id, (e, s) => receiverCall(c.receiverConfigFile, "accept", e, s),
      (e, s) => receiverCall(c.receiverConfigFile, "readback", e, s), receiverPublicKey);
  } finally { pcm.close(); }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).then(result => {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (result.status?.endsWith("PENDING")) process.exitCode = 2;
  }).catch(() => { process.stderr.write("native_candidate_denied; preserve private journals; no automatic execution retry\n"); process.exitCode = 1; });
}
