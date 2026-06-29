// Curated public recruiting locations + the location-matching logic.
//
// This module is intentionally free of express/db imports so the matching
// rules can be unit-tested in isolation (see recruitingLocations.test.ts) and
// reused without dragging in the route/DB graph.
//
// Honesty contract: a job is only shown under a location (and its vertical) if
// its free-text `location` string genuinely belongs to that region. We never
// bucket an out-of-state job (e.g. "Richmond, KY") under a nuclear region, and
// we never present a logistics/partner role under a nuclear heading.

// Whitelisted recruiting locations. Each entry has display info + match tokens
// (lowercase substrings checked against a job's `location` string).
// Each location belongs to a `vertical` so the public board can group nuclear
// missions separately from logistics/partner roles.
export const RECRUITING_LOCATIONS = [
  {
    id: "hanford",
    city: "Hanford",
    state: "WA",
    site: "Hanford Site",
    vertical: "nuclear",
    blurb: "DOE's largest cleanup project — plutonium production legacy, tank-waste vitrification, and decommissioning across 580 sq mi.",
    tokens: ["hanford", "richland, wa", "richland wa"],
  },
  {
    id: "oak-ridge",
    city: "Oak Ridge",
    state: "TN",
    site: "Oak Ridge Reservation",
    vertical: "nuclear",
    blurb: "Y-12, ORNL, and EM cleanup. Isotope production, uranium processing, and high-flux research reactors.",
    tokens: ["oak ridge", "oak-ridge"],
  },
  {
    id: "idaho-falls",
    city: "Idaho Falls",
    state: "ID",
    site: "Idaho National Laboratory",
    vertical: "nuclear",
    blurb: "Advanced reactor R&D, spent-fuel handling, and the National Reactor Innovation Center. SMR demonstration hub.",
    tokens: ["idaho falls", "idaho national", "inl,", "scoville"],
  },
  {
    id: "aiken",
    city: "Aiken",
    state: "SC",
    site: "Savannah River Site",
    vertical: "nuclear",
    blurb: "Tritium operations, MOX legacy, liquid-waste tank closures, and SRNL applied research.",
    tokens: ["aiken", "savannah river", "srs,", "barnwell"],
  },
  {
    id: "virginia",
    city: "Virginia",
    state: "VA",
    site: "Virginia (statewide)",
    vertical: "nuclear",
    blurb: "North Anna, Surry, NRC HQ in Rockville/DC corridor, naval nuclear at Newport News, and DOE/EPA contracting along the I-95 corridor.",
    // State-qualified tokens only. ", va"/" va "/" va,"/", virginia" catch any
    // "City, VA" / "City, Virginia" string regardless of the city. NOTE the
    // comma on ", virginia": a bare "virginia" token also matches "West
    // Virginia" (a different state), so we require the comma that separates a
    // city from its state. We add only VA-distinctive multi-word names (Newport
    // News, North Anna) that are unambiguous even without a state qualifier. We
    // deliberately DROP bare city tokens (richmond, norfolk, arlington,
    // alexandria, fairfax, reston, mclean, tysons, herndon, chantilly,
    // leesburg, hampton, charlottesville, roanoke, blacksburg, surry,
    // lynchburg) — each collides with same-named cities in other states (e.g.
    // "Richmond, KY", "Richmond, CA"), and any genuinely-VA listing is already
    // caught by the state tokens.
    tokens: [
      ", virginia", ", va", " va ", " va,",
      "newport news", "north anna",
    ],
  },
  {
    id: "arkansas",
    city: "Arkansas",
    state: "AR",
    site: "Arkansas (statewide)",
    vertical: "logistics",
    blurb: "Day-shift commercial driving roles across Arkansas — Dardanelle, Russellville, Conway, Little Rock, Fort Smith, and the I-40 corridor. Sourced with VirtuoCFO, the Trucking Accounting Experts, for their clients.",
    // Only AR-unambiguous tokens. ", ar" is boundary-safe (won't hit
    // ", arizona"/", arapahoe county") and catches every "City, AR" string,
    // including the seeded VirtuoCFO roles. We omit bare city names that
    // collide across states (Fayetteville NC/AR, Conway SC/AR, Russellville
    // AL/KY/AR, Jonesboro GA/AR, Fort Smith) and "I-40" (spans AZ→NC).
    tokens: ["arkansas", ", ar", "dardanelle", "little rock"],
  },
];

// Substring match with letter-boundary awareness so a short state token like
// ", ar" (Arkansas) does NOT match ", arizona" / ", arapahoe county", and
// ", va" does not match ", valencia". We only enforce a boundary at the
// LETTER edges of a token: if a token starts/ends with a letter, the adjacent
// character in the haystack must be a non-letter (or string edge). Tokens that
// start/end with punctuation or spaces (e.g. "inl,", " va ") already encode
// their own boundary and are matched as-is on that side.
export function tokenHit(hay: string, token: string): boolean {
  if (!token) return false;
  const startIsLetter = /[a-z]/.test(token[0]);
  const endIsLetter = /[a-z]/.test(token[token.length - 1]);
  let from = 0;
  for (;;) {
    const i = hay.indexOf(token, from);
    if (i < 0) return false;
    const before = i > 0 ? hay[i - 1] : "";
    const after = i + token.length < hay.length ? hay[i + token.length] : "";
    const beforeOk = !startIsLetter || before === "" || !/[a-z]/.test(before);
    const afterOk = !endIsLetter || after === "" || !/[a-z]/.test(after);
    if (beforeOk && afterOk) return true;
    from = i + 1;
  }
}

export function jobMatchesWhitelist(location: string | null | undefined): string | null {
  if (!location) return null;
  const loc = location.toLowerCase();
  for (const entry of RECRUITING_LOCATIONS) {
    if (entry.tokens.some((t) => tokenHit(loc, t))) return entry.id;
  }
  return null;
}

const LOC_BY_ID = new Map(RECRUITING_LOCATIONS.map((l) => [l.id, l] as const));

export function verticalFor(locationId: string | null): string {
  return (locationId && LOC_BY_ID.get(locationId)?.vertical) || "nuclear";
}
