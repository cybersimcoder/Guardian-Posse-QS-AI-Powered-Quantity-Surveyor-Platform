/**
 * verigate contract version.
 *
 * Both tiers (verigate-edge and verigate-core) depend ONLY on this package.
 * Bump this when the wire shape of any schema below changes so that a receipt
 * or uplink message produced under an old shape is never silently re-interpreted.
 */
export const CONTRACT_VERSION = "0.1.0";
