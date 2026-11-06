/**
 * Independent re-decode + pinned Ed25519 exchange for a bounded host profile.
 * Same-host/process exercise != independently operated receiver deployment.
 * Private stores and trusted composition are inside the security boundary.
 */
import type { KeyObject } from "node:crypto";
import { hash } from "./pcmRoundTripContract.js";
import { verifyRoundTrip } from "./pcmRoundTripVerifier.js";
import {
  ackBodySchema, ackSchema, envelopeBodySchema, envelopeSchema, parseBounded,
  signBody, transferSchema, verifyBody,
  type DeliveryEnvelope, type EvidenceReader, type ReceiverAck, type Signer,
} from "./verigateNucleusContract.js";
import { NucleusExchangeStore } from "./verigateNucleusStore.js";

export type SourceTrust = {
  workspace: string; source: string; keyId: string; publicKey: KeyObject;
  keyHistory?: (keyId: string, issuedAt: number) => KeyObject;
};
export type ReceiverTrust = { receiver: string; keyId: string; publicKey: KeyObject;
  keyHistory?: (keyId: string, issuedAt: number) => KeyObject };
export type RetainedAcceptance = { envelope: DeliveryEnvelope; ack: ReceiverAck };
const scopeOf = (envelope: DeliveryEnvelope) =>
  JSON.stringify([envelope.body.workspace, envelope.body.source, envelope.body.evidence.job.id]);
async function bounded<T>(operation: (signal: AbortSignal) => Promise<T>, timeout: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(() => operation(controller.signal)),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          controller.abort(); reject(Error("evidence_exchange_deadline"));
        }, timeout);
      }),
    ]);
  } finally { if (timer) clearTimeout(timer); }
}

function verifySource(envelope: DeliveryEnvelope, trust: SourceTrust) {
  const body = envelope.body;
  if (body.workspace !== trust.workspace || body.source !== trust.source ||
      (!trust.keyHistory && body.keyId !== trust.keyId))
    throw Error("source_not_enrolled_for_workspace");
  verifyBody(body, envelope.signature, trust.keyHistory
    ? trust.keyHistory(body.keyId, body.createdAt) : trust.publicKey);
}
function verifyAck(envelope: DeliveryEnvelope, value: unknown, trust: ReceiverTrust) {
  const ack = parseBounded(value, ackSchema), b = ack.body;
  if (b.receiver !== trust.receiver || (!trust.keyHistory && b.keyId !== trust.keyId) ||
      b.workspace !== envelope.body.workspace || b.source !== envelope.body.source ||
      b.deliveryDigest !== hash(envelope) || b.jobId !== envelope.body.evidence.job.id ||
      b.receiptDigest !== hash(envelope.body.evidence.receipt) ||
      b.receivedAt < envelope.body.createdAt) throw Error("ack_binding_mismatch");
  verifyBody(b, ack.signature, trust.keyHistory
    ? trust.keyHistory(b.keyId, b.receivedAt) : trust.publicKey);
  return ack;
}

