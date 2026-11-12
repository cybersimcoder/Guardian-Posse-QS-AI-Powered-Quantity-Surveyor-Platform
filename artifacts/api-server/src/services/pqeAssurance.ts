/** Capability disclosure for this metadata-only receipt implementation.
 * New disclosures never rewrite or re-attest retained historical receipts.
 */
export const PQE_METADATA_ASSURANCE = Object.freeze({
  schema: "gp.pqe.metadata-assurance.v1",
  scope: "metadata-only",
  receiptAuthentication: "HMAC-SHA384",
  pqcSignatureVerified: false,
  assetEncryptionVerified: false,
  commandDispatchVerified: false,
  cnsa2Conformant: false,
  operationalReady: false,
  note: "Metadata receipt only. Algorithm labels, stored public keys and sealed flags do not prove ML-DSA signatures, encrypted assets or live command dispatch.",
} as const);
