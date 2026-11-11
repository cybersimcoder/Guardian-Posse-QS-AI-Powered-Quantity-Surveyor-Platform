import { verifyPathCEvidence, type EvidenceBundle, type Trust } from "@guardian-posse/nucleus-sdk/path-c";

/** Separate signed distributed-stream check. It does not manufacture a generic VTS. */
export function verifyPathC(bundle: EvidenceBundle, trust: Trust, now=Date.now()) {
  const result=verifyPathCEvidence(bundle,trust,now);
  return {...result,verifier:"VeriGate-Path-C-v1",checks:[
    {checkId:"path-c.two-ended-signed-terminal",passed:result.verified,
      severity:result.verified ? "info" : "hard",
      detail:"Pinned source, receiver and operator signatures; current admission, restored digest/length and terminal bindings."},
  ]};
}
