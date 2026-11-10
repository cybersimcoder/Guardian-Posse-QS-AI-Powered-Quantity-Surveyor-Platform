/**
 * Public response-observation policies, not assertions about an endpoint's
 * internal authorization rule. The observer receives status facts only.
 * Keep raw HTTP decisions stable for linked response review and exports.
 */
export function publicCybersecurityPolicy(status: number) {
  if (!Number.isInteger(status) || status < 200 || status > 599)
    throw new RangeError("A completed HTTP response status is required");
  const classification = status === 401
    ? { id: "CYBER-OBS-AUTH-1", scope: "Authentication-required response", label: "Authentication required" }
    : status === 403
      ? { id: "CYBER-OBS-ACCESS-1", scope: "Access-forbidden response", label: "Access request forbidden" }
      : status === 429
        ? { id: "CYBER-OBS-RATE-1", scope: "Rate-limit response", label: "Request rate limited" }
        : status >= 500
          ? { id: "CYBER-OBS-AVAIL-1", scope: "Service-error response", label: "Service error recorded" }
          : status >= 400
            ? { id: "CYBER-OBS-REQUEST-1", scope: "Unfulfilled-request response", label: "Request not fulfilled" }
            : status >= 300
              ? { id: "CYBER-OBS-REDIRECT-1", scope: "Redirection and cache response", label: "HTTP 3xx response recorded" }
              : { id: "CYBER-OBS-RESPONSE-1", scope: "Completed-response observation", label: "API response completed" };
  return {
    label: classification.label,
    policy: `${classification.id} · ${classification.scope}`,
    decision: `HTTP ${status}`,
    receipt: "Timestamped HTTP response evidence · unsigned",
    assurance: "Response-observation policy applied to the recorded HTTP status. The handler's enforcing policy identifier is not supplied; this is not an attack verdict, proof of device identity or verification of incident mitigation.",
  };
}