/** No authority comes from the sender's signed assertions alone. */
export class VeriGateNucleusReceiver {
  #store: NucleusExchangeStore;
  constructor(directory: string, private readonly source: SourceTrust,
    private readonly receiver: string, private readonly signer: Signer,
    private readonly receiverPublicKey: KeyObject, private readonly readExpected: EvidenceReader,
    private readonly receiverKeyHistory?: ReceiverTrust["keyHistory"]) {
    this.#store = new NucleusExchangeStore(directory);
  }
  close() { this.#store.close(); }
  async #verify(envelope: DeliveryEnvelope) {
    verifySource(envelope, this.source);
    const evidence = envelope.body.evidence;
    const expected = await this.readExpected(envelope.body.workspace, envelope.body.source, evidence.job.id);
    if (!expected || hash(expected.job) !== hash(evidence.job) ||
        hash(expected.approval) !== hash(evidence.approval) ||
        expected.admissionDigest !== evidence.admissionDigest ||
        expected.receiptDigest !== hash(evidence.receipt))
      throw Error("independent_authority_or_result_unavailable");
    // Historical approval authentication must not become a fresh execution grant.
    if (expected.approval.decidedAt < expected.job.requestedAt ||
        expected.approval.expiresAt > expected.job.expiresAt ||
        expected.approval.expiresAt <= expected.approval.decidedAt)
      throw Error("historical_approval_binding_mismatch");
    verifyRoundTrip(expected.job, expected.approval, expected.admissionDigest, evidence.receipt);
  }
  async accept(value: unknown, now = Date.now()): Promise<ReceiverAck> {
    const envelope = parseBounded(value, envelopeSchema);
    await this.#verify(envelope);
    const scope = scopeOf(envelope);
    return this.#store.transaction(() => {
      const prior = this.#store.read(scope);
      if (prior) {
        if (hash(JSON.parse(prior.envelope)) !== hash(envelope) || !prior.ack)
          throw Error("conflicting_delivery");
        // Exact retries, including after restart/expiry, return the original acknowledgement.
        return verifyAck(envelope, JSON.parse(prior.ack), {
          receiver: this.receiver, keyId: this.signer.id, publicKey: this.receiverPublicKey,
          keyHistory: this.receiverKeyHistory,
        });
      }
      if (!Number.isSafeInteger(now) || envelope.body.createdAt > now ||
          now - envelope.body.createdAt > 300_000) throw Error("delivery_not_fresh");
      const body = ackBodySchema.parse({
        schema: "gp.verigate.nc2-host.ack.v1", receiver: this.receiver, keyId: this.signer.id,
        workspace: envelope.body.workspace, source: envelope.body.source,
        deliveryDigest: hash(envelope), jobId: envelope.body.evidence.job.id,
        receiptDigest: hash(envelope.body.evidence.receipt), receivedAt: now,
        verdict: "HOST_COMPONENT_VERIFIED", profile: "gp.verigate.nc2-host.v1",
        nativeRtosDispatch: false, generatedCodebookCrta: false, productionReady: false,
      });
      const ack = ackSchema.parse({ body, signature: signBody(body, this.signer.key) });
      verifyAck(envelope, ack, {
        receiver: this.receiver, keyId: this.signer.id, publicKey: this.receiverPublicKey,
        keyHistory: this.receiverKeyHistory,
      });
      this.#store.insert(scope, JSON.stringify(envelope), JSON.stringify(ack));
      return ack;
    });
  }
  /** Retained record is authenticated and re-decoded again, not a sender delivery counter. */
  async readback(value: unknown): Promise<RetainedAcceptance | null> {
    const requested = parseBounded(value, envelopeSchema);
    const row = this.#store.read(scopeOf(requested));
    if (!row || !row.ack) return null;
    const envelope = parseBounded(JSON.parse(row.envelope), envelopeSchema);
    if (hash(envelope) !== hash(requested)) throw Error("retained_delivery_mismatch");
    await this.#verify(envelope);
    const ack = verifyAck(envelope, JSON.parse(row.ack), {
      receiver: this.receiver, keyId: this.signer.id, publicKey: this.receiverPublicKey,
      keyHistory: this.receiverKeyHistory,
    });
    return { envelope, ack };
  }
}

