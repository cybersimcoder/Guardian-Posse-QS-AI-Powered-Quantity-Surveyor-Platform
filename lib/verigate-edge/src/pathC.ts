import { verifyPathCEvidence, type EvidenceBundle, type Trust } from "@guardian-posse/nucleus-sdk/path-c";

function formatPathCDetail(result: ReturnType<typeof verifyPathCEvidence>): string {
  if (result.verified) {
    return "Pinned source, receiver and operator signatures; current admission, restored digest/length and terminal bindings.";
  }
  const byteStatus = result.exactByteMatch === null ? "unverified" : String(result.exactByteMatch);
  const summary = `Failed (${result.reason ?? "UNKNOWN"}); exactByteMatch=${byteStatus}`;
  if (result.reason === "TIMESTAMP_ORDER" && result.timestampOrder) {
    const { earlier, later, inversionMs, hint } = result.timestampOrder;
    return `${summary}; ${later} precedes ${earlier} by ${inversionMs} ms. ${hint}`;
  }
  return `${summary}.`;
}

/** Separate signed distributed-stream check. It does not manufacture a generic VTS. */
export function verifyPathC(bundle: EvidenceBundle, trust: Trust, now=Date.now()) {
  const result=verifyPathCEvidence(bundle,trust,now);
  return {...result,verifier:"VeriGate-Path-C-v1",checks:[
    {checkId:"path-c.two-ended-signed-terminal",passed:result.verified,
      severity:result.verified ? "info" : "hard",
      detail:formatPathCDetail(result)},
  ]};
}
