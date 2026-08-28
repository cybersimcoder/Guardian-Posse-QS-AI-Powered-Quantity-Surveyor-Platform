export type ReviewState = "accepted" | "rejected" | "pending" | "unavailable";
export type Adjudication = "SAT" | "UNSAT" | "PENDING ADJUDICATION" | "UNAVAILABLE";

export interface EvidenceObservation {
  id: string;
  framework: string;
  control: string;
  source: string;
  scope: string;
  capturedAt: string | null;
  freshness: string;
  digest: string;
  collectionMethod: string;
  reviewState: ReviewState;
  adjudication: Adjudication;
  unsatReason: string | null;
}

/** Builds transport-only authentication headers; callers must never persist or render the token. */
export async function observationAuthHeaders(getToken: () => Promise<string | null>): Promise<Record<string, string>> {
  const token = await getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const text = (value: unknown, fallback: string) =>
  typeof value === "string" && value.trim() ? value : fallback;

export function normalizeEvidenceObservations(payload: unknown, now = new Date()): EvidenceObservation[] {
  const envelope = payload as { observations?: unknown; data?: { observations?: unknown } } | null;
  const values = Array.isArray(envelope?.observations)
    ? envelope.observations
    : Array.isArray(envelope?.data?.observations) ? envelope.data.observations : [];

  return values.map((item, index) => {
    const raw = (item ?? {}) as Record<string, unknown>;
    const review = text(raw.reviewState ?? raw.review_state, "pending").toLowerCase();
    const reviewState: ReviewState = review === "accepted" || review === "rejected" || review === "pending"
      ? review : "unavailable";
    const predicate = (raw.predicateResult ?? raw.predicate_result) as Record<string, unknown> | undefined;
    const requested = text(predicate?.verdict, "").toUpperCase();
    const expiresAt = text(raw.expiresAt ?? raw.expires_at, "");
    const expiry = expiresAt ? new Date(expiresAt).getTime() : Number.NaN;
    const stale = raw.stale === true || raw.isStale === true || (!Number.isNaN(expiry) && expiry <= now.getTime());
    const wrongScope = raw.wrongScope === true || raw.scopeValid === false;
    const observed = raw.status === undefined || raw.status === "observed";
    const reasons = [
      text(raw.unsatReason ?? raw.unsat_reason ?? raw.reason, ""),
      stale ? "Observation is stale." : "",
      wrongScope ? "Observation scope does not match the control." : "",
      reviewState === "rejected" ? "Human review rejected this observation." : "",
    ].filter(Boolean).join(" ");
    // Observations have no verdict. Only an explicit predicate result can adjudicate,
    // and its SAT is gated by an accepted, current, in-scope observation.
    const adjudication: Adjudication = requested === "UNSAT" ? "UNSAT"
      : requested === "SAT" && reviewState === "accepted" && observed && !stale && !wrongScope ? "SAT"
      : reviewState === "unavailable" ? "UNAVAILABLE" : "PENDING ADJUDICATION";
    return {
      id: text(raw.id, `observation-${index}`),
      framework: text(raw.framework, "Framework unavailable"),
      control: text(raw.control ?? raw.controlId ?? raw.control_id, "Control unavailable"),
      source: text(raw.source ?? raw.sourceName, "Source unavailable"),
      scope: text(raw.scope, "Scope unavailable"),
      capturedAt: typeof raw.capturedAt === "string" ? raw.capturedAt : typeof raw.captured_at === "string" ? raw.captured_at : null,
      freshness: text(raw.freshness, stale ? "stale" : expiresAt ? "current (expires " + expiresAt + ")" : "unavailable"),
      digest: text(raw.contentDigest ?? raw.content_digest ?? raw.canonicalDigest ?? raw.canonical_digest, "Digest unavailable"),
      collectionMethod: text(raw.collectionMethod ?? raw.collection_method, "Collection method unavailable"),
      reviewState,
      adjudication,
      unsatReason: reasons || null,
    };
  });
}