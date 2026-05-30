/**
 * Deterministic JSON canonicalization.
 *
 * Object keys are sorted recursively so that two structurally-equal values
 * always serialize to the same string. This is the basis for content-addressable
 * hashing: the same logical input must always produce the same hash, regardless
 * of key insertion order.
 */
export function canonicalize(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return Object.keys(obj)
      .sort()
      .reduce<Record<string, unknown>>((acc, key) => {
        acc[key] = sortKeys(obj[key]);
        return acc;
      }, {});
  }
  return value;
}
