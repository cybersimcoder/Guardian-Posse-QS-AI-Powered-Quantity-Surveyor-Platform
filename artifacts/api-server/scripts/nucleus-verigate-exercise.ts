/**
 * Explicit disposable host exercise. No app startup, network, native providers,
 * installers, production credentials, or automatic execution on import.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { generateKeyPairSync } from "node:crypto";
import { nc2RuntimeDigest } from "@guardian-posse/nucleus-sdk/nc2";
import { bytesHash, hash, type VerifiedApproval } from "../src/services/pcmRoundTripContract.js";
import { PcmRoundTripSandbox } from "../src/services/pcmRoundTripSandbox.js";
import { NucleusVeriGateOutbox, VeriGateNucleusReceiver } from "../src/services/verigateNucleusExchange.js";

export async function runExercise(output: string) {
  if (process.env.GP_NUCLEUS_VERIGATE_EXERCISE !== "1" ||
      process.env.NODE_ENV === "production" || process.env.REPLIT_DEPLOYMENT)
    throw Error("nonproduction_explicit_opt_in_required");
  if (!path.isAbsolute(output)) throw Error("absolute_new_output_directory_required");
  fs.mkdirSync(output, { mode: 0o700 }); // Never reuse or overwrite an existing directory.
  const sourceKeys = generateKeyPairSync("ed25519"), receiverKeys = generateKeyPairSync("ed25519");
  const identity = {
    sourceDigest: hash([
      "../src/services/pcmRoundTripContract.ts", "../src/services/pcmRoundTripSandbox.ts",
      "../src/services/pcmRoundTripVerifier.ts", "../src/services/verigateNucleusContract.ts",
      "../src/services/verigateNucleusExchange.ts", "../src/services/verigateNucleusStore.ts",
      "./nucleus-verigate-exercise.ts",
    ].map(p => bytesHash(fs.readFileSync(new URL(p, import.meta.url))))),
    codecDigest: nc2RuntimeDigest(),
    toolchainDigest: hash({ node: process.version, platform: process.platform, arch: process.arch }),
  };
  const approvals = new Map<string, VerifiedApproval>();
  const core = new PcmRoundTripSandbox(path.join(output, "broker"),
    async (_id, ref) => approvals.get(ref) ?? null, () => identity);
  let outbox: NucleusVeriGateOutbox | undefined, receiver: VeriGateNucleusReceiver | undefined;
  try {
    const input = Buffer.from("GP synthetic approved telemetry: pressure=12; temperature=25;\n".repeat(48));
    const { job, digest } = core.request("exercise-operator", input.toString("base64"));
    const approval: VerifiedApproval = {
      reference: `synthetic-review:${job.id}`, approver: "synthetic-reviewer", jobDigest: digest,
      decidedAt: Date.now(), expiresAt: Date.now() + 60_000,
    };
    approvals.set(approval.reference, approval);
    await core.authorize(job.id, approval.reference);
    await core.run(job.id);
    const evidence = await core.verifiedTransferEvidence(job.id);
    const source = { workspace: "disposable-exercise", source: "synthetic-hub",
      keyId: "disposable-source-key", publicKey: sourceKeys.publicKey };
    receiver = new VeriGateNucleusReceiver(path.join(output, "receiver"), source, "verigate-exercise",
      { id: "disposable-receiver-key", key: receiverKeys.privateKey }, receiverKeys.publicKey,
      async (workspace, node, id) => {
        if (workspace !== source.workspace || node !== source.source || id !== job.id) return null;
        // Actual retained broker evidence with SYNTHETIC authority. Not independent production custody.
        const historical = await core.verifiedEvidence(id);
        return { job: historical.job, approval, admissionDigest: historical.admissionDigest,
          receiptDigest: historical.receiptDigest };
      });
    outbox = new NucleusVeriGateOutbox(path.join(output, "source"), source,
      { id: source.keyId, key: sourceKeys.privateKey },
      { receiver: "verigate-exercise", keyId: "disposable-receiver-key", publicKey: receiverKeys.publicKey });
    const envelope = outbox.enqueue(evidence);
    const pending = await outbox.deliver(envelope, async () => { throw Error("simulated receiver outage"); }, async () => null);
    const complete = await outbox.deliver(envelope, e => receiver!.accept(e), e => receiver!.readback(e));
    const retained = await receiver.readback(envelope);
    if (pending.status !== "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING" ||
        complete.status !== "HOST_COMPONENT_ROUNDTRIP_COMPLETE" || !retained)
      throw Error("exercise_acceptance_failed");
    const report = {
      schema: "gp.verigate.nc2-host.exercise-report.v1",
      classification: "MEASURED_HOST_COMPONENT_WITH_SYNTHETIC_AUTHORITY_AND_DISPOSABLE_KEYS",
      status: complete.status, jobId: job.id, identity,
      inputBytes: input.length, encodedArtifactBytes: evidence.receipt.encodedBytes,
      signedDeliveryBytes: Buffer.byteLength(JSON.stringify(envelope)),
      signedAcknowledgementBytes: Buffer.byteLength(JSON.stringify(retained.ack)),
      artifactSavingsBytes: input.length - evidence.receipt.encodedBytes,
      deliverySavingsBytes: input.length - Buffer.byteLength(JSON.stringify(envelope)),
      outageStatus: pending.status, completion: complete,
      receiverAckDigest: hash(retained.ack), receiptDigest: hash(evidence.receipt),
      humanApprovalWitnessed: false, independentProductionTrust: false, liveNetworkTransport: false,
      nativeRtosDispatch: false, isabelleEvaluated: false, generatedCodebookCrta: false,
      productionReady: false,
    };
    // Only public trust material is retained. Private disposable keys never leave memory.
    fs.writeFileSync(path.join(output, "public-trust.json"), JSON.stringify({
      source: sourceKeys.publicKey.export({ type: "spki", format: "pem" }),
      receiver: receiverKeys.publicKey.export({ type: "spki", format: "pem" }),
    }, null, 2), { mode: 0o600, flag: "wx" });
    fs.writeFileSync(path.join(output, "report.json"), JSON.stringify(report, null, 2), { mode: 0o600, flag: "wx" });
    return report;
  } finally { outbox?.close(); receiver?.close(); core.close(); }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "--output") {
    console.error("Usage: GP_NUCLEUS_VERIGATE_EXERCISE=1 tsx scripts/nucleus-verigate-exercise.ts --output /absolute/NEW-directory");
    process.exitCode = 64;
  } else {
    runExercise(args[1]!).then(report => console.log(JSON.stringify(report, null, 2)))
      .catch(error => { console.error(error instanceof Error ? error.message : "exercise_failed"); process.exitCode = 1; });
  }
}
