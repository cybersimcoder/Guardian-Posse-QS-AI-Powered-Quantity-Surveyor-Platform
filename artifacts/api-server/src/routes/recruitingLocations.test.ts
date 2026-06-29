import { describe, it, expect } from "vitest";
import { jobMatchesWhitelist, verticalFor } from "./recruitingLocations.js";

// Honesty regression guard: the public careers board must never bucket an
// out-of-state job under a curated region. These cases are derived from real
// false positives observed in aggregated feeds before the boundary-aware
// matcher + state-qualified token tightening landed.
describe("jobMatchesWhitelist — genuine matches", () => {
  it("matches the curated nuclear regions", () => {
    expect(jobMatchesWhitelist("Hanford, WA")).toBe("hanford");
    expect(jobMatchesWhitelist("Richland, WA")).toBe("hanford");
    expect(jobMatchesWhitelist("Oak Ridge, TN")).toBe("oak-ridge");
    expect(jobMatchesWhitelist("Idaho Falls, ID")).toBe("idaho-falls");
    expect(jobMatchesWhitelist("Aiken, SC")).toBe("aiken");
  });

  it("matches Virginia via the state qualifier or a VA-distinctive name", () => {
    expect(jobMatchesWhitelist("Richmond, VA")).toBe("virginia");
    expect(jobMatchesWhitelist("Arlington, VA")).toBe("virginia");
    expect(jobMatchesWhitelist("Richmond, Virginia")).toBe("virginia");
    expect(jobMatchesWhitelist("Newport News")).toBe("virginia");
    expect(jobMatchesWhitelist("North Anna, VA")).toBe("virginia");
  });

  it("matches the Arkansas logistics region (incl. seeded VirtuoCFO cities)", () => {
    expect(jobMatchesWhitelist("Little Rock, AR")).toBe("arkansas");
    expect(jobMatchesWhitelist("Dardanelle, AR")).toBe("arkansas");
    expect(jobMatchesWhitelist("Russellville, AR")).toBe("arkansas");
    expect(jobMatchesWhitelist("Conway, AR")).toBe("arkansas");
    expect(jobMatchesWhitelist("Arkansas")).toBe("arkansas");
  });
});

describe("jobMatchesWhitelist — must NOT bucket out-of-state jobs", () => {
  it("rejects ', ar' overmatches (Arizona / Arapahoe)", () => {
    expect(jobMatchesWhitelist("Glendale, Arizona")).toBeNull();
    expect(jobMatchesWhitelist("Englewood, Arapahoe County")).toBeNull();
    expect(jobMatchesWhitelist("Phoenix, AZ")).toBeNull();
  });

  it("rejects same-named cities in other states (Virginia bucket)", () => {
    expect(jobMatchesWhitelist("Richmond, KY")).toBeNull();
    expect(jobMatchesWhitelist("Richmond, CA")).toBeNull();
    expect(jobMatchesWhitelist("Alameda, CA or Richmond, CA")).toBeNull();
    expect(jobMatchesWhitelist("Arlington, TX")).toBeNull();
  });

  it("rejects West Virginia (a different state) from the VA bucket", () => {
    expect(jobMatchesWhitelist("Charleston, West Virginia")).toBeNull();
    expect(jobMatchesWhitelist("Morgantown, West Virginia")).toBeNull();
    expect(jobMatchesWhitelist("Huntington, WV")).toBeNull();
  });

  it("rejects same-named cities in other states (Arkansas bucket)", () => {
    expect(jobMatchesWhitelist("Fayetteville, North Carolina")).toBeNull();
    expect(jobMatchesWhitelist("Conway, SC")).toBeNull();
    expect(jobMatchesWhitelist("Jonesboro, GA")).toBeNull();
  });

  it("rejects empty / non-region strings", () => {
    expect(jobMatchesWhitelist(null)).toBeNull();
    expect(jobMatchesWhitelist(undefined)).toBeNull();
    expect(jobMatchesWhitelist("")).toBeNull();
    expect(jobMatchesWhitelist("Remote")).toBeNull();
  });
});

describe("verticalFor", () => {
  it("maps Arkansas to logistics and nuclear regions to nuclear", () => {
    expect(verticalFor("arkansas")).toBe("logistics");
    expect(verticalFor("virginia")).toBe("nuclear");
    expect(verticalFor("hanford")).toBe("nuclear");
  });

  it("defaults unknown / null location ids to nuclear", () => {
    expect(verticalFor(null)).toBe("nuclear");
    expect(verticalFor("does-not-exist")).toBe("nuclear");
  });
});
