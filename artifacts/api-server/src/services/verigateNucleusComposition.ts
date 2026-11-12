/**
 * Explicit peer factories. Operator composition supplies keystore-backed keys
 * and the already-authorized broker. No setup, login, approval or execution here.
 */
import {
  createNucleusAuthority, createAuthenticatedNucleusReader, type AuthorityTrust,
} from "./verigateNucleusAuthority.js";
import { bindCanonicalNucleusReader, type CanonicalExpected } from "./verigateNucleusLocalCanonical.js";
import type { Signer } from "./verigateNucleusContract.js";
import {
  NucleusVeriGateOutbox, VeriGateNucleusReceiver, type SourceTrust, type ReceiverTrust,
} from "./verigateNucleusExchange.js";
import { nucleusPeerHandler } from "./verigateNucleusPeer.js";
import { nucleusPeerClients, peerOrigin } from "./verigateNucleusTransport.js";
import { hash } from "./pcmRoundTripContract.js";
import type { PcmRoundTripSandbox } from "./pcmRoundTripSandbox.js";

type Scope = { source: SourceTrust; receiver: ReceiverTrust; authority: AuthorityTrust };
export async function prepareCanonicalNucleusSource(options: Scope & {
  broker: PcmRoundTripSandbox; fieldSigner: Signer; authoritySigner: Signer;
  outboxDirectory: string; receiverOrigin: string; allowLocalArtifactTransfer: boolean;
}) {
  const origin = peerOrigin(options.receiverOrigin);
  // Remote raw-data custody has NOT been authorized by a host execution grant.
  if (!options.allowLocalArtifactTransfer || !origin.startsWith("http://127.0.0.1:"))
    throw Error("separate_remote_custody_approval_required");
  const expected = await bindCanonicalNucleusReader(options.source, options.broker);
  const authority = createNucleusAuthority({
    ...options.source, fieldPublicKey: options.source.publicKey,
  }, options.receiver, options.authority, options.authoritySigner, expected);
  const outbox = new NucleusVeriGateOutbox(options.outboxDirectory,
    options.source, options.fieldSigner, options.receiver);
  const clients = nucleusPeerClients(origin);
  return {
    handler: nucleusPeerHandler("authority", { authority }),
    /** Explicit delivery of an ALREADY approved, executed and canonically published job. */
    deliver: async (id: string) => {
      const canonical: CanonicalExpected | null = await expected(
        options.source.workspace, options.source.source, id);
      if (!canonical) throw Error("canonical_published_evidence_required");
      const evidence = await options.broker.verifiedTransferEvidence(id);
      if (hash(evidence.receipt) !== canonical.receiptDigest ||
          hash(evidence.approval) !== hash(canonical.approval) ||
          evidence.admissionDigest !== canonical.admissionDigest)
        throw Error("canonical_transfer_binding_mismatch");
      const envelope = outbox.enqueue(evidence);
      return outbox.deliver(envelope, clients.accept, clients.readback);
    },
    close: () => outbox.close(),
  };
}

/** Run in the independently started receiver process. It does not need audit/DB credentials. */
export function prepareAuthenticatedNucleusReceiver(options: Scope & {
  receiverSigner: Signer; directory: string; authorityOrigin: string;
}) {
  const clients = nucleusPeerClients(options.authorityOrigin);
  const expected = createAuthenticatedNucleusReader({
    ...options.source, fieldPublicKey: options.source.publicKey,
  }, options.receiver, options.receiverSigner, options.authority, clients.authority);
  const receiver = new VeriGateNucleusReceiver(options.directory, options.source,
    options.receiver.receiver, options.receiverSigner, options.receiver.publicKey, expected);
  return {
    handler: nucleusPeerHandler("receiver", {
      accept: value => receiver.accept(value), readback: value => receiver.readback(value),
    }),
    close: () => receiver.close(),
  };
}