export class NucleusVeriGateOutbox {
  #store: NucleusExchangeStore;
  constructor(directory: string, private readonly source: SourceTrust,
    private readonly signer: Signer, private readonly receiver: ReceiverTrust,
    private readonly timeoutMs = 5_000) {
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 5_000)
      throw Error("bounded_delivery_timeout_required");
    this.#store = new NucleusExchangeStore(directory);
  }
  close() { this.#store.close(); }
  /** Local replay capability only; callers must not publish this reconstructible record. */
  retained(jobId: string): DeliveryEnvelope | null {
    const scope = JSON.stringify([this.source.workspace, this.source.source, jobId]);
    const row = this.#store.read(scope);
    if (!row) return null;
    const envelope = parseBounded(JSON.parse(row.envelope), envelopeSchema);
    verifySource(envelope, this.source);
    if (scopeOf(envelope) !== scope) throw Error("retained_scope_mismatch");
    return envelope;
  }
  enqueue(value: unknown, now = Date.now()): DeliveryEnvelope {
    const evidence = parseBounded(value, transferSchema);
    verifyRoundTrip(evidence.job, evidence.approval, evidence.admissionDigest, evidence.receipt);
    const body = envelopeBodySchema.parse({
      schema: "gp.verigate.nc2-host.delivery.v1", workspace: this.source.workspace,
      source: this.source.source, keyId: this.signer.id, createdAt: now, evidence,
    });
    const envelope = envelopeSchema.parse({ body, signature: signBody(body, this.signer.key) });
    verifySource(envelope, this.source);
    return this.#store.transaction(() => {
      const scope = scopeOf(envelope), prior = this.#store.read(scope);
      if (prior) {
        const original = parseBounded(JSON.parse(prior.envelope), envelopeSchema);
        verifySource(original, this.source);
        if (hash(original.body.evidence) !== hash(evidence)) throw Error("conflicting_delivery");
        return original;
      }
      this.#store.insert(scope, JSON.stringify(envelope));
      return envelope;
    });
  }
  /** Delivery-only retry. Neither this class nor its dependencies can dispatch Nucleus. */
  async deliver(envelopeValue: unknown,
    transport: (e: DeliveryEnvelope, signal: AbortSignal) => Promise<unknown>,
    readback: (e: DeliveryEnvelope, signal: AbortSignal) => Promise<RetainedAcceptance | null>) {
    const envelope = parseBounded(envelopeValue, envelopeSchema);
    verifySource(envelope, this.source);
    const scope = scopeOf(envelope), prior = this.#store.read(scope);
    if (!prior || hash(JSON.parse(prior.envelope)) !== hash(envelope)) throw Error("pending_delivery_required");
    let failure = "DELIVERY_UNCONFIRMED";
    try {
      // Even an acknowledged local row is rechecked against current retained receiver evidence.
      const reply: unknown = prior.ack ? JSON.parse(prior.ack)
        : await bounded(signal => transport(envelope, signal), this.timeoutMs);
      failure = "ACKNOWLEDGEMENT_INVALID";
      const ack = verifyAck(envelope, reply, this.receiver);
      failure = "RECEIVER_RETENTION_UNCONFIRMED";
      const retained = await bounded(signal => readback(envelope, signal), this.timeoutMs);
      if (!retained || hash(retained.envelope) !== hash(envelope) || hash(retained.ack) !== hash(ack))
        throw Error("receiver_retention_not_confirmed");
      verifyAck(envelope, retained.ack, this.receiver);
      failure = "LOCAL_ACKNOWLEDGEMENT_NOT_COMMITTED";
      this.#store.transaction(() => {
        const current = this.#store.read(scope);
        if (!current || hash(JSON.parse(current.envelope)) !== hash(envelope) ||
            (current.ack && hash(JSON.parse(current.ack)) !== hash(ack))) throw Error("outbox_changed");
        this.#store.acknowledge(scope, JSON.stringify(ack));
      });
      return {
        status: "HOST_COMPONENT_ROUNDTRIP_COMPLETE" as const,
        sourceEnvelopeSignatureVerified: true, receiverAcknowledgementVerified: true,
        receiverRetainedReadbackVerified: true, receiptDigest: ack.body.receiptDigest,
        nativeRtosDispatch: false, generatedCodebookCrta: false, productionReady: false,
        executionRetryAllowed: false,
      };
    } catch {
      return {
        status: "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING" as const,
        reason: failure,
        receiverAcceptanceCurrentlyVerified: false, productionReady: false,
        executionRetryAllowed: false,
        next: "Retry evidence delivery/readback only; never rerun the consumed job.",
      };
    }
  }
}
